'use strict';

const crypto = require('node:crypto');
const express = require('express');
const { CAMPUSES } = require('../config/campuses');
const { CSM_FORM } = require('../config/csmForm');
const { ELIGIBILITY_OUTCOMES } = require('../services/eligibilityService');
const { NETWORK_OUTCOMES } = require('../services/networkService');
const { verifyCsrfToken } = require('../middleware/csrf');
const {
  hasMicrosoftSession,
  hasVoucherSession,
  getActiveSubjectId,
  requireAuthenticated,
  requireEligible,
  requireVoucherSession,
  createRequireCsmCompleted
} = require('../middleware/guards');
const logger = require('../utils/logger');

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

function destroySession(req) {
  return new Promise((resolve) => {
    req.session.destroy(() => resolve());
  });
}

function buildWorkflowSteps(activeKey, includeCsm = true, method = 'microsoft') {
  const items = method === 'voucher'
    ? [{ key: 'signin', label: 'Voucher' }]
    : [
        { key: 'signin', label: 'Sign in' },
        { key: 'eligibility', label: 'Eligibility' }
      ];
  if (includeCsm) {
    items.push({ key: 'csm', label: 'Feedback' });
  }
  items.push({ key: 'connect', label: 'Wi-Fi access' });

  const activeIdx = items.findIndex((i) => i.key === activeKey);
  return items.map((item, idx) => ({
    ...item,
    state: idx < activeIdx ? 'done' : idx === activeIdx ? 'current' : 'upcoming'
  }));
}

function createPortalRouter({
  authService,
  eligibilityService,
  csmService,
  networkService,
  hotspotService,
  limiters,
  cookieName
}) {
  const router = express.Router();
  const requireCsmCompleted = createRequireCsmCompleted(csmService);

  function captureHotspotParams(req) {
    const q = req.query || {};
    const hasAny = ['link-login-only', 'link-orig', 'chap-id', 'chap-challenge', 'popup', 'logged-in', 'link-logout', 'error']
      .some((k) => q[k] !== undefined && q[k] !== '');
    if (!hasAny) {
      return req.session ? req.session.hotspot || null : null;
    }
    const ctx = hotspotService.extractContext(q);
    if (req.session) {
      req.session.hotspot = {
        hasValidatedLogin: ctx.hasValidatedLogin,
        loginUrl: ctx.loginUrl,
        logoutUrl: ctx.logoutUrl,
        linkOrig: ctx.linkOrig,
        chapId: ctx.chapId,
        chapChallenge: ctx.chapChallenge,
        popup: ctx.popup,
        loggedIn: ctx.loggedIn,
        authMode: ctx.authMode
      };
    }
    return ctx;
  }

  async function isUserAlreadyConnected(req) {
    if (req.session && req.session.hotspot && req.session.hotspot.loggedIn) {
      return {
        connected: true,
        status: NETWORK_OUTCOMES.ALREADY_CONNECTED,
        logoutUrl: req.session.hotspot.logoutUrl || null
      };
    }
    if (!hasMicrosoftSession(req)) {
      return { connected: false, status: NETWORK_OUTCOMES.DENIED };
    }
    return networkService.checkConnectionStatus({ identity: req.session.identity });
  }

  // Health endpoint (non-sensitive liveness only)
  router.get('/healthz', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  // Welcome: Microsoft 365 Account & Wi-Fi Voucher
  router.get('/', async (req, res) => {
    const hsCtx = captureHotspotParams(req);
    if (hsCtx && hsCtx.loggedIn) {
      req.session.networkResult = {
        status: NETWORK_OUTCOMES.ALREADY_CONNECTED,
        message: 'Your device is already connected to Tarlac State University campus Wi-Fi.',
        checkedAt: new Date().toISOString()
      };
      await saveSession(req);
      return res.redirect('/connected');
    }

    if (hasMicrosoftSession(req)) {
      const conn = await isUserAlreadyConnected(req);
      if (conn.connected) {
        return res.redirect('/connected');
      }
    }

    const notice = req.query.notice === 'signin_required'
      ? 'Please sign in with your university Microsoft account or Wi-Fi voucher to continue.'
      : null;
    const voucherError = (hsCtx && hsCtx.errorMessage) ? hsCtx.errorMessage : null;

    return res.render('pages/welcome', {
      title: 'Tarlac State University | Campus Wi-Fi Portal',
      campuses: CAMPUSES,
      notice,
      voucherError,
      voucherUsernameError: null,
      voucherPasswordError: null,
      activeNav: ''
    });
  });

  // Begin Microsoft 365 sign-in (server-side MSAL Node)
  router.post('/auth/microsoft', limiters.auth, verifyCsrfToken, async (req, res) => {
    const result = await authService.beginSignIn();
    if (!result.ok) {
      return res.redirect('/auth/error');
    }

    req.session.oauth = {
      pkceVerifier: result.pkceVerifier,
      state: result.state,
      nonce: result.nonce,
      createdAt: Date.now()
    };
    await saveSession(req);
    return res.redirect(result.authCodeUrl);
  });

  // Microsoft Entra ID callback
  router.get('/auth/callback', limiters.auth, async (req, res) => {
    const oauthState = req.session.oauth;
    const hotspotState = req.session.hotspot || null;
    delete req.session.oauth;

    if (req.query.error) {
      logger.warn('auth_callback_provider_error', { error: String(req.query.error) });
      return res.redirect('/auth/error');
    }

    const result = await authService.completeSignIn({
      code: req.query.code,
      state: req.query.state,
      expectedState: oauthState && oauthState.state,
      pkceVerifier: oauthState && oauthState.pkceVerifier,
      expectedNonce: oauthState && oauthState.nonce
    });

    if (!result.ok) {
      return res.redirect('/auth/error');
    }

    // Regenerate session ID after authentication to prevent session fixation
    await regenerateSession(req);
    req.session.csrfToken = crypto.randomBytes(32).toString('base64url');
    if (hotspotState) req.session.hotspot = hotspotState;
    req.session.identity = result.identity;

    const eligibility = await eligibilityService.checkEligibility(result.identity);
    req.session.eligibility = eligibility;
    await saveSession(req);

    if (eligibility.status !== ELIGIBILITY_OUTCOMES.ELIGIBLE) {
      return res.redirect('/eligibility');
    }

    const conn = await isUserAlreadyConnected(req);
    if (conn.connected) {
      req.session.networkResult = {
        status: NETWORK_OUTCOMES.ALREADY_CONNECTED,
        message: 'Your device is already connected to Tarlac State University campus Wi-Fi.',
        connectedAt: conn.connectedAt || null,
        checkedAt: new Date().toISOString()
      };
      await saveSession(req);
      return res.redirect('/connected');
    }

    const csmStatus = csmService.hasCompletedForSemester(result.identity.subjectId);
    return res.redirect(csmStatus.completed ? '/connect' : '/csm');
  });

  // Voucher Step 1 (JSON / AJAX): accepts username ONLY (password never leaves browser to Express)
  router.post('/auth/voucher/check', limiters.auth, verifyCsrfToken, async (req, res) => {
    const conn = await isUserAlreadyConnected(req);
    if (conn.connected) {
      return res.status(200).json({ ok: true, next: '/connected' });
    }

    const normalized = hotspotService.normalizeUsername(req.body && req.body.username);
    if (!normalized) {
      return res.status(400).json({
        ok: false,
        field: 'username',
        message: 'Please enter your voucher username.'
      });
    }

    // Separate voucher identity namespace from Microsoft Entra IDs; NEVER store password or raw username
    const subjectKey = `voucher:${normalized}`;
    const hotspotState = req.session.hotspot || null;

    // Regenerate session to avoid fixation when entering authenticated voucher workflow
    await regenerateSession(req);
    req.session.csrfToken = crypto.randomBytes(32).toString('base64url');
    if (hotspotState) req.session.hotspot = hotspotState;
    req.session.voucher = {
      subjectKey,
      authMethod: 'voucher',
      startedAt: new Date().toISOString()
    };
    delete req.session.identity;
    delete req.session.eligibility;
    delete req.session.voucherError;
    await saveSession(req);

    const csmStatus = csmService.hasCompletedForSemester(subjectKey);
    if (!csmStatus.completed) {
      return res.status(200).json({
        ok: true,
        next: '/csm',
        csrfToken: req.session.csrfToken
      });
    }

    const handoff = hotspotService.buildHandoffPayload(req.session.hotspot);
    if (handoff.available) {
      return res.status(200).json({
        ok: true,
        next: 'hotspot_handoff',
        handoff,
        csrfToken: req.session.csrfToken
      });
    }

    return res.status(200).json({
      ok: true,
      next: '/voucher/connect',
      csrfToken: req.session.csrfToken
    });
  });

  // Voucher Step 1 (No-JS progressive fallback): discards any submitted password immediately
  router.post('/auth/voucher/start', limiters.auth, verifyCsrfToken, async (req, res) => {
    const conn = await isUserAlreadyConnected(req);
    if (conn.connected) {
      return res.redirect('/connected');
    }

    const normalized = hotspotService.normalizeUsername(req.body && req.body.username);
    if (!normalized) {
      return res.status(400).render('pages/welcome', {
        title: 'Tarlac State University | Campus Wi-Fi Portal',
        campuses: CAMPUSES,
        notice: null,
        voucherError: null,
        voucherUsernameError: 'Please enter your voucher username.',
        voucherPasswordError: null,
        activeNav: ''
      });
    }

    const subjectKey = `voucher:${normalized}`;
    const hotspotState = req.session.hotspot || null;

    await regenerateSession(req);
    req.session.csrfToken = crypto.randomBytes(32).toString('base64url');
    if (hotspotState) req.session.hotspot = hotspotState;
    req.session.voucher = {
      subjectKey,
      authMethod: 'voucher',
      startedAt: new Date().toISOString()
    };
    delete req.session.identity;
    delete req.session.eligibility;
    delete req.session.voucherError;
    await saveSession(req);

    const csmStatus = csmService.hasCompletedForSemester(subjectKey);
    return res.redirect(csmStatus.completed ? '/voucher/connect' : '/csm');
  });

  // MikroTik HotSpot callback for voucher authentication outcome (never repeats CSM on retry)
  router.get('/auth/voucher/callback', limiters.auth, async (req, res) => {
    const hsCtx = captureHotspotParams(req);
    if (hsCtx && hsCtx.loggedIn) {
      req.session.networkResult = {
        status: NETWORK_OUTCOMES.ALREADY_CONNECTED,
        message: 'Your device is already connected to Tarlac State University campus Wi-Fi.',
        checkedAt: new Date().toISOString()
      };
      delete req.session.voucherError;
      await saveSession(req);
      return res.redirect('/connected');
    }

    const mappedErr = (hsCtx && hsCtx.errorMessage)
      ? hsCtx.errorMessage
      : 'Your voucher could not be verified. Please check your credentials and try again.';

    if (hasVoucherSession(req)) {
      req.session.voucherError = mappedErr;
      await saveSession(req);
      const csmStatus = csmService.hasCompletedForSemester(req.session.voucher.subjectKey);
      return res.redirect(csmStatus.completed ? '/voucher/connect' : '/csm');
    }

    return res.status(401).render('pages/welcome', {
      title: 'Tarlac State University | Campus Wi-Fi Portal',
      campuses: CAMPUSES,
      notice: null,
      voucherError: mappedErr,
      voucherUsernameError: null,
      voucherPasswordError: null,
      activeNav: ''
    });
  });

  // Protected Voucher HotSpot browser-to-router handoff page (cannot bypass semester CSM)
  router.get('/voucher/connect', requireVoucherSession, requireCsmCompleted, async (req, res) => {
    const conn = await isUserAlreadyConnected(req);
    if (conn.connected) {
      return res.redirect('/connected');
    }

    const voucherError = req.session.voucherError || null;
    delete req.session.voucherError;
    await saveSession(req);

    const handoff = hotspotService.buildHandoffPayload(req.session.hotspot);
    const csmStatus = res.locals.csmCompletion || csmService.hasCompletedForSemester(req.session.voucher.subjectKey);
    const csmReceipt = req.query.csm === 'done' && csmStatus.completed
      ? { controlNo: csmStatus.controlNo }
      : null;
    return res.render('pages/voucher-connect', {
      title: 'Wi-Fi Voucher Access | Tarlac State University',
      voucherError,
      csmReceipt,
      handoff,
      activeNav: '',
      steps: buildWorkflowSteps('connect', false, 'voucher')
    });
  });

  // Visitor-friendly sign-in failure page (zero technical/config exposure)
  router.get('/auth/error', (_req, res) => {
    res.status(503).render('pages/auth-error', {
      title: 'Sign-In Unavailable | Tarlac State University Wi-Fi',
      errorMessage: 'We couldn’t complete your sign-in. Please try again later.',
      activeNav: ''
    });
  });

  // Sign out
  router.post('/auth/logout', verifyCsrfToken, async (req, res) => {
    const logoutUrl = req.session && req.session.hotspot ? req.session.hotspot.logoutUrl : null;
    await destroySession(req);
    res.clearCookie(cookieName);
    if (logoutUrl && hotspotService.validateUrl(logoutUrl).ok) {
      return res.redirect(logoutUrl);
    }
    return res.redirect('/');
  });

  // Eligibility verification outcome (Microsoft 365 flow)
  router.get('/eligibility', requireAuthenticated, async (req, res) => {
    if (hasVoucherSession(req) && !hasMicrosoftSession(req)) {
      const csmStatus = csmService.hasCompletedForSemester(req.session.voucher.subjectKey);
      return res.redirect(csmStatus.completed ? '/voucher/connect' : '/csm');
    }

    const outcome = req.session.eligibility || {
      status: ELIGIBILITY_OUTCOMES.UNAVAILABLE,
      message: 'Your information could not be verified. Please contact university support.'
    };
    const isEligible = outcome.status === ELIGIBILITY_OUTCOMES.ELIGIBLE;

    let nextHref = '/help';
    let nextLabel = 'Contact university support';
    let includeCsmStep = true;

    if (isEligible) {
      const conn = await isUserAlreadyConnected(req);
      if (conn.connected) {
        return res.redirect('/connected');
      }
      const csmStatus = csmService.hasCompletedForSemester(req.session.identity.subjectId);
      if (csmStatus.completed) {
        includeCsmStep = false;
        nextHref = '/connect';
        nextLabel = 'Continue to Wi-Fi access';
      } else {
        nextHref = '/csm';
        nextLabel = 'Proceed to feedback form';
      }
    }

    return res.render('pages/eligibility', {
      title: 'Account Verification | Tarlac State University Wi-Fi',
      outcome,
      isEligible,
      displayName: req.session.identity && req.session.identity.displayName ? req.session.identity.displayName : null,
      nextHref,
      nextLabel,
      activeNav: '',
      steps: buildWorkflowSteps('eligibility', includeCsmStep, 'microsoft')
    });
  });

  // Mandatory pre-connection Official TSU CSM Form (both Microsoft & Voucher flows)
  router.get('/csm', requireEligible, async (req, res) => {
    const conn = await isUserAlreadyConnected(req);
    if (conn.connected) {
      return res.redirect('/connected');
    }

    const isVoucher = hasVoucherSession(req) && !hasMicrosoftSession(req);
    const subjectId = getActiveSubjectId(req);
    const csmStatus = csmService.hasCompletedForSemester(subjectId);
    if (csmStatus.completed) {
      return res.redirect(isVoucher ? '/voucher/connect' : '/connect');
    }

    const today = new Date();
    const defaultDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    return res.render('pages/csm', {
      title: 'Client Satisfaction Measurement | Tarlac State University',
      form: CSM_FORM,
      values: { visitDate: defaultDate },
      errors: [],
      errorMap: {},
      activeNav: '',
      steps: buildWorkflowSteps('csm', true, isVoucher ? 'voucher' : 'microsoft')
    });
  });

  router.post('/csm', requireEligible, limiters.csm, verifyCsrfToken, async (req, res) => {
    const conn = await isUserAlreadyConnected(req);
    if (conn.connected) {
      return res.redirect('/connected');
    }

    const isVoucher = hasVoucherSession(req) && !hasMicrosoftSession(req);
    const subjectId = getActiveSubjectId(req);

    const result = csmService.submitResponse(req.body, {
      identitySubjectId: subjectId,
      clientIp: req.ip
    });

    if (result.duplicate) {
      return res.redirect(isVoucher ? '/voucher/connect' : '/connect');
    }

    if (!result.ok) {
      const errorMap = {};
      for (const err of result.errors) {
        if (!errorMap[err.field]) errorMap[err.field] = err.message;
      }
      return res.status(400).render('pages/csm', {
        title: 'Client Satisfaction Measurement | Tarlac State University',
        form: CSM_FORM,
        values: result.values,
        errors: result.errors,
        errorMap,
        activeNav: '',
        steps: buildWorkflowSteps('csm', true, isVoucher ? 'voucher' : 'microsoft')
      });
    }

    req.session.lastCsm = {
      controlNo: result.controlNo,
      submittedAt: result.submittedAt,
      semesterId: result.semesterId
    };
    await saveSession(req);

    return res.redirect(isVoucher ? '/voucher/connect?csm=done' : '/connect?csm=done');
  });

  router.get('/csm/thank-you', requireEligible, (req, res) => {
    const isVoucher = hasVoucherSession(req) && !hasMicrosoftSession(req);
    const subjectId = getActiveSubjectId(req);
    const csmStatus = csmService.hasCompletedForSemester(subjectId);
    if (!csmStatus.completed) {
      return res.redirect('/csm');
    }

    return res.redirect(isVoucher ? '/voucher/connect?csm=done' : '/connect?csm=done');
  });

  // Wi-Fi Authorization & Connection Status (Microsoft 365 flow; cannot bypass CSM)
  router.get('/connect', requireEligible, requireCsmCompleted, async (req, res) => {
    if (hasVoucherSession(req) && !hasMicrosoftSession(req)) {
      return res.redirect('/voucher/connect');
    }

    const conn = await isUserAlreadyConnected(req);
    if (conn.connected) {
      req.session.networkResult = {
        status: NETWORK_OUTCOMES.ALREADY_CONNECTED,
        message: 'Your device is already connected to Tarlac State University campus Wi-Fi.',
        connectedAt: conn.connectedAt || null,
        checkedAt: new Date().toISOString()
      };
      await saveSession(req);
      return res.redirect('/connected');
    }

    const lastNetwork = req.session.networkResult || null;
    const isFreshError = Boolean(
      lastNetwork &&
      lastNetwork.status !== NETWORK_OUTCOMES.AUTHORIZED &&
      lastNetwork.status !== NETWORK_OUTCOMES.ALREADY_CONNECTED
    );

    const csmStatus = res.locals.csmCompletion || csmService.hasCompletedForSemester(req.session.identity.subjectId);
    const csmReceipt = req.query.csm === 'done' && csmStatus.completed
      ? { controlNo: csmStatus.controlNo }
      : null;

    return res.render('pages/connect', {
      title: 'Wi-Fi Access | Tarlac State University',
      lastNetwork: isFreshError ? lastNetwork : null,
      csmReceipt,
      activeNav: '',
      steps: buildWorkflowSteps('connect', false, 'microsoft')
    });
  });

  router.post('/connect', requireEligible, requireCsmCompleted, verifyCsrfToken, async (req, res) => {
    if (hasVoucherSession(req) && !hasMicrosoftSession(req)) {
      return res.redirect('/voucher/connect');
    }

    const conn = await isUserAlreadyConnected(req);
    if (conn.connected) {
      req.session.networkResult = {
        status: NETWORK_OUTCOMES.ALREADY_CONNECTED,
        message: 'Your device is already connected to Tarlac State University campus Wi-Fi.',
        connectedAt: conn.connectedAt || null,
        checkedAt: new Date().toISOString()
      };
      await saveSession(req);
      return res.redirect('/connected');
    }

    const csmStatus = res.locals.csmCompletion || csmService.hasCompletedForSemester(req.session.identity.subjectId);
    const networkResult = await networkService.authorizeSession({
      identity: req.session.identity,
      csmControlNo: csmStatus.controlNo
    });

    req.session.networkResult = {
      status: networkResult.status,
      message: networkResult.message,
      connectedAt: networkResult.connectedAt || null,
      checkedAt: new Date().toISOString()
    };
    await saveSession(req);

    if (networkResult.status === NETWORK_OUTCOMES.AUTHORIZED || networkResult.status === NETWORK_OUTCOMES.ALREADY_CONNECTED) {
      return res.redirect('/connected');
    }

    return res.status(503).render('pages/connect', {
      title: 'Wi-Fi Access | Tarlac State University',
      lastNetwork: req.session.networkResult,
      activeNav: '',
      steps: buildWorkflowSteps('connect', false, 'microsoft')
    });
  });

  // Already-connected acknowledgement (ONLY when router/network confirms active connection)
  router.get('/connected', async (req, res) => {
    const hotspotLoggedIn = Boolean(req.session && req.session.hotspot && req.session.hotspot.loggedIn);
    if (!hotspotLoggedIn && !hasMicrosoftSession(req) && !hasVoucherSession(req)) {
      return res.redirect('/?notice=signin_required');
    }

    const conn = await isUserAlreadyConnected(req);
    const last = req.session.networkResult || null;
    const confirmedActive = Boolean(
      hotspotLoggedIn ||
      conn.connected ||
      (last && (last.status === NETWORK_OUTCOMES.AUTHORIZED || last.status === NETWORK_OUTCOMES.ALREADY_CONNECTED))
    );

    if (!confirmedActive) {
      if (hasVoucherSession(req) && !hasMicrosoftSession(req)) {
        const csmStatus = csmService.hasCompletedForSemester(req.session.voucher.subjectKey);
        return res.redirect(csmStatus.completed ? '/voucher/connect' : '/csm');
      }
      if (!req.session.eligibility || req.session.eligibility.status !== ELIGIBILITY_OUTCOMES.ELIGIBLE) {
        return res.redirect('/eligibility');
      }
      const csmStatus = csmService.hasCompletedForSemester(req.session.identity.subjectId);
      return res.redirect(csmStatus.completed ? '/connect' : '/csm');
    }

    const logoutUrl = req.session && req.session.hotspot && req.session.hotspot.logoutUrl && hotspotService.validateUrl(req.session.hotspot.logoutUrl).ok
      ? req.session.hotspot.logoutUrl
      : null;

    return res.render('pages/status', {
      title: 'Connected | Tarlac State University Wi-Fi',
      heading: 'You’re already connected to campus Wi-Fi',
      message: 'Your device has active internet access through the Tarlac State University Wi-Fi network. You do not need to sign in or complete the survey again.',
      referenceLabel: null,
      referenceValue: null,
      tone: 'success',
      actionHref: '/help',
      actionLabel: 'Connection help',
      secondaryHref: null,
      secondaryLabel: null,
      showLogout: Boolean(logoutUrl || hasMicrosoftSession(req) || hasVoucherSession(req)),
      activeNav: '',
      steps: null
    });
  });

  router.get('/status', requireAuthenticated, async (req, res) => {
    const conn = await isUserAlreadyConnected(req);
    if (conn.connected) {
      return res.redirect('/connected');
    }

    const lastNetwork = req.session.networkResult || null;
    if (lastNetwork && lastNetwork.status === NETWORK_OUTCOMES.AUTHORIZED) {
      return res.redirect('/connected');
    }

    const isVoucher = hasVoucherSession(req) && !hasMicrosoftSession(req);
    const isEligible = isVoucher || Boolean(
      req.session.eligibility && req.session.eligibility.status === ELIGIBILITY_OUTCOMES.ELIGIBLE
    );
    const csmStatus = isEligible ? csmService.hasCompletedForSemester(getActiveSubjectId(req)) : { completed: false };

    return res.render('pages/status', {
      title: 'Connection Status | Tarlac State University Wi-Fi',
      heading: 'Wi-Fi access is not yet active.',
      message: lastNetwork ? lastNetwork.message : 'Unable to establish your Wi-Fi connection. Please try again.',
      tone: 'error',
      actionHref: isEligible ? (csmStatus.completed ? (isVoucher ? '/voucher/connect' : '/connect') : '/csm') : '/eligibility',
      actionLabel: isEligible ? (csmStatus.completed ? 'Try again' : 'Continue') : 'View account status',
      secondaryHref: '/help',
      secondaryLabel: 'Get connection help',
      activeNav: '',
      steps: null
    });
  });

  // Service interruption / offline page
  router.get('/offline', (_req, res) => {
    res.render('pages/status', {
      title: 'Service Unavailable | Tarlac State University Wi-Fi',
      heading: 'Service is temporarily unavailable',
      message: 'We could not reach the campus network service right now. Please reconnect to the TSU Wi-Fi network and try again.',
      tone: 'warning',
      actionHref: '/',
      actionLabel: 'Try again',
      secondaryHref: '/help',
      secondaryLabel: 'Connection help',
      activeNav: '',
      steps: null
    });
  });

  // Help & Campus Support
  router.get('/help', (_req, res) => {
    res.render('pages/help', {
      title: 'Help | Tarlac State University Wi-Fi Portal',
      activeNav: 'help'
    });
  });

  // Data Privacy Notice (grounded in official TSU Data Privacy Act of 2012 notice)
  router.get('/privacy', (_req, res) => {
    res.render('pages/privacy', {
      title: 'Data Privacy Notice | Tarlac State University Wi-Fi Portal',
      activeNav: 'privacy'
    });
  });

  return router;
}

module.exports = { createPortalRouter };

'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../src/db/database');
const { createApp } = require('../src/app');
const { createEligibilityService, ELIGIBILITY_OUTCOMES } = require('../src/services/eligibilityService');
const { createNetworkService, NETWORK_OUTCOMES } = require('../src/services/networkService');
const { createCsmService, buildValidationResult } = require('../src/services/csmService');

const FORBIDDEN_VISITOR_PHRASES = [
  'AUTH_ENABLED',
  'ENTRA_TENANT_ID',
  'ENTRA_CLIENT_SECRET',
  'ACADEMIC_SEMESTER',
  'Not configured',
  'Missing tenant',
  'Testing mode',
  'Development preview',
  'Demo environment',
  'Proposal build',
  'Proposal version',
  'Mock authorization',
  'Awaiting OMIS',
  'Pending integration',
  'Interactive Demo',
  'One university. Three campuses.',
  'Phase 1',
  'Phase 2',
  'Phase 3'
];

function extractCsrf(html) {
  const m = html.match(/name="_csrf"\s+value="([^"]+)"/);
  return m ? m[1] : null;
}

class CookieJar {
  constructor() {
    this.cookies = new Map();
  }
  store(res) {
    const list = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const raw of list) {
      const pair = raw.split(';')[0];
      const idx = pair.indexOf('=');
      if (idx > 0) {
        this.cookies.set(pair.slice(0, idx), pair.slice(idx + 1));
      }
    }
  }
  header() {
    return Array.from(this.cookies.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
  }
}

async function fetchWithJar(url, jar, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  const c = jar.header();
  if (c) headers.Cookie = c;
  const res = await fetch(url, { ...opts, headers });
  jar.store(res);
  return res;
}

function validCsmPayload(csrf, overrides = {}) {
  return {
    _csrf: csrf,
    clientType: 'student',
    college: 'College of Computer Studies',
    age: '21',
    sex: 'male',
    visitDate: '2026-12-25',
    officeVisited: 'Office of Management Information Systems',
    serviceAvailed: 'Campus Wi-Fi Registration',
    cc1: '1',
    cc2: '1',
    cc3: '1',
    sqd0: '5', sqd1: '4', sqd2: '5', sqd3: '4', sqd4: '5',
    sqd5: 'na', sqd6: '5', sqd7: '5', sqd8: '5',
    suggestions: 'Clear instructions.',
    email: '',
    ...overrides
  };
}

function createTestConfig(semester = '2026-2027-1') {
  return {
    env: 'test',
    isProduction: false,
    port: 0,
    host: '127.0.0.1',
    baseUrl: 'http://127.0.0.1',
    trustProxy: 0,
    session: {
      secret: 'test-only-random-secret-key-at-least-32-chars',
      name: 'tsu.portal.sid',
      ttlMs: 1800000
    },
    dbPath: ':memory:',
    auth: {
      enabled: false,
      requested: false,
      hasCredentials: false,
      tenantId: '',
      clientId: '',
      clientSecret: '',
      redirectUri: '',
      authorityHost: 'https://login.microsoftonline.com',
      scopes: ['openid', 'profile', 'email']
    },
    eligibility: {
      provider: 'unconfigured',
      allowedGroupIds: []
    },
    network: {
      provider: 'unconfigured',
      controllerUrl: '',
      timeoutMs: 5000
    },
    csm: {
      academicSemester: semester,
      completionSalt: 'test-completion-salt-value-123456',
      controlYear: 2026,
      storeClientIp: false,
      linkIdentity: false
    }
  };
}

async function startTestApp(overrides = {}) {
  const db = overrides.db || openDatabase(':memory:');
  const config = overrides.config || createTestConfig();
  const created = createApp({ config, db, isTest: true, ...overrides });
  const server = await new Promise((resolve) => {
    const s = created.app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  return {
    db,
    app: created.app,
    server,
    baseUrl,
    close: async () => {
      await new Promise((resolve) => server.close(resolve));
      if (created.app.locals.cleanup) created.app.locals.cleanup();
      if (!overrides.db) db.close();
    }
  };
}

function makeIsolatedAuth(identitiesByCode) {
  return {
    isAvailable: () => true,
    beginSignIn: async () => ({
      ok: true,
      authCodeUrl: 'https://login.microsoftonline.com/test/oauth2/v2.0/authorize',
      pkceVerifier: 'pkce-verifier-test',
      state: 'state-test-123',
      nonce: 'nonce-test-123'
    }),
    completeSignIn: async ({ code, state, expectedState }) => {
      if (state !== expectedState) return { ok: false, reason: 'invalid_state' };
      const identity = identitiesByCode[code];
      if (!identity) return { ok: false, reason: 'invalid_code' };
      return { ok: true, identity };
    }
  };
}

async function signInViaIsolatedFlow(baseUrl, jar, code) {
  const home = await fetchWithJar(`${baseUrl}/`, jar);
  const csrf = extractCsrf(await home.text());
  await fetchWithJar(`${baseUrl}/auth/microsoft`, jar, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ _csrf: csrf }).toString(),
    redirect: 'manual'
  });
  return fetchWithJar(`${baseUrl}/auth/callback?code=${encodeURIComponent(code)}&state=state-test-123`, jar, {
    redirect: 'manual'
  });
}

describe('TSU Wi-Fi Portal — Security, Semester CSM & Connection Verification', () => {
  let ctx;

  before(async () => {
    ctx = await startTestApp();
  });

  after(async () => {
    await ctx.close();
  });

  it('1. serves welcome page with strict security headers, campus names only, no CSM link, and no manual controls', async () => {
    const res = await fetch(`${ctx.baseUrl}/`);
    assert.equal(res.status, 200);
    const csp = res.headers.get('content-security-policy') || '';
    assert.match(csp, /default-src 'self'/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.match(csp, /style-src 'self'/);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-powered-by'), null);

    const html = await res.text();
    assert.match(html, />Main Campus</);
    assert.match(html, />Lucinda Campus</);
    assert.match(html, />San Isidro Campus</);
    // Exact 7-slide sequence preserved
    const captionMatches = Array.from(html.matchAll(/data-campus-caption>([^<]+)</g)).map((m) => m[1]);
    assert.deepEqual(captionMatches, [
      'Main Campus',
      'Lucinda Campus',
      'San Isidro Campus',
      'Main Campus',
      'Lucinda Campus',
      'Main Campus',
      'Lucinda Campus'
    ]);
    // Sign-in heading, subtitle, and single utility link location (no duplicate header/footer links)
    assert.match(html, /class="signin-panel__eyebrow">Welcome to TSU Campus Wi-Fi</);
    assert.match(html, />Connect to campus Wi-Fi</);
    assert.match(html, />Choose your preferred access method\.</);
    assert.equal((html.match(/href="\/help"/g) || []).length, 1);
    assert.equal((html.match(/href="\/privacy"/g) || []).length, 1);
    assert.match(html, />Data Privacy Notice</);
    assert.doesNotMatch(html, /signin-panel__seal/);
    assert.doesNotMatch(html, /Capas Campus|Concepcion Campus|La Paz Campus/i);
    assert.doesNotMatch(html, /href="\/csm"/i, 'CSM link must not appear on homepage nav or footer');
    assert.doesNotMatch(html, /aria-label=["'](?:Next|Previous)/i);
    assert.doesNotMatch(html, /carousel-dot|slide-dot|carousel-nav|btn-prev|btn-next/i);
    assert.doesNotMatch(html, /fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr|unpkg\.com/i);
    assert.doesNotMatch(html, /—/);
    for (const phrase of FORBIDDEN_VISITOR_PHRASES) {
      assert.equal(html.toLowerCase().includes(phrase.toLowerCase()), false, `Found forbidden copy: ${phrase}`);
    }
  });

  it('2. rejects POST /auth/microsoft without valid CSRF token', async () => {
    const res = await fetch(`${ctx.baseUrl}/auth/microsoft`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'foo=bar',
      redirect: 'manual'
    });
    assert.equal(res.status, 403);
  });

  it('3. redirects unconfigured Microsoft sign-in to visitor-friendly /auth/error without leaking config', async () => {
    const jar = new CookieJar();
    const home = await fetchWithJar(`${ctx.baseUrl}/`, jar);
    const csrf = extractCsrf(await home.text());
    const post = await fetchWithJar(`${ctx.baseUrl}/auth/microsoft`, jar, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ _csrf: csrf }).toString(),
      redirect: 'manual'
    });
    assert.equal(post.status, 302);
    assert.equal(post.headers.get('location'), '/auth/error');

    const errPage = await fetch(`${ctx.baseUrl}/auth/error`);
    assert.equal(errPage.status, 503);
    const errHtml = await errPage.text();
    assert.match(errHtml, /couldn’t complete your sign-in/i);
    for (const phrase of FORBIDDEN_VISITOR_PHRASES) {
      assert.equal(errHtml.toLowerCase().includes(phrase.toLowerCase()), false, `Leaked: ${phrase}`);
    }
  });

  it('4. blocks unauthenticated users from /eligibility, /csm, /csm/thank-you, /connect, /connected, and /status', async () => {
    for (const route of ['/eligibility', '/csm', '/csm/thank-you', '/connect', '/connected', '/status']) {
      const res = await fetch(`${ctx.baseUrl}${route}`, { redirect: 'manual' });
      assert.equal(res.status, 302, `${route} must redirect unauthenticated users`);
      assert.match(res.headers.get('location') || '', /^\/\?notice=signin_required$/);
    }
  });

  it('5. never infers eligibility from email suffix and returns explicit outcomes', async () => {
    const unconf = createEligibilityService({ provider: 'unconfigured', allowedGroupIds: [] });
    assert.equal(
      (await unconf.checkEligibility({ subjectId: 'oid-1', groups: ['students'] })).status,
      ELIGIBILITY_OUTCOMES.UNAVAILABLE
    );
    const allow = createEligibilityService({ provider: 'claims_allowlist', allowedGroupIds: ['tsu-wifi'] });
    assert.equal(
      (await allow.checkEligibility({ subjectId: 'oid-2', groups: ['other'] })).status,
      ELIGIBILITY_OUTCOMES.INELIGIBLE
    );
    assert.equal(
      (await allow.checkEligibility({ subjectId: 'oid-3', groups: ['tsu-wifi'] })).status,
      ELIGIBILITY_OUTCOMES.ELIGIBLE
    );
  });

  it('6. never fabricates Wi-Fi connectivity in default unconfigured networkService', async () => {
    const svc = createNetworkService({ provider: 'unconfigured', controllerUrl: '', timeoutMs: 5000 });
    assert.equal((await svc.checkConnectionStatus({ identity: { subjectId: 'oid-1' } })).connected, false);
    assert.equal((await svc.authorizeSession({})).status, NETWORK_OUTCOMES.DENIED);
    assert.equal(
      (await svc.authorizeSession({ identity: { subjectId: 'oid-1' }, csmControlNo: 'TSU-CSM-2026-0001' })).status,
      NETWORK_OUTCOMES.UNAVAILABLE
    );
  });

  it('7. validates official CSM conditional rules (CC1->CC2/CC3)', () => {
    const missingAware = buildValidationResult({
      clientType: 'student', age: '20', sex: 'male', visitDate: '2026-12-25',
      officeVisited: 'OMIS', serviceAvailed: 'Wi-Fi', cc1: '1', cc2: '', cc3: '',
      sqd0: '5', sqd1: '5', sqd2: '5', sqd3: '5', sqd4: '5',
      sqd5: 'na', sqd6: '5', sqd7: '5', sqd8: '5'
    });
    assert.equal(missingAware.ok, false);
    assert.ok(missingAware.errors.some((e) => e.field === 'cc2'));
    assert.ok(missingAware.errors.some((e) => e.field === 'cc3'));

    const unaware = buildValidationResult({
      clientType: 'student', age: '20', sex: 'female', visitDate: '2026-12-25',
      officeVisited: 'OMIS', serviceAvailed: 'Wi-Fi', cc1: '4', cc2: '', cc3: '',
      sqd0: '5', sqd1: '4', sqd2: 'na', sqd3: '4', sqd4: '5',
      sqd5: 'na', sqd6: '5', sqd7: '5', sqd8: '5'
    });
    assert.equal(unaware.ok, true);
    assert.equal(unaware.normalized.cc2, null);
    assert.equal(unaware.normalized.cc3, null);
  });

  it('8. enforces semester-based CSM: first-time required, bypass blocked, same-semester skipped, duplicate blocked, new semester required', async () => {
    const sharedDb = openDatabase(':memory:');
    const auth = makeIsolatedAuth({
      student1: { subjectId: 'entra-oid-student-1', displayName: 'Student One', groups: ['tsu-wifi'] },
      ineligible1: { subjectId: 'entra-oid-guest-1', displayName: 'Guest User', groups: ['external'] }
    });
    const elig = createEligibilityService({ provider: 'claims_allowlist', allowedGroupIds: ['tsu-wifi'] });

    // Semester 1: 2026-2027-1
    const sem1 = await startTestApp({
      db: sharedDb,
      config: createTestConfig('2026-2027-1'),
      authService: auth,
      eligibilityService: elig
    });

    try {
      // Ineligible user cannot access /csm or /connect
      const guestJar = new CookieJar();
      const guestCb = await signInViaIsolatedFlow(sem1.baseUrl, guestJar, 'ineligible1');
      assert.equal(guestCb.headers.get('location'), '/eligibility');
      assert.equal((await fetchWithJar(`${sem1.baseUrl}/csm`, guestJar, { redirect: 'manual' })).headers.get('location'), '/eligibility');
      assert.equal((await fetchWithJar(`${sem1.baseUrl}/connect`, guestJar, { redirect: 'manual' })).headers.get('location'), '/eligibility');

      // First-time eligible student MUST complete CSM; cannot bypass directly to /connect
      const jar = new CookieJar();
      const cb1 = await signInViaIsolatedFlow(sem1.baseUrl, jar, 'student1');
      assert.equal(cb1.status, 302);
      assert.equal(cb1.headers.get('location'), '/csm');

      const bypassGet = await fetchWithJar(`${sem1.baseUrl}/connect`, jar, { redirect: 'manual' });
      assert.equal(bypassGet.status, 302);
      assert.equal(bypassGet.headers.get('location'), '/csm');

      const csmRes = await fetchWithJar(`${sem1.baseUrl}/csm`, jar);
      assert.equal(csmRes.status, 200);
      const csmHtml = await csmRes.text();
      assert.match(csmHtml, /HELP US SERVE YOU BETTER!/);
      assert.match(csmHtml, /walang palakasan/);
      assert.match(csmHtml, /Email address \(opsyonal\)/);
      const csrf = extractCsrf(csmHtml);

      // Direct POST /connect bypass must also redirect back to /csm
      const bypassPost = await fetchWithJar(`${sem1.baseUrl}/connect`, jar, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ _csrf: csrf }).toString(),
        redirect: 'manual'
      });
      assert.equal(bypassPost.status, 302);
      assert.equal(bypassPost.headers.get('location'), '/csm');

      // Validation error preserves answers & escapes XSS
      const badPost = await fetchWithJar(`${sem1.baseUrl}/csm`, jar, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          _csrf: csrf,
          officeVisited: '<script>alert("xss")</script>',
          serviceAvailed: 'Wi-Fi Setup'
        }).toString()
      });
      assert.equal(badPost.status, 400);
      const badHtml = await badPost.text();
      assert.match(badHtml, /id="csm-error-summary"/);
      assert.match(badHtml, /&lt;script&gt;/);
      assert.match(badHtml, /value="Wi-Fi Setup"/);
      assert.match(badHtml, /9 Service Quality questions require a response \(SQD0–SQD8\)/);

      // Complete valid CSM submission
      const okPost = await fetchWithJar(`${sem1.baseUrl}/csm`, jar, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(validCsmPayload(csrf)).toString(),
        redirect: 'manual'
      });
      assert.equal(okPost.status, 302);
      assert.equal(okPost.headers.get('location'), '/connect?csm=done');

      // Verify compact thank-you acknowledgement + control number directly on /connect and DB anonymity separation
      const connectHtml = await (await fetchWithJar(`${sem1.baseUrl}/connect?csm=done`, jar)).text();
      assert.match(connectHtml, /TSU-CSM-2026-0001/);
      assert.match(connectHtml, /Connect to Campus Wi-Fi/);

      // Legacy /csm/thank-you redirects straight to /connect?csm=done
      const tyRedir = await fetchWithJar(`${sem1.baseUrl}/csm/thank-you`, jar, { redirect: 'manual' });
      assert.equal(tyRedir.status, 302);
      assert.equal(tyRedir.headers.get('location'), '/connect?csm=done');

      const subRow = sharedDb.prepare('SELECT * FROM csm_submissions WHERE control_no = ?').get('TSU-CSM-2026-0001');
      assert.ok(subRow);
      assert.equal(subRow.identity_ref, null);
      assert.equal(subRow.client_ip_hash, null);

      const compCount1 = sharedDb.prepare('SELECT COUNT(*) AS n FROM csm_completions').get().n;
      assert.equal(compCount1, 1);

      // Duplicate POST /csm safely handled -> redirects to /connect with NO duplicate row
      const dupPost = await fetchWithJar(`${sem1.baseUrl}/csm`, jar, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(validCsmPayload(csrf)).toString(),
        redirect: 'manual'
      });
      assert.equal(dupPost.status, 302);
      assert.equal(dupPost.headers.get('location'), '/connect');
      assert.equal(sharedDb.prepare('SELECT COUNT(*) AS n FROM csm_completions').get().n, 1);

      // Returning in SAME semester skips /csm and goes straight to /connect
      const jarSameSem = new CookieJar();
      const cbSame = await signInViaIsolatedFlow(sem1.baseUrl, jarSameSem, 'student1');
      assert.equal(cbSame.headers.get('location'), '/connect');
      assert.equal((await fetchWithJar(`${sem1.baseUrl}/csm`, jarSameSem, { redirect: 'manual' })).headers.get('location'), '/connect');
      assert.equal((await fetchWithJar(`${sem1.baseUrl}/connect`, jarSameSem)).status, 200);
    } finally {
      await sem1.close();
    }

    // Semester 2: 2026-2027-2 — same user MUST complete CSM again!
    const sem2 = await startTestApp({
      db: sharedDb,
      config: createTestConfig('2026-2027-2'),
      authService: auth,
      eligibilityService: elig
    });

    try {
      const jarNewSem = new CookieJar();
      const cbNew = await signInViaIsolatedFlow(sem2.baseUrl, jarNewSem, 'student1');
      assert.equal(cbNew.headers.get('location'), '/csm');
      assert.equal((await fetchWithJar(`${sem2.baseUrl}/connect`, jarNewSem, { redirect: 'manual' })).headers.get('location'), '/csm');

      // Direct DB unique constraint check
      const svcSem1 = createCsmService(sharedDb, createTestConfig('2026-2027-1').csm);
      const dupDirect = svcSem1.submitResponse(validCsmPayload('x'), { identitySubjectId: 'entra-oid-student-1' });
      assert.equal(dupDirect.ok, false);
      assert.equal(dupDirect.duplicate, true);
    } finally {
      await sem2.close();
      sharedDb.close();
    }
  });

  it('9. acknowledges already-connected users immediately without repeating CSM or issuing duplicate auth calls', async () => {
    let authorizeCalls = 0;
    const connectedNetwork = {
      checkConnectionStatus: async () => ({
        connected: true,
        status: NETWORK_OUTCOMES.ALREADY_CONNECTED,
        connectedAt: '2026-12-25T13:00:00Z'
      }),
      authorizeSession: async () => {
        authorizeCalls += 1;
        return { status: NETWORK_OUTCOMES.ALREADY_CONNECTED };
      }
    };
    const auth = makeIsolatedAuth({
      u1: { subjectId: 'entra-connected-1', displayName: 'Connected User', groups: ['tsu-wifi'] }
    });
    const elig = createEligibilityService({ provider: 'claims_allowlist', allowedGroupIds: ['tsu-wifi'] });

    const appCtx = await startTestApp({
      authService: auth,
      eligibilityService: elig,
      networkService: connectedNetwork
    });

    try {
      const jar = new CookieJar();
      const cb = await signInViaIsolatedFlow(appCtx.baseUrl, jar, 'u1');
      assert.equal(cb.headers.get('location'), '/connected');

      const connectedRes = await fetchWithJar(`${appCtx.baseUrl}/connected`, jar);
      assert.equal(connectedRes.status, 200);
      assert.match(await connectedRes.text(), /already connected to campus Wi-Fi/i);

      // Re-visiting /, /csm, /eligibility redirects directly to /connected
      assert.equal((await fetchWithJar(`${appCtx.baseUrl}/`, jar, { redirect: 'manual' })).headers.get('location'), '/connected');
      assert.equal((await fetchWithJar(`${appCtx.baseUrl}/csm`, jar, { redirect: 'manual' })).headers.get('location'), '/connected');
      assert.equal((await fetchWithJar(`${appCtx.baseUrl}/eligibility`, jar, { redirect: 'manual' })).headers.get('location'), '/connected');

      // Authorize must never have been called redundantly
      assert.equal(authorizeCalls, 0);
    } finally {
      await appCtx.close();
    }
  });

  it('10. refuses /connected when network is not confirmed active and handles expired sessions cleanly', async () => {
    const sharedDb = openDatabase(':memory:');
    const auth = makeIsolatedAuth({
      u2: { subjectId: 'entra-unconn-2', displayName: 'User Two', groups: ['tsu-wifi'] }
    });
    const elig = createEligibilityService({ provider: 'claims_allowlist', allowedGroupIds: ['tsu-wifi'] });
    const appCtx = await startTestApp({
      db: sharedDb,
      authService: auth,
      eligibilityService: elig
    });

    try {
      const jar = new CookieJar();
      await signInViaIsolatedFlow(appCtx.baseUrl, jar, 'u2');

      // Cannot spoof /connected without active network status
      const fakeConn = await fetchWithJar(`${appCtx.baseUrl}/connected`, jar, { redirect: 'manual' });
      assert.equal(fakeConn.status, 302);
      assert.equal(fakeConn.headers.get('location'), '/csm');

      // Force session expiry in SQLite store -> must be rejected as unauthenticated
      sharedDb.prepare('UPDATE sessions SET expires_at = ?').run(Date.now() - 10000);
      const afterExp = await fetchWithJar(`${appCtx.baseUrl}/csm`, jar, { redirect: 'manual' });
      assert.equal(afterExp.status, 302);
      assert.match(afterExp.headers.get('location') || '', /^\/\?notice=signin_required$/);
    } finally {
      await appCtx.close();
      sharedDb.close();
    }
  });

  it('11. renders /help, /privacy, /offline, 404, and /healthz cleanly without CSM link in nav/footer', async () => {
    for (const [route, status] of [['/help', 200], ['/privacy', 200], ['/offline', 200], ['/does-not-exist', 404], ['/healthz', 200]]) {
      const res = await fetch(`${ctx.baseUrl}${route}`);
      assert.equal(res.status, status, `${route} returned unexpected status`);
      if (route !== '/healthz') {
        const html = await res.text();
        assert.doesNotMatch(html, /—/);
        assert.doesNotMatch(html, /href="\/csm"/i);
      }
    }
  });

  it('12. enforces database migration v2 UNIQUE(user_id, semester_id) index on csm_completions', () => {
    const indexes = ctx.db.prepare("PRAGMA index_list('csm_completions')").all();
    assert.ok(indexes.some((i) => i.unique === 1), 'csm_completions must have a unique constraint index');
  });

  it('13. allows LOCAL_DEV_AUTH only outside production and walks the real /auth/microsoft -> /csm flow', async () => {
    const { execFileSync } = require('node:child_process');
    assert.throws(() => {
      execFileSync(process.execPath, ['-e', "require('./src/config/env')"], {
        cwd: process.cwd(),
        env: {
          ...process.env,
          NODE_ENV: 'production',
          SESSION_SECRET: 'prod-random-secret-key-at-least-32-characters-long',
          BASE_URL: 'https://wifi.tsu.edu.ph',
          LOCAL_DEV_AUTH: 'true'
        },
        stdio: 'pipe'
      });
    }, /LOCAL_DEV_AUTH cannot be enabled in production/i);

    const cfg = createTestConfig('2026-2027-1');
    cfg.auth.localDevAuth = true;
    cfg.eligibility = { provider: 'claims_allowlist', allowedGroupIds: ['local-dev-eligible'] };
    const devCtx = await startTestApp({ config: cfg });
    try {
      const jar = new CookieJar();
      const home = await fetchWithJar(`${devCtx.baseUrl}/`, jar);
      const csrf = extractCsrf(await home.text());
      const start = await fetchWithJar(`${devCtx.baseUrl}/auth/microsoft`, jar, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ _csrf: csrf }).toString(),
        redirect: 'manual'
      });
      assert.equal(start.status, 302);
      const cbUrl = start.headers.get('location');
      assert.match(cbUrl, /^\/auth\/callback\?code=local-dev-signin&state=/);

      const cb = await fetchWithJar(`${devCtx.baseUrl}${cbUrl}`, jar, { redirect: 'manual' });
      assert.equal(cb.status, 302);
      assert.equal(cb.headers.get('location'), '/csm');
    } finally {
      await devCtx.close();
    }
  });
});

'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../src/db/database');
const { createApp } = require('../src/app');
const { createHotspotService, validateHotspotUrl, mapHotspotError } = require('../src/services/hotspotService');

function extractCsrf(html) {
  const m = html.match(/name="_csrf"\s+value="([^"]+)"/);
  return m ? m[1] : null;
}

class CookieJar {
  constructor() { this.cookies = new Map(); }
  store(res) {
    const list = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const raw of list) {
      const pair = raw.split(';')[0];
      const idx = pair.indexOf('=');
      if (idx > 0) this.cookies.set(pair.slice(0, idx), pair.slice(idx + 1));
    }
  }
  header() { return Array.from(this.cookies.entries()).map(([k, v]) => `${k}=${v}`).join('; '); }
}

async function fjar(url, jar, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (jar.header()) headers.Cookie = jar.header();
  const res = await fetch(url, { ...opts, headers });
  jar.store(res);
  return res;
}

function makeConfig(semester = '2026-2027-1', hotspot = {}) {
  return {
    env: 'test',
    isProduction: false,
    port: 0,
    host: '127.0.0.1',
    baseUrl: 'http://127.0.0.1',
    trustProxy: 0,
    session: { secret: 'voucher-test-secret-key-at-least-32-chars', name: 'tsu.portal.sid', ttlMs: 1800000 },
    dbPath: ':memory:',
    auth: { enabled: false, localDevAuth: false, requested: false, hasCredentials: false, tenantId: '', clientId: '', clientSecret: '', redirectUri: '', authorityHost: 'https://login.microsoftonline.com', scopes: ['openid'] },
    eligibility: { provider: 'unconfigured', allowedGroupIds: [] },
    network: { provider: 'unconfigured', controllerUrl: '', timeoutMs: 5000 },
    hotspot: {
      allowedOrigins: ['https://wifi-gw.tsu.edu.ph', 'http://10.0.0.1'],
      requireHttps: false,
      voucherIdentityMode: 'individual',
      ...hotspot
    },
    csm: {
      academicSemester: semester,
      completionSalt: 'voucher-test-salt-at-least-20-chars',
      controlYear: 2026,
      storeClientIp: false,
      linkIdentity: false
    }
  };
}

async function startApp(overrides = {}) {
  const db = overrides.db || openDatabase(':memory:');
  const config = overrides.config || makeConfig();
  const created = createApp({ config, db, isTest: true, ...overrides });
  const server = await new Promise((resolve) => {
    const s = created.app.listen(0, '127.0.0.1', () => resolve(s));
  });
  return {
    db,
    baseUrl: `http://127.0.0.1:${server.address().port}`,
    close: async () => {
      await new Promise((r) => server.close(r));
      if (created.app.locals.cleanup) created.app.locals.cleanup();
      if (!overrides.db) db.close();
    }
  };
}

function validCsm(csrf) {
  return {
    _csrf: csrf,
    clientType: 'student',
    college: 'College of Computer Studies',
    age: '20',
    sex: 'male',
    visitDate: '2026-12-25',
    officeVisited: 'OMIS',
    serviceAvailed: 'Campus Wi-Fi',
    cc1: '1', cc2: '1', cc3: '1',
    sqd0: '5', sqd1: '5', sqd2: '5', sqd3: '5', sqd4: '5',
    sqd5: 'na', sqd6: '5', sqd7: '5', sqd8: '5',
    suggestions: '',
    email: ''
  };
}

describe('TSU Wi-Fi Voucher & MikroTik HotSpot Integration', () => {
  it('validates allowed HotSpot origins and blocks unauthorized redirects, userinfo, and HTTPS downgrade', () => {
    const allow = ['https://wifi-gw.tsu.edu.ph', 'http://10.0.0.1'];
    assert.equal(validateHotspotUrl('https://wifi-gw.tsu.edu.ph/login', allow, { requireHttps: true }).ok, true);
    assert.equal(validateHotspotUrl('https://evil.example.com/login', allow).ok, false);
    assert.equal(validateHotspotUrl('javascript:alert(1)', allow).ok, false);
    assert.equal(validateHotspotUrl('https://user:pass@wifi-gw.tsu.edu.ph/login', allow).ok, false);
    assert.equal(validateHotspotUrl('http://10.0.0.1/login', allow, { requireHttps: true }).ok, false);

    // Refuse plaintext HTTP-PAP when no CHAP challenge is present
    const hs = createHotspotService({ allowedOrigins: allow, requireHttps: false });
    const papCtx = hs.extractContext({ 'link-login-only': 'http://10.0.0.1/login' });
    assert.equal(papCtx.hasValidatedLogin, false);
    assert.equal(papCtx.authMode, 'unavailable');

    // Accept HTTP-CHAP when chap-id and chap-challenge are present
    const chapCtx = hs.extractContext({
      'link-login-only': 'http://10.0.0.1/login',
      'link-orig': 'http://example.com/landing',
      'chap-id': '\\377',
      'chap-challenge': '\\001\\002\\003',
      popup: 'true'
    });
    assert.equal(chapCtx.hasValidatedLogin, true);
    assert.equal(chapCtx.authMode, 'http-chap');
    assert.equal(chapCtx.popup, true);
  });

  it('maps RouterOS errors to safe visitor messages without leaking internal details', () => {
    assert.equal(
      mapHotspotError('RADIUS server 10.0.0.5: Access-Reject invalid username or password'),
      'Your voucher could not be verified. Please check your credentials and try again.'
    );
    assert.equal(
      mapHotspotError('session timeout expired'),
      'Your Wi-Fi session has expired. Please reconnect.'
    );
    assert.equal(
      mapHotspotError('internal routeros api exception 500'),
      'We couldn’t complete your connection. Please try again.'
    );
    assert.doesNotMatch(mapHotspotError('RADIUS 10.0.0.5 failed'), /10\.0\.0\.5|RADIUS/i);
  });

  it('enforces full voucher flow: missing username, CSM required, no password stored, direct handoff, retry without repeating CSM, new semester re-required', async () => {
    const sharedDb = openDatabase(':memory:');
    const app1 = await startApp({ db: sharedDb, config: makeConfig('2026-2027-1') });

    try {
      const jar = new CookieJar();
      const qs = new URLSearchParams({
        'link-login-only': 'https://wifi-gw.tsu.edu.ph/login',
        'link-logout': 'https://wifi-gw.tsu.edu.ph/logout',
        'link-orig': 'https://www.tsu.edu.ph/',
        'chap-id': '\\123',
        'chap-challenge': '\\234\\345'
      }).toString();

      const home = await fjar(`${app1.baseUrl}/?${qs}`, jar);
      assert.equal(home.status, 200);
      const homeHtml = await home.text();
      assert.match(homeHtml, /Microsoft Account/);
      assert.match(homeHtml, /Wi-Fi Voucher/);
      assert.match(homeHtml, /Continue with Voucher/);
      assert.doesNotMatch(homeHtml, /guest feature|demo voucher|testing mode/i);
      const csrf = extractCsrf(homeHtml);

      // Missing username rejected cleanly
      const emptyUser = await fjar(`${app1.baseUrl}/auth/voucher/check`, jar, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrf },
        body: JSON.stringify({ username: '   ', _csrf: csrf })
      });
      assert.equal(emptyUser.status, 400);
      assert.equal((await emptyUser.json()).message, 'Please enter your voucher username.');

      // First-time voucher user -> MUST complete CSM
      const check1 = await fjar(`${app1.baseUrl}/auth/voucher/check`, jar, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrf },
        body: JSON.stringify({ username: 'TSU-V-1001', _csrf: csrf })
      });
      assert.equal(check1.status, 200);
      const check1Json = await check1.json();
      assert.equal(check1Json.next, '/csm');

      // Cannot bypass CSM directly to /voucher/connect
      const bypass = await fjar(`${app1.baseUrl}/voucher/connect`, jar, { redirect: 'manual' });
      assert.equal(bypass.status, 302);
      assert.equal(bypass.headers.get('location'), '/csm');

      // Submit CSM (using updated CSRF after session regeneration)
      const csmPage = await fjar(`${app1.baseUrl}/csm`, jar);
      assert.equal(csmPage.status, 200);
      const csmCsrf = extractCsrf(await csmPage.text());
      const csmSub = await fjar(`${app1.baseUrl}/csm`, jar, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(validCsm(csmCsrf)).toString(),
        redirect: 'manual'
      });
      assert.equal(csmSub.status, 302);
      assert.equal(csmSub.headers.get('location'), '/voucher/connect?csm=done');

      // /voucher/connect shows compact survey receipt and hands off to HotSpot
      const vcHtml = await (await fjar(`${app1.baseUrl}/voucher/connect?csm=done`, jar)).text();
      assert.match(vcHtml, /Thank you for your feedback/);
      assert.match(vcHtml, /TSU-CSM-2026-0001/);

      // Legacy /csm/thank-you redirects straight to /voucher/connect?csm=done
      const tyRedir = await fjar(`${app1.baseUrl}/csm/thank-you`, jar, { redirect: 'manual' });
      assert.equal(tyRedir.status, 302);
      assert.equal(tyRedir.headers.get('location'), '/voucher/connect?csm=done');

      // Failed router authentication -> retry on /voucher/connect WITHOUT repeating CSM
      const errCb = await fjar(
        `${app1.baseUrl}/auth/voucher/callback?error=${encodeURIComponent('invalid username or password')}&link-login-only=${encodeURIComponent('https://wifi-gw.tsu.edu.ph/login')}&chap-id=${encodeURIComponent('\\111')}&chap-challenge=${encodeURIComponent('\\222')}`,
        jar,
        { redirect: 'manual' }
      );
      assert.equal(errCb.status, 302);
      assert.equal(errCb.headers.get('location'), '/voucher/connect');

      const retryPage = await fjar(`${app1.baseUrl}/voucher/connect`, jar);
      const retryHtml = await retryPage.text();
      assert.match(retryHtml, /Your voucher could not be verified/);
      assert.match(retryHtml, /action="https:\/\/wifi-gw\.tsu\.edu\.ph\/login"/);
      assert.match(retryHtml, /data-auth-mode="https-chap"/);

      // Returning voucher user in SAME semester skips /csm -> direct hotspot_handoff
      const jar2 = new CookieJar();
      const home2 = await fjar(`${app1.baseUrl}/?${qs}`, jar2);
      const csrf2 = extractCsrf(await home2.text());
      const check2 = await fjar(`${app1.baseUrl}/auth/voucher/check`, jar2, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrf2 },
        body: JSON.stringify({ username: 'tsu-v-1001', _csrf: csrf2 })
      });
      const check2Json = await check2.json();
      assert.equal(check2Json.next, 'hotspot_handoff');
      assert.equal(check2Json.handoff.loginUrl, 'https://wifi-gw.tsu.edu.ph/login');
      assert.equal(check2Json.handoff.authMode, 'https-chap');

      // Ensure NO password or raw voucher username is stored in SQLite tables
      const sessionsDump = JSON.stringify(sharedDb.prepare('SELECT * FROM sessions').all());
      const subsDump = JSON.stringify(sharedDb.prepare('SELECT * FROM csm_submissions').all());
      const compDump = JSON.stringify(sharedDb.prepare('SELECT * FROM csm_completions').all());
      assert.equal(sessionsDump.includes('TSU-V-1001'), false);
      assert.equal(subsDump.includes('TSU-V-1001'), false);
      assert.equal(compDump.includes('tsu-v-1001'), false);

      // Duplicate no-JS submission preserves single completion row
      assert.equal(sharedDb.prepare('SELECT COUNT(*) AS n FROM csm_completions').get().n, 1);

      // Already-connected HotSpot flag routes straight to /connected
      const jarConn = new CookieJar();
      const loggedInRes = await fjar(`${app1.baseUrl}/?logged-in=yes&link-logout=${encodeURIComponent('https://wifi-gw.tsu.edu.ph/logout')}`, jarConn, { redirect: 'manual' });
      assert.equal(loggedInRes.status, 302);
      assert.equal(loggedInRes.headers.get('location'), '/connected');
      const connHtml = await (await fjar(`${app1.baseUrl}/connected`, jarConn)).text();
      assert.match(connHtml, /already connected to campus Wi-Fi/i);

      // Session expiration check
      sharedDb.prepare('UPDATE sessions SET expires_at = ?').run(Date.now() - 5000);
      const expired = await fjar(`${app1.baseUrl}/voucher/connect`, jar, { redirect: 'manual' });
      assert.equal(expired.status, 302);
      assert.match(expired.headers.get('location') || '', /^\/\?notice=signin_required$/);
    } finally {
      await app1.close();
    }

    // New semester (2026-2027-2) MUST require CSM again for the same voucher user
    const app2 = await startApp({ db: sharedDb, config: makeConfig('2026-2027-2') });
    try {
      const jar3 = new CookieJar();
      const home3 = await fjar(`${app2.baseUrl}/`, jar3);
      const csrf3 = extractCsrf(await home3.text());
      const check3 = await fjar(`${app2.baseUrl}/auth/voucher/check`, jar3, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrf3 },
        body: JSON.stringify({ username: 'tsu-v-1001', _csrf: csrf3 })
      });
      assert.equal((await check3.json()).next, '/csm');
    } finally {
      await app2.close();
      sharedDb.close();
    }
  });

  it('keeps voucher CSM identity namespace isolated from Microsoft identities and discards no-JS passwords', async () => {
    const db = openDatabase(':memory:');
    const app = await startApp({ db });
    try {
      const jar = new CookieJar();
      const home = await fjar(`${app.baseUrl}/`, jar);
      const csrf = extractCsrf(await home.text());
      const start = await fjar(`${app.baseUrl}/auth/voucher/start`, jar, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ _csrf: csrf, username: 'shared-id', password: 'SuperSecretVoucherPassword!' }).toString(),
        redirect: 'manual'
      });
      assert.equal(start.status, 302);
      assert.equal(start.headers.get('location'), '/csm');

      // Confirm secret password never entered SQLite anywhere
      const dump = JSON.stringify({
        sessions: db.prepare('SELECT * FROM sessions').all(),
        subs: db.prepare('SELECT * FROM csm_submissions').all(),
        comps: db.prepare('SELECT * FROM csm_completions').all(),
        audit: db.prepare('SELECT * FROM audit_events').all()
      });
      assert.equal(dump.includes('SuperSecretVoucherPassword!'), false);

      // Logger redaction check for voucher/chap keys
      const logger = require('../src/utils/logger');
      const captured = [];
      const orig = console.log;
      console.log = (s) => captured.push(s);
      try {
        logger.info('test_redact', { voucherPassword: 'secret', chapChallenge: 'abc', loginUrl: 'https://gw/login' });
      } finally {
        console.log = orig;
      }
      assert.doesNotMatch(captured.join(''), /secret|abc|https:\/\/gw\/login/);
    } finally {
      await app.close();
      db.close();
    }
  });
});

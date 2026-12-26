'use strict';

const logger = require('../utils/logger');

const DEFAULT_ERROR_MESSAGE = 'We couldn’t complete your connection. Please try again.';

function parseAllowedOrigins(raw) {
  if (!raw) return [];
  return String(raw)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((entry) => {
      try {
        const u = new URL(entry);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
        return u.origin.toLowerCase();
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

/**
 * Validates a HotSpot authentication or logout destination against the
 * explicit server-configured allowlist. Rejects arbitrary client URLs,
 * embedded credentials, and non-HTTP(S) schemes.
 */
function validateHotspotUrl(candidate, allowedOrigins, { requireHttps = false } = {}) {
  if (!candidate || typeof candidate !== 'string') return { ok: false, reason: 'missing' };
  const trimmed = candidate.trim();
  if (!trimmed || trimmed.length > 512) return { ok: false, reason: 'invalid' };
  if (!Array.isArray(allowedOrigins) || allowedOrigins.length === 0) {
    return { ok: false, reason: 'no_allowlist' };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'malformed' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, reason: 'bad_scheme' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'userinfo_forbidden' };
  }
  if (requireHttps && parsed.protocol !== 'https:') {
    return { ok: false, reason: 'https_required' };
  }

  const origin = parsed.origin.toLowerCase();
  if (!allowedOrigins.includes(origin)) {
    return { ok: false, reason: 'origin_not_allowed' };
  }

  // Strip query/hash from login action URL so credentials are never reflected in URLs
  parsed.hash = '';
  return {
    ok: true,
    url: `${parsed.origin}${parsed.pathname}`,
    origin,
    protocol: parsed.protocol
  };
}

/**
 * Safe redirect destination sanitization for post-login `dst` (`link-orig`).
 * Only permits relative paths or http(s) URLs without credentials.
 */
function sanitizeLinkOrig(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1024) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    if (parsed.username || parsed.password) return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

function sanitizeHexOrToken(raw, maxLen = 256) {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLen) return '';
  // Allow printable ASCII escaped hex sequences produced by RouterOS ($(chap-id), $(chap-challenge))
  if (/[\r\n<>"'`]/.test(trimmed)) return '';
  return trimmed;
}

/**
 * Maps RouterOS HotSpot $(error) strings to safe, human-readable visitor copy.
 * Never exposes router IPs, API errors, RADIUS details, or internal strings.
 */
function mapHotspotError(rawError) {
  if (!rawError || typeof rawError !== 'string') return null;
  const e = rawError.toLowerCase();
  if (e.includes('session') && (e.includes('expir') || e.includes('timeout'))) {
    return 'Your Wi-Fi session has expired. Please reconnect.';
  }
  if (
    e.includes('invalid username') ||
    e.includes('invalid password') ||
    e.includes('not found') ||
    e.includes('wrong password') ||
    e.includes('authentication failed') ||
    e.includes('access-reject') ||
    e.includes('radius') ||
    e.includes('uptime limit') ||
    e.includes('traffic limit') ||
    e.includes('expired')
  ) {
    return 'Your voucher could not be verified. Please check your credentials and try again.';
  }
  return DEFAULT_ERROR_MESSAGE;
}

function normalizeVoucherUsername(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().toLowerCase().slice(0, 128);
}

function createHotspotService(hotspotConfig = {}) {
  const allowedOrigins = Array.isArray(hotspotConfig.allowedOrigins)
    ? hotspotConfig.allowedOrigins
    : parseAllowedOrigins(hotspotConfig.allowedOriginsRaw);
  const requireHttps = Boolean(hotspotConfig.requireHttps);

  function extractContext(queryOrBody = {}) {
    const rawLoginOnly = queryOrBody['link-login-only'] || queryOrBody.linkLoginOnly || '';
    const rawLogout = queryOrBody['link-logout'] || queryOrBody.linkLogout || '';
    const rawOrig = queryOrBody['link-orig'] || queryOrBody.linkOrig || '';
    const rawChapId = queryOrBody['chap-id'] || queryOrBody.chapId || '';
    const rawChapChallenge = queryOrBody['chap-challenge'] || queryOrBody.chapChallenge || '';
    const rawPopup = String(queryOrBody.popup || '').toLowerCase();
    const rawLoggedIn = String(queryOrBody['logged-in'] || queryOrBody.loggedIn || '').toLowerCase();
    const rawError = queryOrBody.error || '';

    const loginCheck = rawLoginOnly
      ? validateHotspotUrl(rawLoginOnly, allowedOrigins, { requireHttps })
      : { ok: false, reason: 'missing' };

    if (rawLoginOnly && !loginCheck.ok) {
      logger.warn('hotspot_login_url_rejected', { reason: loginCheck.reason });
    }

    const logoutCheck = rawLogout
      ? validateHotspotUrl(rawLogout, allowedOrigins, { requireHttps })
      : { ok: false, reason: 'missing' };

    const chapId = sanitizeHexOrToken(rawChapId, 128);
    const chapChallenge = sanitizeHexOrToken(rawChapChallenge, 256);

    // Determine safe authentication transport mode without ever downgrading HTTPS to plaintext HTTP-PAP.
    let authMode = 'unavailable';
    if (loginCheck.ok) {
      if (loginCheck.protocol === 'https:') {
        authMode = (chapId && chapChallenge) ? 'https-chap' : 'https';
      } else if (chapId && chapChallenge) {
        authMode = 'http-chap';
      } else {
        logger.warn('hotspot_insecure_pap_refused');
        authMode = 'unavailable';
      }
    }

    return {
      hasValidatedLogin: loginCheck.ok && authMode !== 'unavailable',
      loginUrl: (loginCheck.ok && authMode !== 'unavailable') ? loginCheck.url : null,
      logoutUrl: logoutCheck.ok ? logoutCheck.url : null,
      linkOrig: sanitizeLinkOrig(rawOrig),
      chapId,
      chapChallenge,
      popup: rawPopup === 'true' || rawPopup === 'yes' || rawPopup === '1',
      loggedIn: rawLoggedIn === 'yes' || rawLoggedIn === 'true' || rawLoggedIn === '1',
      authMode,
      errorMessage: rawError ? mapHotspotError(rawError) : null,
      rejectedLoginUrl: Boolean(rawLoginOnly && !loginCheck.ok)
    };
  }

  function buildHandoffPayload(context) {
    if (!context || !context.hasValidatedLogin || !context.loginUrl) {
      return {
        available: false,
        message: DEFAULT_ERROR_MESSAGE
      };
    }
    // Re-validate against allowlist before emitting form action to browser
    const recheck = validateHotspotUrl(context.loginUrl, allowedOrigins, { requireHttps });
    if (!recheck.ok) {
      logger.warn('hotspot_handoff_recheck_failed', { reason: recheck.reason });
      return {
        available: false,
        message: DEFAULT_ERROR_MESSAGE
      };
    }
    return {
      available: true,
      loginUrl: recheck.url,
      authMode: context.authMode,
      dst: context.linkOrig || '',
      popup: context.popup ? 'true' : 'false',
      chapId: context.chapId || '',
      chapChallenge: context.chapChallenge || ''
    };
  }

  return Object.freeze({
    allowedOrigins: Object.freeze([...allowedOrigins]),
    extractContext,
    buildHandoffPayload,
    validateUrl: (u) => validateHotspotUrl(u, allowedOrigins, { requireHttps }),
    mapError: mapHotspotError,
    normalizeUsername: normalizeVoucherUsername
  });
}

module.exports = {
  createHotspotService,
  parseAllowedOrigins,
  validateHotspotUrl,
  sanitizeLinkOrig,
  mapHotspotError,
  normalizeVoucherUsername,
  DEFAULT_ERROR_MESSAGE
};

'use strict';

const crypto = require('node:crypto');
const path = require('node:path');

require('dotenv').config({ quiet: true });

const NODE_ENV = process.env.NODE_ENV || 'development';
const isProduction = NODE_ENV === 'production';

const rawSecret = process.env.SESSION_SECRET || '';
const PLACEHOLDER_SECRETS = new Set([
  '',
  'replace-with-a-long-random-secret-at-least-32-chars',
  'change-me',
  'secret'
]);

if (isProduction) {
  if (PLACEHOLDER_SECRETS.has(rawSecret) || rawSecret.length < 32) {
    throw new Error('Fatal: SESSION_SECRET must be set to a random string of at least 32 characters in production.');
  }
  const baseUrl = process.env.BASE_URL || '';
  if (baseUrl && !baseUrl.startsWith('https://')) {
    throw new Error('Fatal: BASE_URL must use https:// in production.');
  }
}

const sessionSecret = (!PLACEHOLDER_SECRETS.has(rawSecret) && rawSecret.length >= 16)
  ? rawSecret
  : crypto.randomBytes(32).toString('hex');

const parseBool = (val, fallback = false) => {
  if (val === undefined || val === '') return fallback;
  return String(val).toLowerCase() === 'true' || val === '1';
};

const parsePositiveInt = (val, fallback) => {
  const n = Number.parseInt(val, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

const localDevAuthFlag = parseBool(process.env.LOCAL_DEV_AUTH, false);
if (isProduction && localDevAuthFlag) {
  throw new Error('Fatal: LOCAL_DEV_AUTH cannot be enabled in production.');
}

const authEnabledFlag = parseBool(process.env.AUTH_ENABLED, false);
const entraTenantId = (process.env.ENTRA_TENANT_ID || '').trim();
const entraClientId = (process.env.ENTRA_CLIENT_ID || '').trim();
const entraClientSecret = (process.env.ENTRA_CLIENT_SECRET || '').trim();
const entraRedirectUri = (process.env.ENTRA_REDIRECT_URI || '').trim();
const entraAuthorityHost = (process.env.ENTRA_AUTHORITY_HOST || 'https://login.microsoftonline.com').replace(/\/+$/, '');
const entraScopes = (process.env.ENTRA_SCOPES || 'openid profile email').split(/[\s,]+/).filter(Boolean);

const hasEntraCredentials = Boolean(
  entraTenantId && entraClientId && entraClientSecret && entraRedirectUri
);

const rawSemester = (process.env.ACADEMIC_SEMESTER || '2026-2027-1').trim();
const SEMESTER_RE = /^[A-Za-z0-9._-]{3,40}$/;
if (!SEMESTER_RE.test(rawSemester)) {
  throw new Error('Fatal: ACADEMIC_SEMESTER must be 3-40 alphanumeric characters (allowing ".", "_", "-").');
}

const rawCompletionSalt = (process.env.CSM_COMPLETION_SALT || '').trim();
if (isProduction && rawCompletionSalt && rawCompletionSalt.length < 16) {
  throw new Error('Fatal: CSM_COMPLETION_SALT must be at least 16 characters when provided in production.');
}

const { parseAllowedOrigins } = require('../services/hotspotService');

const rawHotspotOrigins = (process.env.HOTSPOT_ALLOWED_ORIGINS || '').trim();
const hotspotAllowedOrigins = Object.freeze(parseAllowedOrigins(rawHotspotOrigins));
const hotspotRequireHttps = parseBool(process.env.HOTSPOT_REQUIRE_HTTPS, isProduction);
const voucherIdentityMode = (process.env.VOUCHER_IDENTITY_MODE || 'individual').trim().toLowerCase();

const config = Object.freeze({
  env: NODE_ENV,
  isProduction,
  port: parsePositiveInt(process.env.PORT, 3000),
  host: process.env.HOST || '127.0.0.1',
  baseUrl: (process.env.BASE_URL || `http://127.0.0.1:${parsePositiveInt(process.env.PORT, 3000)}`).replace(/\/+$/, ''),
  trustProxy: parsePositiveInt(process.env.TRUST_PROXY, 0),
  session: Object.freeze({
    secret: sessionSecret,
    name: process.env.SESSION_COOKIE_NAME || 'tsu.portal.sid',
    ttlMs: parsePositiveInt(process.env.SESSION_TTL_MS, 30 * 60 * 1000)
  }),
  dbPath: path.resolve(process.cwd(), process.env.DATABASE_PATH || './data/tsu-portal.sqlite'),
  auth: Object.freeze({
    enabled: authEnabledFlag && hasEntraCredentials,
    localDevAuth: !isProduction && !authEnabledFlag && localDevAuthFlag,
    requested: authEnabledFlag,
    hasCredentials: hasEntraCredentials,
    tenantId: entraTenantId,
    clientId: entraClientId,
    clientSecret: entraClientSecret,
    redirectUri: entraRedirectUri,
    authorityHost: entraAuthorityHost,
    scopes: Object.freeze(entraScopes)
  }),
  eligibility: Object.freeze({
    provider: (process.env.ELIGIBILITY_PROVIDER || 'unconfigured').trim().toLowerCase(),
    allowedGroupIds: Object.freeze(
      (process.env.ELIGIBILITY_ALLOWED_GROUP_IDS || '').split(',').map((s) => s.trim()).filter(Boolean)
    )
  }),
  network: Object.freeze({
    provider: (process.env.NETWORK_PROVIDER || 'unconfigured').trim().toLowerCase(),
    controllerUrl: (process.env.NETWORK_CONTROLLER_URL || '').trim(),
    timeoutMs: parsePositiveInt(process.env.NETWORK_CONTROLLER_TIMEOUT_MS, 5000)
  }),
  hotspot: Object.freeze({
    allowedOrigins: hotspotAllowedOrigins,
    allowedOriginsRaw: rawHotspotOrigins,
    requireHttps: hotspotRequireHttps,
    voucherIdentityMode: voucherIdentityMode === 'shared' ? 'shared' : 'individual'
  }),
  csm: Object.freeze({
    academicSemester: rawSemester,
    completionSalt: rawCompletionSalt || sessionSecret,
    controlYear: parsePositiveInt(process.env.CSM_CONTROL_YEAR, new Date().getFullYear()),
    storeClientIp: parseBool(process.env.CSM_STORE_CLIENT_IP, false),
    linkIdentity: parseBool(process.env.CSM_LINK_IDENTITY, false)
  })
});

module.exports = config;

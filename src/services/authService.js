'use strict';

const crypto = require('node:crypto');
const { ConfidentialClientApplication, CryptoProvider } = require('@azure/msal-node');
const logger = require('../utils/logger');

/**
 * Server-side Microsoft 365 (Entra ID) authentication service using @azure/msal-node.
 * Never collects passwords locally and never fabricates successful authentication.
 */
function createAuthService(authConfig) {
  const cryptoProvider = new CryptoProvider();
  let cca = null;

  function getClient() {
    if (!authConfig.enabled) return null;
    if (!cca) {
      cca = new ConfidentialClientApplication({
        auth: {
          clientId: authConfig.clientId,
          authority: `${authConfig.authorityHost}/${authConfig.tenantId}`,
          clientSecret: authConfig.clientSecret
        },
        system: {
          loggerOptions: {
            piiLoggingEnabled: false,
            loggerCallback: () => {}
          }
        }
      });
    }
    return cca;
  }

  function isAvailable() {
    return Boolean(authConfig.enabled || authConfig.localDevAuth);
  }

  async function beginSignIn() {
    if (!isAvailable()) {
      logger.warn('auth_unavailable', {
        requested: authConfig.requested,
        hasCredentials: authConfig.hasCredentials
      });
      return { ok: false, reason: 'unavailable' };
    }

    // Strictly local development callback flow (blocked at startup when NODE_ENV=production).
    // Never collects passwords and never imitates Microsoft's credential screen.
    if (authConfig.localDevAuth && !authConfig.enabled) {
      const state = crypto.randomBytes(24).toString('base64url');
      const nonce = crypto.randomBytes(24).toString('base64url');
      const pkceVerifier = crypto.randomBytes(24).toString('base64url');
      logger.info('local_dev_auth_begin');
      return {
        ok: true,
        authCodeUrl: `/auth/callback?code=local-dev-signin&state=${encodeURIComponent(state)}`,
        pkceVerifier,
        state,
        nonce
      };
    }

    try {
      const { verifier, challenge } = await cryptoProvider.generatePkceCodes();
      const state = crypto.randomBytes(24).toString('base64url');
      const nonce = crypto.randomBytes(24).toString('base64url');

      const authCodeUrl = await getClient().getAuthCodeUrl({
        scopes: [...authConfig.scopes],
        redirectUri: authConfig.redirectUri,
        codeChallenge: challenge,
        codeChallengeMethod: 'S256',
        state,
        nonce,
        prompt: 'select_account'
      });

      return {
        ok: true,
        authCodeUrl,
        pkceVerifier: verifier,
        state,
        nonce
      };
    } catch (err) {
      logger.error('auth_begin_failed', { error: err });
      return { ok: false, reason: 'error' };
    }
  }

  async function completeSignIn({ code, state, expectedState, pkceVerifier, expectedNonce }) {
    if (!isAvailable()) {
      logger.warn('auth_callback_unavailable');
      return { ok: false, reason: 'unavailable' };
    }

    if (!code || !state || !expectedState || !pkceVerifier) {
      return { ok: false, reason: 'invalid_state' };
    }

    const a = Buffer.from(String(state));
    const b = Buffer.from(String(expectedState));
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      logger.warn('auth_state_mismatch');
      return { ok: false, reason: 'invalid_state' };
    }

    if (authConfig.localDevAuth && !authConfig.enabled && String(code) === 'local-dev-signin') {
      logger.info('local_dev_auth_completed');
      return {
        ok: true,
        identity: {
          subjectId: process.env.LOCAL_DEV_USER_ID || 'local-dev-tsu-user',
          tenantId: 'local-dev',
          displayName: process.env.LOCAL_DEV_USER_NAME || 'TSU Local User',
          groups: ['local-dev-eligible'],
          authenticatedAt: new Date().toISOString()
        }
      };
    }

    try {
      const tokenResponse = await getClient().acquireTokenByCode({
        code: String(code),
        scopes: [...authConfig.scopes],
        redirectUri: authConfig.redirectUri,
        codeVerifier: pkceVerifier
      });

      const claims = tokenResponse && tokenResponse.idTokenClaims ? tokenResponse.idTokenClaims : {};
      if (expectedNonce && claims.nonce !== expectedNonce) {
        logger.warn('auth_nonce_mismatch');
        return { ok: false, reason: 'invalid_nonce' };
      }

      if (!claims.oid && !claims.sub) {
        logger.warn('auth_missing_subject_claim');
        return { ok: false, reason: 'invalid_token' };
      }

      // Return minimal identity claims only; never persist access/refresh/id tokens in session.
      return {
        ok: true,
        identity: {
          subjectId: claims.oid || claims.sub,
          tenantId: claims.tid || null,
          displayName: claims.name || null,
          groups: Array.isArray(claims.groups) ? claims.groups : [],
          authenticatedAt: new Date().toISOString()
        }
      };
    } catch (err) {
      logger.error('auth_callback_failed', { error: err });
      return { ok: false, reason: 'exchange_failed' };
    }
  }

  return Object.freeze({
    isAvailable,
    beginSignIn,
    completeSignIn
  });
}

module.exports = { createAuthService };

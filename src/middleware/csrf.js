'use strict';

const crypto = require('node:crypto');
const logger = require('../utils/logger');

function ensureCsrfToken(req, res, next) {
  if (!req.session) {
    return next(new Error('Session middleware must run before CSRF middleware.'));
  }
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString('base64url');
  }
  res.locals.csrfToken = req.session.csrfToken;
  return next();
}

function verifyCsrfToken(req, res, next) {
  const expected = req.session && req.session.csrfToken ? String(req.session.csrfToken) : '';
  const provided = req.body && typeof req.body._csrf === 'string'
    ? req.body._csrf
    : String(req.get('x-csrf-token') || '');

  const expectedBuf = Buffer.from(expected);
  const providedBuf = Buffer.from(provided);

  const valid = expected.length > 0 &&
    expectedBuf.length === providedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, providedBuf);

  if (!valid) {
    logger.warn('csrf_validation_failed', { path: req.path, method: req.method });
    return res.status(403).render('pages/status', {
      title: 'Request Expired',
      heading: 'Please refresh and try again',
      message: 'Your session security check could not be confirmed. Return to the previous page and submit your request again.',
      tone: 'error',
      actionHref: '/',
      actionLabel: 'Return to sign-in',
      activeNav: '',
      steps: null
    });
  }

  return next();
}

module.exports = {
  ensureCsrfToken,
  verifyCsrfToken
};

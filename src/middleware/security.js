'use strict';

const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');

const { parseAllowedOrigins } = require('../services/hotspotService');

function buildSecurityHeaders(config) {
  const formActions = ["'self'"];
  if (config.auth && config.auth.authorityHost) {
    formActions.push(config.auth.authorityHost);
  }
  const hotspotOrigins = config.hotspot && Array.isArray(config.hotspot.allowedOrigins)
    ? config.hotspot.allowedOrigins
    : parseAllowedOrigins(config.hotspot && config.hotspot.allowedOriginsRaw);
  for (const origin of hotspotOrigins) {
    if (!formActions.includes(origin)) {
      formActions.push(origin);
    }
  }

  return helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        fontSrc: ["'self'"],
        formAction: formActions,
        frameAncestors: ["'none'"],
        imgSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        scriptSrc: ["'self'"],
        scriptSrcAttr: ["'none'"],
        styleSrc: ["'self'"],
        connectSrc: ["'self'"],
        upgradeInsecureRequests: config.isProduction ? [] : null
      }
    },
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    crossOriginResourcePolicy: { policy: 'same-origin' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    hsts: config.isProduction
      ? { maxAge: 31536000, includeSubDomains: true }
      : false
  });
}

function extraSecurityHeaders(req, res, next) {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // Prevent caching of sensitive/stateful portal pages
  if (!req.path.startsWith('/images/') && !req.path.startsWith('/css/') && !req.path.startsWith('/js/')) {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
  }
  next();
}

function createLimiters(isTest = false) {
  const noop = (_req, _res, next) => next();
  if (isTest) {
    return {
      general: noop,
      auth: noop,
      csm: noop
    };
  }

  const base = {
    standardHeaders: 'draft-8',
    legacyHeaders: false
  };

  return {
    general: rateLimit({
      ...base,
      windowMs: 15 * 60 * 1000,
      max: 240,
      message: 'Too many requests. Please wait a few minutes and try again.'
    }),
    auth: rateLimit({
      ...base,
      windowMs: 10 * 60 * 1000,
      max: 20,
      handler: (_req, res) => {
        res.status(429).render('pages/auth-error', {
          title: 'Sign-In Temporarily Unavailable',
          errorMessage: 'Too many sign-in attempts were made. Please wait a few minutes and try again.',
          activeNav: ''
        });
      }
    }),
    csm: rateLimit({
      ...base,
      windowMs: 15 * 60 * 1000,
      max: 30,
      handler: (_req, res) => {
        res.status(429).render('pages/status', {
          title: 'Submission Limit Reached',
          heading: 'Please try again shortly',
          message: 'Too many form submissions were received from this connection. Please wait a few minutes before submitting again.',
          tone: 'warning',
          actionHref: '/csm',
          actionLabel: 'Return to questionnaire',
          activeNav: '',
          steps: null
        });
      }
    })
  };
}

module.exports = {
  buildSecurityHeaders,
  extraSecurityHeaders,
  createLimiters
};

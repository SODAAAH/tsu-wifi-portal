'use strict';

const path = require('node:path');
const express = require('express');
const session = require('express-session');
const defaultConfig = require('./config/env');
const { openDatabase } = require('./db/database');
const { SqliteSessionStore } = require('./db/sqliteSessionStore');
const { createAuthService } = require('./services/authService');
const { createEligibilityService } = require('./services/eligibilityService');
const { createCsmService } = require('./services/csmService');
const { createNetworkService } = require('./services/networkService');
const { createHotspotService } = require('./services/hotspotService');
const { buildSecurityHeaders, extraSecurityHeaders, createLimiters } = require('./middleware/security');
const { ensureCsrfToken } = require('./middleware/csrf');
const { createPortalRouter } = require('./routes/portalRoutes');
const logger = require('./utils/logger');

function createApp(overrides = {}) {
  const config = overrides.config || defaultConfig;
  const isTest = Boolean(overrides.isTest);
  const db = overrides.db || openDatabase(config.dbPath);

  const sessionStore = new SqliteSessionStore(db, {
    ttlMs: config.session.ttlMs
  });

  const authService = overrides.authService || createAuthService(config.auth);
  const eligibilityService = overrides.eligibilityService || createEligibilityService(config.eligibility);
  const csmService = overrides.csmService || createCsmService(db, config.csm);
  const networkService = overrides.networkService || createNetworkService(config.network);
  const hotspotService = overrides.hotspotService || createHotspotService(config.hotspot);
  const limiters = createLimiters(isTest);

  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy > 0) {
    app.set('trust proxy', config.trustProxy);
  }

  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));

  app.use(buildSecurityHeaders(config));
  app.use(extraSecurityHeaders);

  // Static self-hosted assets only (offline-capable captive portal rendering)
  app.use(
    express.static(path.join(__dirname, '..', 'public'), {
      maxAge: config.isProduction ? '7d' : 0,
      etag: true,
      immutable: false
    })
  );

  app.use(express.urlencoded({ extended: false, limit: '64kb' }));
  app.use(express.json({ limit: '32kb' }));

  app.use(
    session({
      name: config.session.name,
      secret: config.session.secret,
      store: sessionStore,
      resave: false,
      saveUninitialized: false,
      rolling: true,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: config.isProduction,
        maxAge: config.session.ttlMs
      }
    })
  );

  app.use(limiters.general);
  app.use(ensureCsrfToken);

  app.use((req, res, next) => {
    res.locals.currentYear = new Date().getFullYear();
    res.locals.isAuthenticated = Boolean(
      (req.session && req.session.identity && req.session.identity.subjectId) ||
      (req.session && req.session.voucher && req.session.voucher.subjectKey)
    );
    res.locals.activeNav = '';
    next();
  });

  app.use(
    createPortalRouter({
      authService,
      eligibilityService,
      csmService,
      networkService,
      hotspotService,
      limiters,
      cookieName: config.session.name
    })
  );

  // 404 handler
  app.use((_req, res) => {
    res.status(404).render('pages/status', {
      title: 'Page Not Found | Tarlac State University Wi-Fi',
      heading: 'Page not found.',
      message: 'The page you requested could not be found. Return to the Tarlac State University Wi-Fi portal to continue.',
      tone: 'warning',
      actionHref: '/',
      actionLabel: 'Return to Wi-Fi portal',
      secondaryHref: '/help',
      secondaryLabel: 'Connection help',
      activeNav: '',
      steps: null
    });
  });

  // Central error handler (never leaks stack traces, config, or internal details)
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    logger.error('unhandled_request_error', {
      method: req.method,
      path: req.path,
      error: err
    });
    if (res.headersSent) return;
    res.status(500).render('pages/status', {
      title: 'Service Error | Tarlac State University Wi-Fi',
      heading: 'Something went wrong.',
      message: 'We could not complete your request right now. Please try again shortly.',
      tone: 'error',
      actionHref: '/',
      actionLabel: 'Return to Wi-Fi portal',
      secondaryHref: '/help',
      secondaryLabel: 'Connection help',
      activeNav: '',
      steps: null
    });
  });

  app.locals.cleanup = () => {
    sessionStore.close();
  };

  return { app, db, sessionStore };
}

module.exports = { createApp };

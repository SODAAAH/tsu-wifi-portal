'use strict';

const config = require('./config/env');
const { createApp } = require('./app');
const { closeDatabase } = require('./db/database');
const logger = require('./utils/logger');

const { app } = createApp({ config });

const server = app.listen(config.port, config.host, () => {
  logger.info('server_started', {
    env: config.env,
    host: config.host,
    port: config.port,
    authEnabled: config.auth.enabled,
    eligibilityProvider: config.eligibility.provider,
    networkProvider: config.network.provider
  });
});

function shutdown(signal) {
  logger.info('server_shutting_down', { signal });
  server.close(() => {
    if (app.locals.cleanup) app.locals.cleanup();
    closeDatabase();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

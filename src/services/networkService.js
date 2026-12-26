'use strict';

const logger = require('../utils/logger');

const NETWORK_OUTCOMES = Object.freeze({
  AUTHORIZED: 'authorized',
  ALREADY_CONNECTED: 'already_connected',
  DENIED: 'denied',
  UNAVAILABLE: 'unavailable',
  ERROR: 'error'
});

/**
 * Isolated campus Wi-Fi network authorization adapter boundary.
 * Never fabricates internet connectivity and never assumes vendor endpoints.
 */
function createNetworkService(networkConfig) {
  async function checkConnectionStatus({ identity } = {}) {
    if (!identity || !identity.subjectId) {
      return {
        connected: false,
        status: NETWORK_OUTCOMES.DENIED,
        message: 'Sign in with your university Microsoft account to check connection status.'
      };
    }

    if (networkConfig.provider !== 'vendor_http' || !networkConfig.controllerUrl) {
      return {
        connected: false,
        status: NETWORK_OUTCOMES.UNAVAILABLE,
        message: 'Campus Wi-Fi connection status could not be confirmed right now.'
      };
    }

    // Pending approved institutional network controller status specification.
    logger.warn('network_status_spec_required', { provider: networkConfig.provider });
    return {
      connected: false,
      status: NETWORK_OUTCOMES.UNAVAILABLE,
      message: 'Campus Wi-Fi connection status could not be confirmed right now.'
    };
  }

  async function authorizeSession({ identity, csmControlNo } = {}) {
    if (!identity || !identity.subjectId) {
      return {
        status: NETWORK_OUTCOMES.DENIED,
        message: 'Sign in with your university Microsoft account before connecting to campus Wi-Fi.'
      };
    }

    const current = await checkConnectionStatus({ identity });
    if (current.connected) {
      return {
        status: NETWORK_OUTCOMES.ALREADY_CONNECTED,
        connectedAt: current.connectedAt || null,
        message: 'Your device is already connected to Tarlac State University campus Wi-Fi.'
      };
    }

    if (networkConfig.provider !== 'vendor_http' || !networkConfig.controllerUrl) {
      logger.warn('network_adapter_unavailable', {
        provider: networkConfig.provider,
        hasControllerUrl: Boolean(networkConfig.controllerUrl),
        hasCsmRef: Boolean(csmControlNo)
      });
      return {
        status: NETWORK_OUTCOMES.UNAVAILABLE,
        message: 'Unable to establish your Wi-Fi connection. Please try again later or contact university support.'
      };
    }

    // Placeholder boundary for approved institutional network API specification.
    logger.warn('network_adapter_spec_required', { provider: networkConfig.provider });
    return {
      status: NETWORK_OUTCOMES.ERROR,
      message: 'Unable to establish your Wi-Fi connection. Please try again.'
    };
  }

  return Object.freeze({
    checkConnectionStatus,
    authorizeSession
  });
}

module.exports = {
  NETWORK_OUTCOMES,
  createNetworkService
};

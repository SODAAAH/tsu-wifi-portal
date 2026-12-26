'use strict';

const logger = require('../utils/logger');

/**
 * Explicit institutional eligibility service outcomes.
 * Never assumes every Microsoft account is eligible and never infers eligibility solely from email suffix.
 */
const ELIGIBILITY_OUTCOMES = Object.freeze({
  ELIGIBLE: 'eligible',
  INELIGIBLE: 'ineligible',
  UNVERIFIED: 'unverified',
  UNAVAILABLE: 'unavailable'
});

function createEligibilityService(eligibilityConfig) {
  async function checkEligibility(identity) {
    if (!identity || !identity.subjectId) {
      return {
        status: ELIGIBILITY_OUTCOMES.UNVERIFIED,
        message: 'Your information could not be verified. Please contact university support.'
      };
    }

    if (eligibilityConfig.provider === 'claims_allowlist') {
      if (!eligibilityConfig.allowedGroupIds.length) {
        logger.warn('eligibility_allowlist_empty');
        return {
          status: ELIGIBILITY_OUTCOMES.UNAVAILABLE,
          message: 'Your information could not be verified right now. Please try again later.'
        };
      }
      const userGroups = Array.isArray(identity.groups) ? identity.groups : [];
      const isAllowed = userGroups.some((g) => eligibilityConfig.allowedGroupIds.includes(g));
      return isAllowed
        ? {
            status: ELIGIBILITY_OUTCOMES.ELIGIBLE,
            message: 'Your university account is eligible for campus Wi-Fi access.'
          }
        : {
            status: ELIGIBILITY_OUTCOMES.INELIGIBLE,
            message: 'This account is not currently eligible for campus Wi-Fi access. Please contact university support.'
          };
    }

    // Default / unconfigured institutional roster source: refuse to fabricate eligibility.
    logger.warn('eligibility_provider_unavailable', { provider: eligibilityConfig.provider });
    return {
      status: ELIGIBILITY_OUTCOMES.UNAVAILABLE,
      message: 'Your information could not be verified. Please contact university support.'
    };
  }

  return Object.freeze({ checkEligibility });
}

module.exports = {
  ELIGIBILITY_OUTCOMES,
  createEligibilityService
};

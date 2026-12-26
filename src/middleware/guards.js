'use strict';

const { ELIGIBILITY_OUTCOMES } = require('../services/eligibilityService');

function hasMicrosoftSession(req) {
  return Boolean(req.session && req.session.identity && req.session.identity.subjectId);
}

function hasVoucherSession(req) {
  return Boolean(
    req.session &&
    req.session.voucher &&
    req.session.voucher.subjectKey
  );
}

function getActiveSubjectId(req) {
  if (hasMicrosoftSession(req)) return req.session.identity.subjectId;
  if (hasVoucherSession(req)) return req.session.voucher.subjectKey;
  return null;
}

function requireAuthenticated(req, res, next) {
  if (!hasMicrosoftSession(req) && !hasVoucherSession(req)) {
    return res.redirect('/?notice=signin_required');
  }
  return next();
}

function requireEligible(req, res, next) {
  if (hasMicrosoftSession(req)) {
    if (!req.session.eligibility || req.session.eligibility.status !== ELIGIBILITY_OUTCOMES.ELIGIBLE) {
      return res.redirect('/eligibility');
    }
    return next();
  }
  if (hasVoucherSession(req)) {
    return next();
  }
  return res.redirect('/?notice=signin_required');
}

function requireVoucherSession(req, res, next) {
  if (!hasVoucherSession(req)) {
    return res.redirect('/?notice=signin_required');
  }
  return next();
}

function createRequireCsmCompleted(csmService) {
  return function requireCsmCompleted(req, res, next) {
    const subjectId = getActiveSubjectId(req);
    if (!subjectId) {
      return res.redirect('/?notice=signin_required');
    }
    const status = csmService.hasCompletedForSemester(subjectId);
    if (!status.completed) {
      return res.redirect('/csm');
    }
    res.locals.csmCompletion = status;
    return next();
  };
}

module.exports = {
  hasMicrosoftSession,
  hasVoucherSession,
  getActiveSubjectId,
  requireAuthenticated,
  requireEligible,
  requireVoucherSession,
  createRequireCsmCompleted
};

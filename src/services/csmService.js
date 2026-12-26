'use strict';

const crypto = require('node:crypto');
const { z } = require('zod');
const { CSM_FORM } = require('../config/csmForm');
const logger = require('../utils/logger');

const VALID_CLIENT_TYPES = CSM_FORM.clientTypes.map((c) => c.value);
const VALID_SEX = CSM_FORM.sexOptions.map((s) => s.value);
const VALID_CC1 = ['1', '2', '3', '4'];
const VALID_CC2 = ['1', '2', '3', '4', '5'];
const VALID_CC3 = ['1', '2', '3', '4'];
const VALID_SQD = ['1', '2', '3', '4', '5', 'na'];

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const cleanStr = (v) => (typeof v === 'string' ? v.trim() : '');

function buildValidationResult(raw) {
  const input = {
    clientType: cleanStr(raw.clientType),
    college: cleanStr(raw.college),
    clientTypeOther: cleanStr(raw.clientTypeOther),
    age: cleanStr(raw.age),
    sex: cleanStr(raw.sex),
    visitDate: cleanStr(raw.visitDate),
    officeVisited: cleanStr(raw.officeVisited),
    serviceAvailed: cleanStr(raw.serviceAvailed),
    cc1: cleanStr(raw.cc1),
    cc2: cleanStr(raw.cc2),
    cc3: cleanStr(raw.cc3),
    sqd0: cleanStr(raw.sqd0),
    sqd1: cleanStr(raw.sqd1),
    sqd2: cleanStr(raw.sqd2),
    sqd3: cleanStr(raw.sqd3),
    sqd4: cleanStr(raw.sqd4),
    sqd5: cleanStr(raw.sqd5),
    sqd6: cleanStr(raw.sqd6),
    sqd7: cleanStr(raw.sqd7),
    sqd8: cleanStr(raw.sqd8),
    suggestions: cleanStr(raw.suggestions),
    email: cleanStr(raw.email)
  };

  const errors = [];
  const addError = (field, message) => errors.push({ field, message });

  if (!VALID_CLIENT_TYPES.includes(input.clientType)) {
    addError('clientType', 'Please select your client type (Uri ng kliyente).');
  }
  if (input.clientType === 'student' && input.college.length > 150) {
    addError('college', 'College name must be 150 characters or fewer.');
  }
  if (input.clientType === 'others') {
    if (!input.clientTypeOther) {
      addError('clientTypeOther', 'Please specify your client type under Others.');
    } else if (input.clientTypeOther.length > 120) {
      addError('clientTypeOther', 'Specified client type must be 120 characters or fewer.');
    }
  }

  const parsedAge = Number.parseInt(input.age, 10);
  if (!input.age || !/^\d{1,3}$/.test(input.age) || parsedAge < 1 || parsedAge > 120) {
    addError('age', 'Please enter a valid age between 1 and 120.');
  }

  if (!VALID_SEX.includes(input.sex)) {
    addError('sex', 'Please select your sex (Kasarian).');
  }

  if (!input.visitDate || !ISO_DATE_RE.test(input.visitDate)) {
    addError('visitDate', 'Please provide a valid date (Petsa).');
  } else {
    const dt = new Date(`${input.visitDate}T00:00:00Z`);
    if (Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== input.visitDate) {
      addError('visitDate', 'Please provide a valid calendar date.');
    }
  }

  if (!input.officeVisited) {
    addError('officeVisited', 'Please enter the office visited (Binisitang opisina).');
  } else if (input.officeVisited.length > 150) {
    addError('officeVisited', 'Office visited must be 150 characters or fewer.');
  }

  if (!input.serviceAvailed) {
    addError('serviceAvailed', 'Please enter the service availed (Serbisyong naipagkaloob).');
  } else if (input.serviceAvailed.length > 200) {
    addError('serviceAvailed', 'Service availed must be 200 characters or fewer.');
  }

  if (!VALID_CC1.includes(input.cc1)) {
    addError('cc1', 'Please select an answer for CC1.');
  }

  const awareOfCc = input.cc1 === '1' || input.cc1 === '2' || input.cc1 === '3';
  if (awareOfCc) {
    if (!VALID_CC2.includes(input.cc2)) {
      addError('cc2', 'Please select an answer for CC2 since you indicated awareness of a CC in CC1.');
    }
    if (!VALID_CC3.includes(input.cc3)) {
      addError('cc3', 'Please select an answer for CC3 since you answered codes 1–3 in CC1.');
    }
  } else if (input.cc1 === '4') {
    if (input.cc2 && !VALID_CC2.includes(input.cc2)) {
      addError('cc2', 'Invalid selection for CC2.');
    }
    if (input.cc3 && !VALID_CC3.includes(input.cc3)) {
      addError('cc3', 'Invalid selection for CC3.');
    }
  }

  for (const q of CSM_FORM.sqdQuestions) {
    const val = input[q.id];
    if (!VALID_SQD.includes(val)) {
      addError(q.id, `Please select a response for ${q.code}.`);
    }
  }

  if (input.suggestions.length > 2000) {
    addError('suggestions', 'Suggestions must be 2,000 characters or fewer.');
  }

  if (input.email) {
    const emailCheck = z.string().email().max(254).safeParse(input.email);
    if (!emailCheck.success) {
      addError('email', 'Please enter a valid email address or leave this optional field blank.');
    }
  }

  const normalized = {
    clientType: input.clientType,
    college: input.clientType === 'student' ? (input.college || null) : null,
    clientTypeOther: input.clientType === 'others' ? (input.clientTypeOther || null) : null,
    age: parsedAge,
    sex: input.sex,
    visitDate: input.visitDate,
    officeVisited: input.officeVisited,
    serviceAvailed: input.serviceAvailed,
    cc1: input.cc1,
    cc2: awareOfCc ? input.cc2 : null,
    cc3: awareOfCc ? input.cc3 : null,
    sqd0: input.sqd0,
    sqd1: input.sqd1,
    sqd2: input.sqd2,
    sqd3: input.sqd3,
    sqd4: input.sqd4,
    sqd5: input.sqd5,
    sqd6: input.sqd6,
    sqd7: input.sqd7,
    sqd8: input.sqd8,
    suggestions: input.suggestions || null,
    email: input.email || null
  };

  return {
    ok: errors.length === 0,
    errors,
    input,
    normalized
  };
}

function createCsmService(db, csmConfig) {
  const activeSemester = csmConfig.academicSemester || '2026-2027-1';
  const completionSalt = csmConfig.completionSalt || 'tsu-csm-completion-default';

  function getActiveSemester() {
    return activeSemester;
  }

  function deriveUserKey(subjectId) {
    return crypto
      .createHmac('sha256', completionSalt)
      .update(String(subjectId))
      .digest('hex');
  }

  function hasCompletedForSemester(subjectId, semesterId = activeSemester) {
    if (!subjectId || !semesterId) {
      return { completed: false, controlNo: null, completedAt: null, semesterId };
    }
    const userKey = deriveUserKey(subjectId);
    const row = db.prepare(
      'SELECT control_no, completed_at FROM csm_completions WHERE user_id = ? AND semester_id = ?'
    ).get(userKey, semesterId);

    if (!row) {
      return { completed: false, controlNo: null, completedAt: null, semesterId };
    }
    return {
      completed: true,
      controlNo: row.control_no,
      completedAt: row.completed_at,
      semesterId
    };
  }

  function nextControlNo(year) {
    const row = db.prepare('SELECT last_value FROM csm_sequences WHERE year = ?').get(year);
    const next = row ? row.last_value + 1 : 1;
    if (row) {
      db.prepare('UPDATE csm_sequences SET last_value = ? WHERE year = ?').run(next, year);
    } else {
      db.prepare('INSERT INTO csm_sequences (year, last_value) VALUES (?, ?)').run(year, next);
    }
    return `${CSM_FORM.controlPrefix}${year}-${String(next).padStart(4, '0')}`;
  }

  function submitResponse(rawBody, options = {}) {
    const semesterId = options.semesterId || activeSemester;
    const subjectId = options.identitySubjectId || null;

    if (subjectId) {
      const existing = hasCompletedForSemester(subjectId, semesterId);
      if (existing.completed) {
        logger.info('csm_duplicate_blocked', { semesterId, controlNo: existing.controlNo });
        return {
          ok: false,
          duplicate: true,
          controlNo: existing.controlNo,
          completedAt: existing.completedAt,
          semesterId
        };
      }
    }

    const validation = buildValidationResult(rawBody || {});
    if (!validation.ok) {
      return {
        ok: false,
        duplicate: false,
        errors: validation.errors,
        values: validation.input
      };
    }

    const d = validation.normalized;
    const year = csmConfig.controlYear || new Date().getFullYear();
    const createdAt = new Date().toISOString();

    // Separate survey response anonymity from completion tracking:
    // csm_submissions.identity_ref stays NULL unless explicitly approved.
    const identityRef = (csmConfig.linkIdentity && subjectId)
      ? crypto.createHash('sha256').update(subjectId).digest('hex').slice(0, 32)
      : null;

    const clientIpHash = (csmConfig.storeClientIp && options.clientIp)
      ? crypto.createHash('sha256').update(options.clientIp).digest('hex').slice(0, 32)
      : null;

    db.exec('BEGIN IMMEDIATE;');
    try {
      const controlNo = nextControlNo(year);
      const insertRes = db.prepare(`
        INSERT INTO csm_submissions (
          control_no, control_year, client_type, college, client_type_other,
          age, sex, visit_date, office_visited, service_availed,
          cc1, cc2, cc3,
          sqd0, sqd1, sqd2, sqd3, sqd4, sqd5, sqd6, sqd7, sqd8,
          suggestions, email, identity_ref, client_ip_hash, created_at
        ) VALUES (
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?
        )
      `).run(
        controlNo, year, d.clientType, d.college, d.clientTypeOther,
        d.age, d.sex, d.visitDate, d.officeVisited, d.serviceAvailed,
        d.cc1, d.cc2, d.cc3,
        d.sqd0, d.sqd1, d.sqd2, d.sqd3, d.sqd4, d.sqd5, d.sqd6, d.sqd7, d.sqd8,
        d.suggestions, d.email, identityRef, clientIpHash, createdAt
      );

      if (subjectId) {
        const userKey = deriveUserKey(subjectId);
        db.prepare(`
          INSERT INTO csm_completions (user_id, semester_id, submission_id, control_no, completed_at)
          VALUES (?, ?, ?, ?, ?)
        `).run(userKey, semesterId, Number(insertRes.lastInsertRowid), controlNo, createdAt);
      }

      db.prepare(
        'INSERT INTO audit_events (event_type, outcome, summary, created_at) VALUES (?, ?, ?, ?)'
      ).run('csm_submission', 'recorded', `CSM recorded (${controlNo}, ${semesterId})`, createdAt);

      db.exec('COMMIT;');
      logger.info('csm_submission_recorded', { controlNo, semesterId });

      return {
        ok: true,
        duplicate: false,
        controlNo,
        submittedAt: createdAt,
        semesterId
      };
    } catch (err) {
      db.exec('ROLLBACK;');
      if (err && /UNIQUE constraint failed: csm_completions/i.test(String(err.message || ''))) {
        const existing = subjectId ? hasCompletedForSemester(subjectId, semesterId) : { controlNo: null, completedAt: null };
        logger.info('csm_duplicate_race_blocked', { semesterId });
        return {
          ok: false,
          duplicate: true,
          controlNo: existing.controlNo,
          completedAt: existing.completedAt,
          semesterId
        };
      }
      logger.error('csm_submission_failed', { error: err });
      throw err;
    }
  }

  function getSubmissionByControlNo(controlNo) {
    return db.prepare(
      'SELECT control_no, control_year, client_type, visit_date, office_visited, created_at FROM csm_submissions WHERE control_no = ?'
    ).get(controlNo);
  }

  return Object.freeze({
    getActiveSemester,
    hasCompletedForSemester,
    validate: buildValidationResult,
    submitResponse,
    getSubmissionByControlNo
  });
}

module.exports = { createCsmService, buildValidationResult };

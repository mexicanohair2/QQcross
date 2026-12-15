import { readFileSync } from 'node:fs';

const ANSWER_RE = /^[А-ЯЁ]{2,11}$/u;
const SHA256_RE = /^[a-fA-F0-9]{64}$/u;
const ROOT_KEYS = new Set(['id', 'answer', 'clue', 'clueOrigin', 'status', 'source', 'review', 'productionEligibility', 'notes']);
const SOURCE_KEYS = new Set(['sourceId', 'url', 'version', 'retrievedAt', 'sha256', 'licenseId', 'licenseStatus', 'provenanceRef']);
const REVIEW_KEYS = new Set(['lexical', 'clue', 'reviewer', 'reviewedAt']);
const LICENSE_STATUSES = new Set([
  'REVIEW_REQUIRED',
  'REVIEW_REQUIRED_PER_PAGE',
  'QUARANTINE_CONFLICTING_TERMS',
  'QUARANTINE_UNKNOWN',
  'APPROVED_FOR_INGESTION'
]);

function isDateTime(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value));
}

function nonEmpty(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

export function validateCandidateRecords(records) {
  const errors = [];
  const warnings = [];
  if (!Array.isArray(records)) {
    return { valid: false, errors: ['ROOT_NOT_ARRAY'], warnings, recordCount: 0 };
  }

  const ids = new Set();
  const answerGroups = new Map();

  records.forEach((item, index) => {
    const at = 'records[' + index + ']';
    const fail = code => errors.push(at + ':' + code);
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      fail('NOT_OBJECT');
      return;
    }

    for (const key of Object.keys(item)) if (!ROOT_KEYS.has(key)) fail('UNKNOWN_FIELD_' + key);
    if (!nonEmpty(item.id) || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,119}$/u.test(item.id)) fail('INVALID_ID');
    else if (ids.has(item.id)) fail('DUPLICATE_ID');
    else ids.add(item.id);

    if (typeof item.answer !== 'string' || !ANSWER_RE.test(item.answer)) fail('INVALID_ANSWER');
    else {
      const key = item.answer.replaceAll('Ё', 'Е');
      if (!answerGroups.has(key)) answerGroups.set(key, []);
      answerGroups.get(key).push(item.id);
    }

    if (!nonEmpty(item.clue) || item.clue.trim().length < 8 || item.clue.length > 240) fail('INVALID_CLUE');
    if (item.clueOrigin !== 'independently_authored') fail('CLUE_NOT_INDEPENDENTLY_AUTHORED');
    if (!['candidate', 'needs_review', 'lexically_verified'].includes(item.status)) fail('INVALID_STATUS');
    if (!item.source || typeof item.source !== 'object' || Array.isArray(item.source)) {
      fail('SOURCE_MISSING');
    } else {
      const s = item.source;
      for (const key of Object.keys(s)) if (!SOURCE_KEYS.has(key)) fail('UNKNOWN_SOURCE_FIELD_' + key);
      if (!nonEmpty(s.sourceId)) fail('SOURCE_ID_MISSING');
      try { const parsed = new URL(s.url); if (!['http:', 'https:'].includes(parsed.protocol)) fail('SOURCE_URL_INVALID'); } catch { fail('SOURCE_URL_INVALID'); }
      if (!nonEmpty(s.version)) fail('SOURCE_VERSION_MISSING');
      if (!isDateTime(s.retrievedAt)) fail('SOURCE_RETRIEVED_AT_INVALID');
      if (typeof s.sha256 !== 'string' || !SHA256_RE.test(s.sha256)) fail('SOURCE_SHA256_INVALID');
      if (!nonEmpty(s.licenseId)) fail('LICENSE_ID_MISSING');
      if (!LICENSE_STATUSES.has(s.licenseStatus)) fail('LICENSE_STATUS_INVALID');
      if (!nonEmpty(s.provenanceRef)) fail('PROVENANCE_REF_MISSING');
    }

    if (!item.review || typeof item.review !== 'object' || Array.isArray(item.review)) {
      fail('REVIEW_MISSING');
    } else {
      const r = item.review;
      for (const key of Object.keys(r)) if (!REVIEW_KEYS.has(key)) fail('UNKNOWN_REVIEW_FIELD_' + key);
      if (!['pending', 'verified', 'rejected'].includes(r.lexical)) fail('LEXICAL_REVIEW_INVALID');
      if (!['pending', 'approved', 'rejected'].includes(r.clue)) fail('CLUE_REVIEW_INVALID');
      if (item.status === 'lexically_verified' && r.lexical !== 'verified') fail('STATUS_REVIEW_MISMATCH');
    }

    if (!['blocked', 'approved'].includes(item.productionEligibility)) fail('PRODUCTION_ELIGIBILITY_INVALID');
    if (item.productionEligibility === 'approved') {
      if (item.source?.licenseStatus !== 'APPROVED_FOR_INGESTION') fail('PRODUCTION_LICENSE_NOT_APPROVED');
      if (item.review?.lexical !== 'verified') fail('PRODUCTION_LEXICAL_REVIEW_INCOMPLETE');
      if (item.review?.clue !== 'approved') fail('PRODUCTION_CLUE_REVIEW_INCOMPLETE');
      if (!nonEmpty(item.review?.reviewer) || !isDateTime(item.review?.reviewedAt)) fail('PRODUCTION_REVIEW_AUDIT_MISSING');
      if (item.status !== 'lexically_verified') fail('PRODUCTION_STATUS_NOT_VERIFIED');
    }
  });

  for (const [answer, idsForAnswer] of answerGroups) {
    if (idsForAnswer.length > 1) warnings.push({ code: 'DUPLICATE_NORMALIZED_ANSWER', answer, ids: idsForAnswer });
  }

  return { valid: errors.length === 0, errors, warnings, recordCount: records.length };
}

if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) {
  const file = process.argv[2];
  if (!file) {
    console.error('Usage: node scripts/validate-dictionary-candidates.mjs <candidate-records.json>');
    process.exitCode = 2;
  } else {
    try {
      const records = JSON.parse(readFileSync(file, 'utf8'));
      const result = validateCandidateRecords(records);
      console.log(JSON.stringify(result, null, 2));
      if (!result.valid) process.exitCode = 1;
    } catch (error) {
      console.error('Candidate file could not be read or parsed: ' + error.message);
      process.exitCode = 2;
    }
  }
}

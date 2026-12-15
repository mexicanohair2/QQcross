import test from 'node:test';
import assert from 'node:assert/strict';
import { validateCandidateRecords } from '../scripts/validate-dictionary-candidates.mjs';

const validCandidate = () => ({
  id: 'openru:sample-001',
  answer: 'БЕРЁЗА',
  clue: 'Дерево с белой корой и характерными тёмными отметинами.',
  clueOrigin: 'independently_authored',
  status: 'candidate',
  source: {
    sourceId: 'openru',
    url: 'https://example.org/dump',
    version: 'snapshot-2026-12',
    retrievedAt: '2026-12-13T10:00:00Z',
    sha256: 'a'.repeat(64),
    licenseId: 'CC-BY-SA-REVIEW',
    licenseStatus: 'REVIEW_REQUIRED',
    provenanceRef: 'source-record-001'
  },
  review: { lexical: 'pending', clue: 'pending' },
  productionEligibility: 'blocked'
});

test('accepts a fully attributed candidate while keeping production blocked', () => {
  const result = validateCandidateRecords([validCandidate()]);
  assert.equal(result.valid, true);
  assert.equal(result.recordCount, 1);
  assert.deepEqual(result.errors, []);
});

test('rejects candidates with missing provenance or invalid source checksum', () => {
  const item = validCandidate();
  delete item.source.provenanceRef;
  item.source.sha256 = 'not-a-checksum';
  const result = validateCandidateRecords([item]);
  assert.equal(result.valid, false);
  assert.ok(result.errors.includes('records[0]:PROVENANCE_REF_MISSING'));
  assert.ok(result.errors.includes('records[0]:SOURCE_SHA256_INVALID'));
});

test('does not allow production eligibility before license and editorial gates pass', () => {
  const item = validCandidate();
  item.productionEligibility = 'approved';
  item.status = 'lexically_verified';
  item.review = { lexical: 'verified', clue: 'approved', reviewer: 'reviewer-1', reviewedAt: '2026-12-13T11:00:00Z' };
  const result = validateCandidateRecords([item]);
  assert.ok(result.errors.includes('records[0]:PRODUCTION_LICENSE_NOT_APPROVED'));
});

test('requires a separate clue review even when the word is lexically verified', () => {
  const item = validCandidate();
  item.status = 'lexically_verified';
  item.review.lexical = 'verified';
  const result = validateCandidateRecords([item]);
  assert.equal(result.valid, true);
  assert.equal(item.productionEligibility, 'blocked');
});

test('reports Ё/Е duplicate identity without silently deleting variants', () => {
  const first = validCandidate();
  const second = { ...validCandidate(), id: 'openru:sample-002', answer: 'БЕРЕЗА' };
  const result = validateCandidateRecords([first, second]);
  assert.equal(result.valid, true);
  assert.equal(result.warnings.length, 1);
  assert.equal(result.warnings[0].code, 'DUPLICATE_NORMALIZED_ANSWER');
  assert.equal(result.recordCount, 2);
});

test('rejects invalid answer lengths and duplicate IDs', () => {
  const first = validCandidate();
  const second = { ...validCandidate(), answer: 'А', source: { ...validCandidate().source } };
  const result = validateCandidateRecords([first, second]);
  assert.ok(result.errors.includes('records[1]:INVALID_ANSWER'));
  assert.ok(result.errors.includes('records[1]:DUPLICATE_ID'));
});


test('allows production approval only after every gate and audit field is complete', () => {
  const item = validCandidate();
  item.status = 'lexically_verified';
  item.source.licenseStatus = 'APPROVED_FOR_INGESTION';
  item.review = {
    lexical: 'verified',
    clue: 'approved',
    reviewer: 'editor-1',
    reviewedAt: '2026-12-13T11:00:00Z'
  };
  item.productionEligibility = 'approved';
  const result = validateCandidateRecords([item]);
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});

test('rejects unknown fields instead of silently accepting schema drift', () => {
  const item = validCandidate();
  item.untrackedField = true;
  const result = validateCandidateRecords([item]);
  assert.ok(result.errors.includes('records[0]:UNKNOWN_FIELD_untrackedField'));
});

test('rejects non-array candidate files', () => {
  assert.deepEqual(validateCandidateRecords({}), {
    valid: false, errors: ['ROOT_NOT_ARRAY'], warnings: [], recordCount: 0
  });
});

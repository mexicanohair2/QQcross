import { normalizeAnswer, normalizeQuestion, prepareDictionary } from './dictionary.js';

const REJECT_CODES = new Set([
  'EMPTY_ANSWER',
  'INVALID_ANSWER',
  'INVALID_ANSWER_CHARACTERS',
  'ANSWER_LENGTH_OUT_OF_RANGE',
  'EMPTY_QUESTION',
  'ANSWER_LEAKS_INTO_QUESTION'
]);

function sourceEvidence(item) {
  const source = item?.source && typeof item.source === 'object' ? item.source : {};
  const url = item?.sourceUrl ?? source.url ?? '';
  const license = item?.license ?? source.license ?? '';
  const retrievedAt = item?.retrievedAt ?? source.retrievedAt ?? '';
  return Boolean(String(url).trim() && String(license).trim() && String(retrievedAt).trim());
}

function verifiedReview(item) {
  const review = item?.semanticReview;
  return Boolean(
    review
    && review.status === 'verified'
    && String(review.reviewedBy ?? '').trim()
    && String(review.reviewedAt ?? '').trim()
    && String(review.evidence ?? '').trim()
  );
}

/**
 * Classifies a batch without promoting records based on technical checks alone.
 * Provenance/licensing and a recorded semantic review are mandatory for verified.
 */
export function classifyDictionaryBatch(input, options = {}) {
  const records = Array.isArray(input) ? input : [];
  const prepared = prepareDictionary(records);
  const errorsByIndex = new Map(prepared.errors.map(item => [item.index, item.codes]));
  const duplicateQuestions = new Map();

  records.forEach((item, index) => {
    const key = normalizeQuestion(item?.clue ?? item?.question ?? '');
    const answer = normalizeAnswer(item?.answer ?? item?.word ?? '');
    if (!key || !answer) return;
    if (!duplicateQuestions.has(key)) duplicateQuestions.set(key, []);
    duplicateQuestions.get(key).push({ index, answer, imageKey: item?.imageKey ?? null });
  });

  const ambiguousIndexes = new Set();
  for (const [question, group] of duplicateQuestions) {
    const answers = new Set(group.map(item => item.answer));
    if (answers.size < 2) continue;
    const imagePrompt = /изображено на картинке|показано на картинке/u.test(question);
    const safeSharedImagePrompt = imagePrompt
      && group.every(item => Boolean(item.imageKey))
      && new Set(group.map(item => item.imageKey)).size === answers.size;
    if (!safeSharedImagePrompt) {
      for (const item of group) ambiguousIndexes.add(item.index);
    }
  }

  const classified = records.map((item, index) => {
    const answer = normalizeAnswer(item?.answer ?? item?.word ?? '');
    const clue = String(item?.clue ?? item?.question ?? '').trim();
    const codes = [...(errorsByIndex.get(index) ?? [])];
    const needsRevision = [];

    if (ambiguousIndexes.has(index)) needsRevision.push('DUPLICATE_QUESTION_ACROSS_ANSWERS');
    if (clue && clue.length < 15 && !item?.imageKey && item?.logic !== true) {
      needsRevision.push('SHORT_QUESTION_REVIEW');
    }
    if (clue.length > 110) needsRevision.push('LONG_QUESTION_REVIEW');

    let status;
    if (codes.some(code => REJECT_CODES.has(code))) {
      status = 'rejected';
    } else if (needsRevision.length || codes.includes('FUNCTION_WORD_CLUE')) {
      status = 'needs_revision';
    } else if (!sourceEvidence(item)) {
      status = 'quarantine';
      codes.push('MISSING_SOURCE_OR_LICENSE_EVIDENCE');
    } else if (verifiedReview(item)) {
      status = 'verified';
    } else {
      status = 'candidate';
      codes.push('SEMANTIC_REVIEW_REQUIRED');
    }

    return {
      index,
      id: item?.id ?? String(index + 1),
      answer,
      clue,
      status,
      reasons: [...new Set([...codes, ...needsRevision])]
    };
  });

  const counts = Object.fromEntries(
    ['verified', 'candidate', 'needs_revision', 'quarantine', 'rejected']
      .map(status => [status, classified.filter(item => item.status === status).length])
  );

  return {
    batchId: options.batchId ?? 'qqcross-scanword-dictionary',
    sourceHash: options.sourceHash ?? null,
    inputRecords: records.length,
    uniqueNormalizedAnswers: new Set(classified.map(item => item.answer).filter(Boolean)).size,
    counts,
    records: classified
  };
}

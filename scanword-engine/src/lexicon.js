import { normalizeQuestion } from './dictionary.js';

const RUSSIAN_WORD = /^[А-ЯЁ]+$/u;
const SHORT_WORD_ALLOWLIST = new Set(['АД', 'ЁЖ', 'УМ', 'УС', 'ЯД']);
const FORBIDDEN_POS = new Set([
  'pronoun', 'preposition', 'conjunction', 'particle', 'interjection',
  'местоимение', 'предлог', 'союз', 'частица', 'междометие'
]);

export function normalizeLexeme(value) {
  return String(value ?? '')
    .normalize('NFC')
    .trim()
    .toLocaleUpperCase('ru-RU')
    .replace(/\s+/gu, '');
}

export function lexicalIdentity(value) {
  return normalizeLexeme(value).replaceAll('Ё', 'Е');
}

export function scoreClue(text, answer) {
  const clue = String(text ?? '').normalize('NFC').trim();
  const normalized = normalizeQuestion(clue);
  const answerKey = lexicalIdentity(answer);
  const tokens = normalized.toLocaleUpperCase('ru-RU').match(/[А-ЯЁ]+/gu) ?? [];
  // Detect whole-answer tokens and common inflected forms without broad substring matching.
  const inflectionSuffixes = [
    'АМИ', 'ЯМИ', 'ОВ', 'ЕВ', 'ОМ', 'ЕМ', 'ОЙ', 'ЕЙ', 'АХ', 'ЯХ', 'АМ', 'ЯМ',
    'НЫЙ', 'НАЯ', 'НОЕ', 'НЫЕ', 'НОГО', 'НОМУ', 'НОЙ', 'ОВЫЙ', 'ЕВЫЙ',
    'СКИЙ', 'СКАЯ', 'СКОЕ', 'СКИЕ',
    'У', 'Ю', 'А', 'Я', 'Ы', 'И', 'Е'
  ];
  const shortAnswerSuffixes = {
    'АД': ['А', 'У', 'ОМ', 'Е'],
    'ЕЖ': ['А', 'У', 'ОМ', 'Е', 'И'],
    'УМ': ['А', 'У', 'ОМ', 'Е'],
    'УС': ['А', 'У', 'ОМ', 'Е'],
    'ЯД': ['А', 'У', 'ОМ', 'Е']
  };
  const leaksAnswer = tokens.some(token => {
    const tokenKey = lexicalIdentity(token);
    if (tokenKey === answerKey) return true;
    if (answerKey.length < 5) {
      return (shortAnswerSuffixes[answerKey] ?? []).includes(tokenKey.slice(answerKey.length))
        && tokenKey.startsWith(answerKey);
    }
    if (!tokenKey.startsWith(answerKey)) return false;
    return inflectionSuffixes.includes(tokenKey.slice(answerKey.length));
  });
  const words = normalized.split(/\s+/u).filter(Boolean).length;
  let score = 100;
  const warnings = [];

  if (clue.length < 18) { score -= 15; warnings.push('CLUE_TOO_SHORT'); }
  if (clue.length > 110) { score -= 10; warnings.push('CLUE_TOO_LONG'); }
  if (words < 3) { score -= 10; warnings.push('TOO_FEW_WORDS'); }
  if (words > 18) { score -= 10; warnings.push('TOO_MANY_WORDS'); }
  if (!/[.!?]$/u.test(clue)) { score -= 5; warnings.push('MISSING_TERMINAL_PUNCTUATION'); }
  if (leaksAnswer) { score = 0; warnings.push('ANSWER_LEAKAGE'); }
  if (/первая буква(?: слова)?|последняя буква(?: слова)?|начинается на букву|заканчивается на букву/iu.test(clue)) {
    score -= 25;
    warnings.push('LETTER_POSITION_FILLER');
  }
  return { score: Math.max(0, score), warnings, leaksAnswer };
}

/** Map the live QQCross dictionary shape into the strict lexicon review schema.
 * This adapter never invents source verification or editorial approval.
 */
export function adaptProductionEntry(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  const contentSafetyStatus = raw.contentSafetyStatus
    ?? (raw.contentSafetyApproved === true ? 'approved' : 'pending');
  return {
    id: raw.id,
    answer: raw.answer,
    clue: raw.clue ?? raw.question ?? '',
    partOfSpeech: raw.partOfSpeech ?? '',
    meaning: raw.meaning ?? raw.definition ?? '',
    category: raw.category ?? (Array.isArray(raw.tags) ? raw.tags.join(', ') : ''),
    difficulty: raw.difficulty,
    source: raw.source ?? null,
    sources: Array.isArray(raw.sources) ? raw.sources : (raw.source ? [raw.source] : []),
    editorialApproved: raw.editorialApproved === true,
    contentSafetyStatus,
    contentSafetyApproved: contentSafetyStatus === 'approved',
    imageKey: raw.imageKey ?? raw.image?.key ?? null,
    logic: raw.logic === true
  };
}

const DIFFICULTY_MAP = Object.freeze({ 'лёгкая': 1, 'легкая': 1, 'средняя': 3, 'сложная': 5 });

export function adaptCuratedEntry(raw, batchNumber = 0, index = 0) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  const checks = raw.validation?.checks ?? {};
  const editorialChecksPassed = [
    'russian_lemma', 'spelling', 'common_word', 'answer_clue_match',
    'scanword_suitability', 'unique_answer', 'unique_clue'
  ].every(key => ['passed', 'editorial_pass'].includes(checks[key]));
  const rawDifficulty = raw.difficulty;
  const difficulty = Number.isInteger(rawDifficulty) && rawDifficulty >= 1 && rawDifficulty <= 5
    ? rawDifficulty
    : DIFFICULTY_MAP[String(rawDifficulty ?? '').toLocaleLowerCase('ru-RU')] ?? null;
  const contentSafetyStatus = raw.contentSafetyStatus
    ?? (raw.contentSafetyApproved === true ? 'approved' : 'pending');
  const clue = typeof raw.clue === 'string' && raw.clue.trim()
    ? raw.clue
    : (raw.question ?? '');
  return {
    id: `curated-${batchNumber}-${index}-${raw.answer ?? 'unknown'}`,
    answer: raw.answer,
    clue,
    clueShort: raw.clueShort ?? raw.shortClue ?? clue,
    category: raw.category ?? '',
    difficulty,
    meaning: raw.meaning ?? '',
    partOfSpeech: raw.partOfSpeech ?? '',
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    type: raw.type === 'image' || raw.imageKey ? 'image' : 'text',
    image: raw.image ?? null,
    source: raw.source ?? null,
    sources: Array.isArray(raw.sources) ? raw.sources : (raw.source ? [raw.source] : []),
    editorialApproved: raw.validation?.status === 'editorial_reviewed' && editorialChecksPassed,
    contentSafetyStatus,
    contentSafetyApproved: contentSafetyStatus === 'approved',
    imageKey: raw.imageKey ?? null,
    logic: raw.logic === true,
    frequencyEvidence: raw.frequency_evidence ?? null
  };
}

export function auditCuratedBatches(batches, options = {}) {
  const records = [];
  const batchIssues = [];
  const seenBatchNumbers = new Set();
  const batchesAreArray = Array.isArray(batches);
  if (!batchesAreArray) {
    batchIssues.push({ batchNumber: null, code: 'BATCHES_MUST_BE_ARRAY' });
  } else if (batches.length === 0) {
    batchIssues.push({ batchNumber: null, code: 'BATCHES_MUST_NOT_BE_EMPTY' });
  }
  for (const [batchIndex, batch] of (batchesAreArray ? batches : []).entries()) {
    const declaredBatchNumber = batch?.batch_number;
    const batchNumber = Number.isInteger(declaredBatchNumber) && declaredBatchNumber > 0
      ? declaredBatchNumber
      : batchIndex + 1;
    const recordsAreArray = Array.isArray(batch?.records);
    const entries = recordsAreArray ? batch.records : [];
    if (!recordsAreArray) {
      batchIssues.push({ batchNumber, code: 'BATCH_RECORDS_MUST_BE_ARRAY' });
    } else if (entries.length === 0) {
      batchIssues.push({ batchNumber, code: 'BATCH_MUST_NOT_BE_EMPTY' });
    }
    if (!Number.isInteger(declaredBatchNumber) || declaredBatchNumber < 1) {
      batchIssues.push({ batchNumber, code: 'BATCH_NUMBER_INVALID', actual: declaredBatchNumber ?? null });
    }
    if (batch?.language !== 'ru') {
      batchIssues.push({ batchNumber, code: 'BATCH_LANGUAGE_MUST_BE_RU', actual: batch?.language ?? null });
    }
    if (!Number.isInteger(batch?.record_count) || batch.record_count !== entries.length) {
      batchIssues.push({ batchNumber, code: 'BATCH_RECORD_COUNT_MISMATCH', declared: batch?.record_count ?? null, actual: entries.length });
    }
    if (seenBatchNumbers.has(batchNumber)) {
      batchIssues.push({ batchNumber, code: 'DUPLICATE_BATCH_NUMBER' });
    }
    seenBatchNumbers.add(batchNumber);
    for (const [recordIndex, raw] of entries.entries()) {
      records.push(adaptCuratedEntry(raw, batchNumber, recordIndex + 1));
    }
  }
  const audit = prepareLexicon(records, options);
  return { ...audit, batchIssues };
}

export function auditProductionLexicon(input, options = {}) {
  const records = Array.isArray(input) ? input.map(adaptProductionEntry) : [];
  return prepareLexicon(records, options);
}

export function validateLexiconRecord(raw, options = {}) {
  const errors = [];
  const warnings = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, eligibleForGeneration: false, errors: ['RECORD_NOT_OBJECT'], warnings, record: null };
  }

  const rawAnswer = String(raw.answer ?? '').normalize('NFC').trim();
  const answer = normalizeLexeme(rawAnswer);
  const clue = String(raw.clue ?? raw.question ?? '').normalize('NFC').trim();
  const suppliedShortClue = String(raw.clueShort ?? raw.shortClue ?? '').normalize('NFC').trim();
  const clueShort = suppliedShortClue || clue;
  const length = [...answer].length;
  const partOfSpeech = String(raw.partOfSpeech ?? '').trim().toLocaleLowerCase('ru-RU');
  const shortAllowlist = new Set(options.shortWordAllowlist ?? SHORT_WORD_ALLOWLIST);

  if (/\s/u.test(rawAnswer)) errors.push('ANSWER_MUST_BE_SINGLE_WORD');
  if (!RUSSIAN_WORD.test(answer)) errors.push('ANSWER_MUST_USE_RUSSIAN_LETTERS');
  if (length < 2 || length > 11) errors.push('ANSWER_LENGTH_OUT_OF_RANGE');
  if (raw.length !== undefined && raw.length !== length) errors.push('DECLARED_ANSWER_LENGTH_MISMATCH');
  if (length === 2 && !shortAllowlist.has(answer)) errors.push('SHORT_WORD_REQUIRES_EXPLICIT_APPROVAL');
  if (FORBIDDEN_POS.has(partOfSpeech)) errors.push('UNSUITABLE_PART_OF_SPEECH');
  if (raw.difficulty !== undefined && raw.difficulty !== null
    && (!Number.isInteger(raw.difficulty) || raw.difficulty < 1 || raw.difficulty > 5)) {
    errors.push('DIFFICULTY_OUT_OF_RANGE');
  }
  if (!clue) errors.push('EMPTY_CLUE');
  const cyrillicCount = (clue.match(/[А-ЯЁа-яё]/gu) ?? []).length;
  const latinCount = (clue.match(/[A-Za-z]/gu) ?? []).length;
  if (clue && cyrillicCount === 0) errors.push('CLUE_MUST_BE_RUSSIAN');
  else if (latinCount > Math.max(2, cyrillicCount * 0.25)) errors.push('CLUE_LANGUAGE_MIXED_SCRIPT');

  const clueCheck = scoreClue(clue, answer);
  if (clueCheck.leaksAnswer) errors.push('ANSWER_LEAKAGE');
  if (clueCheck.warnings.includes('LETTER_POSITION_FILLER')) errors.push('CLUE_USES_LETTER_POSITION_FILLER');
  if (clueCheck.score < 80) errors.push('CLUE_QUALITY_BELOW_THRESHOLD');
  warnings.push(...clueCheck.warnings.filter(code => code !== 'ANSWER_LEAKAGE'));

  const shortClueCheck = scoreClue(clueShort, answer);
  if (shortClueCheck.leaksAnswer) errors.push('SHORT_CLUE_ANSWER_LEAKAGE');
  if (shortClueCheck.warnings.includes('LETTER_POSITION_FILLER')) errors.push('SHORT_CLUE_USES_LETTER_POSITION_FILLER');
  const shortCyrillicCount = (clueShort.match(/[А-ЯЁа-яё]/gu) ?? []).length;
  const shortLatinCount = (clueShort.match(/[A-Za-z]/gu) ?? []).length;
  if (clueShort && shortCyrillicCount === 0) errors.push('SHORT_CLUE_MUST_BE_RUSSIAN');
  else if (shortLatinCount > Math.max(2, shortCyrillicCount * 0.25)) errors.push('SHORT_CLUE_LANGUAGE_MIXED_SCRIPT');

  const sources = Array.isArray(raw.sources)
    ? raw.sources
    : (raw.source && typeof raw.source === 'object' ? [raw.source] : []);
  const verifiedSources = sources.filter(source => {
    if (!source || typeof source !== 'object' || source.verified !== true) return false;
    const sourceUrl = String(source.url ?? '').trim();
    const sourceReference = String(source.reference ?? '').trim();
    const sourceName = String(source.name ?? '').trim();
    const verifiedBy = String(source.verifiedBy ?? '').trim();
    const verifiedAt = String(source.verifiedAt ?? '').trim();
    const parsedVerifiedAt = Date.parse(verifiedAt);
    const verificationTimestampValid = Number.isFinite(parsedVerifiedAt)
      && new Date(parsedVerifiedAt).toISOString() === verifiedAt;
    let validHttpsUrl = false;
    try {
      const parsedUrl = new URL(sourceUrl);
      validHttpsUrl = parsedUrl.protocol === 'https:'
        && parsedUrl.pathname !== '/'
        && !parsedUrl.username
        && !parsedUrl.password;
    } catch {
      validHttpsUrl = false;
    }
    return Boolean(sourceName && sourceReference && validHttpsUrl
      && verifiedBy && verificationTimestampValid);
  });
  const evidenceScopes = new Set(verifiedSources.flatMap(source =>
    Array.isArray(source.supports) ? source.supports : []
  ));
  const sourceVerified = evidenceScopes.has('spelling') && evidenceScopes.has('meaning');
  if (!sourceVerified) warnings.push('LEXICAL_SOURCE_NOT_VERIFIED');
  if (raw.editorialApproved !== true) warnings.push('EDITORIAL_REVIEW_REQUIRED');
  const allowedContentSafetyStatuses = new Set(['pending', 'approved', 'rejected']);
  const contentSafetyStatus = raw.contentSafetyStatus
    ?? (raw.contentSafetyApproved === true ? 'approved' : 'pending');
  const contentSafetyApproved = contentSafetyStatus === 'approved';
  if (!allowedContentSafetyStatuses.has(contentSafetyStatus)) {
    errors.push('CONTENT_SAFETY_STATUS_INVALID');
  } else if (contentSafetyStatus === 'rejected') {
    errors.push('CONTENT_SAFETY_REJECTED');
  } else if (!contentSafetyApproved) {
    warnings.push('CONTENT_SAFETY_REVIEW_REQUIRED');
  }

  const record = {
    id: String(raw.id ?? ''),
    answer,
    normalized: lexicalIdentity(answer),
    length,
    partOfSpeech: raw.partOfSpeech ?? null,
    meaning: typeof raw.meaning === 'string' ? raw.meaning.trim() : '',
    category: String(raw.category ?? ''),
    difficulty: Number.isInteger(raw.difficulty) && raw.difficulty >= 1 && raw.difficulty <= 5 ? raw.difficulty : null,
    clue,
    question: clue,
    clueShort,
    clueScore: clueCheck.score,
    source: raw.source ?? null,
    sources,
    sourceVerified,
    editorialApproved: raw.editorialApproved === true,
    contentSafetyStatus,
    contentSafetyApproved,
    tags: Array.isArray(raw.tags) ? raw.tags : (raw.category ? [String(raw.category)] : []),
    logic: raw.logic === true,
    type: raw.type === 'image' || raw.imageKey ? 'image' : 'text',
    imageKey: typeof raw.imageKey === 'string' && raw.imageKey.trim() ? raw.imageKey.trim() : null,
    image: raw.image ?? null,
    frequencyEvidence: raw.frequencyEvidence ?? null,
    eligibleForGeneration: errors.length === 0
      && sourceVerified
      && raw.editorialApproved === true
      && contentSafetyApproved
      && typeof raw.meaning === 'string'
      && raw.meaning.trim().length > 0
      && Number.isInteger(raw.difficulty)
      && raw.difficulty >= 1
      && raw.difficulty <= 5
  };

  if (!record.meaning) warnings.push('MEANING_MISSING');
  if (!record.frequencyEvidence || record.frequencyEvidence.status !== 'matched') warnings.push('FREQUENCY_CORPUS_EVIDENCE_MISSING');
  if (!record.category) warnings.push('CATEGORY_MISSING');
  if (record.difficulty === null) warnings.push('DIFFICULTY_REQUIRES_REVIEW');

  return {
    valid: errors.length === 0,
    eligibleForGeneration: record.eligibleForGeneration,
    errors,
    warnings,
    record
  };
}

/** Convert only fully eligible records to the current scanword dictionary contract. */
export function toGeneratorEntry(record) {
  if (!record || typeof record !== 'object') {
    throw new TypeError('Only validated lexicon records can be converted.');
  }
  // Revalidate at the final boundary; never trust a caller-supplied eligibility boolean.
  const validation = validateLexiconRecord(record);
  if (!validation.eligibleForGeneration) {
    throw new TypeError('Only fully eligible lexicon records that pass the complete production gate can be converted.');
  }
  return {
    id: String(record.id ?? ''),
    answer: record.answer,
    question: record.clue,
    clueShort: record.clueShort || record.clue,
    difficulty: record.difficulty ?? undefined,
    partOfSpeech: record.partOfSpeech ?? '',
    tags: Array.isArray(record.tags) ? record.tags : [],
    logic: record.logic === true,
    type: record.type === 'image' || record.imageKey ? 'image' : 'text',
    imageKey: record.imageKey ?? null,
    image: record.image ?? null
  };
}

export function toGeneratorDictionary(audit) {
  if (!audit || !Array.isArray(audit.accepted)) {
    throw new TypeError('Expected a prepareLexicon/audit result with an accepted array.');
  }
  return audit.accepted.map(toGeneratorEntry);
}

export function prepareLexicon(input, options = {}) {
  const accepted = [];
  const pending = [];
  const rejected = [];
  const seenAnswers = new Map();
  const seenClues = new Map();

  for (let index = 0; index < (Array.isArray(input) ? input.length : 0); index++) {
    const result = validateLexiconRecord(input[index], options);
    if (!result.valid) {
      rejected.push({ index, answer: input[index]?.answer ?? null, errors: result.errors, frequencyEvidence: result.record?.frequencyEvidence ?? null });
      continue;
    }

    const record = result.record;
    const previousAnswer = seenAnswers.get(record.normalized);
    if (previousAnswer) {
      rejected.push({ index, answer: record.answer, errors: ['DUPLICATE_ANSWER_E_OR_YO'], frequencyEvidence: record.frequencyEvidence });
      continue;
    }
    const clueKey = normalizeQuestion(record.clue);
    const previousClue = seenClues.get(clueKey);
    if (previousClue && previousClue.normalized !== record.normalized) {
      rejected.push({ index, answer: record.answer, errors: ['DUPLICATE_CLUE_FOR_DIFFERENT_ANSWER'], frequencyEvidence: record.frequencyEvidence });
      continue;
    }

    seenAnswers.set(record.normalized, record);
    seenClues.set(clueKey, record);
    if (result.eligibleForGeneration) accepted.push(record);
    else pending.push({ ...record, reviewWarnings: result.warnings });
  }

  return {
    accepted,
    pending,
    rejected,
    stats: {
      input: Array.isArray(input) ? input.length : 0,
      accepted: accepted.length,
      pending: pending.length,
      rejected: rejected.length
    }
  };
}

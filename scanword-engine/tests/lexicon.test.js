import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prepareDictionary } from '../src/dictionary.js';
import {
  adaptProductionEntry,
  adaptCuratedEntry,
  auditProductionLexicon,
  auditCuratedBatches,
  lexicalIdentity,
  normalizeLexeme,
  prepareLexicon,
  scoreClue,
  validateLexiconRecord,
  toGeneratorDictionary,
  toGeneratorEntry
} from '../src/lexicon.js';

const approved = (answer, clue, extra = {}) => ({
  id: answer,
  answer,
  clue,
  meaning: 'Проверенное значение слова.',
  category: 'общая лексика',
  difficulty: 2,
  source: {
    name: 'Тестовый словарный источник',
    url: 'https://example.org/dictionary/lemma',
    reference: 'Словарная статья: ' + answer,
    supports: ['spelling', 'meaning'],
    verifiedBy: 'lexicon-reviewer',
    verifiedAt: '2026-12-13T00:00:00.000Z',
    verified: true
  },
  editorialApproved: true,
    contentSafetyApproved: true,
  ...extra
});

test('normalization preserves display Ё and folds it only for identity', () => {
  assert.equal(normalizeLexeme(' берёза '), 'БЕРЁЗА');
  assert.equal(lexicalIdentity('БЕРЁЗА'), lexicalIdentity('БЕРЕЗА'));
});

test('accepts a fully approved Russian entry within 2–11 letters', () => {
  const result = validateLexiconRecord(approved(
    'КОМПАС',
    'Прибор, помогающий определить стороны света.'
  ));
  assert.equal(result.valid, true);
  assert.equal(result.eligibleForGeneration, true);
  assert.equal(result.record.length, 6);
});

test("supports a dedicated eleven-letter answer through generator adaptation", () => {
  const result = validateLexiconRecord(approved(
    "путешествие",
    "Длительная поездка с посещением разных мест."
  ));

  assert.equal(result.valid, true);
  assert.equal(result.record.length, 11);
  assert.equal(result.eligibleForGeneration, true);
  assert.equal(toGeneratorEntry(result.record).answer, "путешествие");
});

test('rejects one-letter, overlong, non-Russian and unapproved two-letter answers', () => {
  for (const answer of ['Я', 'ЭЛЕКТРОНИКААА', 'CAT', 'АБ']) {
    assert.equal(validateLexiconRecord(approved(answer, 'Подходящее описание слова.')).valid, false);
  }
});

test('allows only explicitly approved common two-letter standalone words', () => {
  assert.equal(validateLexiconRecord(approved('ЁЖ', 'Небольшое колючее животное.')).eligibleForGeneration, true);
  assert.equal(validateLexiconRecord(approved('ОН', 'Личное местоимение третьего лица.')).valid, false);
});

test('detects direct answer leakage after Е/Ё normalization', () => {
  const result = scoreClue('БЕРЕЗА — лиственное дерево.', 'БЕРЁЗА');
  assert.equal(result.leaksAnswer, true);
  assert.ok(result.warnings.includes('ANSWER_LEAKAGE'));
});


test('rejects invalid difficulty instead of silently clamping it', () => {
  for (const difficulty of [0, 6, -1, 2.5, '3']) {
    const result = validateLexiconRecord(approved(
      'КОМПАС',
      'Прибор, помогающий определить стороны света.',
      { difficulty }
    ));
    assert.equal(result.valid, false);
    assert.ok(result.errors.includes('DIFFICULTY_OUT_OF_RANGE'));
    assert.equal(result.record.difficulty, null);
  }
});

test('rejects a declared answer length that disagrees with the actual spelling', () => {
  const result = validateLexiconRecord(approved(
    'КОМПАС',
    'Прибор, помогающий определить стороны света.',
    { length: 5 }
  ));
  assert.equal(result.valid, false);
  assert.ok(result.errors.includes('DECLARED_ANSWER_LENGTH_MISMATCH'));
});

test('fails closed when the curated batch collection is missing or empty', () => {
  assert.deepEqual(auditCuratedBatches(null).batchIssues, [
    { batchNumber: null, code: 'BATCHES_MUST_BE_ARRAY' }
  ]);
  assert.deepEqual(auditCuratedBatches([]).batchIssues, [
    { batchNumber: null, code: 'BATCHES_MUST_NOT_BE_EMPTY' }
  ]);
});

test('flags missing or invalid curated batch identifiers and counts', () => {
  const audit = auditCuratedBatches([{ language: 'ru', records: [] }]);
  assert.deepEqual(audit.batchIssues, [
    { batchNumber: 1, code: 'BATCH_MUST_NOT_BE_EMPTY' },
    { batchNumber: 1, code: 'BATCH_NUMBER_INVALID', actual: null },
    { batchNumber: 1, code: 'BATCH_RECORD_COUNT_MISMATCH', declared: null, actual: 0 }
  ]);
});

test('reports curated batch metadata inconsistencies independently of word records', () => {
  const audit = auditCuratedBatches([{
    batch_number: 7,
    language: 'en',
    record_count: 2,
    records: [{
      answer: 'КОМПАС',
      clue: 'Прибор, помогающий определить стороны света.',
      length: 6,
      validation: { status: 'editorial_reviewed', checks: {
        russian_lemma: 'passed', spelling: 'passed', common_word: 'passed',
        answer_clue_match: 'passed', scanword_suitability: 'passed',
        unique_answer: 'passed', unique_clue: 'passed'
      }}
    }]
  }]);
  assert.deepEqual(audit.batchIssues, [
    { batchNumber: 7, code: 'BATCH_LANGUAGE_MUST_BE_RU', actual: 'en' },
    { batchNumber: 7, code: 'BATCH_RECORD_COUNT_MISMATCH', declared: 2, actual: 1 }
  ]);
});

test('detects inflected forms of approved two-letter answers', () => {
  assert.equal(scoreClue('Небольшое колючее животное, часто вспоминаемое как ежа.', 'ЁЖ').leaksAnswer, true);
  assert.equal(scoreClue('Способность человека мыслить и рассуждать, ума.', 'УМ').leaksAnswer, true);
});

test('validates short clues independently from full clues', () => {
  const leaked = validateLexiconRecord(approved(
    'КОМПАС',
    'Прибор для определения сторон света.',
    { clueShort: 'КОМПАС' }
  ));
  assert.equal(leaked.valid, false);
  assert.ok(leaked.errors.includes('SHORT_CLUE_ANSWER_LEAKAGE'));

  const inflected = validateLexiconRecord(approved(
    'КОМПАС',
    'Прибор для определения сторон света.',
    { clueShort: 'компасом' }
  ));
  assert.equal(inflected.valid, false);
  assert.ok(inflected.errors.includes('SHORT_CLUE_ANSWER_LEAKAGE'));

  const filler = validateLexiconRecord(approved(
    'КОМПАС',
    'Прибор для определения сторон света.',
    { clueShort: 'Первая буква — К.' }
  ));
  assert.equal(filler.valid, false);
  assert.ok(filler.errors.includes('SHORT_CLUE_USES_LETTER_POSITION_FILLER'));

  const fallback = validateLexiconRecord(approved(
    'КОМПАС',
    'Прибор для определения сторон света.',
    { clueShort: '   ' }
  ));
  assert.equal(fallback.record.clueShort, 'Прибор для определения сторон света.');

  const foreignShort = validateLexiconRecord(approved(
    'КОМПАС',
    'Прибор для определения сторон света.',
    { clueShort: 'Compass device' }
  ));
  assert.equal(foreignShort.valid, false);
  assert.ok(foreignShort.errors.includes('SHORT_CLUE_MUST_BE_RUSSIAN'));
});

test('rejects non-Russian clues and flags heavily mixed-script clues', () => {
  const english = validateLexiconRecord(approved(
    'КОМПАС',
    'A device used to determine direction.'
  ));
  assert.equal(english.valid, false);
  assert.ok(english.errors.includes('CLUE_MUST_BE_RUSSIAN'));

  const mixed = validateLexiconRecord(approved(
    'КОМПАС',
    'Прибор GPS device для определения направления.'
  ));
  assert.equal(mixed.valid, false);
  assert.ok(mixed.errors.includes('CLUE_LANGUAGE_MIXED_SCRIPT'));

  const abbreviation = validateLexiconRecord(approved(
    'КОМПАС',
    'Прибор GPS для определения сторон света.'
  ));
  assert.equal(abbreviation.errors.includes('CLUE_LANGUAGE_MIXED_SCRIPT'), false);
});

test('blocks inflected answer leakage and weak or mechanical clues', () => {
  const inflected = validateLexiconRecord(approved(
    'КОМПАС',
    'Путешественник ориентируется по компасом.'
  ));
  assert.equal(inflected.eligibleForGeneration, false);
  assert.ok(inflected.errors.includes('ANSWER_LEAKAGE'));

  const derivedAdjective = validateLexiconRecord(approved(
    'КОМПАС',
    'Компасный прибор для ориентирования на местности.'
  ));
  assert.equal(derivedAdjective.eligibleForGeneration, false);
  assert.ok(derivedAdjective.errors.includes('ANSWER_LEAKAGE'));

  const filler = validateLexiconRecord(approved(
    'КОМПАС',
    'Первая буква слова — К.'
  ));
  assert.equal(filler.eligibleForGeneration, false);
  assert.ok(filler.errors.includes('CLUE_USES_LETTER_POSITION_FILLER'));

  const weak = validateLexiconRecord(approved('КОМПАС', 'Коротко.'));
  assert.equal(weak.eligibleForGeneration, false);
  assert.ok(weak.errors.includes('CLUE_QUALITY_BELOW_THRESHOLD'));
});

test('rejects non-HTTPS and malformed lexical source audit evidence', () => {
  const validSource = approved(
    'КОМПАС',
    'Прибор, помогающий определить стороны света.'
  ).source;
  const invalidSources = [
    { ...validSource, url: 'http://example.org/dictionary/kompas' },
    { ...validSource, url: 'https://example.org/' },
    { ...validSource, url: 'https://reviewer:secret@example.org/dictionary/kompas' },
    { ...validSource, reference: '' },
    { ...validSource, verifiedBy: '' },
    { ...validSource, verifiedAt: 'not-a-date' },
    { ...validSource, verifiedAt: '2026-12-13T00:00:00Z' }
  ];
  for (const source of invalidSources) {
    const result = validateLexiconRecord(approved(
      'КОМПАС',
      'Прибор, помогающий определить стороны света.',
      { source }
    ));
    assert.equal(result.eligibleForGeneration, false);
    assert.ok(result.warnings.includes('LEXICAL_SOURCE_NOT_VERIFIED'));
  }
});

test('does not combine verified spelling with unverified meaning evidence', () => {
  const base = approved('КОМПАС', 'Прибор, помогающий определить стороны света.');
  const sources = [
    { ...base.source, supports: ['spelling'] },
    {
      ...base.source,
      name: 'Unverified explanatory source',
      supports: ['meaning'],
      verified: false
    }
  ];
  const result = validateLexiconRecord(approved(
    'КОМПАС',
    'Прибор, помогающий определить стороны света.',
    { source: null, sources }
  ));
  assert.equal(result.eligibleForGeneration, false);
  assert.ok(result.warnings.includes('LEXICAL_SOURCE_NOT_VERIFIED'));
});

test('accepts separate verified spelling and explanatory meaning sources', () => {
  const base = approved('КОМПАС', 'Прибор, помогающий определить стороны света.');
  const sources = [
    { ...base.source, name: 'Академос', supports: ['spelling'] },
    {
      ...base.source,
      name: 'Толковый словарь',
      url: 'https://example.org/explanatory/kompas',
      reference: 'Статья: КОМПАС, значение 1',
      supports: ['meaning']
    }
  ];
  const result = validateLexiconRecord(approved(
    'КОМПАС',
    'Прибор, помогающий определить стороны света.',
    { source: null, sources }
  ));
  assert.equal(result.eligibleForGeneration, true);
  assert.equal(result.record.sources.length, 2);
});

test('does not accept a verified flag without reviewer identity and timestamp', () => {
  const result = validateLexiconRecord(approved(
    'КОМПАС',
    'Прибор, помогающий определить стороны света.',
    { source: {
      name: 'Академический словарь',
      url: 'https://example.org/dictionary/kompas',
      reference: 'Статья: КОМПАС',
      supports: ['spelling', 'meaning'],
      verified: true
    }}
  ));
  assert.equal(result.eligibleForGeneration, false);
  assert.ok(result.warnings.includes('LEXICAL_SOURCE_NOT_VERIFIED'));
});

test('explicit pending status overrides a legacy approval boolean', () => {
  const result = validateLexiconRecord(approved(
    'КОМПАС',
    'Прибор, помогающий определить стороны света.',
    { contentSafetyStatus: 'pending' }
  ));
  assert.equal(result.eligibleForGeneration, false);
  assert.equal(result.record.contentSafetyApproved, false);
  assert.ok(result.warnings.includes('CONTENT_SAFETY_REVIEW_REQUIRED'));
});

test('distinguishes rejected and invalid content-safety review states', () => {
  const rejected = validateLexiconRecord(approved(
    'КОМПАС',
    'Прибор, помогающий определить стороны света.',
    { contentSafetyStatus: 'rejected' }
  ));
  assert.equal(rejected.valid, false);
  assert.equal(rejected.record.contentSafetyStatus, 'rejected');
  assert.ok(rejected.errors.includes('CONTENT_SAFETY_REJECTED'));

  const invalid = validateLexiconRecord(approved(
    'КОМПАС',
    'Прибор, помогающий определить стороны света.',
    { contentSafetyStatus: 'unknown' }
  ));
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.includes('CONTENT_SAFETY_STATUS_INVALID'));
});

test('keeps records pending until content-safety review is explicitly approved', () => {
  const result = validateLexiconRecord(approved(
    'КОМПАС',
    'Прибор, помогающий определить стороны света.',
    { contentSafetyApproved: false }
  ));
  assert.equal(result.valid, true);
  assert.equal(result.eligibleForGeneration, false);
  assert.ok(result.warnings.includes('CONTENT_SAFETY_REVIEW_REQUIRED'));
});

test('keeps records pending when definition or difficulty metadata is missing', () => {
  const missingMeaning = validateLexiconRecord(approved(
    'КОМПАС',
    'Прибор, помогающий определить стороны света.',
    { meaning: '' }
  ));
  assert.equal(missingMeaning.valid, true);
  assert.equal(missingMeaning.eligibleForGeneration, false);
  assert.ok(missingMeaning.warnings.includes('MEANING_MISSING'));

  const nonTextMeaning = validateLexiconRecord(approved(
    'КОМПАС',
    'Прибор, помогающий определить стороны света.',
    { meaning: 12345 }
  ));
  assert.equal(nonTextMeaning.eligibleForGeneration, false);
  assert.equal(nonTextMeaning.record.meaning, '');
  assert.ok(nonTextMeaning.warnings.includes('MEANING_MISSING'));

  const missingDifficulty = validateLexiconRecord(approved(
    'КОМПАС',
    'Прибор, помогающий определить стороны света.',
    { difficulty: null }
  ));
  assert.equal(missingDifficulty.valid, true);
  assert.equal(missingDifficulty.eligibleForGeneration, false);
  assert.ok(missingDifficulty.warnings.includes('DIFFICULTY_REQUIRES_REVIEW'));
});

test('requires both spelling and meaning evidence scopes', () => {
  const spellingOnly = validateLexiconRecord(approved(
    'КОМПАС',
    'Прибор, помогающий определить стороны света.',
    { source: {
      name: 'Академос',
      url: 'https://orfo.ruslang.ru/search/word',
      reference: 'Статья: КОМПАС',
      supports: ['spelling'],
      verifiedBy: 'lexicon-reviewer',
      verifiedAt: '2026-12-13T00:00:00.000Z',
      verified: true
    }}
  ));
  assert.equal(spellingOnly.eligibleForGeneration, false);
  assert.ok(spellingOnly.warnings.includes('LEXICAL_SOURCE_NOT_VERIFIED'));

  const complete = validateLexiconRecord(approved(
    'КОМПАС',
    'Прибор, помогающий определить стороны света.'
  ));
  assert.equal(complete.eligibleForGeneration, true);
});

test('does not trust a source flag without a traceable HTTPS citation', () => {
  const result = validateLexiconRecord({
    answer: 'КОМПАС',
    clue: 'Прибор, помогающий определить стороны света.',
    source: { name: 'Словарь', verified: true }
  });
  assert.equal(result.eligibleForGeneration, false);
  assert.ok(result.warnings.includes('LEXICAL_SOURCE_NOT_VERIFIED'));
});

test('keeps unverified or unreviewed records pending, not production-approved', () => {
  const result = validateLexiconRecord({
    answer: 'КОМПАС',
    clue: 'Прибор, помогающий определить стороны света.'
  });
  assert.equal(result.valid, true);
  assert.equal(result.eligibleForGeneration, false);
  assert.ok(result.warnings.includes('LEXICAL_SOURCE_NOT_VERIFIED'));
});

test('deduplicates Е/Ё and rejects same clue for different answers', () => {
  const result = prepareLexicon([
    approved('БЕРЁЗА', 'Лиственное дерево с белой корой.'),
    approved('БЕРЕЗА', 'Дерево, часто встречающееся в российских лесах.'),
    approved('ДУБ', 'Лиственное дерево с крепкой древесиной.'),
    approved('СОСНА', 'Лиственное дерево с крепкой древесиной.'),
    approved('КЛЁН', 'Лиственное дерево с характерными лопастными листьями.')
  ]);
  assert.equal(result.stats.accepted, 3);
  assert.equal(result.rejected.length, 2);
  assert.deepEqual(result.rejected.map(item => item.errors[0]), [
    'DUPLICATE_ANSWER_E_OR_YO',
    'DUPLICATE_CLUE_FOR_DIFFERENT_ANSWER'
  ]);
});

test('rejects whitespace inside an answer instead of silently joining words', () => {
  const result = validateLexiconRecord(approved('СНЕЖНЫЙ ДЕНЬ', 'Погодное явление зимнего сезона.'));
  assert.equal(result.valid, false);
  assert.ok(result.errors.includes('ANSWER_MUST_BE_SINGLE_WORD'));
});

test('accepts question as a fallback field in curated records', () => {
  const adapted = adaptCuratedEntry({
    answer: 'КОМПАС',
    question: 'Прибор для определения сторон света.',
    meaning: 'Устройство для определения сторон света.',
    difficulty: 3
  }, 5, 1);
  assert.equal(adapted.clue, 'Прибор для определения сторон света.');
  assert.equal(adapted.clueShort, 'Прибор для определения сторон света.');
});

test('preserves content-safety approval in production-schema adaptation', () => {
  const adapted = adaptProductionEntry({
    answer: 'КОМПАС',
    clue: 'Прибор для определения сторон света.',
    contentSafetyApproved: true
  });
  assert.equal(adapted.contentSafetyApproved, true);
  assert.equal(adapted.contentSafetyStatus, 'approved');
  assert.equal(adapted.contentSafetyStatus, 'approved');
});

test('preserves per-record source evidence when adapting curated entries', () => {
  const sources = [{
    name: 'Academic dictionary',
    url: 'https://example.org/dictionary/kompas',
    reference: 'Headword: КОМПАС',
    supports: ['spelling'],
    verifiedBy: 'lexicon-reviewer',
    verifiedAt: '2026-12-13T00:00:00.000Z',
    verified: true
  }];
  const adapted = adaptCuratedEntry({
    answer: 'КОМПАС',
    clue: 'Прибор для определения сторон света.',
    clueShort: 'Прибор сторон света.',
    contentSafetyApproved: true,
    meaning: 'Устройство для определения сторон света.',
    difficulty: 3,
    imageKey: 'compass-icon',
    image: { key: 'compass-icon' },
    sources,
    validation: { status: 'editorial_reviewed', checks: {
      russian_lemma: 'passed',
      spelling: 'passed',
      common_word: 'passed',
      answer_clue_match: 'passed',
      scanword_suitability: 'passed',
      unique_answer: 'passed',
      unique_clue: 'passed'
    }}
  }, 4, 2);
  assert.deepEqual(adapted.sources, sources);
  assert.equal(adapted.source, null);
  assert.equal(adapted.contentSafetyApproved, true);
  assert.equal(adapted.meaning, 'Устройство для определения сторон света.');
  assert.equal(adapted.difficulty, 3);
  assert.equal(adapted.clueShort, 'Прибор сторон света.');
  assert.equal(adapted.type, 'image');
  assert.equal(adapted.imageKey, 'compass-icon');
  assert.deepEqual(adapted.image, { key: 'compass-icon' });
});

test('adapts the live QQCross schema without inventing verification', () => {
  const adapted = adaptProductionEntry({
    id: 'legacy_1',
    answer: 'КОМПАС',
    question: 'Прибор для определения сторон света.',
    clueShort: 'Прибор для ориентирования.',
    logic: true,
    imageKey: null
  });
  assert.equal(adapted.clue, 'Прибор для определения сторон света.');
  assert.equal(adapted.editorialApproved, false);
  assert.equal(adapted.source, null);
  const audit = auditProductionLexicon([{
    answer: 'КОМПАС',
    question: 'Прибор для определения сторон света.'
  }]);
  assert.equal(audit.stats.pending, 1);
  assert.equal(audit.stats.accepted, 0);
  assert.ok(audit.pending[0].reviewWarnings.includes('LEXICAL_SOURCE_NOT_VERIFIED'));
});

test('audits both curated batches against the strict production contract', () => {
  const batches = [
    'scanword-curated-batch-001.json',
    'scanword-curated-batch-002.json'
  ].map(file => JSON.parse(readFileSync(new URL(`../../data/${file}`, import.meta.url), 'utf8')));
  const audit = auditCuratedBatches(batches);
  assert.deepEqual(audit.batchIssues, []);
  assert.equal(audit.stats.input, 251);
  assert.equal(audit.stats.accepted, 0);
  assert.equal(audit.stats.pending, 249);
  assert.equal(audit.stats.rejected, 2);
  assert.deepEqual(audit.rejected.map(item => item.errors[0]), [
    'ANSWER_LENGTH_OUT_OF_RANGE',
    'ANSWER_LENGTH_OUT_OF_RANGE'
  ]);
  assert.ok(audit.pending.every(item => item.editorialApproved === true));
  assert.ok(audit.pending.every(item => item.sourceVerified === false));
  assert.equal(audit.pending.filter(item => item.frequencyEvidence?.status === 'matched').length, 235);
  assert.equal(audit.pending.filter(item => item.frequencyEvidence?.status === 'not_found_in_top_50000').length, 14);
  assert.ok(audit.pending.every(item => item.frequencyEvidence?.source_blob_sha === 'd5f2859aeadb6d8fb2db3846bb78b7bfd3e4aef4'));
  assert.equal(audit.rejected.find(item => item.answer === 'ОГНЕТУШИТЕЛЬ').frequencyEvidence.status, 'matched');
  assert.equal(audit.rejected.find(item => item.answer === 'СОЛНЦЕЗАЩИТА').frequencyEvidence.status, 'not_found_in_top_50000');
});

test('preserves image variants through the production adapter', () => {
  const imageRecord = approved(
    'КОМПАС',
    'Прибор для определения сторон света.',
    {
      imageKey: 'compass-icon',
      image: { key: 'compass-icon', alt: 'Компас' },
      type: 'image'
    }
  );
  const audit = prepareLexicon([imageRecord]);
  const [entry] = toGeneratorDictionary(audit);
  assert.equal(entry.type, 'image');
  assert.equal(entry.imageKey, 'compass-icon');
  assert.deepEqual(entry.image, { key: 'compass-icon', alt: 'Компас' });
  const parsed = prepareDictionary([entry]);
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.entries[0].type, 'image');
});

test('converts only eligible records to the current generator dictionary shape', () => {
  const valid = approved('КОМПАС', 'Прибор для определения сторон света.', {
    clueShort: 'Прибор для ориентирования.',
    imageKey: 'compass_asset',
    logic: true,
    category: 'техника'
  });
  const audit = prepareLexicon([valid]);
  const generated = toGeneratorDictionary(audit);
  const [entry] = generated;
  const productionAudit = prepareDictionary(generated);
  assert.equal(productionAudit.stats.accepted, 1);
  assert.equal(productionAudit.errors.length, 0);
  assert.equal(productionAudit.entries[0].question, valid.clue);
  assert.equal(entry.answer, 'КОМПАС');
  assert.equal(entry.question, valid.clue);
  assert.equal(entry.clueShort, valid.clueShort);
  assert.equal(entry.imageKey, 'compass_asset');
  assert.equal(entry.logic, true);
  assert.equal(entry.type, 'image');
  assert.deepEqual(entry.tags, ['техника']);
  const pendingAudit = prepareLexicon([{
    answer: 'КОМПАС',
    clue: 'Прибор для определения сторон света.'
  }]);
  assert.deepEqual(toGeneratorDictionary(pendingAudit), []);
  assert.throws(() => toGeneratorEntry(pendingAudit.pending[0]), /eligible/);
  assert.throws(() => toGeneratorEntry({
    id: 'forged',
    answer: 'КОМПАС',
    clue: 'Прибор, помогающий определить стороны света.',
    meaning: 'Определение добавлено вручную.',
    category: 'общая лексика',
    difficulty: 2,
    editorialApproved: true,
    eligibleForGeneration: true
  }), /complete production gate/);

  const forgedShortClue = approved(
    'КОМПАС',
    'Прибор, помогающий определить стороны света.',
    { clueShort: 'КОМПАС' }
  );
  forgedShortClue.eligibleForGeneration = true;
  assert.throws(() => toGeneratorEntry(forgedShortClue), /complete production gate/);

  const forgedRejectedSafety = approved(
    'КОМПАС',
    'Прибор, помогающий определить стороны света.',
    { contentSafetyStatus: 'rejected' }
  );
  forgedRejectedSafety.eligibleForGeneration = true;
  assert.throws(() => toGeneratorEntry(forgedRejectedSafety), /complete production gate/);
});

test('frequency corpus evidence is retained but never substitutes for dictionary verification', () => {
  const result = validateLexiconRecord(approved('КОМПАС', 'Прибор для определения сторон света.', {
    frequencyEvidence: { status: 'matched', dataset: 'DetCorpus 50,000 Russian lemmas' },
    source: null,
    sources: []
  }));
  assert.equal(result.record.frequencyEvidence.status, 'matched');
  assert.equal(result.eligibleForGeneration, false);
  assert.ok(result.warnings.includes('LEXICAL_SOURCE_NOT_VERIFIED'));
});

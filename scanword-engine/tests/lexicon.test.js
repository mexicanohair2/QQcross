import test from 'node:test';
import assert from 'node:assert/strict';
import {
  lexicalIdentity,
  normalizeLexeme,
  prepareLexicon,
  scoreClue,
  validateLexiconRecord
} from '../src/lexicon.js';

const approved = (answer, clue, extra = {}) => ({
  id: answer,
  answer,
  clue,
  meaning: 'Проверенное значение слова.',
  category: 'общая лексика',
  difficulty: 2,
  source: { name: 'Тестовый словарный источник', verified: true },
  editorialApproved: true,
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

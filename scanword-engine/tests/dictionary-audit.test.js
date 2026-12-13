import test from 'node:test';
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
import { classifyDictionaryBatch } from '../src/dictionary-audit.js';

const source = {
  sourceUrl: 'https://example.org/dictionary-entry',
  license: 'CC-BY-4.0',
  retrievedAt: '2026-12-13'
};
const review = {
  status: 'verified',
  reviewedBy: 'human-reviewer',
  reviewedAt: '2026-12-13',
  evidence: 'Checked against the cited dictionary entry.'
};

test('separates all five batch states without auto-verifying candidates', () => {
  const batch = [
    { id: 'verified', answer: 'КОМПАС', clue: 'Прибор для определения сторон света.', ...source, semanticReview: review },
    { id: 'candidate', answer: 'ФОНАРЬ', clue: 'Переносной источник искусственного света.', ...source },
    { id: 'quarantine', answer: 'ПАРУС', clue: 'Полотно для движения судна за счёт ветра.' },
    { id: 'revision', answer: 'КРАН', clue: 'Устройство.' , ...source },
    { id: 'rejected', answer: 'А', clue: 'Первая буква алфавита.', ...source, semanticReview: review }
  ];
  const result = classifyDictionaryBatch(batch, { batchId: 'fixture-001' });
  assert.equal(result.batchId, 'fixture-001');
  assert.deepEqual(result.counts, {
    verified: 1,
    candidate: 1,
    needs_revision: 1,
    quarantine: 1,
    rejected: 1
  });
  assert.equal(result.records.find(item => item.id === 'verified').status, 'verified');
  assert.equal(result.records.find(item => item.id === 'candidate').status, 'candidate');
  assert.ok(result.records.find(item => item.id === 'candidate').reasons.includes('SEMANTIC_REVIEW_REQUIRED'));
  assert.ok(result.records.find(item => item.id === 'quarantine').reasons.includes('MISSING_SOURCE_OR_LICENSE_EVIDENCE'));
  assert.ok(result.records.find(item => item.id === 'revision').reasons.includes('SHORT_QUESTION_REVIEW'));
  assert.equal(result.records.find(item => item.id === 'rejected').status, 'rejected');
});

test('flags ambiguous shared clues while allowing distinct picture prompts', () => {
  const result = classifyDictionaryBatch([
    { answer: 'КОТ', clue: 'Кто живёт дома и ловит мышей?', ...source },
    { answer: 'ЛИСА', clue: 'Кто живёт дома и ловит мышей?', ...source },
    { answer: 'ЯБЛОКО', clue: 'Что изображено на картинке?', imageKey: 'apple', ...source },
    { answer: 'БАНАН', clue: 'Что изображено на картинке?', imageKey: 'banana', ...source }
  ]);
  assert.equal(result.records[0].status, 'needs_revision');
  assert.equal(result.records[1].status, 'needs_revision');
  assert.equal(result.records[2].status, 'candidate');
  assert.equal(result.records[3].status, 'candidate');
});

test('production dictionary records without source/licence and human review are never marked verified', async () => {
  const { readFileSync } = await import('node:fs');
  const { resolve } = await import('node:path');
  const dictionary = JSON.parse(readFileSync(resolve(here, '../../data/scanword-dictionary.json'), 'utf8'));
  const result = classifyDictionaryBatch(dictionary);
  assert.equal(result.inputRecords, dictionary.length);
  assert.equal(result.counts.verified, 0);
  assert.ok(result.counts.quarantine > 0);
  assert.ok(result.counts.rejected > 0);
  assert.ok(result.counts.needs_revision > 0);
});

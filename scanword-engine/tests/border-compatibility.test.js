import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyzeMandatoryBorderCompatibility } from '../src/generator.js';

const dictionary = JSON.parse(readFileSync(new URL('../../data/scanword-dictionary.json', import.meta.url), 'utf8'));

test('current dictionary has at least one necessary v2.3 mandatory-border combination', () => {
  const result = analyzeMandatoryBorderCompatibility(dictionary);
  assert.equal(result.necessaryStartFeasible, true, JSON.stringify(result));
  assert.ok(result.orderedPairsWithViableLeftPrefixes > 0);
  assert.ok(result.firstCompatibleCandidate);
});

test('mandatory-border preflight rejects a dictionary without 11-letter entries', () => {
  const result = analyzeMandatoryBorderCompatibility([
    { id: 'cat', answer: 'КОТ', clue: 'Домашнее животное из семейства кошачьих.' },
    { id: 'forest', answer: 'ЛЕС', clue: 'Большая территория с деревьями.' }
  ]);
  assert.equal(result.necessaryStartFeasible, false);
  assert.equal(result.uniqueElevenLetterAnswers, 0);
});

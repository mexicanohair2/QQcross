import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyzeMandatoryBorderCompatibility } from '../src/generator.js';

const dictionary = JSON.parse(readFileSync(new URL('../../data/scanword-dictionary.json', import.meta.url), 'utf8'));

test('mandatory-border preflight checks all eleven left-border prefixes for every vetted topology', () => {
  const result = analyzeMandatoryBorderCompatibility(dictionary);
  assert.equal(result.topologyLeftBorderCompatibility.length, 4);
  assert.ok(result.topologyLeftBorderCompatibility.every(item => item.leftBorderAnswerLengths.length === 11));
  const hasTopologyCompatiblePair = result.topologyLeftBorderCompatibility.some(
    item => item.compatibleMandatoryPairs > 0
  );
  assert.equal(
    result.necessaryStartFeasible,
    result.orderedPairsWithViableLeftPrefixes > 0 && hasTopologyCompatiblePair
  );
});

test('mandatory-border preflight rejects a dictionary without 11-letter entries', () => {
  const result = analyzeMandatoryBorderCompatibility([
    { id: 'cat', answer: 'КОТ', clue: 'Домашнее животное из семейства кошачьих.' },
    { id: 'forest', answer: 'ЛЕС', clue: 'Большая территория с деревьями.' }
  ]);
  assert.equal(result.necessaryStartFeasible, false);
  assert.equal(result.uniqueElevenLetterAnswers, 0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { solveSlotsCsp } from '../src/csp.js';

function entry(id, answer, question) {
  return { id, answer, clue: question };
}

function slot(id, first, last, coordinates, forwardDirection, reverseDirection) {
  const forward = coordinates.map(point => ({ ...point }));
  const reverse = [...coordinates].reverse().map(point => ({ ...point }));
  return {
    id,
    length: coordinates.length,
    endpoints: [{ ...first }, { ...last }],
    coordinates: forward,
    directionOptions: [
      { clueCell: { ...first }, terminalCell: { ...last }, direction: forwardDirection, coordinates: forward },
      { clueCell: { ...last }, terminalCell: { ...first }, direction: reverseDirection, coordinates: reverse }
    ]
  };
}

test('AC-3 detects incompatible crossing domains before backtracking', () => {
  const horizontal = slot('horizontal-ac3', { row: 2, col: 1 }, { row: 2, col: 5 }, [
    { row: 2, col: 2 }, { row: 2, col: 3 }, { row: 2, col: 4 }
  ], 'right', 'left');
  const vertical = slot('vertical-ac3', { row: 0, col: 3 }, { row: 4, col: 3 }, [
    { row: 1, col: 3 }, { row: 2, col: 3 }, { row: 3, col: 3 }
  ], 'down', 'up');

  const result = solveSlotsCsp([horizontal, vertical], [
    entry('horizontal-only', 'КОТ', 'Домашнее животное из семейства кошачьих.'),
    entry('vertical-only', 'ЛЕС', 'Большая территория, покрытая деревьями.')
  ], {
    seed: 101,
    requiredImageCount: 0,
    minimumLogicClueCells: 0,
    requireEveryClueStarts: false,
    maxNodes: 100,
    maxTimeMs: 1000
  });

  assert.equal(result.ok, false);
  assert.equal(result.reason, 'NO_CSP_SOLUTION');
  assert.equal(result.lastDeadEnd.reason, 'AC3_EMPTY_DOMAIN');
  assert.equal(result.arcConsistency.enabled, true);
  assert.equal(result.arcConsistency.contradiction, true);
  assert.ok(result.arcConsistency.removedValues > 0);
});

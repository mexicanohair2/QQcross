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
    allowedDirections: ['right', 'down'],
    allowedEntryIdsBySlot: new Map([
      ['horizontal-ac3', new Set(['horizontal-only'])],
      ['vertical-ac3', new Set(['vertical-only'])]
    ]),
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


test('AC-3 retains supported crossing placements and the MRV search completes', () => {
  const horizontal = slot('horizontal-supported', { row: 2, col: 1 }, { row: 2, col: 5 }, [
    { row: 2, col: 2 }, { row: 2, col: 3 }, { row: 2, col: 4 }
  ], 'right', 'left');
  const vertical = slot('vertical-supported', { row: 0, col: 3 }, { row: 4, col: 3 }, [
    { row: 1, col: 3 }, { row: 2, col: 3 }, { row: 3, col: 3 }
  ], 'down', 'up');

  const result = solveSlotsCsp([horizontal, vertical], [
    entry('horizontal-supported-word', 'КОТ', 'Домашнее животное из семейства кошачьих.'),
    entry('vertical-supported-word', 'СОН', 'Состояние отдыха сновидца.')
  ], {
    seed: 102,
    requiredImageCount: 0,
    minimumLogicClueCells: 0,
    requireEveryClueStarts: false,
    allowedDirections: ['right', 'down'],
    maxNodes: 100,
    maxTimeMs: 1000
  });

  assert.equal(result.ok, true);
  assert.equal(result.arcConsistency.enabled, true);
  assert.equal(result.arcConsistency.contradiction, false);
  assert.ok(result.arcConsistency.remainingDomainValues > 0);
  assert.equal(result.words.length, 2);
  assert.equal(result.words[0].direction, 'right');
  assert.equal(result.words[1].direction, 'down');
});


test('AC-3 prunes unsupported values from the live MRV candidate lists', () => {
  const horizontal = slot('horizontal-pruned', { row: 2, col: 1 }, { row: 2, col: 5 }, [
    { row: 2, col: 2 }, { row: 2, col: 3 }, { row: 2, col: 4 }
  ], 'right', 'left');
  const vertical = slot('vertical-pruned', { row: 0, col: 3 }, { row: 4, col: 3 }, [
    { row: 1, col: 3 }, { row: 2, col: 3 }, { row: 3, col: 3 }
  ], 'down', 'up');

  const result = solveSlotsCsp([horizontal, vertical], [
    entry('horizontal-good', 'КОТ', 'Домашнее животное из семейства кошачьих.'),
    entry('horizontal-bad', 'ЛЕС', 'Большая территория, покрытая деревьями.'),
    entry('vertical-good', 'СОН', 'Состояние отдыха сновидца.')
  ], {
    seed: 103,
    requiredImageCount: 0,
    minimumLogicClueCells: 0,
    requireEveryClueStarts: false,
    allowedDirections: ['right', 'down'],
    allowedEntryIdsBySlot: new Map([
      ['horizontal-pruned', new Set(['horizontal-good', 'horizontal-bad'])],
      ['vertical-pruned', new Set(['vertical-good'])]
    ]),
    maxNodes: 100,
    maxTimeMs: 1000
  });

  assert.equal(result.ok, true);
  assert.equal(result.arcConsistency.enabled, true);
  assert.equal(result.arcConsistency.contradiction, false);
  assert.equal(result.arcConsistency.removedValues, 1);
  assert.equal(result.words.find(word => word.id === 'w1').answer, 'КОТ');
  assert.equal(result.nodes, 3, 'only the two selected placements and the completed state are visited');
});


test('AC-3 detects a specialized 11-letter answer competing for the same clue cell', () => {
  const specialCoordinates = Array.from({ length: 11 }, (_, index) => ({
    row: index + 1,
    col: 1
  }));
  const special = {
    id: 'special-eleven',
    special: 'ELEVEN_LETTER_BOTTOM_BOUNDARY',
    length: 11,
    endpoints: [
      { row: 0, col: 1 },
      { row: 12, col: 1, boundary: true }
    ],
    coordinates: specialCoordinates,
    directionOptions: [{
      clueCell: { row: 0, col: 1 },
      terminalCell: { row: 12, col: 1, boundary: true },
      direction: 'down',
      coordinates: specialCoordinates
    }]
  };
  const horizontal = slot('horizontal-shared-clue', { row: 0, col: 1 }, { row: 0, col: 5 }, [
    { row: 0, col: 2 }, { row: 0, col: 3 }, { row: 0, col: 4 }
  ], 'right', 'left');

  const result = solveSlotsCsp([special, horizontal], [
    entry('special-eleven-entry', 'ЭЛЕКТРОНИКА', 'Область техники, связанная с электронными устройствами.'),
    entry('horizontal-entry', 'КОТ', 'Домашнее животное из семейства кошачьих.')
  ], {
    seed: 104,
    requiredImageCount: 0,
    minimumLogicClueCells: 0,
    requireEveryClueStarts: false,
    allowedDirections: ['right', 'down'],
    allowedEntryIdsBySlot: new Map([
      ['special-eleven', new Set(['special-eleven-entry'])],
      ['horizontal-shared-clue', new Set(['horizontal-entry'])]
    ]),
    maxNodes: 100,
    maxTimeMs: 1000
  });

  assert.equal(result.ok, false);
  assert.equal(result.reason, 'NO_CSP_SOLUTION');
  assert.equal(result.arcConsistency.enabled, true);
  assert.equal(result.arcConsistency.contradiction, true);
  assert.equal(result.lastDeadEnd.reason, 'AC3_EMPTY_DOMAIN');
});


test('AC-3 preserves a compatible special boundary answer and its crossing word', () => {
  const specialCoordinates = Array.from({ length: 11 }, (_, index) => ({
    row: index + 1,
    col: 1
  }));
  const special = {
    id: 'special-compatible',
    special: 'ELEVEN_LETTER_BOTTOM_BOUNDARY',
    length: 11,
    endpoints: [
      { row: 0, col: 1 },
      { row: 12, col: 1, boundary: true }
    ],
    coordinates: specialCoordinates,
    directionOptions: [{
      clueCell: { row: 0, col: 1 },
      terminalCell: { row: 12, col: 1, boundary: true },
      direction: 'down',
      coordinates: specialCoordinates
    }]
  };
  const horizontal = slot('horizontal-special-crossing', { row: 1, col: 0 }, { row: 1, col: 4 }, [
    { row: 1, col: 1 }, { row: 1, col: 2 }, { row: 1, col: 3 }
  ], 'right', 'left');

  const result = solveSlotsCsp([special, horizontal], [
    entry('special-compatible-entry', 'ЭЛЕКТРОНИКА', 'Область техники, связанная с электронными устройствами.'),
    entry('horizontal-compatible-entry', 'ЭРА', 'Период времени, отмеченный важными событиями.')
  ], {
    seed: 105,
    requiredImageCount: 0,
    minimumLogicClueCells: 0,
    requireEveryClueStarts: false,
    allowedDirections: ['right', 'down'],
    allowedEntryIdsBySlot: new Map([
      ['special-compatible', new Set(['special-compatible-entry'])],
      ['horizontal-special-crossing', new Set(['horizontal-compatible-entry'])]
    ]),
    maxNodes: 100,
    maxTimeMs: 1000
  });

  assert.equal(result.ok, true);
  assert.equal(result.arcConsistency.enabled, true);
  assert.equal(result.arcConsistency.contradiction, false);
  assert.equal(result.words[0].answer, 'ЭЛЕКТРОНИКА');
  assert.equal(result.words[1].answer, 'ЭРА');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeRequiredBorderFeasibility, deriveWordSlots, getAnswerCoordinates, validateTopology } from '../src/topology.js';
import { generateTopology, getTopologyScaffolds } from '../src/topology-builder.js';

function makeGrid() {
  return Array.from({ length: 12 }, (_, row) => Array.from({ length: 8 }, (_, col) => ({
    row,
    col,
    type: row === 0 && col === 0 ? 'corner' : 'letter',
    letter: row === 0 && col === 0 ? null : 'А',
    questionIds: [],
    wordIds: []
  })));
}

function setQuestion(grid, row, col) {
  grid[row][col] = {
    row, col, type: 'question', letter: null,
    questionIds: ['q-' + row + '-' + col], wordIds: []
  };
}

function gridFromRows(rows) {
  const grid = makeGrid();
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 8; col++) {
      if (rows[row][col] === '#') setQuestion(grid, row, col);
    }
  }
  return grid;
}

test('derives only forward horizontal slots from the owning question', () => {
  const grid = makeGrid();
  setQuestion(grid, 1, 0);
  setQuestion(grid, 1, 4);

  const result = deriveWordSlots(grid);
  const slot = result.slots.find(item => item.axis === 'horizontal' && item.clueCell.row === 1 && item.clueCell.col === 0);

  assert.ok(slot);
  assert.equal(slot.length, 3);
  assert.equal(slot.directionOptions.length, 1);
  assert.equal(slot.directionOptions[0].direction, 'right');
  assert.deepEqual(slot.coordinates, [
    { row: 1, col: 1 },
    { row: 1, col: 2 },
    { row: 1, col: 3 }
  ]);
});

test('derives only forward vertical slots and recognizes the first mandatory 11-letter path', () => {
  const grid = makeGrid();
  setQuestion(grid, 0, 1);
  const result = deriveWordSlots(grid);
  const slot = result.slots.find(item => item.axis === 'vertical' && item.clueCell.row === 0 && item.clueCell.col === 1);

  assert.ok(slot);
  assert.equal(slot.length, 11);
  assert.equal(slot.directionOptions.length, 1);
  assert.equal(slot.directionOptions[0].direction, 'down');
  assert.equal(slot.special, 'ELEVEN_LETTER_BOTTOM_BOUNDARY');
  assert.deepEqual(slot.coordinates[0], { row: 1, col: 1 });
  assert.deepEqual(slot.coordinates[10], { row: 11, col: 1 });
});

test('recognizes ordinary right and bottom boundary runs without legacy exceptions', () => {
  const grid = makeGrid();
  setQuestion(grid, 3, 0);
  setQuestion(grid, 0, 5);
  const result = deriveWordSlots(grid);

  const horizontal = result.slots.find(slot => slot.clueCell.row === 3 && slot.clueCell.col === 0);
  const vertical = result.slots.find(slot => slot.axis === 'vertical' && slot.clueCell.row === 0 && slot.clueCell.col === 5);
  assert.equal(horizontal.length, 7);
  assert.equal(horizontal.special, 'BOARD_BOUNDARY');
  assert.deepEqual(horizontal.terminalCell, { row: 3, col: 8, boundary: true });
  assert.equal(vertical.length, 11);
  assert.equal(vertical.special, 'BOARD_BOUNDARY');
  assert.deepEqual(vertical.terminalCell, { row: 12, col: 5, boundary: true });
});

test('does not create a word from a one-letter gap', () => {
  const grid = makeGrid();
  setQuestion(grid, 2, 0);
  setQuestion(grid, 2, 2);
  const result = deriveWordSlots(grid);
  assert.equal(result.slots.some(slot => slot.axis === 'horizontal' && slot.clueCell.row === 2 && slot.clueCell.col === 0), false);
  assert.ok(result.warnings.some(warning => warning.type === 'SINGLE_LETTER_GAP'));
});

test('answer coordinates allow only RIGHT and DOWN', () => {
  assert.deepEqual(getAnswerCoordinates({ row: 2, col: 2 }, 'right', 2), [
    { row: 2, col: 3 }, { row: 2, col: 4 }
  ]);
  assert.deepEqual(getAnswerCoordinates({ row: 2, col: 2 }, 'down', 2), [
    { row: 3, col: 2 }, { row: 4, col: 2 }
  ]);
  assert.equal(getAnswerCoordinates({ row: 2, col: 2 }, 'left', 2), null);
  assert.equal(getAnswerCoordinates({ row: 2, col: 2 }, 'up', 2), null);
  assert.equal(getAnswerCoordinates({ row: 0, col: 7 }, 'right', 2), null);
});

test('the v2.3 border preflight requires both top anchors and the full left border', () => {
  const result = analyzeRequiredBorderFeasibility();
  assert.equal(result.feasible, true);
  assert.equal(result.reason, 'V23_FIXED_TOP_AND_LEFT_BORDERS');
  assert.deepEqual(result.mandatoryElevenLetterStarts, [
    { row: 0, col: 1 }, { row: 0, col: 2 }
  ]);
  assert.equal(analyzeRequiredBorderFeasibility({ width: 9, height: 12 }).reason, 'UNSUPPORTED_DIMENSIONS');
});

test('every scaffold satisfies full borders, exact clue ownership, two 11-letter slots and connected coverage', () => {
  const scaffolds = getTopologyScaffolds();
  assert.equal(scaffolds.length, 4);

  for (const rows of scaffolds) {
    const grid = gridFromRows(rows);
    const result = validateTopology(grid, { requireConnected: true });
    assert.equal(result.valid, true, JSON.stringify(result.errors));
    assert.equal(rows[0], '.#######');
    for (let row = 1; row < 12; row++) {
      assert.equal(rows[row][0], '#');
      assert.equal(rows[row][1], '.');
      assert.equal(rows[row][2], '.');
    }

    const slots = deriveWordSlots(grid).slots;
    const outgoing = new Map();
    for (const slot of slots) {
      assert.equal(slot.directionOptions.length, 1);
      assert.ok(['right', 'down'].includes(slot.directionOptions[0].direction));
      const key = slot.clueCell.row + ',' + slot.clueCell.col;
      outgoing.set(key, (outgoing.get(key) ?? 0) + 1);
    }
    const questionCells = grid.flat().filter(cell => cell.type === 'question');
    assert.equal(slots.length, questionCells.length);
    for (const cell of questionCells) {
      assert.equal(outgoing.get(cell.row + ',' + cell.col), 1);
    }

    const mandatory = slots.filter(slot =>
      slot.length === 11 && slot.directionOptions[0].direction === 'down'
      && slot.clueCell.row === 0 && [1, 2].includes(slot.clueCell.col)
    );
    assert.equal(mandatory.length, 2);
    assert.equal(
      slots.filter(slot => slot.length === 11).length,
      2,
      'No top-row clue outside columns 1 and 2 may create a third 11-letter slot.'
    );
    assert.ok(result.metrics.centerQuestionCells >= 6);
  }
});

test('rejects a topology with a missing top-row question', () => {
  const rows = getTopologyScaffolds()[0].map(row => row.split(''));
  rows[0][7] = '.';
  const result = validateTopology(gridFromRows(rows.map(row => row.join(''))), { requireConnected: false });
  assert.ok(result.errors.some(error => error.type === 'TOP_ROW_NOT_QUESTION'));
});

test('seeded topology selection is deterministic and always uses a validated mask', () => {
  const first = generateTopology({ seed: 90317, maxAttempts: 96, maxTwoLetterSlots: 6 });
  const second = generateTopology({ seed: 90317, maxAttempts: 96, maxTwoLetterSlots: 6 });
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.deepEqual(first.topology.pattern, second.topology.pattern);
  assert.equal(first.topology.validation.valid, true);
});

test('rejects any third 11-letter slot even when relaxed validation flags are passed', () => {
  const rows = getTopologyScaffolds()[0].map(row => row.split(''));
  for (let row = 1; row < 12; row++) rows[row][3] = '.';
  const result = validateTopology(gridFromRows(rows.map(row => row.join(''))), {
    requireConnected: false
  });
  assert.ok(result.errors.some(error => error.type === 'UNEXPECTED_ELEVEN_SLOT_COUNT'));
});

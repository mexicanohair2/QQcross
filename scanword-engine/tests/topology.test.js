import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeRequiredBorderFeasibility,
  deriveWordSlots,
  getAnswerCoordinates,
  selectDirectedWordSlots,
  validateTopology
} from '../src/topology.js';
import { generateTopology } from '../src/topology-builder.js';

function makeGrid(defaultType = 'letter') {
  return Array.from({ length: 12 }, (_, row) => Array.from({ length: 8 }, (_, col) => ({
    row,
    col,
    type: defaultType,
    letter: defaultType === 'letter' ? 'А' : null,
    questionIds: [],
    wordIds: []
  })));
}

function setQuestion(grid, row, col) {
  grid[row][col] = {
    row,
    col,
    type: 'question',
    letter: null,
    questionIds: ['q-' + row + '-' + col],
    wordIds: []
  };
}

test('derives horizontal slots only to the right', () => {
  const grid = makeGrid();
  setQuestion(grid, 2, 0);
  setQuestion(grid, 2, 4);
  const slot = deriveWordSlots(grid).slots.find(item =>
    item.axis === 'horizontal' && item.endpoints[0].row === 2
  );
  assert.ok(slot);
  assert.equal(slot.length, 3);
  assert.deepEqual(slot.directionOptions.map(item => item.direction), ['right']);
  assert.deepEqual(slot.directionOptions[0].coordinates, [
    { row: 2, col: 1 }, { row: 2, col: 2 }, { row: 2, col: 3 }
  ]);
});

test('derives vertical slots only downward', () => {
  const grid = makeGrid();
  setQuestion(grid, 0, 4);
  setQuestion(grid, 5, 4);
  const slot = deriveWordSlots(grid).slots.find(item =>
    item.axis === 'vertical' && item.endpoints[0].col === 4
  );
  assert.ok(slot);
  assert.equal(slot.length, 4);
  assert.deepEqual(slot.directionOptions.map(item => item.direction), ['down']);
});

test('does not turn a one-letter gap into an answer', () => {
  const grid = makeGrid();
  setQuestion(grid, 2, 0);
  setQuestion(grid, 2, 2);
  const result = deriveWordSlots(grid);
  assert.equal(result.slots.some(item =>
    item.axis === 'horizontal'
    && item.special == null
    && item.endpoints[0].row === 2
    && item.endpoints[0].col === 0
    && item.endpoints[1].col === 2
  ), false);
  assert.ok(result.warnings.some(item => item.type === 'SINGLE_LETTER_GAP'));
});

test('creates a 2–5-letter right-boundary slot without a question in column 7', () => {
  const grid = makeGrid();
  setQuestion(grid, 4, 4);
  const result = deriveWordSlots(grid, { requireRightEdgeCoverage: true });
  const edge = result.slots.find(item =>
    item.special === 'RIGHT_EDGE_STANDARD_BOUNDARY' && item.endpoints[0].row === 4
  );
  assert.ok(edge);
  assert.equal(edge.length, 3);
  assert.deepEqual(edge.directionOptions.map(item => item.direction), ['right']);
  assert.deepEqual(edge.coordinates, [
    { row: 4, col: 5 }, { row: 4, col: 6 }, { row: 4, col: 7 }
  ]);
  assert.equal(edge.directionOptions[0].terminalCell.row, 4);
  assert.equal(edge.directionOptions[0].terminalCell.col, 8);
  assert.equal(edge.directionOptions[0].terminalCell.boundary, true);
  assert.equal(grid[4][7].type, 'letter');
});

test('requires every row to have a valid 2–5-letter run to the right edge', () => {
  const grid = makeGrid();
  setQuestion(grid, 0, 4);
  for (let row = 1; row < 12; row++) setQuestion(grid, row, 4);
  const result = deriveWordSlots(grid, { requireRightEdgeCoverage: true });
  assert.equal(result.slots.filter(slot =>
    slot.special === 'RIGHT_EDGE_STANDARD_BOUNDARY'
  ).length, 12);
  assert.equal(result.errors.length, 0);

  grid[6][4] = { row: 6, col: 4, type: 'letter', letter: 'А', questionIds: [], wordIds: [] };
  const invalid = deriveWordSlots(grid, { requireRightEdgeCoverage: true });
  assert.ok(invalid.errors.some(error =>
    error.type === 'ROW_WITHOUT_RIGHT_EDGE_CLUE' && error.row === 6
  ));
});

test('recognizes only the exact eleven-letter bottom-boundary exception', () => {
  const grid = makeGrid();
  setQuestion(grid, 0, 1);
  const special = deriveWordSlots(grid, { allowSpecialElevenBoundary: true }).slots.find(
    slot => slot.special === 'ELEVEN_LETTER_BOTTOM_BOUNDARY'
  );
  assert.ok(special);
  assert.equal(special.length, 11);
  assert.deepEqual(special.coordinates[0], { row: 1, col: 1 });
  assert.deepEqual(special.coordinates[10], { row: 11, col: 1 });
  assert.deepEqual(special.directionOptions.map(item => item.direction), ['down']);
});

test('does not grant the eleven-letter exception when an intermediate cell is a clue', () => {
  const grid = makeGrid();
  setQuestion(grid, 0, 1);
  setQuestion(grid, 7, 1);
  const result = deriveWordSlots(grid, { allowSpecialElevenBoundary: true });
  assert.equal(result.slots.some(slot =>
    slot.special === 'ELEVEN_LETTER_BOTTOM_BOUNDARY'
  ), false);
});

test('rejects unassigned and orphan cells independently', () => {
  const grid = makeGrid('letter');
  grid[0][0] = { row: 0, col: 0, type: 'corner', letter: null, questionIds: [], wordIds: [] };
  for (let col = 1; col < 8; col++) setQuestion(grid, 0, col);
  for (let row = 1; row < 12; row++) setQuestion(grid, row, 0);
  grid[5][5] = { row: 5, col: 5, type: 'unassigned', letter: null, questionIds: [], wordIds: [] };
  const result = validateTopology(grid);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(item => item.type === 'UNASSIGNED_OR_INVALID_CELL'));
  assert.ok(result.errors.some(item => item.type === 'ORPHAN_LETTER'));
  assert.equal(result.metrics.totalCells, 96);
});

test('coordinate helper permits only right and down answer directions', () => {
  assert.deepEqual(getAnswerCoordinates({ row: 2, col: 2 }, 'right', 2), [
    { row: 2, col: 3 }, { row: 2, col: 4 }
  ]);
  assert.deepEqual(getAnswerCoordinates({ row: 2, col: 2 }, 'down', 2), [
    { row: 3, col: 2 }, { row: 4, col: 2 }
  ]);
  assert.equal(getAnswerCoordinates({ row: 2, col: 2 }, 'left', 2), null);
  assert.equal(getAnswerCoordinates({ row: 2, col: 2 }, 'up', 2), null);
});

test('topology sampling keeps all 96 cell roles and every right-edge answer', () => {
  for (let seed = 1; seed <= 24; seed++) {
    const result = generateTopology({ seed, includeSpecialEleven: false, maxAttempts: 512 });
    assert.equal(result.ok, true, 'seed=' + seed + ' ' + JSON.stringify(result));
    const topology = result.topology;
    assert.equal(topology.validation.valid, true, 'seed=' + seed);
    assert.equal(topology.metrics.totalCells, 96);
    assert.equal(topology.pattern.length, 12);
    assert.ok(topology.pattern.every(row => row.length === 8));
    assert.equal(topology.pattern[0][0], '.');
    assert.equal(topology.pattern[0][1], '#');
    assert.ok(topology.metrics.leftBorderQuestionCells >= 6);
    assert.ok(topology.metrics.centerQuestionCells >= 5);
    assert.ok(topology.metrics.questionCells >= 20);
    assert.ok(topology.metrics.letterCells >= 30);
    assert.ok(topology.slots.length >= 19);
    assert.equal(topology.slots.filter(slot =>
      slot.special === 'RIGHT_EDGE_STANDARD_BOUNDARY'
    ).length, 12);
    for (let row = 0; row < 12; row++) {
      assert.notEqual(topology.pattern[row][7], '#', 'rightmost question at row=' + row);
    }
  }
});

test('topology generation is deterministic for a fixed seed', () => {
  const options = { seed: 90317, includeSpecialEleven: true, maxAttempts: 512 };
  const first = generateTopology(options);
  const second = generateTopology(options);
  assert.equal(first.ok, true, JSON.stringify(first));
  assert.equal(second.ok, true, JSON.stringify(second));
  assert.deepEqual(first.topology.pattern, second.topology.pattern);
});

test('special topology reserves the exact eleven-letter down path', () => {
  const result = generateTopology({ seed: 123, includeSpecialEleven: true, maxAttempts: 512 });
  assert.equal(result.ok, true, JSON.stringify(result));
  const topology = result.topology;
  const special = topology.slots.find(slot =>
    slot.special === 'ELEVEN_LETTER_BOTTOM_BOUNDARY'
  );
  assert.ok(special);
  assert.equal(special.length, 11);
  assert.deepEqual(special.directionOptions.map(item => item.direction), ['down']);
  assert.deepEqual(special.coordinates[0], { row: 1, col: 1 });
  assert.deepEqual(special.coordinates[10], { row: 11, col: 1 });
  for (let row = 1; row < 12; row++) assert.notEqual(topology.pattern[row][1], '#');
});

test('feasibility contract describes a right-edge letter run and no right-column questions', () => {
  const result = analyzeRequiredBorderFeasibility();
  assert.equal(result.feasible, true);
  assert.equal(result.reason, 'RIGHT_EDGE_TERMINAL_ANSWERS');
  assert.equal(result.width, 8);
  assert.equal(result.height, 12);
  assert.deepEqual(result.requiredTopAnchor, { row: 0, col: 1 });
  assert.equal(result.minimumLeftBorderQuestionCells, 6);
  assert.equal(result.minimumCentralQuestionCells, 5);
  assert.deepEqual(result.rightmostQuestionCells, []);
  assert.equal(result.rightEdgeAnswer.direction, 'right');
  assert.equal(result.rightEdgeAnswer.minimumLength, 2);
  assert.equal(result.rightEdgeAnswer.maximumLength, 5);
  assert.equal(result.specialElevenLetterAnswer.coordinates.length, 11);

  const unsupported = analyzeRequiredBorderFeasibility({ width: 9, height: 12 });
  assert.equal(unsupported.feasible, null);
  assert.equal(unsupported.reason, 'UNSUPPORTED_DIMENSIONS');
});

test('directed slot selection assigns exactly one outgoing answer to each clue', () => {
  const grid = makeGrid();
  grid[0][0] = { row: 0, col: 0, type: 'corner', letter: null, questionIds: [], wordIds: [] };
  setQuestion(grid, 0, 1);
  setQuestion(grid, 0, 4);
  setQuestion(grid, 3, 1);
  setQuestion(grid, 3, 4);

  const result = selectDirectedWordSlots(grid, {
    requireConnected: false,
    requireRightEdgeCoverage: false,
    requireLetterCoverage: false
  });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.slots.length, 4);
  const outgoing = new Map();
  for (const slot of result.slots) {
    const clue = slot.endpoints[0];
    const key = clue.row + ',' + clue.col;
    outgoing.set(key, (outgoing.get(key) ?? 0) + 1);
  }
  assert.deepEqual([...outgoing.values()], [1, 1, 1, 1]);
  assert.equal(new Set(result.slots.map(slot => slot.endpoints[0].row + ',' + slot.endpoints[0].col)).size, 4);
});

test('directed topology validator rejects two answers starting at the same clue', () => {
  const grid = makeGrid();
  grid[0][0] = { row: 0, col: 0, type: 'corner', letter: null, questionIds: [], wordIds: [] };
  setQuestion(grid, 2, 0);
  setQuestion(grid, 2, 4);
  const derived = deriveWordSlots(grid);
  const slot = derived.slots.find(item => item.axis === 'horizontal' && item.endpoints[0].row === 2);
  assert.ok(slot);
  const result = validateTopology(grid, { selectedSlots: [slot, slot] });
  assert.ok(result.errors.some(error => error.type === 'QUESTION_OUTGOING_COUNT'));
});

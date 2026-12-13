import test from 'node:test';
import assert from 'node:assert/strict';
import { toLegacyPuzzle } from '../src/legacy-adapter.js';

function makeScanword() {
  const grid = Array.from({ length: 12 }, (_, row) => Array.from({ length: 8 }, (_, col) => ({
    row, col, type: 'letter', letter: 'А'
  })));
  grid[0][0] = { row: 0, col: 0, type: 'corner', letter: null };
  const words = [
    { id: 'right', answer: 'АБ', direction: 'right', coordinates: [{ row: 2, col: 1 }, { row: 2, col: 2 }], clue: { row: 2, col: 0 }, question: 'Вправо' },
    { id: 'down', answer: 'ВГ', direction: 'down', coordinates: [{ row: 1, col: 4 }, { row: 2, col: 4 }], clue: { row: 0, col: 4 }, question: 'Вниз' },
    { id: 'right-2', answer: 'ДЕ', direction: 'right', coordinates: [{ row: 4, col: 5 }, { row: 4, col: 6 }], clue: { row: 4, col: 4 }, question: 'Вправо' }
  ];
  for (const word of words) grid[word.clue.row][word.clue.col].type = 'question';
  return { width: 8, height: 12, grid, words, metadata: { seed: 7 } };
}

test('preserves the native 8-column by 12-row grid and only production directions', () => {
  const puzzle = toLegacyPuzzle(makeScanword(), { sequence: 1 });
  assert.equal(puzzle.w, 8);
  assert.equal(puzzle.h, 12);
  assert.deepEqual(puzzle.reservedKeys, new Set(['0,0']));
  assert.equal(puzzle.clueKeys.size, 3);
  assert.ok(puzzle.clueKeys.has('2,0'));
  assert.ok(puzzle.used.has('2,1'));
  const byId = Object.fromEntries(puzzle.words.map(word => [word.id, word]));
  assert.equal(byId.right.dir, 'right');
  assert.deepEqual(byId.right.clueCell, [2, 0]);
  assert.deepEqual(byId.right.cells, [[2, 1], [2, 2]]);
  assert.equal(byId.down.dir, 'down');
  assert.deepEqual(byId.down.clueCell, [0, 4]);
  assert.deepEqual(byId.down.cells, [[1, 4], [2, 4]]);
  assert.equal(byId['right-2'].dir, 'right');
  assert.deepEqual(byId['right-2'].clueCell, [4, 4]);
  assert.deepEqual(byId['right-2'].cells, [[4, 5], [4, 6]]);
});


test('rejects answer coordinates that extend beyond the 8x12 grid', () => {
  const scanword = makeScanword();
  const down = scanword.words.find(word => word.id === 'down');
  down.coordinates[1] = { row: 12, col: 4 };
  assert.throws(() => toLegacyPuzzle(scanword), /выходит за границы|неверно направлен/u);
});

test('rejects a question whose answer direction points outside the grid', () => {
  const scanword = makeScanword();
  const right = scanword.words.find(word => word.id === 'right');
  right.clue = { row: 4, col: 7 };
  scanword.grid[4][7].type = 'question';
  right.coordinates = [{ row: 4, col: 8 }, { row: 4, col: 9 }];
  assert.throws(() => toLegacyPuzzle(scanword), /правом или нижнем краю/u);
});


test('keeps only the designated top-right and bottom-left edge anchors as playable clues', () => {
  const scanword = makeScanword();
  scanword.words.push(
    { id: 'top-right', answer: 'ИК', direction: 'down', coordinates: [{ row: 1, col: 7 }, { row: 2, col: 7 }], clue: { row: 0, col: 7 }, question: 'Вниз от верхнего правого угла' },
    { id: 'bottom-left', answer: 'ЛМ', direction: 'right', coordinates: [{ row: 11, col: 1 }, { row: 11, col: 2 }], clue: { row: 11, col: 0 }, question: 'Вправо от нижнего левого угла' }
  );
  scanword.grid[0][7].type = 'question';
  scanword.grid[11][0].type = 'question';
  const puzzle = toLegacyPuzzle(scanword);
  assert.ok(puzzle.clueKeys.has('0,7'));
  assert.ok(puzzle.clueKeys.has('11,0'));
});

test('rejects false playable clue starts on the right and bottom borders', () => {
  const rightEdge = makeScanword();
  rightEdge.grid[4][7].type = 'question';
  rightEdge.words.push({ id: 'right-edge-start', answer: 'ИК', direction: 'down', coordinates: [{ row: 5, col: 7 }, { row: 6, col: 7 }], clue: { row: 4, col: 7 }, question: 'Недопустимый старт' });
  assert.throws(() => toLegacyPuzzle(rightEdge), /правом или нижнем краю/u);

  const bottomEdge = makeScanword();
  bottomEdge.grid[11][3].type = 'question';
  bottomEdge.words.push({
    id: 'bottom-edge', answer: 'НО', direction: 'right',
    coordinates: [{ row: 11, col: 4 }, { row: 11, col: 5 }],
    clue: { row: 11, col: 3 }, question: 'Ошибочный нижний вопрос'
  });
  assert.throws(() => toLegacyPuzzle(bottomEdge), /правом или нижнем краю/u);
});

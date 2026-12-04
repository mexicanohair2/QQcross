import test from 'node:test';
import assert from 'node:assert/strict';
import { toLegacyPuzzle } from '../src/legacy-adapter.js';

function makeScanword() {
  const grid = Array.from({ length: 12 }, (_, row) => Array.from({ length: 8 }, (_, col) => ({
    row, col, type: 'letter', letter: 'А', questionIds: [], wordIds: []
  })));
  grid[0][0] = { row: 0, col: 0, type: 'corner', letter: null, questionIds: [], wordIds: [] };
  const words = [
    {
      id: 'right', answer: 'АБ', direction: 'right',
      coordinates: [{ row: 2, col: 1 }, { row: 2, col: 2 }],
      clue: { row: 2, col: 0 }, question: 'Вправо'
    },
    {
      id: 'down', answer: 'ВГ', direction: 'down',
      coordinates: [{ row: 1, col: 4 }, { row: 2, col: 4 }],
      clue: { row: 0, col: 4 }, question: 'Вниз'
    },
    {
      id: 'right-boundary', answer: 'ДОМ', direction: 'right',
      coordinates: [{ row: 0, col: 5 }, { row: 0, col: 6 }, { row: 0, col: 7 }],
      clue: { row: 0, col: 4 }, question: 'До правого края',
      special: 'RIGHT_EDGE_STANDARD_BOUNDARY'
    }
  ];
  // Keep the example geometrically unambiguous: each clue cell starts one word.
  words[1].clue = { row: 0, col: 3 };
  words[1].coordinates = [{ row: 1, col: 3 }, { row: 2, col: 3 }];
  words[2].clue = { row: 0, col: 5 };
  words[2].coordinates = [{ row: 0, col: 6 }, { row: 0, col: 7 }];
  words[2].answer = 'ДО';
  words[2].question = 'До правого края';
  words[2].special = 'RIGHT_EDGE_STANDARD_BOUNDARY';
  for (const word of words) grid[word.clue.row][word.clue.col].type = 'question';
  // Ordinary answers terminate at an in-board question cell.
  grid[2][3].type = 'question';
  grid[3][3].type = 'question';
  return { width: 8, height: 12, grid, words, metadata: { seed: 7 } };
}

test('preserves the native 8-column by 12-row grid and only right/down answer directions', () => {
  const puzzle = toLegacyPuzzle(makeScanword(), { sequence: 1 });
  assert.equal(puzzle.w, 8);
  assert.equal(puzzle.h, 12);
  assert.deepEqual(puzzle.reservedKeys, new Set(['0,0']));
  assert.ok(puzzle.clueKeys.has('2,0'));
  assert.ok(puzzle.used.has('2,1'));
  const byId = Object.fromEntries(puzzle.words.map(word => [word.id, word]));
  assert.equal(byId.right.dir, 'right');
  assert.deepEqual(byId.right.clueCell, [2, 0]);
  assert.deepEqual(byId.right.cells, [[2, 1], [2, 2]]);
  assert.deepEqual(puzzle.words.map(word => word.dir).sort(), ['down', 'right', 'right']);
  assert.equal(byId['right-boundary'].special, 'RIGHT_EDGE_STANDARD_BOUNDARY');
});

test('rejects answer coordinates that extend beyond the 8x12 grid', () => {
  const scanword = makeScanword();
  const down = scanword.words.find(word => word.id === 'down');
  down.coordinates[1] = { row: 12, col: 3 };
  assert.throws(() => toLegacyPuzzle(scanword), /выходит за границы|неверно направлен/u);
});

test('rejects a question whose answer direction points outside the grid', () => {
  const scanword = makeScanword();
  const down = scanword.words.find(word => word.id === 'down');
  down.direction = 'right';
  assert.throws(() => toLegacyPuzzle(scanword), /выходит за границы|неверно направлен/u);
});

test('rejects every question in the rightmost column', () => {
  const scanword = makeScanword();
  scanword.grid[4][7].type = 'question';
  assert.throws(() => toLegacyPuzzle(scanword), /правом столбце запрещены/u);
});

test('allows a bottom-row clue when its answer remains inside the board', () => {
  const scanword = makeScanword();
  scanword.words.push({
    id: 'bottom-row',
    answer: 'НО',
    direction: 'right',
    coordinates: [{ row: 11, col: 1 }, { row: 11, col: 2 }],
    clue: { row: 11, col: 0 },
    question: 'Внизу'
  });
  scanword.grid[11][0].type = 'question';
  scanword.grid[11][3].type = 'question';
  const puzzle = toLegacyPuzzle(scanword);
  assert.ok(puzzle.clueKeys.has('11,0'));
});

test('rejects leftward and upward answers at the production adapter boundary', () => {
  for (const direction of ['left', 'up']) {
    const scanword = makeScanword();
    scanword.grid[4][3].type = 'question';
    scanword.words.push({
      id: 'forbidden-' + direction,
      answer: 'КОТ',
      direction,
      coordinates: direction === 'left'
        ? [{ row: 4, col: 2 }, { row: 4, col: 1 }, { row: 4, col: 0 }]
        : [{ row: 3, col: 3 }, { row: 2, col: 3 }, { row: 1, col: 3 }],
      clue: { row: 4, col: 3 },
      question: 'Запрещённое направление'
    });
    assert.throws(() => toLegacyPuzzle(scanword), /запрещённое направление/u);
  }
});

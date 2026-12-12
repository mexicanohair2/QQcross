import test from 'node:test';
import assert from 'node:assert/strict';
import { auditScanwordIndependent } from './independent-audit.js';

function emptyPuzzle() {
  const grid = Array.from({ length: 12 }, (_, row) =>
    Array.from({ length: 8 }, (_, col) => ({
      row, col,
      type: row === 0 && col === 0 ? 'corner' : 'unassigned',
      letter: null, questionIds: [], wordIds: []
    }))
  );
  return { width: 8, height: 12, grid, words: [], questions: [], metadata: { complete: true, valid: true } };
}

test('rejects UP and LEFT even if metadata claims success', () => {
  for (const direction of ['up', 'left']) {
    const puzzle = emptyPuzzle();
    puzzle.grid[2][2] = { row: 2, col: 2, type: 'question', letter: null, questionIds: ['q1'], wordIds: [] };
    puzzle.words = [{
      id: 'w1', entryId: 'entry-1', answer: 'КОТ', question: 'Домашнее животное.',
      length: 3, clue: { row: 2, col: 2 }, direction,
      coordinates: [{ row: 2, col: 3 }, { row: 2, col: 4 }, { row: 2, col: 5 }]
    }];
    puzzle.questions = [{
      id: 'q1', wordId: 'w1', text: 'Домашнее животное.',
      clue: { row: 2, col: 2 }, direction, length: 3
    }];
    const result = auditScanwordIndependent(puzzle, []);
    assert.ok(result.errors.some(error => error.code === 'FORBIDDEN_DIRECTION'));
    assert.equal(result.valid, false);
  }
});

test('rejects a transposed 12x8 board', () => {
  const puzzle = emptyPuzzle();
  puzzle.grid = Array.from({ length: 8 }, () => Array.from({ length: 12 }, () => ({ type: 'unassigned' })));
  const result = auditScanwordIndependent(puzzle, []);
  assert.ok(result.errors.some(error => error.code === 'INVALID_GRID_SHAPE'));
});

test('rejects unassigned cells despite complete=true metadata', () => {
  const result = auditScanwordIndependent(emptyPuzzle(), []);
  assert.ok(result.errors.some(error => error.code === 'UNASSIGNED_CELL'));
  assert.ok(result.errors.some(error => error.code === 'NOT_ALL_CELLS_ASSIGNED'));
});

test('rejects more than four image clues', () => {
  const puzzle = emptyPuzzle();
  puzzle.words = Array.from({ length: 5 }, (_, i) => ({
    id: 'w' + i, answer: 'КОТ', question: 'Вопрос ' + i,
    imageKey: 'image-' + i, clue: { row: 1, col: i + 1 }, direction: 'right',
    length: 3, coordinates: [{ row: 2, col: i + 1 }, { row: 3, col: i + 1 }, { row: 4, col: i + 1 }]
  }));
  const result = auditScanwordIndependent(puzzle, []);
  assert.ok(result.errors.some(error => error.code === 'TOO_MANY_IMAGES'));
});

test('requires every 11-letter answer to use the single approved special slot', () => {
  const puzzle = emptyPuzzle();
  puzzle.grid[0][1] = { row: 0, col: 1, type: 'question', letter: null, questionIds: ['q1'], wordIds: [] };
  puzzle.words = [{
    id: 'w1', answer: 'АБВГДЕЖЗИЙК', question: 'Тестовый ответ из одиннадцати букв.',
    length: 11, clue: { row: 0, col: 1 }, direction: 'down',
    coordinates: Array.from({ length: 11 }, (_, i) => ({ row: i + 1, col: 1 }))
  }];
  puzzle.questions = [{
    id: 'q1', wordId: 'w1', text: puzzle.words[0].question,
    clue: { row: 0, col: 1 }, direction: 'down', length: 11
  }];
  const result = auditScanwordIndependent(puzzle, []);
  assert.ok(result.errors.some(error => error.code === 'UNMARKED_ELEVEN_LETTER_ANSWER'));
});

test('does not trust a forged internal valid flag', () => {
  const puzzle = emptyPuzzle();
  puzzle.metadata.valid = true;
  const result = auditScanwordIndependent(puzzle, []);
  assert.equal(result.valid, false);
  assert.ok(result.errors.length > 0);
});

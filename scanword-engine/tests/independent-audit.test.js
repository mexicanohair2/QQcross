import test from 'node:test';
import assert from 'node:assert/strict';
import { auditScanwordIndependent, solveScanwordFromClues } from './independent-audit.js';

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

test('rejects a rightmost-column question cell that starts an answer', () => {
  const puzzle = emptyPuzzle();
  puzzle.grid[5][7] = { row: 5, col: 7, type: 'question', letter: null, questionIds: ['q1'], wordIds: [] };
  const result = auditScanwordIndependent(puzzle, []);
  assert.ok(result.errors.some(error => error.code === 'RIGHT_COLUMN_QUESTION_CELL'));
});

test('allows a rightmost-column terminal question cell that does not start an answer', () => {
  const puzzle = emptyPuzzle();
  puzzle.grid[0][7] = { row: 0, col: 7, type: 'question', letter: null, questionIds: ['q1'], wordIds: [] };
  puzzle.grid[1][7] = { row: 1, col: 7, type: 'letter', letter: 'К', questionIds: [], wordIds: ['w1'] };
  puzzle.grid[2][7] = { row: 2, col: 7, type: 'letter', letter: 'О', questionIds: [], wordIds: ['w1'] };
  puzzle.grid[3][7] = { row: 3, col: 7, type: 'question', letter: null, questionIds: [], wordIds: [] };
  puzzle.words = [{
    id: 'w1', answer: 'КО', question: 'Проверочный вопрос.', length: 2,
    clue: { row: 0, col: 7 }, direction: 'down',
    coordinates: [{ row: 1, col: 7 }, { row: 2, col: 7 }]
  }];
  puzzle.questions = [{
    id: 'q1', wordId: 'w1', text: 'Проверочный вопрос.',
    clue: { row: 0, col: 7 }, direction: 'down', length: 2
  }];
  const result = auditScanwordIndependent(puzzle, []);
  assert.ok(!result.errors.some(error => error.code === 'RIGHT_COLUMN_QUESTION_CELL' || error.code === 'RIGHT_COLUMN_QUESTION_STRIP'));
});

test('rejects two answers sharing one clue cell', () => {
  const puzzle = emptyPuzzle();
  puzzle.grid[0][1] = { row: 0, col: 1, type: 'question', letter: null, questionIds: ['q1', 'q2'], wordIds: [] };
  puzzle.words = [
    { id: 'w1', answer: 'КО', question: 'Первый вопрос.', length: 2, clue: { row: 0, col: 1 }, direction: 'right', coordinates: [{ row: 0, col: 2 }, { row: 0, col: 3 }] },
    { id: 'w2', answer: 'КА', question: 'Второй вопрос.', length: 2, clue: { row: 0, col: 1 }, direction: 'down', coordinates: [{ row: 1, col: 1 }, { row: 2, col: 1 }] }
  ];
  puzzle.questions = [
    { id: 'q1', wordId: 'w1', text: 'Первый вопрос.', clue: { row: 0, col: 1 }, direction: 'right', length: 2 },
    { id: 'q2', wordId: 'w2', text: 'Второй вопрос.', clue: { row: 0, col: 1 }, direction: 'down', length: 2 }
  ];
  const result = auditScanwordIndependent(puzzle, []);
  assert.ok(result.errors.some(error => error.code === 'MULTIPLE_QUESTIONS_IN_CELL'));
});

test('rejects repeated clue wording after independent normalization', () => {
  const puzzle = emptyPuzzle();
  puzzle.questions = [
    { id: 'q1', wordId: 'w1', text: 'Столица России.', clue: { row: 0, col: 1 }, direction: 'right', length: 2 },
    { id: 'q2', wordId: 'w2', text: 'СТОЛИЦА России!', clue: { row: 1, col: 0 }, direction: 'right', length: 2 }
  ];
  puzzle.words = [
    { id: 'w1', answer: 'МО', question: 'Столица России.', length: 2, clue: { row: 0, col: 1 }, direction: 'right', coordinates: [{ row: 0, col: 2 }, { row: 0, col: 3 }] },
    { id: 'w2', answer: 'МА', question: 'СТОЛИЦА России!', length: 2, clue: { row: 1, col: 0 }, direction: 'right', coordinates: [{ row: 1, col: 1 }, { row: 1, col: 2 }] }
  ];
  const result = auditScanwordIndependent(puzzle, []);
  assert.ok(result.errors.some(error => error.code === 'DUPLICATE_QUESTION_TEXT'));
});

test('rejects a non-special answer longer than five letters', () => {
  const puzzle = emptyPuzzle();
  puzzle.words = [{
    id: 'w1', answer: 'ФИЛЬМОТЕКА', question: 'Фонотека хранит аудиозаписи, ... — фильмы.',
    length: 10, clue: { row: 1, col: 0 }, direction: 'right',
    coordinates: Array.from({ length: 10 }, (_, i) => ({ row: 1, col: i + 1 }))
  }];
  const result = auditScanwordIndependent(puzzle, []);
  assert.ok(result.errors.some(error => error.code === 'NON_SPECIAL_LONG_ANSWER'));
});

test('independently solves a unique crossing assignment without trusting stored answers', () => {
  const words = [
    { id: 'h', answer: 'ХХ', clue: { row: 1, col: 0 }, direction: 'right', coordinates: [{ row: 1, col: 1 }, { row: 1, col: 2 }] },
    { id: 'v', answer: 'ХХ', clue: { row: 0, col: 1 }, direction: 'down', coordinates: [{ row: 1, col: 1 }, { row: 2, col: 1 }] }
  ];
  const questions = [
    { id: 'qh', wordId: 'h', text: 'Горизонтальный вопрос.' },
    { id: 'qv', wordId: 'v', text: 'Вертикальный вопрос.' }
  ];
  const dictionary = [
    { answer: 'КО', clue: 'Горизонтальный вопрос.' },
    { answer: 'КИ', clue: 'Вертикальный вопрос.' }
  ];
  const result = solveScanwordFromClues(words, questions, dictionary);
  assert.equal(result.status, 'unique');
  assert.deepEqual(result.solution, { h: 'КО', v: 'КИ' });
  assert.equal(result.mismatches.length, 2);
});

test('detects an ambiguous clue when two dictionary answers fit', () => {
  const words = [{ id: 'w', answer: 'КО', coordinates: [{ row: 1, col: 1 }, { row: 1, col: 2 }] }];
  const questions = [{ id: 'q', wordId: 'w', text: 'Неоднозначный вопрос.' }];
  const dictionary = [
    { answer: 'КО', clue: 'Неоднозначный вопрос.' },
    { answer: 'КИ', clue: 'Неоднозначный вопрос.' }
  ];
  const result = solveScanwordFromClues(words, questions, dictionary);
  assert.equal(result.status, 'ambiguous');
  assert.equal(result.solutionCount, 2);
});

test('reports an unsolvable clue when no dictionary entry matches', () => {
  const words = [{ id: 'w', answer: 'КО', coordinates: [{ row: 1, col: 1 }, { row: 1, col: 2 }] }];
  const questions = [{ id: 'q', wordId: 'w', text: 'Вопроса нет в словаре.' }];
  const result = solveScanwordFromClues(words, questions, [{ answer: 'КО', clue: 'Другая формулировка.' }]);
  assert.equal(result.status, 'no-candidates');
  assert.deepEqual(result.missingWordIds, ['w']);
});

test('uses image identity to resolve repeated generic picture prompts', () => {
  const words = [
    { id: 'a', answer: 'КОТ', imageKey: 'cat', coordinates: [{ row: 1, col: 1 }, { row: 1, col: 2 }, { row: 1, col: 3 }] },
    { id: 'b', answer: 'ПЁС', imageKey: 'dog', coordinates: [{ row: 2, col: 1 }, { row: 2, col: 2 }, { row: 2, col: 3 }] }
  ];
  const questions = [
    { id: 'qa', wordId: 'a', text: 'Что изображено на картинке?', imageKey: 'cat' },
    { id: 'qb', wordId: 'b', text: 'Что изображено на картинке?', imageKey: 'dog' }
  ];
  const dictionary = [
    { answer: 'КОТ', clue: 'Что изображено на картинке?', imageKey: 'cat' },
    { answer: 'ПЁС', clue: 'Что изображено на картинке?', imageKey: 'dog' }
  ];
  const result = solveScanwordFromClues(words, questions, dictionary);
  assert.equal(result.status, 'unique');
  assert.deepEqual(result.solution, { a: 'КОТ', b: 'ПЕС' });
});

test('does not trust a forged internal valid flag', () => {
  const puzzle = emptyPuzzle();
  puzzle.metadata.valid = true;
  const result = auditScanwordIndependent(puzzle, []);
  assert.equal(result.valid, false);
  assert.ok(result.errors.length > 0);
});

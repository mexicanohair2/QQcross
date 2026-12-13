import test from 'node:test';
import assert from 'node:assert/strict';
import { validateScanword } from '../src/validator.js';

test('production validator rejects non-special answers longer than five letters', () => {
  const grid = Array.from({ length: 12 }, (_, row) =>
    Array.from({ length: 8 }, (_, col) => ({
      row, col, type: 'letter', letter: 'А', questionIds: [], wordIds: []
    }))
  );
  grid[0][0] = {
    row: 0, col: 0, type: 'corner', letter: null, questionIds: [], wordIds: []
  };
  const clue = { row: 5, col: 0 };
  grid[5][0] = {
    ...clue, type: 'question', letter: null, questionIds: ['q1'], wordIds: []
  };
  const answer = 'АРБУЗЫ';
  const coordinates = [...answer].map((letter, index) => {
    const point = { row: 5, col: index + 1 };
    grid[point.row][point.col] = {
      ...point, type: 'letter', letter, questionIds: [], wordIds: ['w1']
    };
    return point;
  });
  grid[5][7] = {
    row: 5, col: 7, type: 'question', letter: null, questionIds: [], wordIds: []
  };
  const word = {
    id: 'w1', entryId: 'entry1', answer, question: 'Плод бахчевой культуры.',
    clue, direction: 'right', length: answer.length, coordinates
  };
  const question = {
    id: 'q1', wordId: 'w1', text: word.question, clue,
    direction: 'right', length: answer.length
  };
  const result = validateScanword({
    width: 8, height: 12, grid, words: [word], questions: [question]
  }, [{
    id: 'entry1', answer, question: word.question
  }], {
    requireLeftBorderClues: false,
    requireTopAnchor: false,
    requireConnected: false
  });

  assert.ok(result.errors.some(error => error.type === 'ORDINARY_ANSWER_TOO_LONG'));
});


test('production validator distinguishes actionable clues from terminal question cells', () => {
  const grid = Array.from({ length: 12 }, (_, row) =>
    Array.from({ length: 8 }, (_, col) => ({
      row, col, type: 'letter', letter: 'А', questionIds: [], wordIds: []
    }))
  );
  grid[0][0] = {
    row: 0, col: 0, type: 'corner', letter: null, questionIds: [], wordIds: []
  };
  const clue = { row: 5, col: 3 };
  grid[5][3] = {
    ...clue, type: 'question', letter: null, questionIds: ['q1'], wordIds: []
  };
  const answer = 'КОТ';
  const coordinates = [...answer].map((letter, index) => {
    const point = { row: 5, col: index + 4 };
    grid[point.row][point.col] = {
      ...point, type: 'letter', letter, questionIds: [], wordIds: ['w1']
    };
    return point;
  });
  grid[5][7] = {
    row: 5, col: 7, type: 'question', letter: null, questionIds: [], wordIds: []
  };
  const word = {
    id: 'w1', entryId: 'entry1', answer, question: 'Домашнее животное.',
    clue, direction: 'right', length: answer.length, coordinates
  };
  const question = {
    id: 'q1', wordId: 'w1', text: word.question, clue,
    direction: 'right', length: answer.length
  };
  const result = validateScanword({
    width: 8, height: 12, grid, words: [word], questions: [question]
  }, [{
    id: 'entry1', answer, question: word.question
  }], {
    requireLeftBorderClues: false,
    requireTopAnchor: false,
    requireConnected: false
  });

  assert.ok(result.errors.some(error => error.type === 'INSUFFICIENT_CENTER_ACTIONABLE_CLUES'));
  assert.ok(result.errors.some(error => error.type === 'INSUFFICIENT_INTERIOR_ACTIONABLE_CLUES'));
});

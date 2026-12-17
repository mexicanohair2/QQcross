import test from 'node:test';
import assert from 'node:assert/strict';
import { auditScanwordIndependently } from '../audit/independent-validator.mjs';

function fixture(direction) {
  const grid = Array.from({ length: 12 }, (_, row) =>
    Array.from({ length: 8 }, (_, col) => ({
      row, col, type: 'letter', letter: 'А', questionIds: [], wordIds: []
    }))
  );
  const clue = { row: 5, col: 2 };
  grid[clue.row][clue.col] = {
    ...clue, type: 'question', letter: null, questionIds: ['q1'], wordIds: []
  };
  const vector = {
    right: { dr: 0, dc: 1 },
    down: { dr: 1, dc: 0 },
    left: { dr: 0, dc: -1 },
    up: { dr: -1, dc: 0 }
  }[direction];
  const coordinates = Array.from({ length: 3 }, (_, index) => ({
    row: clue.row + vector.dr * (index + 1),
    col: clue.col + vector.dc * (index + 1)
  }));
  const answer = 'КОТ';
  coordinates.forEach((point, index) => {
    grid[point.row][point.col] = {
      ...point, type: 'letter', letter: answer[index],
      questionIds: [], wordIds: ['w1']
    };
  });
  const word = {
    id: 'w1', entryId: 'entry1', answer, question: 'Домашнее животное.',
    clue, direction, length: 3, coordinates
  };
  return {
    width: 8, height: 12, grid, words: [word],
    questions: [{
      id: 'q1', wordId: 'w1', text: word.question, clue,
      direction, length: 3
    }]
  };
}

const dictionary = [{
  id: 'entry1', answer: 'КОТ', question: 'Домашнее животное.'
}];

test('independent audit explicitly rejects LEFT and UP', () => {
  for (const direction of ['left', 'up']) {
    const result = auditScanwordIndependently(fixture(direction), dictionary);
    assert.ok(
      result.errors.some(error => error.code === 'DISALLOWED_DIRECTION'),
      direction + ' must be rejected'
    );
  }
});

test('independent audit accepts RIGHT and DOWN as allowed directions', () => {
  for (const direction of ['right', 'down']) {
    const result = auditScanwordIndependently(fixture(direction), dictionary);
    assert.ok(
      !result.errors.some(error => error.code === 'DISALLOWED_DIRECTION'),
      direction + ' must remain allowed'
    );
  }
});

test('independent audit reports the 8x12 board dimensions', () => {
  const result = auditScanwordIndependently(fixture('right'), dictionary);
  assert.equal(result.metrics.totalCells, 96);
  assert.equal(result.metrics.assignedCells, 96);
});

test('independent audit requires a dictionary for lexical verification', () => {
  const result = auditScanwordIndependently(fixture('right'), []);
  assert.ok(result.errors.some(error => error.code === 'DICTIONARY_REQUIRED'));
});

test('independent audit enforces at least five central question cells', () => {
  const result = auditScanwordIndependently(fixture('right'), dictionary);
  assert.ok(result.errors.some(error => error.code === 'INSUFFICIENT_CENTER_QUESTIONS'));
});

test('independent audit rejects more than one answer from a clue cell', () => {
  const scanword = fixture('right');
  const second = {
    ...scanword.words[0], id: 'w2', entryId: 'entry2',
    direction: 'down',
    coordinates: [{ row: 6, col: 2 }, { row: 7, col: 2 }, { row: 8, col: 2 }]
  };
  scanword.words.push(second);
  const result = auditScanwordIndependently(scanword, [
    ...dictionary,
    { id: 'entry2', answer: 'ЛЕС', question: 'Место, покрытое деревьями.' }
  ]);
  assert.ok(result.errors.some(error => error.code === 'MULTIPLE_WORDS_FROM_CLUE_CELL'));
  assert.ok(result.errors.some(error => error.code === 'QUESTION_CELL_MUST_HAVE_ONE_ANSWER'));
});


test('independent audit accepts every image count from zero through four', () => {
  for (let count = 0; count <= 4; count++) {
    const scanword = fixture('right');
    scanword.words = Array.from({ length: count }, (_, index) => ({
      ...scanword.words[0],
      id: 'image-range-' + index,
      imageKey: 'asset-' + index,
      clue: { row: 1 + index, col: 0 }
    }));
    const result = auditScanwordIndependently(scanword, dictionary);
    assert.equal(result.metrics.imageCount, count);
    assert.ok(!result.errors.some(error => error.code === 'TOO_MANY_IMAGES'));
  }
});

test('independent audit rejects more than four image clues', () => {
  const scanword = fixture('right');
  scanword.words = Array.from({ length: 5 }, (_, index) => ({
    ...scanword.words[0],
    id: 'image-word-' + index,
    imageKey: 'asset-' + index,
    clue: { row: 1 + index, col: 0 }
  }));
  const result = auditScanwordIndependently(scanword, dictionary);
  assert.ok(result.errors.some(error => error.code === 'TOO_MANY_IMAGES'));
  assert.equal(result.metrics.imageCount, 5);
});


test('independent audit reconstructs an answer slot from the grid itself', () => {
  const scanword = fixture('right');
  scanword.grid[5][6] = {
    row: 5, col: 6, type: 'question', letter: null,
    questionIds: [], wordIds: []
  };
  scanword.words = [];
  scanword.questions = [];
  const result = auditScanwordIndependently(scanword, dictionary);
  assert.ok(result.errors.some(error => error.code === 'UNREGISTERED_GEOMETRIC_SLOT'));
});


test('independent audit rejects right-edge question cells below the top row unless they are registered terminals', () => {
  const scanword = fixture('right');
  for (const row of [0, 4, 8, 11]) {
    scanword.grid[row][7] = {
      row, col: 7, type: 'question', letter: null,
      questionIds: [], wordIds: []
    };
  }
  for (const col of [1, 4]) {
    scanword.grid[0][col] = {
      row: 0, col, type: 'question', letter: null,
      questionIds: [], wordIds: []
    };
  }
  const result = auditScanwordIndependently(scanword, dictionary);
  assert.equal(result.metrics.rightColumnQuestionCells, 4);
  assert.ok(result.errors.some(error => error.code === 'RIGHT_COLUMN_ACTIONABLE_CLUE_FORBIDDEN' && error.row === 4));
  assert.ok(result.errors.some(error => error.code === 'RIGHT_COLUMN_ACTIONABLE_CLUE_FORBIDDEN' && error.row === 8));
});

test('independent audit rejects every unregistered interior right-edge question regardless of column density', () => {
  const scanword = fixture('right');
  for (const row of [0, 2, 4, 8, 11]) {
    scanword.grid[row][7] = {
      row, col: 7, type: 'question', letter: null,
      questionIds: [], wordIds: []
    };
  }
  for (const col of [1, 4]) {
    scanword.grid[0][col] = {
      row: 0, col, type: 'question', letter: null,
      questionIds: [], wordIds: []
    };
  }
  const result = auditScanwordIndependently(scanword, dictionary);
  assert.ok(result.errors.some(error => error.code === 'RIGHT_COLUMN_ACTIONABLE_CLUE_FORBIDDEN'));
});

test('independent audit accepts feasible dynamic top-row anchor positions', () => {
  const scanword = fixture('right');
  for (const col of [1, 5, 6, 7]) {
    scanword.grid[0][col] = {
      row: 0, col, type: 'question', letter: null,
      questionIds: [], wordIds: []
    };
  }
  const result = auditScanwordIndependently(scanword, dictionary);
  assert.equal(result.metrics.questionCells >= 4, true);
  assert.ok(!result.errors.some(error =>
    error.code === 'INSUFFICIENT_TOP_ANCHORS' || error.code === 'TOP_ANCHOR_MISSING'
  ));
});

test('independent audit requires at least three top-row question anchors', () => {
  const scanword = fixture('right');
  scanword.grid[0][1] = {
    row: 0, col: 1, type: 'question', letter: null,
    questionIds: [], wordIds: []
  };
  scanword.grid[0][7] = {
    row: 0, col: 7, type: 'question', letter: null,
    questionIds: [], wordIds: []
  };
  const result = auditScanwordIndependently(scanword, dictionary);
  assert.ok(result.errors.some(error => error.code === 'INSUFFICIENT_TOP_ANCHORS'));
});


test('independent audit permits the maximum of four image clues', () => {
  const scanword = fixture('right');
  scanword.words = Array.from({ length: 4 }, (_, index) => ({
    ...scanword.words[0],
    id: 'image-word-' + index,
    imageKey: 'asset-' + index,
    clue: { row: 1 + index, col: 0 }
  }));
  const result = auditScanwordIndependently(scanword, dictionary);
  assert.equal(result.metrics.imageCount, 4);
  assert.ok(!result.errors.some(error => error.code === 'TOO_MANY_IMAGES'));
});


test('independent audit recognizes registered terminal endpoints without treating them as clue starts', () => {
  const scanword = fixture('right');
  scanword.grid[5][6] = {
    row: 5, col: 6, type: 'question', letter: null,
    questionIds: [], wordIds: []
  };
  const clue = { row: 11, col: 3 };
  scanword.grid[clue.row][clue.col] = {
    ...clue, type: 'question', letter: null, questionIds: ['q2'], wordIds: []
  };
  const coordinates = [{ row: 11, col: 4 }, { row: 11, col: 5 }, { row: 11, col: 6 }];
  coordinates.forEach((point, index) => {
    scanword.grid[point.row][point.col] = {
      ...point, type: 'letter', letter: 'ЛЕС'[index],
      questionIds: [], wordIds: ['w2']
    };
  });
  scanword.grid[11][7] = {
    row: 11, col: 7, type: 'question', letter: null,
    questionIds: [], wordIds: []
  };
  scanword.words.push({
    id: 'w2', entryId: 'entry2', answer: 'ЛЕС', question: 'Место, покрытое деревьями.',
    clue, direction: 'right', length: 3, coordinates
  });
  scanword.questions.push({
    id: 'q2', wordId: 'w2', text: 'Место, покрытое деревьями.',
    clue, direction: 'right', length: 3
  });
  const result = auditScanwordIndependently(scanword, [
    ...dictionary,
    { id: 'entry2', answer: 'ЛЕС', question: 'Место, покрытое деревьями.' }
  ]);
  for (const point of [{ row: 5, col: 6 }, { row: 11, col: 7 }]) {
    assert.ok(!result.errors.some(error =>
      error.code === 'QUESTION_CELL_MUST_HAVE_ONE_ANSWER'
      && error.row === point.row && error.col === point.col
    ));
  }
  assert.equal(result.metrics.terminalQuestionCells, 2);
  assert.ok(!result.errors.some(error => error.code === 'BOTTOM_RIGHT_NOT_WORD_TERMINAL'));
  assert.ok(!result.errors.some(error => error.code === 'RIGHT_COLUMN_ACTIONABLE_CLUE_FORBIDDEN' && error.row === 11 && error.col === 7));
});

test('independent audit rejects a question cell that is not a clue start or registered terminal', () => {
  const scanword = fixture('right');
  scanword.grid[4][7] = {
    row: 4, col: 7, type: 'question', letter: null,
    questionIds: [], wordIds: []
  };
  const result = auditScanwordIndependently(scanword, dictionary);
  assert.ok(result.errors.some(error =>
    error.code === 'QUESTION_CELL_MUST_HAVE_ONE_ANSWER'
    && error.row === 4 && error.col === 7
  ));
});

test('independent audit enforces at least six interior question cells', () => {
  const scanword = fixture('right');
  const points = [
    [3, 3], [3, 4], [4, 3], [4, 4], [5, 3]
  ];
  for (const [row, col] of points) {
    scanword.grid[row][col] = {
      row, col, type: 'question', letter: null,
      questionIds: [], wordIds: []
    };
  }
  const result = auditScanwordIndependently(scanword, dictionary);
  assert.equal(result.metrics.interiorQuestionCells, 6);
  assert.ok(!result.errors.some(error => error.code === 'INSUFFICIENT_INTERIOR_QUESTIONS'));
});

test('independent audit accepts exactly five central question cells', () => {
  const scanword = fixture('right');
  for (const [row, col] of [[3, 3], [4, 4], [5, 3], [6, 5], [7, 4]]) {
    scanword.grid[row][col] = {
      row, col, type: 'question', letter: null,
      questionIds: [], wordIds: []
    };
  }
  const result = auditScanwordIndependently(scanword, dictionary);
  assert.equal(result.metrics.centerQuestionCells, 5);
  assert.ok(!result.errors.some(error => error.code === 'INSUFFICIENT_CENTER_QUESTIONS'));
});
 
test('independent audit permits a registered right-edge terminal but rejects it when reused as a clue start', () => {
  const scanword = fixture('right');
  const topClue = { row: 0, col: 7 };
  const middleClue = { row: 4, col: 7 };
  scanword.grid[0][7] = {
    ...topClue, type: 'question', letter: null, questionIds: ['q2'], wordIds: []
  };
  scanword.grid[4][7] = {
    ...middleClue, type: 'question', letter: null, questionIds: [], wordIds: []
  };
  const firstCoordinates = [{ row: 1, col: 7 }, { row: 2, col: 7 }, { row: 3, col: 7 }];
  firstCoordinates.forEach((point, index) => {
    scanword.grid[point.row][point.col] = {
      ...point, type: 'letter', letter: 'КОТ'[index], questionIds: [], wordIds: ['w2']
    };
  });
  scanword.words.push({
    id: 'w2', entryId: 'entry2', answer: 'КОТ', question: 'Домашнее животное.',
    clue: topClue, direction: 'down', length: 3, coordinates: firstCoordinates
  });
  scanword.questions.push({
    id: 'q2', wordId: 'w2', text: 'Домашнее животное.',
    clue: topClue, direction: 'down', length: 3
  });
  const extendedDictionary = [
    ...dictionary,
    { id: 'entry2', answer: 'КОТ', question: 'Домашнее животное.' },
    { id: 'entry3', answer: 'ЛЕС', question: 'Место, покрытое деревьями.' }
  ];
  const terminalOnly = auditScanwordIndependently(scanword, extendedDictionary);
  assert.ok(!terminalOnly.errors.some(error =>
    error.code === 'RIGHT_COLUMN_ACTIONABLE_CLUE_FORBIDDEN' && error.row === 4 && error.col === 7
  ));

  scanword.grid[4][7].questionIds = ['q3'];
  const secondCoordinates = [{ row: 5, col: 7 }, { row: 6, col: 7 }, { row: 7, col: 7 }];
  secondCoordinates.forEach((point, index) => {
    scanword.grid[point.row][point.col] = {
      ...point, type: 'letter', letter: 'ЛЕС'[index], questionIds: [], wordIds: ['w3']
    };
  });
  scanword.grid[8][7] = {
    row: 8, col: 7, type: 'question', letter: null, questionIds: [], wordIds: []
  };
  scanword.words.push({
    id: 'w3', entryId: 'entry3', answer: 'ЛЕС', question: 'Место, покрытое деревьями.',
    clue: middleClue, direction: 'down', length: 3, coordinates: secondCoordinates
  });
  scanword.questions.push({
    id: 'q3', wordId: 'w3', text: 'Место, покрытое деревьями.',
    clue: middleClue, direction: 'down', length: 3
  });
  const reusedTerminal = auditScanwordIndependently(scanword, extendedDictionary);
  assert.ok(reusedTerminal.errors.some(error =>
    error.code === 'RIGHT_COLUMN_ACTIONABLE_CLUE_FORBIDDEN' && error.row === 4 && error.col === 7
  ));
});

test('independent audit rejects a terminal question cell reused as an interior clue start', () => {
  const scanword = fixture('right');
  const terminalClue = { row: 5, col: 6 };
  scanword.grid[5][6] = {
    ...terminalClue, type: 'question', letter: null, questionIds: ['q2'], wordIds: []
  };
  const coordinates = [{ row: 6, col: 6 }, { row: 7, col: 6 }, { row: 8, col: 6 }];
  coordinates.forEach((point, index) => {
    scanword.grid[point.row][point.col] = {
      ...point, type: 'letter', letter: 'ЛЕС'[index], questionIds: [], wordIds: ['w2']
    };
  });
  scanword.grid[9][6] = {
    row: 9, col: 6, type: 'question', letter: null, questionIds: [], wordIds: []
  };
  scanword.words.push({
    id: 'w2', entryId: 'entry2', answer: 'ЛЕС', question: 'Место, покрытое деревьями.',
    clue: terminalClue, direction: 'down', length: 3, coordinates
  });
  scanword.questions.push({
    id: 'q2', wordId: 'w2', text: 'Место, покрытое деревьями.',
    clue: terminalClue, direction: 'down', length: 3
  });
  const result = auditScanwordIndependently(scanword, [
    ...dictionary,
    { id: 'entry2', answer: 'ЛЕС', question: 'Место, покрытое деревьями.' }
  ]);
  assert.ok(result.errors.some(error =>
    error.code === 'TERMINAL_CELL_ALSO_ACTIONABLE' && error.row === 5 && error.col === 6
  ));
});

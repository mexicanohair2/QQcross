import test from "node:test";
import assert from "node:assert/strict";
import { validateSerializedScanword } from "./independent-validator.mjs";

const MASK = [
  ".#######",
  "#.......",
  "#.......",
  "#.......",
  "#....##.",
  "#..#....",
  "#...#...",
  "#..#....",
  "#...###.",
  "#..#....",
  "#.......",
  "#..#...."
];
const ALPHABET = "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ";

function letterAt(row, col) {
  const index = (row * 17 + col * 13 + row * col * 7 + row * row * 3 + col * col * 5) % ALPHABET.length;
  return ALPHABET[index];
}

function buildValidFixture() {
  const grid = Array.from({ length: 12 }, (_, row) =>
    Array.from({ length: 8 }, (_, col) => ({
      row, col, type: row === 0 && col === 0 ? "corner" : "unassigned",
      letter: null, questionIds: [], wordIds: []
    }))
  );

  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 8; col++) {
      if (row === 0 && col === 0) continue;
      const isQuestion = MASK[row][col] === "#";
      grid[row][col] = {
        row, col,
        type: isQuestion ? "question" : "letter",
        letter: isQuestion ? null : letterAt(row, col),
        questionIds: [],
        wordIds: []
      };
    }
  }

  const slots = [];
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 8; col++) {
      if (grid[row][col].type !== "question") continue;
      const found = [];
      for (const [direction, dr, dc] of [["right", 0, 1], ["down", 1, 0]]) {
        const coordinates = [];
        let nextRow = row + dr;
        let nextCol = col + dc;
        while (nextRow >= 0 && nextRow < 12 && nextCol >= 0 && nextCol < 8
          && grid[nextRow][nextCol].type === "letter") {
          coordinates.push({ row: nextRow, col: nextCol });
          nextRow += dr;
          nextCol += dc;
        }
        if (coordinates.length >= 2) found.push({ direction, coordinates, terminal: { row: nextRow, col: nextCol } });
      }
      assert.equal(found.length, 1, "fixture clue must own exactly one directed answer at " + row + "," + col);
      slots.push({ clue: { row, col }, ...found[0] });
    }
  }

  const words = [];
  const questions = [];
  for (let index = 0; index < slots.length; index++) {
    const slot = slots[index];
    const id = "w" + (index + 1);
    const questionId = "q" + (index + 1);
    const answer = slot.coordinates.map(point => letterAt(point.row, point.col)).join("");
    const isFirstMandatory = slot.clue.row === 0 && slot.clue.col === 1;
    const terminalOutside = slot.terminal.row >= 12 || slot.terminal.col >= 8;
    const special = isFirstMandatory
      ? "ELEVEN_LETTER_BOTTOM_BOUNDARY"
      : terminalOutside ? "BOARD_BOUNDARY" : null;
    const questionText = "Проверочный вопрос " + (index + 1);

    words.push({
      id, answer, question: questionText, length: answer.length,
      clue: slot.clue, direction: slot.direction,
      coordinates: slot.coordinates, ...(special ? { special } : {})
    });
    questions.push({
      id: questionId, wordId: id, text: questionText,
      clue: slot.clue, direction: slot.direction, length: answer.length,
      imageKey: null
    });
    grid[slot.clue.row][slot.clue.col].questionIds.push(questionId);
    for (const point of slot.coordinates) grid[point.row][point.col].wordIds.push(id);
  }

  return { width: 8, height: 12, grid, words, questions, metadata: { valid: true } };
}

test("accepts a structurally valid 8×12 serialized board", () => {
  const board = buildValidFixture();
  const report = validateSerializedScanword(board);
  assert.equal(report.valid, true, JSON.stringify(report.errors));
  assert.equal(report.metrics.totalCells, 96);
  assert.equal(report.metrics.connectedWords, board.words.length);
  assert.equal(report.metrics.questionCells, board.questions.length);
  assert.equal(board.words.filter(word => word.length === 11).length, 3,
    "the two left anchors and top-right border path are three structural 11-letter answers");
  assert.equal(report.metrics.mandatoryRightEdgeElevenSlots, 1);
});

test("rejects dimensions other than 8×12", () => {
  const board = buildValidFixture();
  board.width = 7;
  const report = validateSerializedScanword(board);
  assert.ok(report.errors.some(error => error.type === "INVALID_DIMENSIONS"));
});

test("rejects an orphan letter cell", () => {
  const board = buildValidFixture();
  const clue = board.grid[1][0];
  clue.type = "letter";
  clue.letter = "Я";
  clue.questionIds = [];
  clue.wordIds = [];
  const report = validateSerializedScanword(board);
  assert.ok(report.errors.some(error => error.type === "ORPHAN_LETTER"));
});

test("rejects directions other than RIGHT and DOWN", () => {
  const board = buildValidFixture();
  board.words[2].direction = "left";
  const report = validateSerializedScanword(board);
  assert.ok(report.errors.some(error => error.type === "DISALLOWED_ANSWER_DIRECTION"));
});

test("rejects duplicate outgoing answers from one clue", () => {
  const board = buildValidFixture();
  const original = board.words[2];
  const duplicate = {
    ...original,
    id: "duplicate-outgoing",
    question: "Дублирующий вопрос",
    coordinates: original.coordinates.map(point => ({ ...point }))
  };
  board.words.push(duplicate);
  board.questions.push({
    id: "duplicate-question", wordId: duplicate.id, text: duplicate.question,
    clue: { ...duplicate.clue }, direction: duplicate.direction,
    length: duplicate.length, imageKey: null
  });
  board.grid[duplicate.clue.row][duplicate.clue.col].questionIds.push("duplicate-question");
  for (const point of duplicate.coordinates) {
    board.grid[point.row][point.col].wordIds.push(duplicate.id);
  }
  const report = validateSerializedScanword(board);
  assert.ok(report.errors.some(error => error.type === "QUESTION_OUTGOING_COUNT"));
});

test("rejects disconnected word components using shared letter coordinates only", () => {
  const board = buildValidFixture();
  const isolated = board.words.find(word => word.clue.row > 0 && word.clue.col > 0);
  assert.ok(isolated);
  isolated.coordinates = [];
  const report = validateSerializedScanword(board);
  assert.ok(report.errors.some(error => error.type === "DISCONNECTED_WORD_GRAPH"));
});

test("rejects malformed mandatory 11-letter paths", () => {
  const board = buildValidFixture();
  const first = board.words.find(word => word.clue.row === 0 && word.clue.col === 1);
  first.clue = { row: 0, col: 2 };
  const report = validateSerializedScanword(board);
  assert.ok(report.errors.some(error => error.type === "MALFORMED_SPECIAL_ELEVEN_PATH"));
  assert.ok(report.errors.some(error => error.type === "MANDATORY_ELEVEN_SLOT_MISSING"));
});


test("rejects interior clue cells in the rightmost column", () => {
  const board = buildValidFixture();
  const cell = board.grid[4][7];
  cell.type = "question";
  cell.letter = null;
  cell.wordIds = [];
  cell.questionIds = ["unowned-right-edge-question"];
  const report = validateSerializedScanword(board);
  assert.ok(report.errors.some(error => error.type === "RIGHT_COLUMN_INTERIOR_QUESTION"));
});

test("requires the structural 11-letter DOWN answer from the top-right clue", () => {
  const board = buildValidFixture();
  const index = board.words.findIndex(word => word.clue.row === 0 && word.clue.col === 7);
  assert.notEqual(index, -1);
  const [removed] = board.words.splice(index, 1);
  const questionIndex = board.questions.findIndex(question => question.wordId === removed.id);
  const [question] = board.questions.splice(questionIndex, 1);
  board.grid[0][7].questionIds = [];
  for (const point of removed.coordinates) {
    board.grid[point.row][point.col].wordIds =
      board.grid[point.row][point.col].wordIds.filter(id => id !== removed.id);
  }
  const report = validateSerializedScanword(board);
  assert.ok(report.errors.some(error => error.type === "MANDATORY_RIGHT_EDGE_ELEVEN_SLOT_MISSING"));
});

test("deterministic mutation sweep rejects an unassigned role at every board coordinate", () => {
  const baseline = buildValidFixture();
  assert.equal(validateSerializedScanword(baseline).valid, true);
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 8; col++) {
      const mutant = JSON.parse(JSON.stringify(baseline));
      mutant.grid[row][col].type = "unassigned";
      const report = validateSerializedScanword(mutant);
      assert.equal(report.valid, false, "mutation escaped at " + row + "," + col);
      assert.ok(report.errors.some(error =>
        error.type === "UNASSIGNED_CELL" && error.row === row && error.col === col
      ), "missing cell-role diagnostic at " + row + "," + col);
    }
  }
});

test("deterministic mutation sweep rejects a shifted first letter in every answer path", () => {
  const baseline = buildValidFixture();
  for (const original of baseline.words) {
    const mutant = JSON.parse(JSON.stringify(baseline));
    const word = mutant.words.find(item => item.id === original.id);
    if (word.direction === "right") word.coordinates[0].col += 1;
    else word.coordinates[0].row += 1;
    const report = validateSerializedScanword(mutant);
    assert.equal(report.valid, false, "coordinate mutation escaped for " + original.id);
    assert.ok(report.errors.some(error =>
      error.wordId === original.id && error.type === "NON_CONTIGUOUS_WORD"
    ), "missing path diagnostic for " + original.id);
  }
});

test("ownership mutation sweep rejects missing question ownership at every clue cell", () => {
  const baseline = buildValidFixture();
  const clueCells = [];
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 8; col++) {
      if (baseline.grid[row][col].type === "question") clueCells.push({ row, col });
    }
  }
  assert.ok(clueCells.length > 0);
  for (const point of clueCells) {
    const mutant = JSON.parse(JSON.stringify(baseline));
    mutant.grid[point.row][point.col].questionIds = [];
    const report = validateSerializedScanword(mutant);
    assert.ok(report.errors.some(error =>
      error.type === "QUESTION_OWNERSHIP_MISMATCH"
      && error.row === point.row && error.col === point.col
    ), "missing question ownership diagnostic at " + point.row + "," + point.col);
  }
});

test("ownership mutation sweep rejects missing word ownership at every letter cell", () => {
  const baseline = buildValidFixture();
  const letterCells = [];
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 8; col++) {
      if (baseline.grid[row][col].type === "letter") letterCells.push({ row, col });
    }
  }
  assert.ok(letterCells.length > 0);
  for (const point of letterCells) {
    const mutant = JSON.parse(JSON.stringify(baseline));
    mutant.grid[point.row][point.col].wordIds = [];
    const report = validateSerializedScanword(mutant);
    assert.ok(report.errors.some(error =>
      error.type === "LETTER_OWNERSHIP_MISMATCH"
      && error.row === point.row && error.col === point.col
    ), "missing letter ownership diagnostic at " + point.row + "," + point.col);
  }
});

test("rejects cross-direction outgoing answers from one clue", () => {
  const board = buildValidFixture();
  const original = board.words.find(word => word.direction === "right" && word.special == null);
  assert.ok(original, "fixture must contain an ordinary RIGHT answer");
  const duplicate = {
    ...original,
    id: "cross-direction-duplicate",
    question: "Второй ответ из той же клетки",
    direction: "down",
    coordinates: original.coordinates.map(point => ({ ...point }))
  };
  const duplicateQuestion = {
    id: "cross-direction-question",
    wordId: duplicate.id,
    text: duplicate.question,
    clue: { ...duplicate.clue },
    direction: duplicate.direction,
    length: duplicate.length,
    imageKey: null
  };
  board.words.push(duplicate);
  board.questions.push(duplicateQuestion);
  board.grid[duplicate.clue.row][duplicate.clue.col].questionIds.push(duplicateQuestion.id);
  for (const point of duplicate.coordinates) {
    board.grid[point.row][point.col].wordIds.push(duplicate.id);
  }

  const report = validateSerializedScanword(board);
  assert.ok(report.errors.some(error =>
    error.type === "QUESTION_OUTGOING_COUNT"
    && error.row === duplicate.clue.row
    && error.col === duplicate.clue.col
  ), "the independent validator must reject two outgoing answers even when directions differ");
});

test("mutation sweep rejects a corrupted letter at every occupied coordinate", () => {
  const baseline = buildValidFixture();
  const letterCells = [];
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 8; col++) {
      if (baseline.grid[row][col].type === "letter") letterCells.push({ row, col });
    }
  }
  for (const point of letterCells) {
    const mutant = JSON.parse(JSON.stringify(baseline));
    const cell = mutant.grid[point.row][point.col];
    cell.letter = cell.letter === "Я" ? "А" : "Я";
    const report = validateSerializedScanword(mutant);
    assert.ok(report.errors.some(error =>
      error.type === "LETTER_CONFLICT" && error.row === point.row && error.col === point.col
    ), "missing letter mismatch diagnostic at " + point.row + "," + point.col);
  }
});

test("mutation sweep rejects foreign word ownership at every letter coordinate", () => {
  const baseline = buildValidFixture();
  const letterCells = [];
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 8; col++) {
      if (baseline.grid[row][col].type === "letter") letterCells.push({ row, col });
    }
  }
  for (const point of letterCells) {
    const mutant = JSON.parse(JSON.stringify(baseline));
    mutant.grid[point.row][point.col].wordIds.push("foreign-word-owner");
    const report = validateSerializedScanword(mutant);
    assert.ok(report.errors.some(error =>
      error.type === "LETTER_OWNERSHIP_MISMATCH"
      && error.row === point.row && error.col === point.col
    ), "missing foreign-owner diagnostic at " + point.row + "," + point.col);
  }
});

test("mutation sweep rejects substituted question ownership at every clue coordinate", () => {
  const baseline = buildValidFixture();
  const clueCells = [];
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 8; col++) {
      if (baseline.grid[row][col].type === "question") clueCells.push({ row, col });
    }
  }
  for (const point of clueCells) {
    const mutant = JSON.parse(JSON.stringify(baseline));
    mutant.grid[point.row][point.col].questionIds = ["foreign-question-owner"];
    const report = validateSerializedScanword(mutant);
    assert.ok(report.errors.some(error =>
      error.type === "QUESTION_OWNERSHIP_MISMATCH"
      && error.row === point.row && error.col === point.col
    ), "missing substituted-question diagnostic at " + point.row + "," + point.col);
  }
});

test("accepts the documented minimum of five central clue cells", () => {
  const board = buildValidFixture();
  const central = [];
  for (let row = 3; row <= 8; row++) {
    for (let col = 3; col <= 5; col++) {
      if (board.grid[row][col].type === "question") central.push({ row, col });
    }
  }
  assert.equal(central.length, 6, "baseline fixture must start with six central clues");
  const point = central[central.length - 1];
  board.grid[point.row][point.col].type = "letter";
  board.grid[point.row][point.col].letter = letterAt(point.row, point.col);
  const report = validateSerializedScanword(board);
  assert.equal(report.metrics.centerQuestionCells, 5);
  assert.ok(!report.errors.some(error => error.type === "INSUFFICIENT_CENTER_QUESTIONS"),
    "five central clue cells satisfy the project minimum");
});

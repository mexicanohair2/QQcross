/*
 * QQCross independent serialized-board validator.
 *
 * Deliberately dependency-free: this module must never import production
 * generator, CSP, topology, assembler, dictionary, grid or validator code.
 * It validates the persisted board contract from the serialized payload only.
 */
const WIDTH = 8;
const HEIGHT = 12;
const TOTAL_CELLS = WIDTH * HEIGHT;
const ROLES = new Set(["corner", "question", "letter"]);
const LETTER = /^[А-ЯЁ]$/u;
const ANSWER = /^[А-ЯЁ]{2,11}$/u;
const VECTORS = Object.freeze({
  right: Object.freeze({ row: 0, col: 1 }),
  down: Object.freeze({ row: 1, col: 0 })
});

function key(row, col) {
  return row + "," + col;
}

function inBounds(row, col) {
  return Number.isInteger(row) && Number.isInteger(col)
    && row >= 0 && row < HEIGHT && col >= 0 && col < WIDTH;
}

function sorted(values) {
  return [...values].sort();
}

function sameArray(actual, expected) {
  return Array.isArray(actual)
    && actual.length === expected.length
    && sorted(actual).every((value, index) => value === sorted(expected)[index]);
}

function result(errors, metrics = {}) {
  return {
    valid: errors.length === 0,
    errors,
    metrics: {
      totalCells: TOTAL_CELLS,
      words: 0,
      questions: 0,
      questionCells: 0,
      letterCells: 0,
      crossings: 0,
      connectedWords: 0,
      ...metrics
    }
  };
}

export function validateSerializedScanword(scanword) {
  const errors = [];
  const add = (type, details = {}) => errors.push({ type, ...details });

  if (!scanword || typeof scanword !== "object") {
    add("INVALID_SCANWORD");
    return result(errors);
  }
  if (scanword.width !== WIDTH || scanword.height !== HEIGHT) {
    add("INVALID_DIMENSIONS", {
      expected: { width: WIDTH, height: HEIGHT },
      actual: { width: scanword.width, height: scanword.height }
    });
  }

  const grid = scanword.grid;
  if (!Array.isArray(grid) || grid.length !== HEIGHT
    || grid.some(row => !Array.isArray(row) || row.length !== WIDTH)) {
    add("INVALID_GRID_SHAPE", { expected: "12 rows × 8 cells" });
    return result(errors);
  }

  const words = Array.isArray(scanword.words) ? scanword.words : [];
  const questions = Array.isArray(scanword.questions) ? scanword.questions : [];
  if (!Array.isArray(scanword.words)) add("WORDS_NOT_ARRAY");
  if (!Array.isArray(scanword.questions)) add("QUESTIONS_NOT_ARRAY");

  if (grid[0][0]?.type !== "corner") add("CORNER_NOT_EMPTY");
  let questionCells = 0;
  let letterCells = 0;
  let interiorQuestions = 0;
  let centerQuestions = 0;

  for (let row = 0; row < HEIGHT; row++) {
    for (let col = 0; col < WIDTH; col++) {
      const cell = grid[row][col];
      if (!cell || !ROLES.has(cell.type)) {
        add("UNASSIGNED_CELL", { row, col, actual: cell?.type ?? null });
        continue;
      }
      if (cell.type === "corner") {
        if (row !== 0 || col !== 0) add("EXTRA_CORNER", { row, col });
        if (cell.letter != null || (cell.questionIds?.length ?? 0) !== 0
          || (cell.wordIds?.length ?? 0) !== 0) {
          add("CORNER_HAS_REFERENCES", { row, col });
        }
      } else if (cell.type === "question") {
        questionCells++;
        if (cell.letter != null) add("QUESTION_HAS_LETTER", { row, col });
        if (row > 0 && col > 0 && col < WIDTH - 1) interiorQuestions++;
        if (row >= 3 && row <= 8 && col >= 3 && col <= 5) centerQuestions++;
      } else {
        letterCells++;
        if (typeof cell.letter !== "string" || !LETTER.test(cell.letter)) {
          add("INVALID_LETTER", { row, col, actual: cell.letter ?? null });
        }
      }
    }
  }

  for (let col = 1; col < WIDTH; col++) {
    if (grid[0][col]?.type !== "question") add("TOP_ROW_NOT_QUESTION", { row: 0, col });
  }
  for (let row = 1; row < HEIGHT; row++) {
    if (grid[row][0]?.type !== "question") add("LEFT_COLUMN_NOT_QUESTION", { row, col: 0 });
    if (grid[row][WIDTH - 1]?.type === "question") {
      add("RIGHT_COLUMN_INTERIOR_QUESTION", { row, col: WIDTH - 1 });
    }
    for (const col of [1, 2]) {
      if (grid[row][col]?.type !== "letter") {
        add("MANDATORY_ELEVEN_PATH_INTERRUPTED", { row, col });
      }
    }
  }
  if (interiorQuestions < 6) add("INSUFFICIENT_INTERIOR_QUESTIONS", { actual: interiorQuestions });
  if (centerQuestions < 6) add("INSUFFICIENT_CENTER_QUESTIONS", { actual: centerQuestions });

  const wordIds = new Set();
  const questionIds = new Set();
  const questionsByWord = new Map();
  for (const question of questions) {
    if (!question || typeof question !== "object" || !question.id || !question.wordId) {
      add("INVALID_QUESTION_RECORD");
      continue;
    }
    if (questionIds.has(question.id)) add("DUPLICATE_QUESTION_ID", { questionId: question.id });
    questionIds.add(question.id);
    if (questionsByWord.has(question.wordId)) {
      add("MULTIPLE_QUESTIONS_FOR_WORD", { wordId: question.wordId });
    } else {
      questionsByWord.set(question.wordId, question);
    }
  }

  const outgoingByClue = new Map();
  const ownersByLetter = new Map();
  const expectedQuestionIds = new Map();
  const expectedWordIds = new Map();
  const normalizedAnswers = new Map();
  const mandatoryByColumn = new Map();
  let mandatoryRightEdgeElevenSlots = 0;

  for (const word of words) {
    if (!word || typeof word !== "object" || !word.id) {
      add("INVALID_WORD_RECORD");
      continue;
    }
    if (wordIds.has(word.id)) {
      add("DUPLICATE_WORD_ID", { wordId: word.id });
      continue;
    }
    wordIds.add(word.id);

    const answer = word.answer;
    if (typeof answer !== "string" || !ANSWER.test(answer)) {
      add("INVALID_ANSWER", { wordId: word.id, answer: answer ?? null });
    }
    if (word.length !== answer?.length) {
      add("WORD_LENGTH_MISMATCH", { wordId: word.id, declared: word.length, actual: answer?.length ?? null });
    }
    if (!String(word.question ?? "").trim()) add("EMPTY_WORD_QUESTION", { wordId: word.id });

    const answerKey = typeof answer === "string" ? answer.replaceAll("Ё", "Е") : "";
    if (answerKey && normalizedAnswers.has(answerKey)) {
      add("DUPLICATE_ANSWER", { wordId: word.id, otherWordId: normalizedAnswers.get(answerKey) });
    } else if (answerKey) {
      normalizedAnswers.set(answerKey, word.id);
    }

    const vector = VECTORS[word.direction];
    if (!vector) {
      add("DISALLOWED_ANSWER_DIRECTION", { wordId: word.id, direction: word.direction ?? null });
      continue;
    }

    const clue = word.clue;
    if (!inBounds(clue?.row, clue?.col)) {
      add("INVALID_CLUE_COORDINATE", { wordId: word.id, clue: clue ?? null });
      continue;
    }
    if (grid[clue.row][clue.col]?.type !== "question") {
      add("WORD_START_NOT_QUESTION", { wordId: word.id, clue });
    }

    const clueKey = key(clue.row, clue.col);
    outgoingByClue.set(clueKey, (outgoingByClue.get(clueKey) ?? 0) + 1);

    const question = questionsByWord.get(word.id);
    if (!question) {
      add("QUESTION_RECORD_MISSING", { wordId: word.id });
    } else {
      if (question.clue?.row !== clue.row || question.clue?.col !== clue.col
        || question.direction !== word.direction || question.length !== answer?.length
        || question.text !== word.question) {
        add("QUESTION_WORD_MISMATCH", { wordId: word.id, questionId: question.id });
      }
      expectedQuestionIds.set(clueKey, question.id);
    }

    if (!Array.isArray(word.coordinates) || word.coordinates.length !== answer?.length) {
      add("COORDINATE_COUNT_MISMATCH", {
        wordId: word.id, expected: answer?.length ?? null,
        actual: Array.isArray(word.coordinates) ? word.coordinates.length : null
      });
      continue;
    }

    let coordinatesValid = true;
    for (let index = 0; index < word.coordinates.length; index++) {
      const point = word.coordinates[index];
      const expectedRow = clue.row + vector.row * (index + 1);
      const expectedCol = clue.col + vector.col * (index + 1);
      if (!inBounds(point?.row, point?.col)) {
        add("OUT_OF_BOUNDS", { wordId: word.id, index, point: point ?? null });
        coordinatesValid = false;
        continue;
      }
      if (point.row !== expectedRow || point.col !== expectedCol) {
        add("NON_CONTIGUOUS_WORD", {
          wordId: word.id, index,
          expected: { row: expectedRow, col: expectedCol },
          actual: point
        });
        coordinatesValid = false;
      }
      const cell = grid[point.row][point.col];
      if (cell?.type !== "letter") {
        add("WORD_CROSSES_NON_LETTER", { wordId: word.id, row: point.row, col: point.col });
        coordinatesValid = false;
      }
      if (cell?.letter !== answer?.[index]) {
        add("LETTER_CONFLICT", {
          wordId: word.id, row: point.row, col: point.col,
          expected: answer?.[index] ?? null, actual: cell?.letter ?? null
        });
      }
      const letterKey = key(point.row, point.col);
      if (!ownersByLetter.has(letterKey)) ownersByLetter.set(letterKey, new Set());
      ownersByLetter.get(letterKey).add(word.id);
      if (!expectedWordIds.has(letterKey)) expectedWordIds.set(letterKey, new Set());
      expectedWordIds.get(letterKey).add(word.id);
    }

    const terminalRow = clue.row + vector.row * (answer?.length + 1);
    const terminalCol = clue.col + vector.col * (answer?.length + 1);
    if (inBounds(terminalRow, terminalCol)) {
      if (grid[terminalRow][terminalCol]?.type !== "question") {
        add("MISSING_TERMINAL_QUESTION", { wordId: word.id, terminal: { row: terminalRow, col: terminalCol } });
      }
      if (word.special != null) add("UNEXPECTED_SPECIAL_MARKER", { wordId: word.id, special: word.special });
    } else {
      const validRightBoundary = word.direction === "right" && terminalCol === WIDTH && terminalRow === clue.row;
      const validBottomBoundary = word.direction === "down" && terminalRow === HEIGHT && terminalCol === clue.col;
      const mandatoryFirst = word.direction === "down" && clue.row === 0 && clue.col === 1
        && answer?.length === 11 && word.special === "ELEVEN_LETTER_BOTTOM_BOUNDARY";
      const ordinaryBoundary = (validRightBoundary || validBottomBoundary) && word.special === "BOARD_BOUNDARY";
      if (!mandatoryFirst && !ordinaryBoundary) {
        add("INVALID_BOARD_BOUNDARY", {
          wordId: word.id, direction: word.direction,
          terminal: { row: terminalRow, col: terminalCol },
          special: word.special ?? null
        });
      }
    }

    if (word.special === "ELEVEN_LETTER_BOTTOM_BOUNDARY") {
      if (!(word.direction === "down" && clue.row === 0 && clue.col === 1 && answer?.length === 11)) {
        add("MALFORMED_SPECIAL_ELEVEN_PATH", { wordId: word.id, clue, direction: word.direction, length: answer?.length ?? null });
      }
    }
    if (word.thematicSpecial === true
      && !(word.direction === "down" && clue.row === 0 && clue.col === 1 && answer?.length === 11)) {
      add("INVALID_THEMATIC_SPECIAL_MARKER", { wordId: word.id });
    }

    if (word.direction === "down" && clue.row === 0 && [1, 2].includes(clue.col)
      && answer?.length === 11) {
      mandatoryByColumn.set(clue.col, (mandatoryByColumn.get(clue.col) ?? 0) + 1);
    }
    // The top-right question plus a clue-free right edge necessarily owns
    // a third structural DOWN path spanning rows 1..11. It is not the
    // thematic special answer and must not be counted as one of columns 1/2.
    if (word.direction === "down" && clue.row === 0 && clue.col === WIDTH - 1
      && answer?.length === HEIGHT - 1) {
      mandatoryRightEdgeElevenSlots++;
    }
    if (!coordinatesValid && word.coordinates.length === 0) {
      // Keep the word in the graph as an isolated node; the connectivity gate below
      // must independently reject it rather than silently dropping the record.
      if (!ownersByLetter.has("__isolated__" + word.id)) ownersByLetter.set("__isolated__" + word.id, new Set([word.id]));
    }
  }

  for (const column of [1, 2]) {
    if (mandatoryByColumn.get(column) !== 1) {
      add("MANDATORY_ELEVEN_SLOT_MISSING", { column, actual: mandatoryByColumn.get(column) ?? 0 });
    }
  }
  if (mandatoryRightEdgeElevenSlots !== 1) {
    add("MANDATORY_RIGHT_EDGE_ELEVEN_SLOT_MISSING", { actual: mandatoryRightEdgeElevenSlots });
  }
  if (words.length !== questions.length) {
    add("WORD_QUESTION_COUNT_MISMATCH", { words: words.length, questions: questions.length });
  }

  for (let row = 0; row < HEIGHT; row++) {
    for (let col = 0; col < WIDTH; col++) {
      const cell = grid[row][col];
      if (!cell || !ROLES.has(cell.type)) continue;
      const cellKey = key(row, col);
      const actualQuestionIds = Array.isArray(cell.questionIds) ? cell.questionIds : [];
      const actualWordIds = Array.isArray(cell.wordIds) ? cell.wordIds : [];
      if (cell.type === "question") {
        const outgoing = outgoingByClue.get(cellKey) ?? 0;
        if (outgoing !== 1) add("QUESTION_OUTGOING_COUNT", { row, col, actual: outgoing });
        const expectedQuestionId = expectedQuestionIds.get(cellKey);
        if (!expectedQuestionId || !sameArray(actualQuestionIds, [expectedQuestionId])) {
          add("QUESTION_OWNERSHIP_MISMATCH", { row, col, expected: expectedQuestionId ?? null, actual: actualQuestionIds });
        }
        if (actualWordIds.length !== 0) add("QUESTION_HAS_WORD_REFERENCES", { row, col, actual: actualWordIds });
      } else if (cell.type === "letter") {
        const expectedOwners = expectedWordIds.get(cellKey);
        if (!expectedOwners || expectedOwners.size === 0) {
          add("ORPHAN_LETTER", { row, col, letter: cell.letter ?? null });
        } else if (!sameArray(actualWordIds, [...expectedOwners])) {
          add("LETTER_OWNERSHIP_MISMATCH", { row, col, expected: [...expectedOwners], actual: actualWordIds });
        }
        if (actualQuestionIds.length !== 0) add("LETTER_HAS_QUESTION_REFERENCES", { row, col, actual: actualQuestionIds });
      }
    }
  }

  const adjacency = new Map(words.filter(word => word?.id).map(word => [word.id, new Set()]));
  for (const owners of ownersByLetter.values()) {
    const ids = [...owners].filter(id => adjacency.has(id));
    for (let left = 0; left < ids.length; left++) {
      for (let right = left + 1; right < ids.length; right++) {
        adjacency.get(ids[left]).add(ids[right]);
        adjacency.get(ids[right]).add(ids[left]);
      }
    }
  }
  const firstId = words.find(word => word?.id)?.id;
  const reached = new Set(firstId ? [firstId] : []);
  const queue = firstId ? [firstId] : [];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    for (const next of adjacency.get(queue[cursor]) ?? []) {
      if (!reached.has(next)) {
        reached.add(next);
        queue.push(next);
      }
    }
  }
  if (reached.size !== words.length) {
    add("DISCONNECTED_WORD_GRAPH", {
      connectedWords: reached.size,
      totalWords: words.length,
      disconnectedWordIds: words.filter(word => word?.id && !reached.has(word.id)).map(word => word.id)
    });
  }

  const crossings = [...ownersByLetter.values()].filter(owners => owners.size > 1).length;
  return result(errors, {
    words: words.length,
    questions: questions.length,
    questionCells,
    letterCells,
    interiorQuestionCells: interiorQuestions,
    centerQuestionCells: centerQuestions,
    crossings,
    connectedWords: reached.size,
    mandatoryRightEdgeElevenSlots
  });
}

const WIDTH = 8;
const HEIGHT = 12;
const TOTAL = WIDTH * HEIGHT;
const ALLOWED_DIRECTIONS = new Set(['right', 'down']);
const SPECIAL_ELEVEN = 'ELEVEN_LETTER_BOTTOM_BOUNDARY';

const key = (row, col) => row + ',' + col;
const inBounds = (row, col) => Number.isInteger(row) && Number.isInteger(col)
  && row >= 0 && row < HEIGHT && col >= 0 && col < WIDTH;
const canonicalAnswer = value => String(value ?? '').normalize('NFC').trim().toLocaleUpperCase('ru-RU').replaceAll('Ё', 'Е');
const normalizeQuestion = value => String(value ?? '').normalize('NFC').toLocaleLowerCase('ru-RU')
  .replace(/ё/gu, 'е').replace(/[«»"'“”]/gu, '')
  .replace(/[.,!?;:(){}—–-]+/gu, ' ').replace(/\s+/gu, ' ').trim();

/**
 * Solves the puzzle from visible clue text, clue image identity, slot geometry,
 * and the supplied dictionary. Stored answer strings and grid letters are not
 * used to build candidate domains.
 */
export function solveScanwordFromClues(words, questions, dictionary, options = {}) {
  const maxNodes = Number.isInteger(options.maxNodes) ? options.maxNodes : 50000;
  const questionByWord = new Map((Array.isArray(questions) ? questions : [])
    .filter(question => question && question.wordId != null)
    .map(question => [String(question.wordId), question]));
  const records = Array.isArray(dictionary) ? dictionary : [];
  const slots = (Array.isArray(words) ? words : []).map(word => {
    const question = questionByWord.get(String(word?.id));
    const clueText = normalizeQuestion(question?.text ?? word?.question);
    const imageKey = question?.imageKey ?? word?.imageKey ?? null;
    const candidateMap = new Map();
    for (const entry of records) {
      if (!entry || typeof entry !== 'object') continue;
      const clueForms = [entry.clue, entry.clueShort, entry.question]
        .filter(value => typeof value === 'string')
        .map(normalizeQuestion);
      if (!clueForms.includes(clueText)) continue;
      if (imageKey ? entry.imageKey !== imageKey : Boolean(entry.imageKey)) continue;
      const answer = canonicalAnswer(entry.answer);
      if (!/^[А-ЯЕЁ]+$/u.test(answer) || answer.length !== (word?.coordinates?.length ?? -1)) continue;
      candidateMap.set(answer, answer);
    }
    return {
      id: String(word?.id ?? ''),
      storedAnswer: canonicalAnswer(word?.answer),
      coordinates: Array.isArray(word?.coordinates) ? word.coordinates : [],
      candidates: [...candidateMap.values()]
    };
  });

  const missing = slots.filter(slot => slot.candidates.length === 0).map(slot => slot.id);
  if (missing.length) {
    return { status: 'no-candidates', solutionCount: 0, missingWordIds: missing, nodes: 0 };
  }

  const cellOwners = new Map();
  slots.forEach((slot, slotIndex) => {
    slot.coordinates.forEach((point, letterIndex) => {
      if (!inBounds(point?.row, point?.col)) return;
      const k = key(point.row, point.col);
      if (!cellOwners.has(k)) cellOwners.set(k, []);
      cellOwners.get(k).push({ slotIndex, letterIndex });
    });
  });
  const neighbors = slots.map(() => []);
  for (const owners of cellOwners.values()) {
    if (owners.length < 2) continue;
    for (let i = 0; i < owners.length; i++) {
      for (let j = i + 1; j < owners.length; j++) {
        const a = owners[i], b = owners[j];
        neighbors[a.slotIndex].push({ other: b.slotIndex, ownIndex: a.letterIndex, otherIndex: b.letterIndex });
        neighbors[b.slotIndex].push({ other: a.slotIndex, ownIndex: b.letterIndex, otherIndex: a.letterIndex });
      }
    }
  }

  const assigned = new Map();
  const solutions = [];
  let nodes = 0;
  let limitReached = false;
  function compatible(slotIndex, answer) {
    for (const edge of neighbors[slotIndex]) {
      const otherAnswer = assigned.get(edge.other);
      if (otherAnswer && answer[edge.ownIndex] !== otherAnswer[edge.otherIndex]) return false;
    }
    return true;
  }
  function search() {
    if (solutions.length >= 2 || limitReached) return;
    if (assigned.size === slots.length) {
      solutions.push(new Map(assigned));
      return;
    }
    if (++nodes > maxNodes) {
      limitReached = true;
      return;
    }
    let chosen = -1;
    let chosenDomain = null;
    for (let i = 0; i < slots.length; i++) {
      if (assigned.has(i)) continue;
      const domain = slots[i].candidates.filter(answer => compatible(i, answer));
      if (domain.length === 0) return;
      if (chosenDomain === null || domain.length < chosenDomain.length) {
        chosen = i;
        chosenDomain = domain;
        if (domain.length === 1) break;
      }
    }
    for (const answer of chosenDomain ?? []) {
      assigned.set(chosen, answer);
      search();
      assigned.delete(chosen);
      if (solutions.length >= 2 || limitReached) break;
    }
  }
  search();
  if (limitReached) return { status: 'limit', solutionCount: solutions.length, nodes };
  if (solutions.length === 0) return { status: 'no-consistent-solution', solutionCount: 0, nodes };
  const solved = Object.fromEntries([...solutions[0]].map(([index, answer]) => [slots[index].id, answer]));
  const mismatches = slots.filter(slot => solved[slot.id] !== slot.storedAnswer)
    .map(slot => ({ wordId: slot.id, expected: solved[slot.id], stored: slot.storedAnswer }));
  return {
    status: solutions.length === 1 ? 'unique' : 'ambiguous',
    solutionCount: solutions.length,
    nodes,
    solution: solved,
    mismatches
  };
}

function sameArray(actual, expected) {
  const a = [...new Set(Array.isArray(actual) ? actual : [])].sort();
  const b = [...new Set(expected)].sort();
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

/**
 * Independent QQCross audit. No imports from generator, topology, config,
 * dictionary normalization or the production validator.
 *
 * The supplied dictionary is the lexical authority for this run. This checks
 * membership and exact answer/clue pairing; human review is still required
 * for ambiguity and actual playability.
 */
export function auditScanwordIndependent(scanword, dictionary = []) {
  const errors = [];
  const warnings = [];
  const add = (code, message, details = {}) => errors.push({ code, message, ...details });
  const result = {
    valid: false, errors, warnings,
    metrics: {
      width: WIDTH, height: HEIGHT, totalCells: TOTAL, assignedCells: 0,
      questionCells: 0, letterCells: 0, words: 0, crossings: 0,
      centralQuestionCells: 0, imageCount: 0, specialElevenLetterWords: 0
    },
    humanReviewRequired: true
  };
  if (!scanword || typeof scanword !== 'object' || Array.isArray(scanword)) {
    add('INVALID_SCANWORD', 'Ожидался объект сканворда.');
    return result;
  }
  if (scanword.width !== WIDTH || scanword.height !== HEIGHT) {
    add('INVALID_DIMENSIONS', 'Размер должен быть строго 8 столбцов × 12 строк.', {
      expected: { width: WIDTH, height: HEIGHT },
      actual: { width: scanword.width, height: scanword.height }
    });
  }
  const grid = scanword.grid;
  if (!Array.isArray(grid) || grid.length !== HEIGHT
    || !grid.every(row => Array.isArray(row) && row.length === WIDTH)) {
    add('INVALID_GRID_SHAPE', 'Поле должно содержать ровно 12 строк по 8 ячеек.');
    return result;
  }

  const words = Array.isArray(scanword.words) ? scanword.words : [];
  const questions = Array.isArray(scanword.questions) ? scanword.questions : [];
  const dictionaryRecords = Array.isArray(dictionary) ? dictionary : [];
  result.metrics.words = words.length;
  result.metrics.solverSolutionCount = 0;
  const expectedOwners = new Map();
  const expectedLetters = new Map();
  const clueOwner = new Map();
  const questionIdsExpected = new Map();
  const terminalKeys = new Set();
  const wordById = new Map();
  const dictionaryById = new Map(dictionaryRecords.filter(x => x && x.id != null).map(x => [String(x.id), x]));
  const dictionaryByPair = new Map();
  for (const entry of dictionaryRecords) {
    if (!entry || typeof entry !== 'object') continue;
    const answer = canonicalAnswer(entry.answer);
    const clue = normalizeQuestion(entry.clue ?? entry.question ?? entry.clueShort);
    if (answer && clue) dictionaryByPair.set(answer + '|' + clue, entry);
  }

  for (let row = 0; row < HEIGHT; row++) {
    for (let col = 0; col < WIDTH; col++) {
      const cell = grid[row][col];
      if (!cell || !['corner', 'question', 'letter'].includes(cell.type)) {
        add('UNASSIGNED_CELL', 'Ячейка не имеет допустимого назначения.', {
          row, col, actualType: cell?.type ?? null
        });
        continue;
      }
      result.metrics.assignedCells++;
      if (cell.type === 'corner') {
        if (row !== 0 || col !== 0) add('EXTRA_CORNER', 'Единственный угол разрешён только в (0,0).', { row, col });
        if (cell.letter != null || (cell.wordIds?.length ?? 0) || (cell.questionIds?.length ?? 0)) {
          add('CORNER_NOT_EMPTY', 'Зарезервированный угол содержит данные.', { row, col });
        }
      } else if (cell.type === 'question') {
        result.metrics.questionCells++;
        if (cell.letter != null) add('QUESTION_HAS_LETTER', 'Вопросительная ячейка содержит букву.', { row, col });
        if (row >= 2 && row <= 9 && col >= 2 && col <= 5) result.metrics.centralQuestionCells++;
        if (row > 0 && col === WIDTH - 1 && Array.isArray(cell.questionIds) && cell.questionIds.length > 0) {
          add('RIGHT_COLUMN_QUESTION_CELL', 'В правом столбце не допускаются вопросительные клетки, начинающие ответы, ниже верхней строки.', { row, col });
        }
      } else {
        result.metrics.letterCells++;
        if (typeof cell.letter !== 'string' || !/^[А-ЯЁ]$/u.test(cell.letter)) {
          add('INVALID_LETTER', 'В буквенной ячейке должна находиться одна заглавная русская буква.', {
            row, col, actual: cell.letter ?? null
          });
        }
      }
    }
  }
  if (grid[0][0]?.type !== 'corner') add('MISSING_RESERVED_CORNER', 'Ячейка (0,0) должна быть зарезервирована.');
  if (grid[0][1]?.type !== 'question') add('MISSING_TOP_ANCHOR', 'Ячейка (0,1) должна быть вопросительной.');
  for (let row = 1; row < HEIGHT; row++) {
    if (grid[row][0]?.type !== 'question') {
      add('LEFT_BORDER_NOT_QUESTION', 'Левый столбец должен использоваться под вопросы.', { row, col: 0 });
    }
  }

  for (const word of words) {
    if (!word || typeof word !== 'object' || !word.id) {
      add('INVALID_WORD_RECORD', 'У каждого ответа должен быть ID.');
      continue;
    }
    const id = String(word.id);
    if (wordById.has(id)) {
      add('DUPLICATE_WORD_ID', 'Повторяется ID ответа.', { wordId: id });
      continue;
    }
    wordById.set(id, word);
    const answer = String(word.answer ?? '').normalize('NFC');
    const canonical = canonicalAnswer(answer);
    if (!/^[А-ЯЁ]+$/u.test(answer)) {
      add('NON_RUSSIAN_ANSWER', 'Ответ должен состоять только из русских букв.', { wordId: id, answer });
      continue;
    }
    if (answer.length < 2 || answer.length > 11) {
      add('ANSWER_LENGTH_OUT_OF_RANGE', 'Ответ должен содержать от 2 до 11 букв.', { wordId: id, length: answer.length });
    }
    if (word.length !== answer.length) {
      add('ANSWER_LENGTH_MISMATCH', 'Заявленная длина не совпадает с ответом.', {
        wordId: id, expected: answer.length, actual: word.length
      });
    }
    if (answer.length === 11 && word.special !== SPECIAL_ELEVEN) {
      add('UNMARKED_ELEVEN_LETTER_ANSWER', 'Ответ из 11 букв должен быть единственным специальным ответом с утверждённой геометрией.', { wordId: id, answer });
    }
    if (answer.length > 5 && answer.length < 11) {
      add('NON_SPECIAL_LONG_ANSWER', 'Обычные ответы не должны быть длиннее пяти букв; длинный ответ допускается только в специальном слоте из 11 букв.', {
        wordId: id, answer, length: answer.length
      });
    }
    if (typeof word.question !== 'string' || !word.question.trim()) {
      add('EMPTY_QUESTION', 'У ответа отсутствует формулировка вопроса.', { wordId: id });
    }
    if (!ALLOWED_DIRECTIONS.has(word.direction)) {
      add('FORBIDDEN_DIRECTION', 'Разрешены только RIGHT и DOWN.', {
        wordId: id, direction: word.direction, clue: word.clue ?? null
      });
      continue;
    }
    const clue = word.clue;
    if (!inBounds(clue?.row, clue?.col)) {
      add('INVALID_CLUE_COORDINATE', 'Координата вопроса находится вне поля.', { wordId: id, clue: clue ?? null });
      continue;
    }
    const clueKey = key(clue.row, clue.col);
    if (grid[clue.row][clue.col]?.type !== 'question') {
      add('WORD_START_NOT_QUESTION', 'Ответ начинается не из вопросительной ячейки.', {
        wordId: id, row: clue.row, col: clue.col
      });
    }
    if (clueOwner.has(clueKey)) {
      add('MULTIPLE_QUESTIONS_IN_CELL', 'Одна вопросительная ячейка назначена более чем одному вопросу.', {
        row: clue.row, col: clue.col, wordIds: [clueOwner.get(clueKey), id]
      });
    } else clueOwner.set(clueKey, id);
    if (clue.col === WIDTH - 1 && !(clue.row === 0 && word.direction === 'down')) {
      add('RIGHT_COLUMN_QUESTION_STRIP', 'Правая колонка не должна становиться полосой вопросов.', {
        wordId: id, row: clue.row, col: clue.col
      });
    }
    if (!Array.isArray(word.coordinates) || word.coordinates.length !== answer.length) {
      add('COORDINATE_COUNT_MISMATCH', 'Число координат не совпадает с длиной ответа.', {
        wordId: id, expected: answer.length, actual: word.coordinates?.length ?? null
      });
      continue;
    }
    const dr = word.direction === 'down' ? 1 : 0;
    const dc = word.direction === 'right' ? 1 : 0;
    let geometryOkay = true;
    for (let i = 0; i < answer.length; i++) {
      const expected = { row: clue.row + dr * (i + 1), col: clue.col + dc * (i + 1) };
      const actual = word.coordinates[i];
      if (!inBounds(actual?.row, actual?.col)) {
        add('LETTER_OUT_OF_BOUNDS', 'Буква ответа выходит за границы поля.', { wordId: id, index: i, actual });
        geometryOkay = false;
        continue;
      }
      if (actual.row !== expected.row || actual.col !== expected.col) {
        add('NON_CONTIGUOUS_WORD', 'Координаты ответа не соответствуют RIGHT/DOWN.', {
          wordId: id, index: i, expected, actual
        });
        geometryOkay = false;
      }
      const k = key(actual.row, actual.col);
      if (!expectedOwners.has(k)) expectedOwners.set(k, new Set());
      expectedOwners.get(k).add(id);
      if (expectedLetters.has(k) && expectedLetters.get(k) !== answer[i]) {
        add('CROSSING_LETTER_CONFLICT', 'Пересекающиеся ответы содержат разные буквы.', {
          wordId: id, row: actual.row, col: actual.col,
          previous: expectedLetters.get(k), actual: answer[i]
        });
      } else expectedLetters.set(k, answer[i]);
      const cell = grid[actual.row][actual.col];
      if (cell?.type !== 'letter') {
        add('WORD_CROSSES_NON_LETTER', 'Ответ занимает ячейку, которая не является буквенной.', {
          wordId: id, row: actual.row, col: actual.col, cellType: cell?.type ?? null
        });
      } else if (cell.letter !== answer[i]) {
        add('CELL_LETTER_MISMATCH', 'Буква сетки не совпадает с ответом.', {
          wordId: id, row: actual.row, col: actual.col, expected: answer[i], actual: cell.letter
        });
      }
    }
    if (!geometryOkay) continue;
    const terminal = { row: clue.row + dr * (answer.length + 1), col: clue.col + dc * (answer.length + 1) };
    if (word.special === SPECIAL_ELEVEN) {
      result.metrics.specialElevenLetterWords++;
      const correct = answer.length === 11 && clue.row === 0 && clue.col === 1
        && word.direction === 'down'
        && word.coordinates.every((p, i) => p.row === i + 1 && p.col === 1)
        && terminal.row === HEIGHT && terminal.col === 1;
      if (!correct) add('INVALID_SPECIAL_ELEVEN', 'Специальный ответ из 11 букв имеет неверную геометрию.', {
        wordId: id, clue, direction: word.direction, terminal
      });
    } else if (word.special === 'BOTTOM_EDGE_STANDARD_BOUNDARY') {
      const correct = answer.length >= 2 && answer.length <= 11
        && word.direction === 'down'
        && clue.row + answer.length === HEIGHT - 1
        && clue.col >= 3 && clue.col < WIDTH - 1
        && terminal.row === HEIGHT && terminal.col === clue.col;
      if (!correct) add('INVALID_BOTTOM_EDGE_BOUNDARY', 'Обычный ответ у нижней границы имеет неверную геометрию.', {
        wordId: id, clue, direction: word.direction, terminal, length: answer.length
      });
    } else if (word.special === 'RIGHT_EDGE_STANDARD_BOUNDARY') {
      const correct = answer.length >= 2 && answer.length <= 11
        && word.direction === 'right'
        && clue.col + answer.length === WIDTH - 1
        && terminal.row === clue.row && terminal.col === WIDTH;
      if (!correct) add('INVALID_RIGHT_EDGE_BOUNDARY', 'Обычный ответ у правой границы имеет неверную геометрию.', {
        wordId: id, clue, direction: word.direction, terminal, length: answer.length
      });
    } else {
      if (word.special != null) add('UNKNOWN_SPECIAL_RULE', 'Неизвестное специальное исключение.', { wordId: id, special: word.special });
      if (!inBounds(terminal.row, terminal.col)) {
        add('ANSWER_TERMINAL_OUT_OF_BOUNDS', 'Обычный ответ должен завершаться вопросительной ячейкой внутри поля.', {
          wordId: id, terminal
        });
      } else if (grid[terminal.row][terminal.col]?.type !== 'question') {
        add('MISSING_TERMINAL_QUESTION', 'После последней буквы ответа должна быть вопросительная ячейка.', { wordId: id, terminal });
      } else terminalKeys.add(key(terminal.row, terminal.col));
    }

    for (const [otherId, other] of wordById) {
      if (otherId !== id && canonicalAnswer(other.answer) === canonical) {
        add('DUPLICATE_ANSWER', 'Один ответ повторяется в одном сканворде.', { wordId: id, otherWordId: otherId, answer });
        break;
      }
    }
    let lexicalEntry = word.entryId != null ? dictionaryById.get(String(word.entryId)) : null;
    if (!lexicalEntry) lexicalEntry = dictionaryByPair.get(canonical + '|' + normalizeQuestion(word.question));
    if (dictionaryRecords.length && !lexicalEntry) {
      add('ANSWER_QUESTION_NOT_IN_DICTIONARY', 'Пара «ответ-вопрос» отсутствует в переданном словаре.', {
        wordId: id, entryId: word.entryId ?? null, answer, question: word.question
      });
    } else if (lexicalEntry
      && (canonicalAnswer(lexicalEntry.answer) !== canonical
        || normalizeQuestion(lexicalEntry.clue ?? lexicalEntry.question ?? lexicalEntry.clueShort) !== normalizeQuestion(word.question))) {
      add('DICTIONARY_PAIR_MISMATCH', 'Ответ или вопрос не совпадает с лексической записью.', { wordId: id });
    }
  }

  if (result.metrics.assignedCells !== TOTAL) {
    add('NOT_ALL_CELLS_ASSIGNED', 'Не все 96 ячеек имеют допустимую роль.', {
      assigned: result.metrics.assignedCells, expected: TOTAL
    });
  }
  const centralCoordinates = [];
  for (let row = 2; row <= 9; row++) {
    for (let col = 2; col <= 5; col++) {
      if (grid[row][col]?.type === 'question') centralCoordinates.push({ row, col });
    }
  }
  const centralRows = new Set(centralCoordinates.map(point => point.row));
  const centralColumns = new Set(centralCoordinates.map(point => point.col));
  if (result.metrics.centralQuestionCells < 5 || centralRows.size < 3 || centralColumns.size < 2) {
    add('TOO_FEW_CENTRAL_QUESTIONS', 'В центральной области нужны минимум пять вопросительных клеток, распределённых по трём строкам и двум столбцам.', {
      actual: result.metrics.centralQuestionCells, rows: centralRows.size, columns: centralColumns.size,
      minimum: { cells: 5, rows: 3, columns: 2 }
    });
  }
  if (result.metrics.specialElevenLetterWords > 1) {
    add('MULTIPLE_SPECIAL_ELEVEN', 'На одном поле допускается не более одного специального ответа из 11 букв.', {
      actual: result.metrics.specialElevenLetterWords
    });
  }

  const questionIdsByCell = new Map();
  const normalizedQuestionOwners = new Map();
  for (const question of questions) {
    if (!question?.id || questionIdsByCell.has('id:' + String(question.id))) {
      add('DUPLICATE_QUESTION_ID', 'ID каждого вопроса должен быть уникальным.', { questionId: question?.id ?? null });
      continue;
    }
    questionIdsByCell.set('id:' + String(question.id), []);
    const word = wordById.get(String(question.wordId));
    if (!word) {
      add('QUESTION_WITHOUT_WORD', 'Вопрос не связан с существующим ответом.', {
        questionId: question.id, wordId: question.wordId ?? null
      });
      continue;
    }
    if (question.text !== word.question || question.direction !== word.direction
      || question.length !== word.length || !question.clue
      || question.clue.row !== word.clue?.row || question.clue.col !== word.clue?.col
      || (question.imageKey ?? null) !== (word.imageKey ?? null)) {
      add('QUESTION_WORD_METADATA_MISMATCH', 'Вопрос не совпадает с метаданными ответа.', {
        questionId: question.id, wordId: word.id
      });
    }
    const clueKey = key(word.clue.row, word.clue.col);
    if (!questionIdsExpected.has(clueKey)) questionIdsExpected.set(clueKey, []);
    questionIdsExpected.get(clueKey).push(String(question.id));
    const normalized = normalizeQuestion(question.text);
    const previous = normalizedQuestionOwners.get(normalized);
    const currentWord = wordById.get(String(question.wordId));
    if (previous && previous.wordId !== String(question.wordId)) {
      const previousWord = wordById.get(previous.wordId);
      const sharedPicturePrompt = Boolean(
        previousWord?.imageKey
        && currentWord?.imageKey
        && previousWord.imageKey !== currentWord.imageKey
        && /изображено на картинке|показано на картинке/u.test(normalized)
      );
      if (!sharedPicturePrompt) {
        add('DUPLICATE_QUESTION_TEXT', 'Повторяется формулировка вопроса.', {
          questionId: question.id, otherQuestionId: previous.questionId
        });
      }
    } else if (!previous) {
      normalizedQuestionOwners.set(normalized, {
        questionId: question.id,
        wordId: String(question.wordId)
      });
    }
  }

  for (const word of words) {
    if (!word?.id) continue;
    const linked = questions.filter(question => String(question?.wordId) === String(word.id));
    if (linked.length !== 1) add('WORD_QUESTION_COUNT', 'Каждому ответу должен соответствовать ровно один вопрос.', {
      wordId: word.id, actual: linked.length
    });
  }

  for (let row = 0; row < HEIGHT; row++) {
    for (let col = 0; col < WIDTH; col++) {
      const cell = grid[row][col];
      if (!cell) continue;
      const k = key(row, col);
      if (cell.type === 'letter') {
        const owners = expectedOwners.get(k) ?? new Set();
        if (owners.size === 0) add('ORPHAN_LETTER', 'Буква не принадлежит ни одному ответу.', { row, col, letter: cell.letter });
        if (!sameArray(cell.wordIds, [...owners])) add('LETTER_OWNER_MISMATCH', 'Список владельцев буквы не совпадает с независимой реконструкцией.', {
          row, col, expected: [...owners], actual: cell.wordIds ?? []
        });
        if ((cell.questionIds?.length ?? 0) > 0) add('LETTER_HAS_QUESTION', 'Буквенная ячейка содержит ID вопроса.', { row, col });
      } else if (cell.type === 'question') {
        const expected = questionIdsExpected.get(k) ?? [];
        if (expected.length === 0 && !terminalKeys.has(k)) add('ORPHAN_QUESTION_CELL', 'Вопросительная ячейка не является началом или корректным концом ответа.', { row, col });
        if (expected.length > 1) add('MULTIPLE_QUESTIONS_IN_CELL', 'В ячейке размещено более одного вопроса.', { row, col, questionIds: expected });
        if (!sameArray(cell.questionIds, expected)) add('QUESTION_OWNER_MISMATCH', 'Ссылки на вопрос в ячейке не совпадают с независимой реконструкцией.', {
          row, col, expected, actual: cell.questionIds ?? []
        });
        if ((cell.wordIds?.length ?? 0) > 0) add('QUESTION_HAS_WORD_OWNERS', 'Вопросительная ячейка содержит владельцев букв.', { row, col });
      }
    }
  }

  const imageWords = words.filter(word => word?.imageKey);
  result.metrics.imageCount = imageWords.length;
  if (imageWords.length > 4) add('TOO_MANY_IMAGES', 'Допускается не более четырёх вопросов с изображениями.', { actual: imageWords.length });
  if (new Set(imageWords.map(word => word.imageKey)).size !== imageWords.length) {
    add('DUPLICATE_IMAGE_KEY', 'Один ключ изображения используется более одного раза.');
  }
  if (dictionaryRecords.length && words.length && questions.length) {
    const solving = solveScanwordFromClues(words, questions, dictionaryRecords);
    result.metrics.solverSolutionCount = solving.solutionCount;
    result.metrics.solverNodes = solving.nodes;
    result.metrics.solverStatus = solving.status;
    if (solving.status === 'no-candidates') {
      add('UNSOLVABLE_QUESTION_CLUE', 'Для одного или нескольких вопросов не найден ответ в словаре.', {
        wordIds: solving.missingWordIds
      });
    } else if (solving.status === 'no-consistent-solution') {
      add('NO_CONSISTENT_SOLUTION', 'Ответы из словаря не образуют согласованное решение по пересечениям.');
    } else if (solving.status === 'ambiguous') {
      add('AMBIGUOUS_SCANWORD', 'По вопросам и пересечениям найдено несколько допустимых решений.', {
        solutionCount: solving.solutionCount
      });
    } else if (solving.status === 'limit') {
      warnings.push({
        code: 'SOLVER_SEARCH_LIMIT',
        message: 'Независимый решатель достиг лимита поиска; решаемость не сертифицирована.',
        nodes: solving.nodes
      });
    } else if (solving.status === 'unique' && solving.mismatches.length) {
      add('STORED_SOLUTION_MISMATCH', 'Сохранённые ответы не совпадают с единственным решением, полученным из вопросов и словаря.', {
        mismatches: solving.mismatches
      });
    }
  }

  result.metrics.crossings = [...expectedOwners.values()].filter(owners => owners.size > 1).length;
  if (result.metrics.letterCells === 0 || words.length === 0) add('EMPTY_PUZZLE', 'Сканворд не содержит ответов или букв.');
  const lengths = words.map(word => String(word?.answer ?? '').length).filter(length => length > 0);
  if (lengths.length && lengths.filter(length => length <= 5).length / lengths.length < 0.5) {
    warnings.push({
      code: 'LONG_ANSWER_DISTRIBUTION',
      message: 'Менее половины ответов имеют длину до пяти букв; требуется редакторская проверка.',
      shortAnswers: lengths.filter(length => length <= 5).length, totalAnswers: lengths.length
    });
  }
  if (dictionaryRecords.length === 0) warnings.push({
    code: 'DICTIONARY_NOT_SUPPLIED', message: 'Лексическая достоверность ответов не проверена: словарь не передан.'
  });
  warnings.push({
    code: 'HUMAN_SEMANTIC_REVIEW_REQUIRED',
    message: 'Однозначность формулировок и фактическая решаемость требуют независимого человеческого решения.'
  });
  result.valid = errors.length === 0;
  return result;
}

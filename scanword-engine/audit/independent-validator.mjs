/**
 * QQCross independent scanword audit.
 *
 * This module intentionally does not import generator, topology, placement,
 * CSP, or production-validator code. It audits the serialized board contract
 * from first principles.
 */
const WIDTH = 8;
const HEIGHT = 12;
const TOTAL_CELLS = WIDTH * HEIGHT;
const CENTER_ROWS = new Set([3, 4, 5, 6, 7, 8]);
const CENTER_COLS = new Set([3, 4, 5]);
const DIRECTIONS = Object.freeze({
  right: { dr: 0, dc: 1 },
  down: { dr: 1, dc: 0 }
});

const keyOf = ({ row, col }) => row + ',' + col;
const inBounds = ({ row, col } = {}) =>
  Number.isInteger(row) && Number.isInteger(col)
  && row >= 0 && row < HEIGHT && col >= 0 && col < WIDTH;

function normalizedAnswer(value) {
  return String(value ?? '').normalize('NFC').trim().toLocaleUpperCase('ru-RU');
}

function sameArrayAsSet(actual, expected) {
  if (!Array.isArray(actual)) return false;
  const a = [...new Set(actual)].sort();
  const e = [...new Set(expected)].sort();
  return a.length === e.length && a.every((value, index) => value === e[index]);
}

function issue(errors, code, message, details = {}) {
  errors.push({ code, message, ...details });
}

/**
 * @param {object} scanword Serialized QQCross scanword.
 * @param {Array<object>} dictionary Approved dictionary entries (id, answer,
 *   question or clue). Dictionary is mandatory for a lexical audit.
 * @returns {{valid:boolean, errors:Array, metrics:object}}
 */
export function auditScanwordIndependently(scanword, dictionary) {
  const errors = [];
  const metrics = {
    totalCells: TOTAL_CELLS,
    assignedCells: 0,
    questionCells: 0,
    letterCells: 0,
    words: 0,
    crossings: 0,
    centerQuestionCells: 0,
    actionableClueCells: 0,
    centerActionableClueCells: 0,
    interiorActionableClueCells: 0,
    rightColumnQuestionCells: 0,
    interiorQuestionCells: 0,
    terminalQuestionCells: 0,
    imageCount: 0,
    specialElevenLetterWords: 0
  };

  if (!scanword || typeof scanword !== 'object') {
    issue(errors, 'INVALID_SCANWORD', 'Не передан объект сканворда.');
    return { valid: false, errors, metrics };
  }

  if (scanword.width !== WIDTH || scanword.height !== HEIGHT) {
    issue(errors, 'INVALID_DIMENSIONS', 'Размер должен быть строго 8×12.', {
      expected: { width: WIDTH, height: HEIGHT },
      actual: { width: scanword.width, height: scanword.height }
    });
  }

  const grid = scanword.grid;
  if (!Array.isArray(grid) || grid.length !== HEIGHT
    || grid.some(row => !Array.isArray(row) || row.length !== WIDTH)) {
    issue(errors, 'INVALID_GRID_SHAPE', 'Сетка должна содержать 12 строк по 8 клеток.');
    return { valid: false, errors, metrics };
  }

  const words = Array.isArray(scanword.words) ? scanword.words : [];
  const questions = Array.isArray(scanword.questions) ? scanword.questions : [];
  metrics.words = words.length;

  if (!Array.isArray(dictionary) || dictionary.length === 0) {
    issue(errors, 'DICTIONARY_REQUIRED', 'Для независимой проверки существования слов необходим утверждённый словарь.');
  }
  const dictionaryById = new Map(
    (Array.isArray(dictionary) ? dictionary : [])
      .filter(entry => entry && entry.id != null)
      .map(entry => [String(entry.id), entry])
  );

  const wordsById = new Map();
  const wordsByClue = new Map();
  const expectedOwners = new Map();
  const expectedLetters = new Map();
  const answerOwners = new Map();
  const imageKeys = new Set();
  const imageClueCells = new Set();
  const terminalQuestionCells = new Set();
  const bottomRightTerminalKey = keyOf({ row: HEIGHT - 1, col: WIDTH - 1 });

  for (const word of words) {
    if (!word || typeof word !== 'object' || word.id == null || String(word.id) === '') {
      issue(errors, 'INVALID_WORD_RECORD', 'У каждого ответа должен быть ID.');
      continue;
    }
    const wordId = String(word.id);
    if (wordsById.has(wordId)) {
      issue(errors, 'DUPLICATE_WORD_ID', 'Повторяется ID ответа.', { wordId });
      continue;
    }
    wordsById.set(wordId, word);

    const answer = normalizedAnswer(word.answer);
    if (!/^[А-ЯЁ]{2,11}$/u.test(answer)) {
      issue(errors, 'INVALID_RUSSIAN_ANSWER', 'Ответ должен содержать от 2 до 11 русских букв.', {
        wordId, answer
      });
    }
    if (word.answer !== answer) {
      issue(errors, 'NON_NORMALIZED_ANSWER', 'Ответ должен быть записан заглавными русскими буквами.', {
        wordId, expected: answer, actual: word.answer
      });
    }
    if (word.length !== answer.length) {
      issue(errors, 'WORD_LENGTH_MISMATCH', 'Заявленная длина не совпадает с длиной ответа.', {
        wordId, expected: answer.length, actual: word.length
      });
    }
    if (word.special === 'ELEVEN_LETTER_BOTTOM_BOUNDARY') {
      if (answer.length !== 11) {
        issue(errors, 'INVALID_SPECIAL_ANSWER_LENGTH', 'Специальный ответ должен содержать ровно 11 букв.', {
          wordId, actual: answer.length
        });
      }
    } else if (answer.length > 5) {
      issue(errors, 'ORDINARY_ANSWER_TOO_LONG', 'Обычные ответы должны содержать от двух до пяти букв; длинный ответ разрешён только по специальному правилу из 11 букв.', {
        wordId, actual: answer.length, maximum: 5
      });
    }
    if (answerOwners.has(answer)) {
      issue(errors, 'DUPLICATE_ANSWER', 'Один ответ повторяется в одном сканворде.', {
        wordId, otherWordId: answerOwners.get(answer), answer
      });
    } else {
      answerOwners.set(answer, wordId);
    }

    const clue = word.clue;
    if (!inBounds(clue)) {
      issue(errors, 'INVALID_CLUE_COORDINATE', 'Координата вопроса находится вне поля.', {
        wordId, clue: clue ?? null
      });
      continue;
    }

    const clueKey = keyOf(clue);
    if (!wordsByClue.has(clueKey)) wordsByClue.set(clueKey, []);
    wordsByClue.get(clueKey).push(word);

    const direction = DIRECTIONS[word.direction];
    if (!direction) {
      issue(errors, 'DISALLOWED_DIRECTION', 'Разрешены только RIGHT и DOWN.', {
        wordId, direction: word.direction, clue
      });
      continue;
    }

    if (grid[clue.row][clue.col]?.type !== 'question') {
      issue(errors, 'WORD_START_NOT_QUESTION', 'Ответ должен начинаться в вопросительной клетке.', {
        wordId, clue
      });
    }
    if (!Array.isArray(word.coordinates) || word.coordinates.length !== answer.length) {
      issue(errors, 'COORDINATE_COUNT_MISMATCH', 'Количество координат не совпадает с длиной ответа.', {
        wordId, expected: answer.length, actual: word.coordinates?.length ?? null
      });
      continue;
    }

    for (let index = 0; index < answer.length; index++) {
      const point = word.coordinates[index];
      const expected = {
        row: clue.row + direction.dr * (index + 1),
        col: clue.col + direction.dc * (index + 1)
      };
      if (!inBounds(point)) {
        issue(errors, 'LETTER_OUT_OF_BOUNDS', 'Координата буквы находится за пределами поля.', {
          wordId, index, coordinate: point ?? null
        });
        continue;
      }
      if (point.row !== expected.row || point.col !== expected.col) {
        issue(errors, 'NON_CONTIGUOUS_WORD', 'Координаты не соответствуют направлению и порядку букв.', {
          wordId, index, expected, actual: point
        });
      }
      const cellKey = keyOf(point);
      const cell = grid[point.row][point.col];
      if (cell?.type !== 'letter') {
        issue(errors, 'WORD_CROSSES_NON_LETTER', 'Ответ проходит через клетку, которая не является буквой.', {
          wordId, coordinate: point, cellType: cell?.type ?? null
        });
      }
      if (cell?.letter !== answer[index]) {
        issue(errors, 'LETTER_MISMATCH', 'Буква сетки не совпадает с буквой ответа.', {
          wordId, coordinate: point, expected: answer[index], actual: cell?.letter ?? null
        });
      }
      if (!expectedOwners.has(cellKey)) expectedOwners.set(cellKey, new Set());
      expectedOwners.get(cellKey).add(wordId);
      const prior = expectedLetters.get(cellKey);
      if (prior != null && prior !== answer[index]) {
        issue(errors, 'CROSSING_CONFLICT', 'Пересекающиеся ответы требуют разные буквы.', {
          wordId, coordinate: point, expected: prior, actual: answer[index]
        });
      } else {
        expectedLetters.set(cellKey, answer[index]);
      }
    }

    if (word.imageKey) {
      metrics.imageCount++;
      if (imageKeys.has(String(word.imageKey))) {
        issue(errors, 'DUPLICATE_IMAGE_KEY', 'Один ключ изображения используется более одного раза.', {
          wordId, imageKey: word.imageKey
        });
      }
      imageKeys.add(String(word.imageKey));
      const imageCell = keyOf(clue);
      if (imageClueCells.has(imageCell)) {
        issue(errors, 'IMAGE_CLUE_CELL_COLLISION', 'Два изображения не могут занимать одну вопросительную клетку.', {
          wordId, clue
        });
      }
      imageClueCells.add(imageCell);
    }

    if (word.special === 'ELEVEN_LETTER_BOTTOM_BOUNDARY') {
      metrics.specialElevenLetterWords++;
      const correct = answer.length === 11 && clue.row === 0 && clue.col === 1
        && word.direction === 'down'
        && word.coordinates.every((point, index) => point.row === index + 1 && point.col === 1);
      if (!correct) {
        issue(errors, 'INVALID_SPECIAL_ELEVEN', 'Специальный ответ должен идти из (0,1) вниз ровно на 11 букв.', {
          wordId, clue, direction: word.direction
        });
      }
    } else if (word.special != null) {
      issue(errors, 'UNKNOWN_SPECIAL_RULE', 'Неизвестное специальное правило ответа.', {
        wordId, special: word.special
      });
    }

    if (dictionaryById.size > 0) {
      const entry = dictionaryById.get(String(word.entryId));
      if (!entry) {
        issue(errors, 'WORD_NOT_IN_DICTIONARY', 'Ответ отсутствует в переданном словаре.', {
          wordId, entryId: word.entryId ?? null, answer
        });
      } else {
        const dictionaryAnswer = normalizedAnswer(entry.answer);
        if (dictionaryAnswer !== answer) {
          issue(errors, 'DICTIONARY_ANSWER_MISMATCH', 'Ответ не совпадает с записью словаря.', {
            wordId, expected: dictionaryAnswer, actual: answer
          });
        }
        const dictionaryQuestion = String(entry.question ?? entry.clue ?? '').trim();
        if (dictionaryQuestion && String(word.question ?? '').trim() !== dictionaryQuestion) {
          issue(errors, 'DICTIONARY_QUESTION_MISMATCH', 'Вопрос не совпадает с утверждённой записью словаря.', {
            wordId, entryId: word.entryId
          });
        }
      }
    }
  }

  // The approved topology has one lower-right terminal marker. It closes
  // the long vertical answer and is not an actionable clue cell.
  for (const word of words) {
    if (!word || word.special === 'ELEVEN_LETTER_BOTTOM_BOUNDARY'
      || !inBounds(word.clue) || !DIRECTIONS[word.direction]) continue;
    const vector = DIRECTIONS[word.direction];
    const terminal = {
      row: word.clue.row + vector.dr * (normalizedAnswer(word.answer).length + 1),
      col: word.clue.col + vector.dc * (normalizedAnswer(word.answer).length + 1)
    };
    if (inBounds(terminal) && grid[terminal.row][terminal.col]?.type === 'question') {
      terminalQuestionCells.add(keyOf(terminal));
    }
  }

  for (const [clueKey, linkedWords] of wordsByClue) {
    if (linkedWords.length !== 1) {
      issue(errors, 'MULTIPLE_WORDS_FROM_CLUE_CELL', 'Из одной вопросительной клетки должен выходить ровно один ответ.', {
        clue: clueKey, wordIds: linkedWords.map(word => String(word.id))
      });
    }
  }

  if (metrics.imageCount > 4) {
    issue(errors, 'TOO_MANY_IMAGES', 'На одном сканворде допускается не более четырёх изображений.', {
      expectedMaximum: 4, actual: metrics.imageCount
    });
  }

  if (metrics.specialElevenLetterWords > 1) {
    issue(errors, 'MULTIPLE_SPECIAL_ELEVEN', 'На одном поле допускается не более одного специального ответа из 11 букв.', {
      count: metrics.specialElevenLetterWords
    });
  }

  const questionById = new Map();
  const questionsByWord = new Map();
  const questionsByCell = new Map();
  for (const question of questions) {
    if (!question || question.id == null || questionById.has(String(question.id))) {
      issue(errors, 'DUPLICATE_OR_MISSING_QUESTION_ID', 'У каждого вопроса должен быть уникальный ID.', {
        questionId: question?.id ?? null
      });
      continue;
    }
    questionById.set(String(question.id), question);
    const wordId = String(question.wordId ?? '');
    const word = wordsById.get(wordId);
    if (!word) {
      issue(errors, 'QUESTION_WITHOUT_WORD', 'Вопрос не связан с существующим ответом.', {
        questionId: question.id, wordId
      });
      continue;
    }
    if (!questionsByWord.has(wordId)) questionsByWord.set(wordId, []);
    questionsByWord.get(wordId).push(question);
    if (!inBounds(word.clue)) {
      issue(errors, 'QUESTION_WORD_CLUE_INVALID', 'У связанного ответа некорректная координата вопроса.', {
        questionId: question.id, wordId
      });
      continue;
    }
    const cellKey = keyOf(word.clue);
    if (!questionsByCell.has(cellKey)) questionsByCell.set(cellKey, []);
    questionsByCell.get(cellKey).push(String(question.id));

    if (question.clue?.row !== word.clue?.row || question.clue?.col !== word.clue?.col
      || question.direction !== word.direction || question.length !== word.length
      || question.text !== word.question) {
      issue(errors, 'QUESTION_WORD_MISMATCH', 'Запись вопроса не совпадает с ответом.', {
        questionId: question.id, wordId
      });
    }
  }

  for (const word of words) {
    const linked = questionsByWord.get(String(word.id)) ?? [];
    if (linked.length !== 1) {
      issue(errors, 'WORD_QUESTION_COUNT', 'У каждого ответа должен быть ровно один вопрос.', {
        wordId: String(word.id), actual: linked.length
      });
    }
  }

  for (let row = 0; row < HEIGHT; row++) {
    for (let col = 0; col < WIDTH; col++) {
      const cell = grid[row][col];
      const coordinate = { row, col };
      const cellKey = keyOf(coordinate);
      if (!cell || !['corner', 'question', 'letter'].includes(cell.type)) {
        issue(errors, 'UNASSIGNED_CELL', 'Каждая клетка должна иметь роль corner, question или letter.', {
          row, col, actual: cell?.type ?? null
        });
        continue;
      }
      metrics.assignedCells++;

      if (row === 0 && col === 0) {
        if (cell.type !== 'corner' || cell.letter != null) {
          issue(errors, 'INVALID_TOP_LEFT_CORNER', 'Клетка (0,0) должна быть пустым углом.', { row, col });
        }
      } else if (cell.type === 'corner') {
        issue(errors, 'EXTRA_CORNER', 'Пустой угол разрешён только в (0,0).', { row, col });
      }

      if (cell.type === 'question') {
        metrics.questionCells++;
        if (CENTER_ROWS.has(row) && CENTER_COLS.has(col)) metrics.centerQuestionCells++;
        if (col === WIDTH - 1) metrics.rightColumnQuestionCells++;
        if (row > 0 && col > 0 && col < WIDTH - 1) metrics.interiorQuestionCells++;
        const outgoing = wordsByClue.get(cellKey) ?? [];
        if (terminalQuestionCells.has(cellKey)) metrics.terminalQuestionCells++;
        if (outgoing.length !== 1 && !(outgoing.length === 0 && terminalQuestionCells.has(cellKey))) {
          issue(errors, 'QUESTION_CELL_MUST_HAVE_ONE_ANSWER', 'Каждая вопросительная клетка должна содержать ровно один вопрос с одним ответом.', {
            row, col, answerCount: outgoing.length
          });
        }
        const expectedQuestionIds = questionsByCell.get(cellKey) ?? [];
        if (!sameArrayAsSet(cell.questionIds, expectedQuestionIds)) {
          issue(errors, 'QUESTION_REFERENCE_MISMATCH', 'Ссылки на вопрос в клетке не совпадают с независимой реконструкцией.', {
            row, col, expected: expectedQuestionIds, actual: cell.questionIds ?? null
          });
        }
        if ((cell.wordIds?.length ?? 0) !== 0) {
          issue(errors, 'QUESTION_HAS_WORD_REFERENCES', 'В вопросительной клетке не должно быть ссылок на буквенные вхождения.', {
            row, col, actual: cell.wordIds
          });
        }
      } else if (cell.type === 'letter') {
        metrics.letterCells++;
        if (typeof cell.letter !== 'string' || !/^[А-ЯЁ]$/u.test(cell.letter)) {
          issue(errors, 'INVALID_LETTER', 'Буквенная клетка должна содержать ровно одну русскую заглавную букву.', {
            row, col, actual: cell.letter ?? null
          });
        }
        const owners = expectedOwners.get(cellKey) ?? new Set();
        if (owners.size === 0) {
          issue(errors, 'ORPHAN_LETTER', 'Буква не принадлежит ни одному ответу.', { row, col, letter: cell.letter });
        }
        if (!sameArrayAsSet(cell.wordIds, [...owners])) {
          issue(errors, 'LETTER_OWNER_MISMATCH', 'Список владельцев буквы не совпадает с восстановленными ответами.', {
            row, col, expected: [...owners].sort(), actual: cell.wordIds ?? null
          });
        }
        if ((cell.questionIds?.length ?? 0) !== 0) {
          issue(errors, 'LETTER_HAS_QUESTION_REFERENCES', 'Буквенная клетка не должна ссылаться на вопросы.', {
            row, col, actual: cell.questionIds
          });
        }
      }
    }
  }

  const topQuestionCount = grid[0].slice(1).filter(cell => cell?.type === 'question').length;
  if (topQuestionCount < 3) {
    issue(errors, 'INSUFFICIENT_TOP_ANCHORS', 'В верхней строке должно быть не менее трёх вопросительных якорей в соответствии с допустимой топологией.', {
      expected: 3, actual: topQuestionCount
    });
  }
  if (grid[0][0]?.type === 'corner' && grid[0][1]?.type !== 'question') {
    issue(errors, 'TOP_ANCHOR_MISSING', 'Верхняя вопросительная граница должна начинаться в (0,1).', {
      row: 0, col: 1
    });
  }
  for (let row = 1; row < HEIGHT; row++) {
    if (grid[row][0]?.type !== 'question') {
      issue(errors, 'LEFT_BORDER_QUESTION_MISSING', 'Левый столбец должен содержать вопросительные клетки.', {
        row, col: 0
      });
    }
  }
  const actionableClueKeys = [...wordsByClue.keys()];
  metrics.actionableClueCells = actionableClueKeys.length;
  metrics.centerActionableClueCells = actionableClueKeys.filter(key => {
    const [row, col] = key.split(',').map(Number);
    return CENTER_ROWS.has(row) && CENTER_COLS.has(col);
  }).length;
  metrics.interiorActionableClueCells = actionableClueKeys.filter(key => {
    const [row, col] = key.split(',').map(Number);
    return row > 0 && col > 0 && col < WIDTH - 1;
  }).length;
  // Terminal markers are endpoints, not questions. Geometry thresholds must
  // count only cells that actually own one outgoing answer.
  if (metrics.interiorActionableClueCells < 6) {
    issue(errors, 'INSUFFICIENT_INTERIOR_ACTIONABLE_CLUES', 'Во внутренней области должно быть не менее шести активных вопросных клеток; терминальные маркеры не учитываются.', {
      expected: 6, actual: metrics.interiorActionableClueCells,
      terminalMarkersExcluded: true
    });
  }
  if (metrics.centerActionableClueCells < 5) {
    issue(errors, 'INSUFFICIENT_CENTER_ACTIONABLE_CLUES', 'В центральной области должно быть не менее пяти активных вопросных клеток; терминальные маркеры не учитываются.', {
      expected: 5, actual: metrics.centerActionableClueCells,
      region: { rows: [3, 8], cols: [3, 5] },
      terminalMarkersExcluded: true
    });
  }
  if (grid[0][WIDTH - 1]?.type !== 'question' || grid[HEIGHT - 1][WIDTH - 1]?.type !== 'question') {
    issue(errors, 'RIGHT_EDGE_TERMINALS_MISSING', 'Правая граница должна сохранять верхний якорь и нижнюю правую терминальную клетку.', {
      topRight: grid[0][WIDTH - 1]?.type ?? null,
      bottomRight: grid[HEIGHT - 1][WIDTH - 1]?.type ?? null
    });
  }
  if (!terminalQuestionCells.has(bottomRightTerminalKey)) {
    issue(errors, 'BOTTOM_RIGHT_NOT_WORD_TERMINAL', 'Нижняя правая клетка должна закрывать зарегистрированный ответ, а не быть отдельной пустой меткой.', {
      row: HEIGHT - 1, col: WIDTH - 1
    });
  }
  if (metrics.rightColumnQuestionCells > 4) {
    issue(errors, 'RIGHT_COLUMN_TOO_DENSE', 'Правая колонка должна оставаться разреженной: не более четырёх вопросительных клеток.', {
      expectedMaximum: 4, actual: metrics.rightColumnQuestionCells
    });
  }

  // Reconstruct answer slots directly from the role grid, without using the
  // generator's slot list or trusting the serialized word coordinates.
  const discoveredSlots = new Set();
  const slotKey = (axis, first, last) =>
    axis + '|' + keyOf(first) + '|' + keyOf(last);

  function inspectLine(axis, fixedIndex) {
    const horizontal = axis === 'horizontal';
    const lineLength = horizontal ? WIDTH : HEIGHT;
    const questionPositions = [];
    for (let offset = 0; offset < lineLength; offset++) {
      const row = horizontal ? fixedIndex : offset;
      const col = horizontal ? offset : fixedIndex;
      if (grid[row][col]?.type === 'question') questionPositions.push(offset);
    }
    for (let index = 0; index < questionPositions.length - 1; index++) {
      const start = questionPositions[index];
      const end = questionPositions[index + 1];
      const length = end - start - 1;
      if (length < 2) continue;
      const first = horizontal
        ? { row: fixedIndex, col: start }
        : { row: start, col: fixedIndex };
      const last = horizontal
        ? { row: fixedIndex, col: end }
        : { row: end, col: fixedIndex };
      const axisKey = slotKey(axis, first, last);
      const matches = words.filter(word => {
        if (!word || word.special === 'ELEVEN_LETTER_BOTTOM_BOUNDARY'
          || !word.clue || !inBounds(word.clue)) return false;
        const expectedDirection = horizontal ? 'right' : 'down';
        if (word.direction !== expectedDirection || keyOf(word.clue) !== keyOf(first)) return false;
        return normalizedAnswer(word.answer).length === length;
      });
      if (matches.length === 0) {
        const firstKey = keyOf(first);
        const ownedEndpoint = wordsByClue.has(firstKey) || terminalQuestionCells.has(firstKey);
        let coveredByRegisteredAnswers = ownedEndpoint;
        for (let offset = 1; coveredByRegisteredAnswers && offset <= length; offset++) {
          const coordinate = horizontal
            ? { row: fixedIndex, col: start + offset }
            : { row: start + offset, col: fixedIndex };
          const letterKey = keyOf(coordinate);
          if (
            grid[coordinate.row][coordinate.col]?.type !== 'letter'
            || (expectedOwners.get(letterKey)?.size ?? 0) === 0
          ) coveredByRegisteredAnswers = false;
        }
        // Suppressed alternate direction is valid only when the question cell
        // has an independently established endpoint role and every letter is
        // already owned by a registered answer.
        if (!coveredByRegisteredAnswers) {
          issue(
            errors,
            'UNREGISTERED_GEOMETRIC_SLOT',
            'В сетке найден геометрический слот без зарегистрированного ответа или доказанного покрытия пересечениями.',
            { axis, first, last, length, wordIds: [] }
          );
        }
      } else if (matches.length > 1) {
        issue(
          errors,
          'DUPLICATE_GEOMETRIC_SLOT',
          'Один геометрический слот назначен нескольким ответам.',
          { axis, first, last, length, wordIds: matches.map(word => String(word.id)) }
        );
      } else {
        discoveredSlots.add(axisKey);
      }
    }
  }

  for (let row = 0; row < HEIGHT; row++) inspectLine('horizontal', row);
  for (let col = 0; col < WIDTH; col++) inspectLine('vertical', col);

  for (const word of words) {
    if (!word || word.special === 'ELEVEN_LETTER_BOTTOM_BOUNDARY'
      || !inBounds(word.clue) || !DIRECTIONS[word.direction]) continue;
    const vector = DIRECTIONS[word.direction];
    const terminal = {
      row: word.clue.row + vector.dr * (normalizedAnswer(word.answer).length + 1),
      col: word.clue.col + vector.dc * (normalizedAnswer(word.answer).length + 1)
    };
    const axis = vector.dr === 0 ? 'horizontal' : 'vertical';
    const key = slotKey(axis, word.clue, terminal);
    if (!inBounds(terminal) || grid[terminal.row][terminal.col]?.type !== 'question') {
      issue(errors, 'MISSING_TERMINAL_QUESTION', 'После обычного ответа должна находиться вопросительная клетка внутри поля.', {
        wordId: String(word.id), terminal
      });
    } else if (!discoveredSlots.has(key)) {
      issue(errors, 'WORD_WITHOUT_RECONSTRUCTED_SLOT', 'Ответ не подтверждается независимым восстановлением слота из сетки.', {
        wordId: String(word.id), terminal, slot: key
      });
    }
  }

  metrics.crossings = [...expectedOwners.values()].filter(owners => owners.size > 1).length;

  // Reconstruct the answer graph from shared letter ownership. A board with
  // isolated answer components is rejected independently of generator metadata.
  const wordAdjacency = new Map([...wordsById.keys()].map(id => [id, new Set()]));
  for (const owners of expectedOwners.values()) {
    const ids = [...owners];
    for (let index = 0; index < ids.length; index++) {
      for (let other = index + 1; other < ids.length; other++) {
        wordAdjacency.get(ids[index])?.add(ids[other]);
        wordAdjacency.get(ids[other])?.add(ids[index]);
      }
    }
  }

  // The approved scanword graph also joins answers that meet at a shared
  // question endpoint. Reconstruct both endpoints from word geometry; do not
  // rely on the generator's cell.wordIds or topology adjacency metadata.
  const endpointOwners = new Map();
  for (const word of words) {
    if (!inBounds(word.clue)) continue;
    const endpoints = [word.clue];
    if (word.special !== 'ELEVEN_LETTER_BOTTOM_BOUNDARY'
      && word.special !== 'LEFT_BORDER_RIGHT_BOUNDARY') {
      const vector = DIRECTIONS[word.direction];
      if (vector) {
        endpoints.push({
          row: word.clue.row + vector.dr * (normalizedAnswer(word.answer).length + 1),
          col: word.clue.col + vector.dc * (normalizedAnswer(word.answer).length + 1)
        });
      }
    }
    for (const endpoint of endpoints) {
      if (!inBounds(endpoint)) continue;
      const key = keyOf(endpoint);
      if (!endpointOwners.has(key)) endpointOwners.set(key, new Set());
      endpointOwners.get(key).add(String(word.id));
    }
  }
  for (const owners of endpointOwners.values()) {
    const ids = [...owners];
    for (let index = 0; index < ids.length; index++) {
      for (let other = index + 1; other < ids.length; other++) {
        wordAdjacency.get(ids[index])?.add(ids[other]);
        wordAdjacency.get(ids[other])?.add(ids[index]);
      }
    }
  }

  if (wordAdjacency.size > 1) {
    const first = wordAdjacency.keys().next().value;
    const visited = new Set([first]);
    const queue = [first];
    while (queue.length) {
      const current = queue.shift();
      for (const next of wordAdjacency.get(current) ?? []) {
        if (!visited.has(next)) { visited.add(next); queue.push(next); }
      }
    }
    if (visited.size !== wordAdjacency.size) {
      issue(errors, 'DISCONNECTED_WORD_GRAPH', 'Все ответы должны быть связаны через реальные пересечения букв.', {
        connectedWords: visited.size, totalWords: wordAdjacency.size,
        isolatedWordIds: [...wordAdjacency.keys()].filter(id => !visited.has(id))
      });
    }
  }

  return { valid: errors.length === 0, errors, metrics };
}

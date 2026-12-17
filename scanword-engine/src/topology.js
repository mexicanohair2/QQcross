import { CONFIG } from './config.js';

export const CELL_ROLES = Object.freeze(['corner', 'question', 'letter']);
export const MIN_ANSWER_LENGTH = 2;
const ALLOWED_DIRECTIONS = Object.freeze({
  right: Object.freeze({ dr: 0, dc: 1 }),
  down: Object.freeze({ dr: 1, dc: 0 })
});

function keyOf(point) {
  return point.row + ',' + point.col;
}

function point(row, col) {
  return { row, col };
}

function hasValidShape(grid) {
  return Array.isArray(grid)
    && grid.length === CONFIG.HEIGHT
    && grid.every(row => Array.isArray(row) && row.length === CONFIG.WIDTH);
}

/**
 * The v2.3 border contract fixes the first two top clues as 11-letter
 * downward answers. The thematic/bonus marker is separate from this geometry.
 */
export function analyzeRequiredBorderFeasibility(options = {}) {
  const width = options.width ?? CONFIG.WIDTH;
  const height = options.height ?? CONFIG.HEIGHT;
  if (width !== CONFIG.WIDTH || height !== CONFIG.HEIGHT) {
    return {
      feasible: null,
      reason: 'UNSUPPORTED_DIMENSIONS',
      width,
      height,
      conflicts: [],
      message: 'Генератор QQCross поддерживает только поле 8×12.'
    };
  }
  return {
    feasible: true,
    reason: 'V23_FIXED_TOP_AND_LEFT_BORDERS',
    width,
    height,
    requiredTopQuestionCells: Array.from({ length: width - 1 }, (_, index) => point(0, index + 1)),
    requiredLeftQuestionCells: Array.from({ length: height - 1 }, (_, index) => point(index + 1, 0)),
    mandatoryElevenLetterStarts: [point(0, 1), point(0, 2)],
    conflicts: [],
    message: 'Полная верхняя и левая границы обязательны; (0,1) и (0,2) всегда начинают отдельные ответы вниз длиной 11 букв.'
  };
}

/**
 * Returns answer coordinates only for the two permitted directions.
 */
export function getAnswerCoordinates(clueCell, direction, length) {
  const vector = ALLOWED_DIRECTIONS[direction];
  if (!vector || !Number.isInteger(length) || length < MIN_ANSWER_LENGTH) return null;

  const coordinates = [];
  for (let index = 1; index <= length; index++) {
    const row = clueCell.row + vector.dr * index;
    const col = clueCell.col + vector.dc * index;
    if (row < 0 || col < 0 || row >= CONFIG.HEIGHT || col >= CONFIG.WIDTH) return null;
    coordinates.push(point(row, col));
  }
  return coordinates;
}

function makeDirectedSlot(axis, clueCell, terminalCell, coordinates, special = null) {
  const direction = axis === 'horizontal' ? 'right' : 'down';
  const boundary = terminalCell.boundary === true;
  return {
    id: axis[0] + ':' + keyOf(clueCell) + '>' + (boundary ? 'boundary' : keyOf(terminalCell)),
    axis,
    requiredDirection: direction,
    length: coordinates.length,
    endpoints: [{ ...clueCell }, { ...terminalCell }],
    clueCell: { ...clueCell },
    terminalCell: { ...terminalCell },
    coordinates: coordinates.map(item => ({ ...item })),
    directionOptions: [{
      clueCell: { ...clueCell },
      terminalCell: { ...terminalCell },
      direction,
      coordinates: coordinates.map(item => ({ ...item }))
    }],
    special: special ?? (boundary ? 'BOARD_BOUNDARY' : null)
  };
}

/**
 * Reconstructs every possible answer run from its owning question cell.
 *
 * The scan is directional: each question may start only RIGHT or DOWN.
 * Runs ending at the board edge are ordinary geometry, not exceptional
 * one-off patterns. No reverse orientations are generated.
 */
export function deriveWordSlots(grid) {
  const errors = [];
  const warnings = [];
  const slots = [];

  if (!hasValidShape(grid)) {
    return {
      slots,
      errors: [{
        type: 'INVALID_GRID_SHAPE',
        message: 'Сетка должна содержать 12 строк по 8 клеток.'
      }],
      warnings
    };
  }

  function scanLine(axis, fixedIndex) {
    const horizontal = axis === 'horizontal';
    const lineLength = horizontal ? CONFIG.WIDTH : CONFIG.HEIGHT;
    const questionPositions = [];

    for (let offset = 0; offset < lineLength; offset++) {
      const row = horizontal ? fixedIndex : offset;
      const col = horizontal ? offset : fixedIndex;
      if (grid[row][col]?.type === 'question') questionPositions.push(offset);
    }

    for (let index = 0; index < questionPositions.length; index++) {
      const start = questionPositions[index];
      const nextQuestion = questionPositions[index + 1];
      const end = nextQuestion === undefined ? lineLength : nextQuestion;
      const length = end - start - 1;
      if (length <= 0) continue;

      const clueCell = horizontal ? point(fixedIndex, start) : point(start, fixedIndex);
      const terminalCell = nextQuestion === undefined
        ? (horizontal
          ? { row: fixedIndex, col: CONFIG.WIDTH, boundary: true }
          : { row: CONFIG.HEIGHT, col: fixedIndex, boundary: true })
        : (horizontal ? point(fixedIndex, end) : point(end, fixedIndex));
      const coordinates = [];
      let malformed = false;

      for (let offset = start + 1; offset < end; offset++) {
        const row = horizontal ? fixedIndex : offset;
        const col = horizontal ? offset : fixedIndex;
        const cell = grid[row][col];
        if (!cell || cell.type !== 'letter') {
          malformed = true;
          errors.push({
            type: 'NON_LETTER_INSIDE_SLOT',
            message: 'Между вопросной клеткой и следующим ограничителем находится не буквенная клетка.',
            row,
            col,
            axis,
            clueCell
          });
        }
        coordinates.push(point(row, col));
      }

      if (malformed) continue;
      if (length < MIN_ANSWER_LENGTH) {
        warnings.push({
          type: 'SINGLE_LETTER_GAP',
          message: 'Однобуквенный промежуток не является ответом и должен покрываться пересекающим словом.',
          axis,
          clueCell,
          terminalCell,
          coordinates
        });
        continue;
      }
      if (length > CONFIG.MAX_WORD_LENGTH) {
        errors.push({
          type: 'SLOT_TOO_LONG',
          message: 'Длина слота превышает максимальную длину словаря.',
          axis,
          clueCell,
          terminalCell,
          length
        });
        continue;
      }

      const special = clueCell.row === 0 && clueCell.col === 1 && length === 11
        ? 'ELEVEN_LETTER_BOTTOM_BOUNDARY'
        : null;
      slots.push(makeDirectedSlot(axis, clueCell, terminalCell, coordinates, special));
    }
  }

  for (let row = 0; row < CONFIG.HEIGHT; row++) scanLine('horizontal', row);
  for (let col = 0; col < CONFIG.WIDTH; col++) scanLine('vertical', col);

  return { slots, errors, warnings };
}

function buildSlotAdjacency(slots) {
  const adjacency = new Map(slots.map((slot, index) => [index, new Set()]));
  const ownersByLetter = new Map();

  slots.forEach((slot, index) => {
    for (const coordinate of slot.coordinates) {
      const key = keyOf(coordinate);
      if (!ownersByLetter.has(key)) ownersByLetter.set(key, []);
      ownersByLetter.get(key).push(index);
    }
  });

  for (const owners of ownersByLetter.values()) {
    for (let first = 0; first < owners.length; first++) {
      for (let second = first + 1; second < owners.length; second++) {
        adjacency.get(owners[first])?.add(owners[second]);
        adjacency.get(owners[second])?.add(owners[first]);
      }
    }
  }
  return adjacency;
}

/**
 * Independent geometry/role validator. It verifies outgoing ownership and
 * letter-intersection connectivity, not merely endpoint adjacency.
 */
export function validateTopology(grid, options = {}) {
  const errors = [];
  const warnings = [];

  if (!hasValidShape(grid)) {
    return {
      valid: false,
      errors: [{
        type: 'INVALID_GRID_SHAPE',
        message: 'Сетка должна содержать 12 строк по 8 клеток.'
      }],
      warnings,
      slots: [],
      metrics: {
        totalCells: 0,
        questionCells: 0,
        letterCells: 0,
        coveredLetters: 0,
        horizontalSlots: 0,
        verticalSlots: 0,
        specialElevenLetterSlots: 0,
        interiorQuestionCells: 0,
        centerQuestionCells: 0
      }
    };
  }

  if (grid[0][0].type !== 'corner') {
    errors.push({
      type: 'CORNER_NOT_EMPTY',
      message: 'Клетка (0,0) должна быть пустым углом.',
      row: 0,
      col: 0
    });
  }

  for (let col = 1; col < CONFIG.WIDTH; col++) {
    if (grid[0][col]?.type !== 'question') {
      errors.push({
        type: 'TOP_ROW_NOT_QUESTION',
        message: 'Вся верхняя строка, кроме пустого угла (0,0), должна содержать вопросные клетки.',
        row: 0,
        col
      });
    }
  }

  for (let row = 1; row < CONFIG.HEIGHT; row++) {
    if (grid[row][0]?.type !== 'question') {
      errors.push({
        type: 'LEFT_COLUMN_NOT_QUESTION',
        message: 'Весь левый столбец, кроме угла, должен содержать вопросные клетки.',
        row,
        col: 0
      });
    }
    for (const col of [1, 2]) {
      if (grid[row][col]?.type !== 'letter') {
        errors.push({
          type: 'MANDATORY_ELEVEN_PATH_INTERRUPTED',
          message: 'Клетки столбцов 1 и 2 под верхними вопросами должны оставаться буквенными.',
          row,
          col
        });
      }
    }
  }

  let questionCells = 0;
  let letterCells = 0;
  let interiorQuestionCells = 0;
  let centerQuestionCells = 0;

  for (let row = 0; row < CONFIG.HEIGHT; row++) {
    for (let col = 0; col < CONFIG.WIDTH; col++) {
      const cell = grid[row][col];
      if (!cell || !CELL_ROLES.includes(cell.type)) {
        errors.push({
          type: 'UNASSIGNED_OR_INVALID_CELL',
          message: 'Клетка не имеет допустимой роли.',
          row,
          col,
          actual: cell?.type ?? null
        });
        continue;
      }

      if (cell.type === 'corner' && (row !== 0 || col !== 0)) {
        errors.push({
          type: 'EXTRA_CORNER',
          message: 'Пустой угол разрешён только в (0,0).',
          row,
          col
        });
      }

      if (cell.type === 'question') {
        questionCells++;
        if (row > 0 && col > 0 && col < CONFIG.WIDTH - 1) interiorQuestionCells++;
        if (row >= 3 && row <= 8 && col >= 3 && col <= 5) centerQuestionCells++;
        if (options.requireQuestionIds && (!Array.isArray(cell.questionIds) || cell.questionIds.length !== 1)) {
          errors.push({
            type: 'QUESTION_WITHOUT_EXACTLY_ONE_ID',
            message: 'Вопросная клетка должна быть связана ровно с одним вопросом.',
            row,
            col,
            actual: cell.questionIds?.length ?? 0
          });
        }
      }

      if (cell.type === 'letter') {
        letterCells++;
        if (typeof cell.letter !== 'string' || !/^[А-ЯЁ]$/u.test(cell.letter)) {
          errors.push({
            type: 'INVALID_LETTER_CELL',
            message: 'Буквенная клетка должна содержать ровно одну русскую заглавную букву.',
            row,
            col,
            actual: cell.letter ?? null
          });
        }
      }
    }
  }

  if (interiorQuestionCells < 6) {
    errors.push({
      type: 'INSUFFICIENT_INTERIOR_QUESTIONS',
      message: 'Внутри поля должно быть не менее шести вопросных клеток.',
      expected: 6,
      actual: interiorQuestionCells
    });
  }
  if (centerQuestionCells < 6) {
    errors.push({
      type: 'INSUFFICIENT_CENTER_QUESTIONS',
      message: 'В центральной зоне должно быть не менее шести вопросных клеток.',
      expected: 6,
      actual: centerQuestionCells
    });
  }

  const derived = deriveWordSlots(grid);
  errors.push(...derived.errors);
  warnings.push(...derived.warnings);

  const letterCoverage = new Map();
  const outgoingByClue = new Map();
  for (const slot of derived.slots) {
    for (const coordinate of slot.coordinates) {
      const key = keyOf(coordinate);
      letterCoverage.set(key, (letterCoverage.get(key) ?? 0) + 1);
    }
    const clueKey = keyOf(slot.clueCell);
    outgoingByClue.set(clueKey, (outgoingByClue.get(clueKey) ?? 0) + 1);
    const direction = slot.directionOptions[0]?.direction;
    if (!['right', 'down'].includes(direction)) {
      errors.push({
        type: 'DISALLOWED_ANSWER_DIRECTION',
        message: 'Разрешены только направления вправо и вниз.',
        slotId: slot.id,
        direction
      });
    }
  }

  for (let row = 0; row < CONFIG.HEIGHT; row++) {
    for (let col = 0; col < CONFIG.WIDTH; col++) {
      const cell = grid[row][col];
      if (!cell) continue;
      const key = row + ',' + col;

      if (cell.type === 'letter' && !letterCoverage.has(key)) {
        errors.push({
          type: 'ORPHAN_LETTER',
          message: 'Буква не входит ни в один геометрически допустимый ответ.',
          row,
          col,
          letter: cell.letter ?? null
        });
      }

      if (cell.type === 'question') {
        const outgoing = outgoingByClue.get(key) ?? 0;
        if (outgoing !== 1) {
          errors.push({
            type: outgoing === 0 ? 'QUESTION_WITHOUT_OUTGOING_SLOT' : 'QUESTION_WITH_MULTIPLE_OUTGOING_SLOTS',
            message: 'Каждая вопросная клетка должна запускать ровно один ответ вправо или вниз.',
            row,
            col,
            outgoing
          });
        }
      }
    }
  }

  const mandatoryEleven = derived.slots.filter(slot =>
    slot.length === 11
      && slot.directionOptions[0]?.direction === 'down'
      && slot.clueCell.row === 0
      && [1, 2].includes(slot.clueCell.col)
  );
  const allEleven = derived.slots.filter(slot => slot.length === 11);
  if (mandatoryEleven.length !== 2
    || !mandatoryEleven.some(slot => slot.clueCell.col === 1)
    || !mandatoryEleven.some(slot => slot.clueCell.col === 2)) {
    errors.push({
      type: 'MANDATORY_ELEVEN_SLOTS_MISSING',
      message: 'Каждая сетка должна содержать два 11-буквенных ответа вниз из (0,1) и (0,2).',
      actual: mandatoryEleven.map(slot => ({ clue: slot.clueCell, length: slot.length }))
    });
  }
  if (allEleven.length !== 2) {
    errors.push({
      type: 'UNEXPECTED_ELEVEN_SLOT_COUNT',
      message: 'Допускаются ровно два структурных ответа длиной 11; дополнительные 11-буквенные слоты запрещены.',
      expected: 2,
      actual: allEleven.map(slot => ({ clue: slot.clueCell, length: slot.length }))
    });
  }

  const adjacency = buildSlotAdjacency(derived.slots);
  const first = derived.slots.length ? 0 : null;
  const reached = new Set(first === null ? [] : [first]);
  const queue = first === null ? [] : [first];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    for (const next of adjacency.get(queue[cursor]) ?? []) {
      if (!reached.has(next)) {
        reached.add(next);
        queue.push(next);
      }
    }
  }
  if (reached.size !== derived.slots.length) {
    errors.push({
      type: 'DISCONNECTED_TOPOLOGY',
      message: 'Все ответы должны образовывать единую связанную сеть через общие буквенные клетки.',
      connectedSlots: reached.size,
      totalSlots: derived.slots.length,
      disconnectedSlotIds: derived.slots.filter((slot, index) => !reached.has(index)).map(slot => slot.id)
    });
  }

  const slots = derived.slots;
  return {
    valid: errors.length === 0,
    errors,
    warnings,
    slots,
    metrics: {
      totalCells: CONFIG.TOTAL_CELLS,
      questionCells,
      letterCells,
      coveredLetters: letterCoverage.size,
      horizontalSlots: slots.filter(slot => slot.axis === 'horizontal').length,
      verticalSlots: slots.filter(slot => slot.axis === 'vertical').length,
      specialElevenLetterSlots: slots.filter(slot => slot.special === 'ELEVEN_LETTER_BOTTOM_BOUNDARY').length,
      interiorQuestionCells,
      centerQuestionCells
    }
  };
}

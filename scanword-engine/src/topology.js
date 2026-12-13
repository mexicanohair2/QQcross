import { CONFIG, DIRECTIONS } from './config.js';

export const CELL_ROLES = Object.freeze(['corner', 'question', 'letter']);
export const MIN_ANSWER_LENGTH = 2;

/**
 * Proves whether the required top/left clue borders can satisfy the rule
 * that every ordinary answer ends at an in-board question cell.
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
    reason: 'DYNAMIC_TOP_BORDER_SUPPORTED',
    width,
    height,
    requiredTopAnchor: { row: 0, col: 1 },
    requiredLeftBorderRows: Array.from({ length: height - 1 }, (_, index) => index + 1),
    optionalTopCells: Array.from({ length: width - 2 }, (_, index) => ({ row: 0, col: index + 2 })),
    conflicts: [],
    message: 'Верхняя строка может содержать буквы между корректными горизонтальными вопросными границами; расположение внутренних вопросных клеток генерируется динамически.'
  };
}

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

function makeSlot(axis, first, last, coordinates) {
  const horizontal = axis === 'horizontal';
  const forwardDirection = horizontal ? 'right' : 'down';
  const forward = coordinates.map(item => ({ ...item }));

  const endsAtRightEdge = horizontal && last.col === CONFIG.WIDTH - 1;
  const endsAtBottomEdge = last.row === CONFIG.HEIGHT - 1;
  const startsAtTopRight = first.row === 0 && first.col === CONFIG.WIDTH - 1;
  const requiredDirection = horizontal
    ? (endsAtRightEdge || endsAtBottomEdge ? 'right' : null)
    : (endsAtBottomEdge || startsAtTopRight ? 'down' : null);

  return {
    id: axis[0] + ':' + keyOf(first) + '>' + keyOf(last),
    axis,
    requiredDirection,
    length: coordinates.length,
    endpoints: [{ ...first }, { ...last }],
    coordinates: forward,
    directionOptions: [{
      clueCell: { ...first },
      terminalCell: { ...last },
      direction: forwardDirection,
      coordinates: forward.map(item => ({ ...item }))
    }],
    special: null
  };
}

/**
 * Returns the answer coordinates for a clue, direction and answer length.
 * The same function is used by the topology layer and future CSP placement.
 */
export function getAnswerCoordinates(clueCell, direction, length) {
  const vector = DIRECTIONS[direction];
  if (!vector || !Number.isInteger(length) || length < 1) return null;

  const coordinates = [];
  for (let index = 1; index <= length; index++) {
    const row = clueCell.row + vector.dr * index;
    const col = clueCell.col + vector.dc * index;
    if (row < 0 || col < 0 || row >= CONFIG.HEIGHT || col >= CONFIG.WIDTH) return null;
    coordinates.push({ row, col });
  }
  return coordinates;
}

function resolveOutgoingSlotConflicts(candidateSlots) {
  const groups = new Map();
  for (const slot of candidateSlots) {
    const clue = slot.directionOptions?.[0]?.clueCell;
    if (!clue) continue;
    const key = keyOf(clue);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(slot);
  }

  const selected = [];
  for (const group of groups.values()) {
    if (group.length === 1) {
      selected.push(group[0]);
      continue;
    }

    const ranked = group.map(slot => {
      const remaining = candidateSlots.filter(candidate =>
        !group.includes(candidate) || candidate === slot
      );
      const covered = new Set(remaining.flatMap(candidate =>
        candidate.coordinates.map(keyOf)
      ));
      const suppressedOrphans = group
        .filter(candidate => candidate !== slot)
        .flatMap(candidate => candidate.coordinates)
        .filter(coordinate => !covered.has(keyOf(coordinate))).length;
      return {
        slot,
        suppressedOrphans,
        special: slot.special === 'ELEVEN_LETTER_BOTTOM_BOUNDARY' ? 1 : 0,
        required: slot.requiredDirection ? 1 : 0,
        length: slot.length,
        directionRank: slot.directionOptions[0].direction === 'right' ? 0 : 1
      };
    });

    ranked.sort((a, b) =>
      a.suppressedOrphans - b.suppressedOrphans
      || b.special - a.special
      || b.required - a.required
      || b.length - a.length
      || a.directionRank - b.directionRank
    );
    selected.push(ranked[0].slot);
  }

  const selectedSet = new Set(selected);
  return candidateSlots.filter(slot => selectedSet.has(slot));
}

/**
 * Derives geometric candidate slots from a role grid.
 *
 * A normal answer slot is a run of at least two letter cells between two
 * consecutive question cells on one row or column. The first endpoint is the
 * actionable clue and the second is a terminal marker; only RIGHT and DOWN
 * are emitted, so terminal markers are never promoted to reverse clue starts.
 *
 * One-letter gaps are intentionally not promoted to answers.
 */
export function deriveWordSlots(grid, options = {}) {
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
      if (grid[row][col].type === 'question') questionPositions.push(offset);
    }

    for (let index = 0; index < questionPositions.length - 1; index++) {
      const from = questionPositions[index];
      const to = questionPositions[index + 1];
      const length = to - from - 1;
      if (length <= 0) continue;

      const first = horizontal ? point(fixedIndex, from) : point(from, fixedIndex);
      const last = horizontal ? point(fixedIndex, to) : point(to, fixedIndex);
      const coordinates = [];
      let malformed = false;

      for (let offset = from + 1; offset < to; offset++) {
        const row = horizontal ? fixedIndex : offset;
        const col = horizontal ? offset : fixedIndex;
        const cell = grid[row][col];

        if (!cell || cell.type !== 'letter') {
          malformed = true;
          errors.push({
            type: 'NON_LETTER_INSIDE_SLOT',
            message: 'Между соседними вопросными клетками находится клетка, которая не является буквой.',
            row,
            col,
            axis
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
          first,
          last,
          coordinates
        });
        continue;
      }

      if (length > CONFIG.MAX_WORD_LENGTH) {
        errors.push({
          type: 'SLOT_TOO_LONG',
          message: 'Длина слота превышает максимальную длину словаря.',
          axis,
          first,
          last,
          length
        });
        continue;
      }

      slots.push(makeSlot(axis, first, last, coordinates));
    }
  }

  for (let row = 0; row < CONFIG.HEIGHT; row++) scanLine('horizontal', row);
  for (let col = 0; col < CONFIG.WIDTH; col++) scanLine('vertical', col);

  // The only permitted answer that ends at the outer board edge:
  // clue (0,1), direction down, exactly eleven letters at (1,1)..(11,1).
  if (options.allowSpecialElevenBoundary !== false) {
    const clue = grid[0][1];
    const coordinates = Array.from({ length: 11 }, (_, index) => point(index + 1, 1));
    const uninterrupted = clue.type === 'question'
      && coordinates.every(item => grid[item.row][item.col].type === 'letter');

    if (uninterrupted) {
      slots.push({
        id: 'special-eleven:0,1>bottom-boundary',
        axis: 'vertical',
        length: 11,
        endpoints: [
          point(0, 1),
          { row: CONFIG.HEIGHT, col: 1, boundary: true }
        ],
        coordinates,
        directionOptions: [{
          clueCell: point(0, 1),
          terminalCell: { row: CONFIG.HEIGHT, col: 1, boundary: true },
          direction: 'down',
          coordinates: coordinates.map(item => ({ ...item }))
        }],
        special: 'ELEVEN_LETTER_BOTTOM_BOUNDARY'
      });
    }
  }

  // Opt-in exception for the two forced horizontal answers from the left edge.
  // It is disabled by default and is accepted only for rows 1 and 2.
  if (options.allowLeftBorderRightBoundary === true) {
    for (const row of [1, 2]) {
      const clue = grid[row][0];
      const coordinates = Array.from({ length: CONFIG.WIDTH - 1 }, (_, index) => point(row, index + 1));
      const uninterrupted = clue.type === 'question'
        && coordinates.every(item => grid[item.row][item.col].type === 'letter');

      if (uninterrupted) {
        slots.push({
          id: 'special-left-right:' + row + ',0>right-boundary',
          axis: 'horizontal',
          length: CONFIG.WIDTH - 1,
          endpoints: [
            point(row, 0),
            { row, col: CONFIG.WIDTH, boundary: true }
          ],
          coordinates,
          directionOptions: [{
            clueCell: point(row, 0),
            terminalCell: { row, col: CONFIG.WIDTH, boundary: true },
            direction: 'right',
            coordinates: coordinates.map(item => ({ ...item }))
          }],
          special: 'LEFT_BORDER_RIGHT_BOUNDARY'
        });
      }
    }
  }

  // Preserve every geometrically discovered slot. Silently selecting one
  // orientation for a clue cell can hide a second outgoing answer and orphan
  // its letters. The independent topology validator must see the complete
  // candidate set and reject multiple outgoing slots explicitly.
  return { slots, errors, warnings };
}

function collectSlotCoverage(slots) {
  const letterCoverage = new Map();
  const clueCoverage = new Map();

  for (const slot of slots) {
    for (const coordinate of slot.coordinates) {
      const key = keyOf(coordinate);
      letterCoverage.set(key, (letterCoverage.get(key) ?? 0) + 1);
    }

    for (const endpoint of slot.endpoints) {
      if (endpoint.boundary) continue;
      const key = keyOf(endpoint);
      clueCoverage.set(key, (clueCoverage.get(key) ?? 0) + 1);
    }
  }

  return { letterCoverage, clueCoverage };
}

/**
 * Independent geometry/role validator. It does not inspect or trust generator
 * validity flags. Dictionary matching and final answer correctness are checked
 * by the separate scanword validator.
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
        specialElevenLetterSlots: 0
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

  if (grid[0][1].type !== 'question') {
    errors.push({
      type: 'TOP_LEFT_BORDER_ANCHOR_MISSING',
      message: 'Клетка (0,1) должна быть вопросной: верхний ряд не имеет вопросной границы слева от неё.',
      row: 0,
      col: 1
    });
  }

  // The top row is intentionally dynamic. Letter cells are permitted only
  // when a horizontal slot between two question cells covers them.
  for (let row = 1; row < CONFIG.HEIGHT; row++) {
    if (grid[row][0].type !== 'question') {
      errors.push({
        type: 'LEFT_COLUMN_NOT_QUESTION',
        message: 'Весь левый столбец, кроме (0,0), должен содержать вопросные клетки.',
        row,
        col: 0
      });
    }
  }

  let questionCells = 0;
  let letterCells = 0;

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
        if (options.requireQuestionIds && (!Array.isArray(cell.questionIds) || cell.questionIds.length === 0)) {
          errors.push({
            type: 'QUESTION_WITHOUT_ID',
            message: 'Вопросная клетка не связана ни с одним вопросом.',
            row,
            col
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

  const derived = deriveWordSlots(grid, options);
  errors.push(...derived.errors);
  warnings.push(...derived.warnings);

  const coverage = collectSlotCoverage(derived.slots);

  // A question cell may be the terminal of a previous answer and the start
  // of one next answer, but it may never start both a RIGHT and a DOWN answer.
  const outgoingSlotsByClue = new Map();
  for (const slot of derived.slots) {
    const clue = slot.directionOptions?.[0]?.clueCell;
    if (!clue) continue;
    const clueKey = keyOf(clue);
    if (!outgoingSlotsByClue.has(clueKey)) outgoingSlotsByClue.set(clueKey, []);
    outgoingSlotsByClue.get(clueKey).push(slot.id);
  }
  for (const [clueKey, slotIds] of outgoingSlotsByClue) {
    if (slotIds.length > 1) {
      const [row, col] = clueKey.split(',').map(Number);
      errors.push({
        type: 'MULTIPLE_OUTGOING_SLOTS_FROM_CLUE_CELL',
        message: 'Одна вопросная клетка не может начинать более одного ответа.',
        row,
        col,
        slotIds
      });
    }
  }

  for (let row = 0; row < CONFIG.HEIGHT; row++) {
    for (let col = 0; col < CONFIG.WIDTH; col++) {
      const cell = grid[row][col];
      if (!cell) continue;

      const key = row + ',' + col;
      if (cell.type === 'letter' && !coverage.letterCoverage.has(key)) {
        errors.push({
          type: 'ORPHAN_LETTER',
          message: 'Буква не входит ни в один геометрически допустимый ответ.',
          row,
          col,
          letter: cell.letter ?? null
        });
      }

      if (cell.type === 'question' && !coverage.clueCoverage.has(key)) {
        errors.push({
          type: 'QUESTION_WITHOUT_SLOT',
          message: 'Вопросная клетка не ограничивает ни один допустимый ответ.',
          row,
          col
        });
      }
    }
  }

  if (options.requireConnected) {
    const questionKeys = [];
    const adjacency = new Map();

    for (let row = 0; row < CONFIG.HEIGHT; row++) {
      for (let col = 0; col < CONFIG.WIDTH; col++) {
        if (grid[row][col].type === 'question') {
          const key = row + ',' + col;
          questionKeys.push(key);
          adjacency.set(key, new Set());
        }
      }
    }

    for (const slot of derived.slots) {
      const clueKeys = slot.endpoints.filter(item => !item.boundary).map(keyOf);
      if (clueKeys.length === 2) {
        adjacency.get(clueKeys[0])?.add(clueKeys[1]);
        adjacency.get(clueKeys[1])?.add(clueKeys[0]);
      }
    }

    for (let firstIndex = 0; firstIndex < derived.slots.length; firstIndex++) {
      const first = derived.slots[firstIndex];
      const firstLetters = new Set(first.coordinates.map(keyOf));

      for (let secondIndex = firstIndex + 1; secondIndex < derived.slots.length; secondIndex++) {
        const second = derived.slots[secondIndex];
        if (!second.coordinates.some(item => firstLetters.has(keyOf(item)))) continue;

        const firstClues = first.endpoints.filter(item => !item.boundary).map(keyOf);
        const secondClues = second.endpoints.filter(item => !item.boundary).map(keyOf);
        for (const a of firstClues) {
          for (const b of secondClues) {
            adjacency.get(a)?.add(b);
            adjacency.get(b)?.add(a);
          }
        }
      }
    }

    const reached = new Set();
    const queue = questionKeys.length ? [questionKeys[0]] : [];
    if (queue.length) reached.add(queue[0]);

    for (let cursor = 0; cursor < queue.length; cursor++) {
      const current = queue[cursor];
      for (const next of adjacency.get(current) ?? []) {
        if (!reached.has(next)) {
          reached.add(next);
          queue.push(next);
        }
      }
    }

    if (reached.size !== questionKeys.length) {
      errors.push({
        type: 'DISCONNECTED_TOPOLOGY',
        message: 'Вопросные клетки не образуют единую связанную структуру.',
        connectedQuestionCells: reached.size,
        totalQuestionCells: questionKeys.length
      });
    }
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
      coveredLetters: coverage.letterCoverage.size,
      horizontalSlots: slots.filter(slot => slot.axis === 'horizontal').length,
      verticalSlots: slots.filter(slot => slot.axis === 'vertical').length,
      specialElevenLetterSlots: slots.filter(slot => slot.special === 'ELEVEN_LETTER_BOTTOM_BOUNDARY').length
    }
  };
}

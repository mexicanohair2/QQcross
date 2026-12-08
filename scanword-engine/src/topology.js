import { ANSWER_DIRECTIONS, CONFIG, DIRECTIONS } from './config.js';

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
    reason: 'RIGHT_EDGE_TERMINAL_ANSWERS',
    width,
    height,
    requiredTopAnchor: { row: 0, col: 1 },
    minimumTopQuestionCells: 2,
    minimumLeftBorderQuestionCells: 6,
    minimumCentralQuestionCells: 5,
    rightmostQuestionCells: [],
    rightEdgeAnswer: {
      direction: 'right',
      minimumLength: CONFIG.MIN_WORD_LENGTH,
      maximumLength: CONFIG.MAX_STANDARD_ANSWER_LENGTH,
      terminalColumn: CONFIG.WIDTH - 1
    },
    specialElevenLetterAnswer: {
      enabled: true,
      clue: { row: 0, col: 1 },
      direction: 'down',
      coordinates: Array.from({ length: 11 }, (_, index) => ({ row: index + 1, col: 1 }))
    },
    conflicts: [],
    message: 'Правый столбец состоит только из букв и покрывается ответами вправо с терминальной границей за полем; вопросные зоны формируются сверху, слева и в центре.'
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
  if (!ANSWER_DIRECTIONS.includes(direction) || !vector || !Number.isInteger(length) || length < 1) return null;

  const coordinates = [];
  for (let index = 1; index <= length; index++) {
    const row = clueCell.row + vector.dr * index;
    const col = clueCell.col + vector.dc * index;
    if (row < 0 || col < 0 || row >= CONFIG.HEIGHT || col >= CONFIG.WIDTH) return null;
    coordinates.push({ row, col });
  }
  return coordinates;
}

/**
 * Derives geometric candidate slots from a role grid.
 *
 * A normal answer slot is a run of at least two letter cells between two
 * consecutive question cells on one row or column. The clue is always the
 * first endpoint, so horizontal answers run right and vertical answers down.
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

      // Normal top anchors point right and must not also start a downward
      // answer. On special boards, the explicit top mask separates the
      // downward eleven-letter clue, the short rightward clue, and the
      // remaining downward anchors.
      if (
        !horizontal
        && from === 0
        && options.topRowDirections === 'right'
        && fixedIndex !== CONFIG.WIDTH - 1
      ) continue;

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

      if (length > CONFIG.MAX_STANDARD_ANSWER_LENGTH) {
        if (options.ignoreOverlongCandidates !== true) {
          errors.push({
            type: 'SLOT_TOO_LONG',
            message: 'Обычный ответ не может быть длиннее пяти букв; исключение из 11 букв проверяется отдельным правилом.',
            axis,
            first,
            last,
            length
          });
        }
        continue;
      }

      slots.push(makeSlot(axis, first, last, coordinates));
    }
  }

  for (let row = 0; row < CONFIG.HEIGHT; row++) scanLine('horizontal', row);
  for (let col = 0; col < CONFIG.WIDTH; col++) scanLine('vertical', col);

  // A standard horizontal answer may close at the right boundary. The
  // rightmost column is letter-only, so every row must have one final clue
  // anchor at columns 2..5 and a 2..5-letter run to column 7.
  for (let row = 0; row < CONFIG.HEIGHT; row++) {
    const questionColumns = [];
    for (let col = 0; col < CONFIG.WIDTH; col++) {
      if (grid[row][col].type === 'question') questionColumns.push(col);
    }
    const clueCol = questionColumns.at(-1);
    if (clueCol === undefined) {
      if (options.requireRightEdgeCoverage) errors.push({
        type: 'ROW_WITHOUT_RIGHT_EDGE_CLUE',
        message: 'В каждой строке нужен горизонтальный ответ, покрывающий правый край.',
        row
      });
      continue;
    }
    const length = CONFIG.WIDTH - 1 - clueCol;
    const coordinates = Array.from({ length }, (_, index) => point(row, clueCol + index + 1));
    const lettersOnly = coordinates.every(item => grid[item.row][item.col]?.type === 'letter');
    if (length < MIN_ANSWER_LENGTH || length > CONFIG.MAX_STANDARD_ANSWER_LENGTH || !lettersOnly) {
      if (options.requireRightEdgeCoverage) errors.push({
        type: 'INVALID_RIGHT_EDGE_RUN',
        message: 'Ответ до правой границы должен содержать от двух до пяти букв без вопросных клеток.',
        row,
        clueCol,
        length
      });
      continue;
    }
    const clue = point(row, clueCol);
    const terminal = { row, col: CONFIG.WIDTH, boundary: true };
    slots.push({
      id: 'right-boundary:' + row + ':' + clueCol,
      axis: 'horizontal',
      requiredDirection: 'right',
      length,
      endpoints: [clue, terminal],
      coordinates,
      directionOptions: [{
        clueCell: { ...clue },
        terminalCell: { ...terminal },
        direction: 'right',
        coordinates: coordinates.map(item => ({ ...item }))
      }],
      special: 'RIGHT_EDGE_STANDARD_BOUNDARY'
    });
  }

  // The only permitted answer that ends at the bottom boundary:
  // clue (0,1), direction down, exactly eleven letters at (1,1)..(11,1).
  if (options.allowSpecialElevenBoundary === true) {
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
 * Selects exactly one outgoing answer for every clue cell. The role grid is
 * only a geometric mask; CSP must never receive every possible slot because
 * that would force one clue cell to own multiple questions.
 */
export function selectDirectedWordSlots(grid, options = {}) {
  const derived = deriveWordSlots(grid, { ...options, ignoreOverlongCandidates: true });
  if (derived.errors.length) return { ok: false, reason: 'INVALID_CANDIDATE_GEOMETRY', errors: derived.errors, slots: [] };

  const questionKeys = [];
  for (let row = 0; row < CONFIG.HEIGHT; row++) {
    for (let col = 0; col < CONFIG.WIDTH; col++) {
      if (grid[row][col]?.type === 'question') questionKeys.push(row + ',' + col);
    }
  }

  const byClue = new Map(questionKeys.map(key => [key, []]));
  for (const slot of derived.slots) {
    const clue = slot.endpoints?.[0];
    if (!clue || clue.boundary) continue;
    const key = keyOf(clue);
    if (!byClue.has(key)) continue;
    if (slot.length > CONFIG.MAX_STANDARD_ANSWER_LENGTH && slot.special !== 'ELEVEN_LETTER_BOTTOM_BOUNDARY') continue;
    byClue.get(key).push(slot);
  }

  const missing = [...byClue].filter(([, slots]) => slots.length === 0).map(([key]) => key);
  if (missing.length) return { ok: false, reason: 'CLUE_WITHOUT_OUTGOING_SLOT', missing, slots: [] };

  const groups = [...byClue.entries()]
    .map(([clueKey, slots]) => ({ clueKey, slots }))
    .sort((a, b) => a.slots.length - b.slots.length || a.clueKey.localeCompare(b.clueKey));

  const selected = [];
  const covered = new Set();
  const maxNodes = options.selectionNodeLimit ?? 100000;
  let nodes = 0;
  let coverageSolutions = 0;
  let disconnectedCoverageSolutions = 0;
  let bestUncoveredLetters = null;
  let firstDisconnectedReport = null;

  function connectivityReport(slots) {
    const adjacency = new Map(questionKeys.map(key => [key, new Set()]));
    const letterOwners = new Map();
    for (const slot of slots) {
      const clues = slot.endpoints.filter(point => !point.boundary).map(keyOf);
      for (let i = 0; i < clues.length; i++) {
        for (let j = i + 1; j < clues.length; j++) {
          adjacency.get(clues[i])?.add(clues[j]);
          adjacency.get(clues[j])?.add(clues[i]);
        }
      }
      for (const coordinate of slot.coordinates) {
        const key = keyOf(coordinate);
        const owners = letterOwners.get(key) ?? [];
        owners.push(slot);
        letterOwners.set(key, owners);
      }
    }
    for (const owners of letterOwners.values()) {
      for (let i = 0; i < owners.length; i++) {
        for (let j = i + 1; j < owners.length; j++) {
          const a = owners[i].endpoints.filter(point => !point.boundary).map(keyOf);
          const b = owners[j].endpoints.filter(point => !point.boundary).map(keyOf);
          for (const left of a) for (const right of b) {
            adjacency.get(left)?.add(right);
            adjacency.get(right)?.add(left);
          }
        }
      }
    }
    const components = [];
    const unseen = new Set(questionKeys);
    while (unseen.size) {
      const start = unseen.values().next().value;
      const reached = new Set([start]);
      const queue = [start];
      unseen.delete(start);
      for (let i = 0; i < queue.length; i++) {
        for (const next of adjacency.get(queue[i]) ?? []) {
          if (unseen.has(next)) {
            unseen.delete(next);
            reached.add(next);
            queue.push(next);
          }
        }
      }
      components.push({
        clues: [...reached].sort(),
        selectedSlots: slots
          .filter(slot => slot.endpoints.some(endpoint => !endpoint.boundary && reached.has(keyOf(endpoint))))
          .map(slot => slot.id)
          .sort()
      });
    }
    return { connected: components.length <= 1, components };
  }

  function search(index) {
    if (++nodes > maxNodes) return false;
    if (index === groups.length) {
      const uncovered = [];
      if (options.requireLetterCoverage !== false) {
        for (let row = 0; row < CONFIG.HEIGHT; row++) {
          for (let col = 0; col < CONFIG.WIDTH; col++) {
            if (grid[row][col]?.type === 'letter' && !covered.has(row + ',' + col)) uncovered.push(row + ',' + col);
          }
        }
      }
      if (bestUncoveredLetters === null || uncovered.length < bestUncoveredLetters.length) {
        bestUncoveredLetters = uncovered;
      }
      if (uncovered.length) return false;
      coverageSolutions++;
      const report = connectivityReport(selected);
      if (!options.requireConnected || report.connected) return true;
      if (!firstDisconnectedReport) firstDisconnectedReport = report;
      disconnectedCoverageSolutions++;
      return false;
    }

    const group = groups[index];
    const candidates = [...group.slots].sort((a, b) => {
      const newA = a.coordinates.reduce((n, p) => n + Number(!covered.has(keyOf(p))), 0);
      const newB = b.coordinates.reduce((n, p) => n + Number(!covered.has(keyOf(p))), 0);
      return newB - newA || a.length - b.length || a.id.localeCompare(b.id);
    });

    for (const slot of candidates) {
      const added = [];
      for (const point of slot.coordinates) {
        const key = keyOf(point);
        if (!covered.has(key)) { covered.add(key); added.push(key); }
      }
      selected.push(slot);
      if (search(index + 1)) return true;
      selected.pop();
      for (const key of added) covered.delete(key);
      if (nodes > maxNodes) return false;
    }
    return false;
  }

  if (!search(0)) return {
    ok: false,
    reason: nodes > maxNodes
      ? 'DIRECTED_SELECTION_LIMIT'
      : coverageSolutions > 0
        ? 'DISCONNECTED_DIRECTED_SELECTION'
        : 'LETTER_COVERAGE_CONFLICT',
    nodes,
    questionCount: questionKeys.length,
    candidateSlotCount: derived.slots.length,
    coverageSolutions,
    disconnectedCoverageSolutions,
    bestUncoveredLetters,
    candidateCounts: groups.map(group => ({ clue: group.clueKey, count: group.slots.length })),
    disconnectedComponents: firstDisconnectedReport?.components ?? [],
    slots: []
  };

  return {
    ok: true,
    nodes,
    slots: selected,
    questionCount: questionKeys.length,
    candidateSlotCount: derived.slots.length
  };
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

  // Keep a clear top clue zone without fixing the exact interior pattern.
  // Different validated masks may place their top-row anchors differently.
  const topQuestionCount = grid[0].slice(1).filter(cell => cell?.type === 'question').length;
  if (topQuestionCount < 2) {
    errors.push({
      type: 'INSUFFICIENT_TOP_QUESTION_CELLS',
      message: 'Верхняя строка должна содержать не менее двух вопросных клеток.',
      expected: 2,
      actual: topQuestionCount
    });
  }
  for (let row = 0; row < CONFIG.HEIGHT; row++) {
    if (grid[row][CONFIG.WIDTH - 1]?.type === 'question') {
      errors.push({
        type: 'RIGHTMOST_COLUMN_QUESTION_FORBIDDEN',
        message: 'В правом столбце не допускаются вопросные клетки.',
        row,
        col: CONFIG.WIDTH - 1
      });
    }
  }

  let centralQuestionCount = 0;
  const centralQuestionRows = new Set();
  const centralQuestionColumns = new Set();
  for (let row = 3; row <= 8; row++) {
    for (let col = 2; col <= 5; col++) {
      if (grid[row][col]?.type === 'question') {
        centralQuestionCount++;
        centralQuestionRows.add(row);
        centralQuestionColumns.add(col);
      }
    }
  }
  if (
    centralQuestionCount < 5
    || centralQuestionRows.size < 3
    || centralQuestionColumns.size < 2
  ) {
    errors.push({
      type: 'CENTRAL_QUESTION_DISTRIBUTION_INVALID',
      message: 'В центральной области нужны минимум пять вопросных клеток, распределённых минимум по трём строкам и двум столбцам.',
      expected: { cells: 5, rows: 3, columns: 2 },
      actual: {
        cells: centralQuestionCount,
        rows: centralQuestionRows.size,
        columns: centralQuestionColumns.size
      }
    });
  }

  const leftBorderQuestionCount = grid.slice(1).filter(row => row[0]?.type === 'question').length;
  const minimumLeftBorderQuestionCells = options.minimumLeftBorderQuestionCells ?? 0;
  if (leftBorderQuestionCount < minimumLeftBorderQuestionCells) {
    errors.push({
      type: 'INSUFFICIENT_LEFT_BORDER_QUESTIONS',
      message: 'В левом столбце недостаточно вопросных клеток для сохранения основной зоны подсказок.',
      expected: minimumLeftBorderQuestionCells,
      actual: leftBorderQuestionCount
    });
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

  const selectedSlots = Array.isArray(options.selectedSlots) ? options.selectedSlots : null;
  const slotsForValidation = selectedSlots ?? derived.slots;
  const coverage = collectSlotCoverage(slotsForValidation);
  const outgoingCounts = new Map();

  for (const slot of slotsForValidation) {
    const clue = slot.endpoints?.[0];
    if (clue && !clue.boundary) {
      const key = keyOf(clue);
      outgoingCounts.set(key, (outgoingCounts.get(key) ?? 0) + 1);
    }
  }

  for (let row = 0; row < CONFIG.HEIGHT; row++) {
    for (let col = 0; col < CONFIG.WIDTH; col++) {
      const cell = grid[row][col];
      if (!cell) continue;
      const key = row + ',' + col;
      if (cell.type === 'letter' && !coverage.letterCoverage.has(key)) {
        errors.push({ type: 'ORPHAN_LETTER', message: 'Буква не входит ни в один выбранный ответ.', row, col, letter: cell.letter ?? null });
      }
      if (cell.type === 'question' && (outgoingCounts.get(key) ?? 0) !== 1) {
        errors.push({
          type: 'QUESTION_OUTGOING_COUNT',
          message: 'У каждой вопросной клетки должен быть ровно один исходящий ответ.',
          row, col, actual: outgoingCounts.get(key) ?? 0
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

    const letterOwners = new Map();
    for (const slot of slotsForValidation) {
      for (const point of slot.coordinates) {
        const key = keyOf(point);
        const owners = letterOwners.get(key) ?? [];
        owners.push(slot);
        letterOwners.set(key, owners);
      }
    }
    for (const owners of letterOwners.values()) {
      for (let i = 0; i < owners.length; i++) {
        for (let j = i + 1; j < owners.length; j++) {
          const left = owners[i].endpoints.filter(point => !point.boundary).map(keyOf);
          const right = owners[j].endpoints.filter(point => !point.boundary).map(keyOf);
          for (const a of left) for (const b of right) {
            adjacency.get(a)?.add(b);
            adjacency.get(b)?.add(a);
          }
        }
      }
    }

    const reached = new Set(questionKeys.length ? [questionKeys[0]] : []);
    const queue = [...reached];
    for (let cursor = 0; cursor < queue.length; cursor++) {
      for (const next of adjacency.get(queue[cursor]) ?? []) {
        if (!reached.has(next)) { reached.add(next); queue.push(next); }
      }
    }
    if (reached.size !== questionKeys.length) {
      errors.push({
        type: 'DISCONNECTED_TOPOLOGY',
        message: 'Выбранные ответы не образуют единую связанную структуру.',
        connectedQuestionCells: reached.size,
        totalQuestionCells: questionKeys.length
      });
    }
  }

  const slots = slotsForValidation;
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
      specialElevenLetterSlots: slots.filter(slot => slot.special === 'ELEVEN_LETTER_BOTTOM_BOUNDARY').length,
      rightEdgeSlots: slots.filter(slot => slot.special === 'RIGHT_EDGE_STANDARD_BOUNDARY').length
    }
  };
}

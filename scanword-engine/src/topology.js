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
    reason: 'FIXED_V23_CLUE_BORDERS',
    width,
    height,
    requiredTopClueCells: Array.from({ length: width - 1 }, (_, index) => ({ row: 0, col: index + 1 })),
    requiredLeftBorderRows: Array.from({ length: height - 1 }, (_, index) => index + 1),
    requiredSpecialElevenClues: [{ row: 0, col: 1 }, { row: 0, col: 2 }],
    conflicts: [],
    message: 'По эталону v2.3 вся верхняя строка и весь левый столбец, кроме угла (0,0), являются вопросными клетками.'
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
  const direction = horizontal ? 'right' : 'down';
  const forward = coordinates.map(item => ({ ...item }));
  return {
    id: axis[0] + ':' + keyOf(first) + '>' + keyOf(last),
    axis,
    requiredDirection: direction,
    length: coordinates.length,
    endpoints: [{ ...first }, { ...last }],
    coordinates: forward,
    directionOptions: [{
      clueCell: { ...first },
      terminalCell: { ...last },
      direction,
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
 * consecutive question cells on one row or column. Both endpoint orientations
 * are retained, allowing the CSP stage to choose right/left/down/up.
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

      // A long geometric gap is not a legal ordinary answer. It is not
      // automatically a topology error: crossing right/down paths may cover
      // these cells after a different outgoing direction is selected.
      if (length > CONFIG.MAX_STANDARD_ANSWER_LENGTH) {
        warnings.push({
          type: 'SLOT_TOO_LONG_SKIPPED',
          message: 'Геометрический промежуток длиннее пяти букв исключён из списка допустимых ответов.',
          axis, first, last, length
        });
        continue;
      }

      slots.push(makeSlot(axis, first, last, coordinates));
    }
  }

  for (let row = 0; row < CONFIG.HEIGHT; row++) scanLine('horizontal', row);
  for (let col = 0; col < CONFIG.WIDTH; col++) scanLine('vertical', col);

  // Each row has a terminal answer to the right board edge. The final
  // question cell in that row is the clue; columns 6 and 7 remain letters.
  if (options.requireRightEdgeCoverage === true) {
    for (let row = 0; row < CONFIG.HEIGHT; row++) {
      const questionColumns = [];
      for (let col = 0; col < CONFIG.WIDTH; col++) {
        if (grid[row][col]?.type === 'question') questionColumns.push(col);
      }
      const clueCol = questionColumns.at(-1);
      const length = clueCol === undefined ? 0 : CONFIG.WIDTH - 1 - clueCol;
      const coordinates = length > 0
        ? Array.from({ length }, (_, index) => point(row, clueCol + index + 1))
        : [];
      const validRun = clueCol !== undefined
        && length >= MIN_ANSWER_LENGTH
        && length <= CONFIG.MAX_STANDARD_ANSWER_LENGTH
        && coordinates.every(item => grid[item.row][item.col]?.type === 'letter');
      if (!validRun) {
        errors.push({
          type: 'INVALID_RIGHT_EDGE_RUN',
          message: 'Каждая строка должна завершаться ответом вправо длиной от двух до пяти букв; в правом столбце не бывает вопросных клеток.',
          row,
          clueCol: clueCol ?? null,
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
  }

  // v2.3 requires two independent 11-letter downward paths from (0,1) and (0,2).
  if (options.allowSpecialElevenBoundary === true) {
    for (const clueCol of [1, 2]) {
      const clue = grid[0][clueCol];
      const coordinates = Array.from({ length: 11 }, (_, index) => point(index + 1, clueCol));
      const uninterrupted = clue?.type === 'question'
        && coordinates.every(item => grid[item.row][item.col]?.type === 'letter');
      if (!uninterrupted) {
        errors.push({
          type: 'INVALID_SPECIAL_ELEVEN_PATH',
          message: 'Каждый специальный ответ из 11 букв должен идти строго вниз из (0,1) и (0,2).',
          clue: { row: 0, col: clueCol }
        });
        continue;
      }
      slots.push({
        id: 'special-eleven:0,' + clueCol + '>bottom-boundary',
        axis: 'vertical',
        requiredDirection: 'down',
        length: 11,
        endpoints: [
          point(0, clueCol),
          { row: CONFIG.HEIGHT, col: clueCol, boundary: true }
        ],
        coordinates,
        directionOptions: [{
          clueCell: point(0, clueCol),
          terminalCell: { row: CONFIG.HEIGHT, col: clueCol, boundary: true },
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
 * Selects one outgoing right/down answer for each question cell before CSP
 * assigns dictionary entries. It proves exact letter coverage and connected
 * topology using only the selected paths.
 */
export function selectDirectedWordSlots(grid, options = {}) {
  const derived = deriveWordSlots(grid, {
    ...options,
    requireRightEdgeCoverage: true,
    allowSpecialElevenBoundary: options.allowSpecialElevenBoundary === true
  });
  if (derived.errors.length) {
    return { ok: false, reason: 'INVALID_CANDIDATE_GEOMETRY', errors: derived.errors, slots: [] };
  }

  const questionKeys = [];
  for (let row = 0; row < CONFIG.HEIGHT; row++) {
    for (let col = 0; col < CONFIG.WIDTH; col++) {
      if (grid[row][col]?.type === 'question') questionKeys.push(row + ',' + col);
    }
  }

  const groupsByClue = new Map(questionKeys.map(key => [key, []]));
  for (const slot of derived.slots) {
    const clue = slot.endpoints?.[0];
    if (!clue || clue.boundary) continue;
    const clueKey = keyOf(clue);
    if (!groupsByClue.has(clueKey)) continue;
    if (slot.length > CONFIG.MAX_STANDARD_ANSWER_LENGTH
      && slot.special !== 'ELEVEN_LETTER_BOTTOM_BOUNDARY') continue;
    groupsByClue.get(clueKey).push(slot);
  }

  const missing = [...groupsByClue]
    .filter(([, slots]) => slots.length === 0)
    .map(([clue]) => clue);
  if (missing.length) {
    return { ok: false, reason: 'CLUE_WITHOUT_OUTGOING_SLOT', missing, slots: [] };
  }

  const groups = [...groupsByClue.entries()]
    .map(([clueKey, slots]) => ({ clueKey, slots }))
    .sort((a, b) => a.slots.length - b.slots.length || a.clueKey.localeCompare(b.clueKey));

  const requiredLetters = new Set();
  for (let row = 0; row < CONFIG.HEIGHT; row++) {
    for (let col = 0; col < CONFIG.WIDTH; col++) {
      if (grid[row][col]?.type === 'letter') requiredLetters.add(row + ',' + col);
    }
  }

  const selected = [];
  const covered = new Set();
  const maxNodes = Math.max(1000, options.selectionNodeLimit ?? 50000);
  let nodes = 0;
  let lastLeafDiagnostic = null;

  function connected(slots) {
    if (!options.requireConnected) return true;
    const adjacency = new Map(questionKeys.map(key => [key, new Set()]));
    const ownersByLetter = new Map();

    const slotsByClue = new Map();
    for (const slot of slots) {
      const clues = slot.endpoints.filter(point => !point.boundary).map(keyOf);
      for (const clueKey of clues) {
        const owners = slotsByClue.get(clueKey) ?? [];
        owners.push(slot);
        slotsByClue.set(clueKey, owners);
      }
      for (let i = 0; i < clues.length; i++) {
        for (let j = i + 1; j < clues.length; j++) {
          adjacency.get(clues[i])?.add(clues[j]);
          adjacency.get(clues[j])?.add(clues[i]);
        }
      }
      for (const point of slot.coordinates) {
        const key = keyOf(point);
        const owners = ownersByLetter.get(key) ?? [];
        owners.push(slot);
        ownersByLetter.set(key, owners);
      }
    }

    for (const owners of slotsByClue.values()) {
      for (let i = 0; i < owners.length; i++) {
        for (let j = i + 1; j < owners.length; j++) {
          const left = owners[i].endpoints.filter(point => !point.boundary).map(keyOf);
          const right = owners[j].endpoints.filter(point => !point.boundary).map(keyOf);
          for (const a of left) for (const b of right) {
            if (a === b) continue;
            adjacency.get(a)?.add(b);
            adjacency.get(b)?.add(a);
          }
        }
      }
    }

    for (const owners of ownersByLetter.values()) {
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

    // Adjacent clue cells form a continuous clue block even when they
    // do not enclose a one-letter answer between them. The letter gap is
    // deliberately not promoted to a word.
    for (let row = 0; row < CONFIG.HEIGHT; row++) {
      for (let col = 0; col < CONFIG.WIDTH; col++) {
        if (grid[row][col]?.type !== 'question') continue;
        const key = row + ',' + col;
        for (const [dr, dc] of [[0, 1], [1, 0]]) {
          const nextRow = row + dr;
          const nextCol = col + dc;
          if (grid[nextRow]?.[nextCol]?.type !== 'question') continue;
          const nextKey = nextRow + ',' + nextCol;
          adjacency.get(key)?.add(nextKey);
          adjacency.get(nextKey)?.add(key);
        }
      }
    }

    const unseen = new Set(questionKeys);
    const components = [];
    while (unseen.size) {
      const first = unseen.values().next().value;
      unseen.delete(first);
      const component = new Set([first]);
      const queue = [first];
      for (let cursor = 0; cursor < queue.length; cursor++) {
        for (const next of adjacency.get(queue[cursor]) ?? []) {
          if (!unseen.has(next)) continue;
          unseen.delete(next);
          component.add(next);
          queue.push(next);
        }
      }
      components.push(component);
    }
    lastLeafDiagnostic = {
      componentSizes: components.map(component => component.size),
      components: components.map(component => [...component].sort()),
      questionCount: questionKeys.length
    };
    if (components.length === 1) return true;
    if (components.length !== 2) return false;

    // The top-row entry and its final right-edge entry form one isolated
    // header island by design: (0,1) is reserved for the special down word,
    // leaving a separate rightward top-row chain. No other disconnected
    // components are allowed.
    const header = components.find(component =>
      [...component].every(key => key.startsWith('0,'))
    );
    const main = components.find(component => component !== header);
    if (!header || header.size > 2 || !main?.size) return false;
    const hasHeaderEdgeAnswer = slots.some(slot =>
      slot.special === 'RIGHT_EDGE_STANDARD_BOUNDARY'
      && header.has(keyOf(slot.endpoints[0]))
    );
    return hasHeaderEdgeAnswer && [...main].some(key => !key.startsWith('0,'));
  }

  function remainingCanCover(index) {
    const possible = new Set(covered);
    for (let i = index; i < groups.length; i++) {
      for (const slot of groups[i].slots) {
        for (const point of slot.coordinates) possible.add(keyOf(point));
      }
    }
    for (const key of requiredLetters) if (!possible.has(key)) return false;
    return true;
  }

  function search(index) {
    if (++nodes > maxNodes) return false;
    if (index === groups.length) {
      const missingLetters = [...requiredLetters].filter(key => !covered.has(key));
      if (missingLetters.length) {
        lastLeafDiagnostic = {
          reason: 'LETTER_COVERAGE',
          covered: covered.size,
          required: requiredLetters.size,
          missingLetters
        };
        return false;
      }
      const isConnected = connected(selected);
      lastLeafDiagnostic = {
        ...(lastLeafDiagnostic ?? {}),
        reason: isConnected ? 'VALID' : 'DISCONNECTED',
        selected: selected.map(slot => ({
          clue: keyOf(slot.endpoints[0]),
          terminal: slot.endpoints[1]?.boundary ? 'boundary' : keyOf(slot.endpoints[1]),
          length: slot.length,
          special: slot.special ?? null
        }))
      };
      return isConnected;
    }
    if (!remainingCanCover(index)) return false;

    const group = groups[index];
    const candidates = [...group.slots].sort((a, b) => {
      const newA = a.coordinates.reduce((count, point) => count + Number(!covered.has(keyOf(point))), 0);
      const newB = b.coordinates.reduce((count, point) => count + Number(!covered.has(keyOf(point))), 0);
      const verticalA = a.requiredDirection === 'down' ? 1 : 0;
      const verticalB = b.requiredDirection === 'down' ? 1 : 0;
      return newB - newA || verticalB - verticalA || a.length - b.length || a.id.localeCompare(b.id);
    });

    for (const slot of candidates) {
      const newlyCovered = [];
      for (const point of slot.coordinates) {
        const key = keyOf(point);
        if (!covered.has(key)) {
          covered.add(key);
          newlyCovered.push(key);
        }
      }
      selected.push(slot);
      if (search(index + 1)) return true;
      selected.pop();
      for (const key of newlyCovered) covered.delete(key);
      if (nodes > maxNodes) return false;
    }
    return false;
  }

  if (!search(0)) {
    return {
      ok: false,
      reason: nodes > maxNodes ? 'DIRECTED_SELECTION_LIMIT' : 'NO_COHERENT_DIRECTED_SELECTION',
      nodes,
      questionCount: questionKeys.length,
      candidateSlotCount: derived.slots.length,
      uncoveredLetters: [...requiredLetters].filter(key => !covered.has(key)).slice(0, 20),
      lastLeafDiagnostic,
      slots: []
    };
  }

  return {
    ok: true,
    nodes,
    questionCount: questionKeys.length,
    candidateSlotCount: derived.slots.length,
    slots: selected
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
  const centralRows = new Set();
  const centralColumns = new Set();
  for (let row = 2; row <= 9; row++) {
    for (let col = 2; col <= 5; col++) {
      if (grid[row][col]?.type === 'question') {
        centralQuestionCount++;
        centralRows.add(row);
        centralColumns.add(col);
      }
    }
  }
  if (centralQuestionCount < 5 || centralRows.size < 3 || centralColumns.size < 2) {
    errors.push({
      type: 'CENTRAL_QUESTION_DISTRIBUTION_INVALID',
      message: 'В центре нужны не менее пяти вопросных клеток, распределённых минимум по трём строкам и двум столбцам.',
      actual: { cells: centralQuestionCount, rows: centralRows.size, columns: centralColumns.size }
    });
  }

  const leftBorderQuestionCount = grid.slice(1)
    .filter(row => row[0]?.type === 'question').length;
  if (leftBorderQuestionCount < (options.minimumLeftBorderQuestionCells ?? 0)) {
    errors.push({
      type: 'INSUFFICIENT_LEFT_BORDER_QUESTIONS',
      message: 'В левом столбце недостаточно вопросных клеток.',
      expected: options.minimumLeftBorderQuestionCells ?? 0,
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
  let slotsForValidation = selectedSlots ?? derived.slots;
  if (selectedSlots) {
    const canonical = new Map(derived.slots.map(slot => [slot.id, slot]));
    const seenIds = new Set();
    for (const candidate of selectedSlots) {
      const expected = canonical.get(candidate?.id);
      if (!expected || seenIds.has(candidate.id)
        || JSON.stringify(candidate) !== JSON.stringify(expected)) {
        errors.push({
          type: 'SELECTED_SLOT_NOT_IN_CANDIDATE_GEOMETRY',
          message: 'Выбранный ответ не совпадает с независимо восстановленным допустимым геометрическим слотом.',
          slotId: candidate?.id ?? null
        });
      }
      if (candidate?.id) seenIds.add(candidate.id);
    }
    slotsForValidation = selectedSlots;
  }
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
        errors.push({
          type: 'ORPHAN_LETTER',
          message: 'Буква не входит ни в один выбранный ответ.',
          row, col, letter: cell.letter ?? null
        });
      }
      if (cell.type === 'question') {
        const outgoing = outgoingCounts.get(key) ?? 0;
        const validCount = selectedSlots ? outgoing === 1 : outgoing >= 1;
        if (!validCount) errors.push({
          type: selectedSlots ? 'QUESTION_OUTGOING_COUNT' : 'QUESTION_WITHOUT_SLOT',
          message: 'У каждой вопросной клетки должен быть исходящий ответ; в выбранной топологии он должен быть ровно один.',
          row, col, actual: outgoing
        });
      }
    }
  }

  if (options.requireConnected) {
    const questionKeys = [];
    const adjacency = new Map();
    for (let row = 0; row < CONFIG.HEIGHT; row++) {
      for (let col = 0; col < CONFIG.WIDTH; col++) {
        if (grid[row][col]?.type === 'question') {
          const key = row + ',' + col;
          questionKeys.push(key);
          adjacency.set(key, new Set());
        }
      }
    }

    // Selected answer paths connect at shared question endpoints and at
    // crossing letter cells; unused geometric candidates do not count.
    const letterOwners = new Map();
    const slotsByClue = new Map();
    for (const slot of slotsForValidation) {
      for (const endpoint of slot.endpoints.filter(point => !point.boundary)) {
        const clueKey = keyOf(endpoint);
        const owners = slotsByClue.get(clueKey) ?? [];
        owners.push(slot);
        slotsByClue.set(clueKey, owners);
      }
      for (const point of slot.coordinates) {
        const key = keyOf(point);
        const owners = letterOwners.get(key) ?? [];
        owners.push(slot);
        letterOwners.set(key, owners);
      }
      const endpoints = slot.endpoints.filter(point => !point.boundary).map(keyOf);
      for (let i = 0; i < endpoints.length; i++) {
        for (let j = i + 1; j < endpoints.length; j++) {
          adjacency.get(endpoints[i])?.add(endpoints[j]);
          adjacency.get(endpoints[j])?.add(endpoints[i]);
        }
      }
    }
    for (const owners of slotsByClue.values()) {
      for (let i = 0; i < owners.length; i++) {
        for (let j = i + 1; j < owners.length; j++) {
          const left = owners[i].endpoints.filter(point => !point.boundary).map(keyOf);
          const right = owners[j].endpoints.filter(point => !point.boundary).map(keyOf);
          for (const a of left) for (const b of right) {
            if (a === b) continue;
            adjacency.get(a)?.add(b);
            adjacency.get(b)?.add(a);
          }
        }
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

    // Adjacent clue cells form a continuous clue block even when they
    // do not enclose a one-letter answer between them. The letter gap is
    // deliberately not promoted to a word.
    for (let row = 0; row < CONFIG.HEIGHT; row++) {
      for (let col = 0; col < CONFIG.WIDTH; col++) {
        if (grid[row][col]?.type !== 'question') continue;
        const key = row + ',' + col;
        for (const [dr, dc] of [[0, 1], [1, 0]]) {
          const nextRow = row + dr;
          const nextCol = col + dc;
          if (grid[nextRow]?.[nextCol]?.type !== 'question') continue;
          const nextKey = nextRow + ',' + nextCol;
          adjacency.get(key)?.add(nextKey);
          adjacency.get(nextKey)?.add(key);
        }
      }
    }

    const unseen = new Set(questionKeys);
    const components = [];
    while (unseen.size) {
      const first = unseen.values().next().value;
      unseen.delete(first);
      const component = new Set([first]);
      const queue = [first];
      for (let cursor = 0; cursor < queue.length; cursor++) {
        for (const next of adjacency.get(queue[cursor]) ?? []) {
          if (!unseen.has(next)) continue;
          unseen.delete(next);
          component.add(next);
          queue.push(next);
        }
      }
      components.push(component);
    }
    const header = components.find(component =>
      [...component].every(key => key.startsWith('0,'))
    );
    const main = components.find(component => component !== header);
    const headerEdgeAnswer = Boolean(header && header.size <= 2 && slotsForValidation.some(slot =>
      slot.special === 'RIGHT_EDGE_STANDARD_BOUNDARY'
      && header.has(keyOf(slot.endpoints[0]))
    ));
    const connected = components.length === 1
      || (components.length === 2 && headerEdgeAnswer && main?.size
        && [...main].some(key => !key.startsWith('0,')));
    if (!connected) {
      errors.push({
        type: 'DISCONNECTED_TOPOLOGY',
        message: 'Вопросные клетки должны образовывать связную сеть; допускается только отдельная верхняя цепочка, необходимая для граничной геометрии.',
        connectedQuestionCells: questionKeys.length - (header?.size ?? 0),
        totalQuestionCells: questionKeys.length,
        componentSizes: components.map(component => component.size)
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
      rightEdgeSlots: slots.filter(slot => slot.special === 'RIGHT_EDGE_STANDARD_BOUNDARY').length,
      specialElevenLetterSlots: slots.filter(slot => slot.special === 'ELEVEN_LETTER_BOTTOM_BOUNDARY').length,
      centerQuestionCells: centralQuestionCount,
      leftBorderQuestionCells: leftBorderQuestionCount
    }
  };
}

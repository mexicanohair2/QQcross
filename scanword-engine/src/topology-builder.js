import { CONFIG } from './config.js';
import { createEmptyGrid } from './grid.js';
import { createRng } from './rng.js';
import { deriveWordSlots, selectDirectedWordSlots, validateTopology } from './topology.js';

const STANDARD_SCAFFOLDS = Object.freeze([
  [
    '.#..#..#',
    '#..#..#.',
    '#....#..',
    '#....#..',
    '#...##..',
    '#.....#.',
    '#...#.#.',
    '#...#...',
    '#...##..',
    '#....#..',
    '#.....#.',
    '#..#...#'
  ],
  [
    '.#..#..#',
    '#..#..#.',
    '#....#..',
    '#....#..',
    '#...##..',
    '#...#.#.',
    '#...#.#.',
    '#...#...',
    '#...#...',
    '#....#..',
    '#.....#.',
    '#..#...#'
  ],
  [
    '.#..#..#',
    '#..#..#.',
    '#....#..',
    '#....#..',
    '#....#..',
    '#.....#.',
    '#...#...',
    '#...#...',
    '#...##..',
    '#....#..',
    '#.....#.',
    '#..#...#'
  ]
]);

const SPECIAL_SCAFFOLD = Object.freeze([
  '.##..###',
  '#...#...',
  '#...#...',
  '#...#...',
  '#...#..#',
  '#....##.',
  '#...#...',
  '#...#...',
  '#......#',
  '#....##.',
  '#.....#.',
  '#......#'
]);

function rowCells(row) {
  return Array.isArray(row) ? [...row] : String(row ?? '').split('');
}

function cloneRows(rows) {
  return rows.map(row => rowCells(row));
}

/**
 * The right edge is letter-only. Convert legacy scaffold shapes to the
 * QQCross terminal-answer contract instead of preserving edge clue cells.
 */
function normalizeScaffold(rows, includeSpecialEleven) {
  if (!Array.isArray(rows) || rows.length !== CONFIG.HEIGHT) return null;
  const matrix = rows.map(row => rowCells(row));
  if (matrix.some(row => row.length !== CONFIG.WIDTH)) return null;

  matrix[0] = (includeSpecialEleven ? '.##..#..' : '.#..##..').split('');

  for (let row = 1; row < CONFIG.HEIGHT; row++) {
    matrix[row][CONFIG.WIDTH - 1] = '.';
    matrix[row][CONFIG.WIDTH - 2] = '.';
    if (includeSpecialEleven) matrix[row][1] = '.';

    const lastEdgeAnchor = [5, 4, 3].find(col => matrix[row][col] === '#');
    if (lastEdgeAnchor === undefined) matrix[row][4] = '#';
  }

  // A directed vertical spine joins the upper and lower answer networks.
  // Question anchors at rows 4 and 8 are separated by valid 2–5 letter runs;
  // rows 6 and 7 keep column 4 as a crossing letter instead of interrupting it.
  matrix[4][4] = '#';
  matrix[8][4] = '#';
  matrix[8][5] = '.';
  matrix[6][3] = '#';
  matrix[6][4] = '.';
  matrix[7][3] = '#';
  matrix[7][4] = '.';

  return matrix.map(row => row.join(''));
}

function toRoleGrid(matrix) {
  const grid = createEmptyGrid();
  for (let row = 0; row < CONFIG.HEIGHT; row++) {
    for (let col = 0; col < CONFIG.WIDTH; col++) {
      if (row === 0 && col === 0) continue;
      const cell = grid[row][col];
      cell.type = rowCells(matrix[row])[col] === '#' ? 'question' : 'letter';
      cell.letter = cell.type === 'letter' ? 'А' : null;
    }
  }
  return grid;
}

function countQuestionsInRange(row, start, end) {
  return rowCells(row).slice(start, end).filter(value => value === '#').length;
}

function countInteriorQuestions(matrix) {
  return matrix.slice(1).reduce(
    (total, row) => total + countQuestionsInRange(row, 1, CONFIG.WIDTH - 1),
    0
  );
}

function countCenterQuestions(matrix) {
  return matrix.slice(3, 9).reduce(
    (total, row) => total + countQuestionsInRange(row, 2, 6),
    0
  );
}

function inspectCandidate(rows, includeSpecialEleven, maxTwoLetterSlots = 5, minimumInteriorQuestionCells = 6) {
  if (!Array.isArray(rows) || rows.length !== CONFIG.HEIGHT) return null;
  const matrix = rows.map(row => rowCells(row));
  if (matrix.some(row => row.length !== CONFIG.WIDTH)) return null;
  if (matrix[0][0] !== '.' || matrix[0][1] !== '#') return null;

  const expectedTop = includeSpecialEleven ? '.##..#..' : '.#..##..';
  if (matrix[0].join('') !== expectedTop) return null;
  if (matrix.some(row => row[CONFIG.WIDTH - 1] === '#')) return null;
  if (matrix.slice(1).some(row => row[0] !== '#')) return null;

  if (includeSpecialEleven && matrix.slice(1).some(row => row[1] !== '.')) return null;

  const leftBorderQuestionCells = matrix.slice(1).filter(row => row[0] === '#').length;
  const interiorQuestionCells = countInteriorQuestions(matrix);
  const centralQuestionCells = countCenterQuestions(matrix);
  const centralRows = new Set();
  const centralColumns = new Set();
  for (let row = 3; row <= 8; row++) {
    for (let col = 2; col <= 5; col++) {
      if (matrix[row][col] === '#') {
        centralRows.add(row);
        centralColumns.add(col);
      }
    }
  }

  if (leftBorderQuestionCells < 6) return null;
  if (interiorQuestionCells < minimumInteriorQuestionCells) return null;
  if (
    centralQuestionCells < 5
    || centralRows.size < 3
    || centralColumns.size < 2
  ) return null;

  const grid = toRoleGrid(matrix);
  const topologyOptions = {
    requireConnected: true,
    requireRightEdgeCoverage: true,
    ignoreOverlongCandidates: true,
    minimumLeftBorderQuestionCells: 6,
    allowSpecialElevenBoundary: includeSpecialEleven,
    topRowDirections: includeSpecialEleven ? 'special' : 'mixed'
  };
  const selection = selectDirectedWordSlots(grid, topologyOptions);
  if (!selection.ok) return null;

  const validation = validateTopology(grid, {
    ...topologyOptions,
    selectedSlots: selection.slots
  });
  if (!validation.valid || validation.metrics.totalCells !== CONFIG.TOTAL_CELLS) return null;
  if (validation.metrics.questionCells < 20 || validation.metrics.letterCells < 30) return null;

  const selectedSlots = selection.slots;
  const minimumSlots = 19 + (includeSpecialEleven ? 1 : 0);
  const twoLetterSlots = selectedSlots.filter(slot => slot.length === 2).length;
  const longSlots = selectedSlots.filter(slot => slot.length >= 3).length;
  if (selectedSlots.length < minimumSlots) return null;
  if (twoLetterSlots < 2 || twoLetterSlots > maxTwoLetterSlots || longSlots < 12) return null;

  const pattern = matrix.map(row => row.join(''));
  return {
    grid,
    slots: selectedSlots,
    validation,
    pattern,
    metrics: {
      totalCells: CONFIG.TOTAL_CELLS,
      questionCells: validation.metrics.questionCells,
      interiorQuestionCells,
      centerQuestionCells: centralQuestionCells,
      leftBorderQuestionCells,
      letterCells: validation.metrics.letterCells,
      slotCount: selectedSlots.length,
      horizontalSlots: validation.metrics.horizontalSlots,
      verticalSlots: validation.metrics.verticalSlots,
      rightEdgeSlots: selectedSlots.filter(slot => slot.special === 'RIGHT_EDGE_STANDARD_BOUNDARY').length,
      crossingsPotential: validation.metrics.coveredLetters
    }
  };
}

function diagnoseRejectedScaffold(rows, includeSpecialEleven, maxTwoLetterSlots = 5) {
  const matrix = rows.map(row => rowCells(row));
  const grid = toRoleGrid(matrix);
  const options = {
    requireConnected: true,
    requireRightEdgeCoverage: true,
    minimumLeftBorderQuestionCells: 6,
    allowSpecialElevenBoundary: includeSpecialEleven,
    topRowDirections: includeSpecialEleven ? 'special' : 'right'
  };
  const selection = selectDirectedWordSlots(grid, options);
  const validation = validateTopology(grid, {
    ...options,
    selectedSlots: selection.ok ? selection.slots : []
  });
  const derived = selection.ok
    ? { slots: selection.slots, errors: [] }
    : { slots: [], errors: [{ type: selection.reason }] };
  const twoLetterSlots = derived.slots.filter(slot => slot.length === 2).length;
  const longSlots = derived.slots.filter(slot => slot.length >= 3).length;
  const details = [];
  if (!selection.ok) details.push(selection.reason);
  if (matrix[0].join('') !== (includeSpecialEleven ? '.##..#..' : '.#..##..')) details.push('TOP_MASK');
  if (matrix.some(row => row[7] === '#')) details.push('RIGHTMOST_QUESTION');
  if (matrix.slice(1).filter(row => row[0] === '#').length < 6) details.push('LEFT_BORDER_COUNT');
  if (countInteriorQuestions(matrix) < 6) details.push('INTERIOR_COUNT');
  if (countCenterQuestions(matrix) < 5) details.push('CENTER_COUNT');
  if (!validation.valid) details.push(...validation.errors.map(error => error.type));
  if (derived.errors.length) details.push(...derived.errors.map(error => error.type));
  if (derived.slots.length < 19 + (includeSpecialEleven ? 1 : 0)) details.push('TOO_FEW_SLOTS');
  if (twoLetterSlots < 2 || twoLetterSlots > maxTwoLetterSlots) details.push('TWO_LETTER_SLOT_COUNT');
  if (longSlots < 12) details.push('TOO_FEW_LONG_SLOTS');
  const longOrdinary = derived.slots.filter(slot =>
    slot.special !== 'ELEVEN_LETTER_BOTTOM_BOUNDARY' && slot.length > CONFIG.MAX_STANDARD_ANSWER_LENGTH
  );
  if (longOrdinary.length) details.push('ORDINARY_SLOT_OVER_FIVE');
  return {
    reasons: [...new Set(details)],
    selection: {
      ok: selection.ok,
      reason: selection.reason ?? null,
      nodes: selection.nodes ?? null,
      coverageSolutions: selection.coverageSolutions ?? null,
      disconnectedCoverageSolutions: selection.disconnectedCoverageSolutions ?? null,
      bestUncoveredLetters: selection.bestUncoveredLetters ?? null,
      missing: selection.missing ?? null,
      candidateCounts: selection.candidateCounts ?? null,
      disconnectedComponents: selection.disconnectedComponents ?? []
    },
    validationErrors: validation.errors.slice(0, 12).map(error => ({
      type: error.type, row: error.row, col: error.col,
      connectedQuestionCells: error.connectedQuestionCells,
      totalQuestionCells: error.totalQuestionCells
    })),
    slots: {
      total: derived.slots.length,
      twoLetter: twoLetterSlots,
      long: longSlots,
      longOrdinary: longOrdinary.map(slot => ({ id: slot.id, length: slot.length }))
    },
    metrics: validation.metrics
  };
}

function mutateValidatedScaffold(baseRows, includeSpecialEleven, random, budget = 96, maxTwoLetterSlots = 5) {
  const matrix = cloneRows(baseRows);
  let candidate = inspectCandidate(matrix, includeSpecialEleven, maxTwoLetterSlots);
  if (!candidate) return { candidate: null, accepted: 0, tried: 0 };

  // Keep special geometry stable. Ordinary boards can receive seeded,
  // validator-approved changes to interior anchors only.
  const targetMutations = includeSpecialEleven ? 0 : 2 + Math.floor(random() * 5);
  const touched = new Set();
  let accepted = 0;
  let tried = 0;

  for (let attempt = 0; attempt < budget && accepted < targetMutations; attempt++) {
    const row = 1 + Math.floor(random() * (CONFIG.HEIGHT - 1));
    const col = 3 + Math.floor(random() * 3); // columns 3..5; never the rightmost border
    const key = row + ',' + col;
    if (touched.has(key)) continue;
    touched.add(key);
    tried++;

    const previous = matrix[row][col];
    matrix[row][col] = previous === '#' ? '.' : '#';
    const next = inspectCandidate(matrix, includeSpecialEleven, maxTwoLetterSlots, 6);

    if (next) {
      candidate = next;
      accepted++;
    } else {
      matrix[row][col] = previous;
    }
  }

  if (
    candidate.metrics.interiorQuestionCells < 6
    || candidate.metrics.centerQuestionCells < 5
    || candidate.metrics.leftBorderQuestionCells < 6
  ) return { candidate: null, accepted, tried };

  return { candidate, accepted, tried };
}

export function generateTopology(options = {}) {
  const seed = options.seed ?? 1;
  const random = createRng(seed);
  const includeSpecialEleven = options.includeSpecialEleven === true;
  const maxAttempts = Math.max(1, Math.min(512, options.maxAttempts ?? 96));
  const mutationBudget = Math.max(1, Math.min(512, options.mutationBudget ?? 96));
  const maxTwoLetterSlots = Math.max(2, Math.min(5, options.maxTwoLetterSlots ?? 5));
  const requestedScaffoldIndex = Number.isInteger(options.scaffoldIndex)
    && options.scaffoldIndex >= 0
    && options.scaffoldIndex < STANDARD_SCAFFOLDS.length
    ? options.scaffoldIndex
    : null;
  const history = [];
  const requestedPattern = Array.isArray(options.specialPattern) ? options.specialPattern : null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const scaffoldIndex = includeSpecialEleven
      ? -1
      : requestedScaffoldIndex ?? Math.floor(random() * STANDARD_SCAFFOLDS.length);
    const sourceRows = includeSpecialEleven
      ? (requestedPattern ?? SPECIAL_SCAFFOLD)
      : STANDARD_SCAFFOLDS[scaffoldIndex];
    const normalized = normalizeScaffold(sourceRows, includeSpecialEleven);
    if (!normalized) {
      history.push('INVALID_SCAFFOLD_DIMENSIONS');
      continue;
    }

    const mutated = mutateValidatedScaffold(
      normalized,
      includeSpecialEleven,
      random,
      mutationBudget,
      maxTwoLetterSlots
    );
    if (!mutated.candidate) {
      history.push({
        type: 'TOPOLOGY_REJECTED',
        scaffoldIndex,
        diagnostic: diagnoseRejectedScaffold(normalized, includeSpecialEleven, maxTwoLetterSlots)
      });
      continue;
    }

    if (!includeSpecialEleven && mutated.accepted === 0) {
      history.push('VALID_SCAFFOLD_WITHOUT_MUTATION');
      continue;
    }

    return {
      ok: true,
      seed,
      attempts: attempt,
      scaffoldIndex,
      mutationCount: mutated.accepted,
      mutationTries: mutated.tried,
      topology: mutated.candidate,
      rejectedAttempts: attempt - 1,
      diagnostics: history.slice(-8)
    };
  }

  // A known-valid, independently checked scaffold may be returned as a
  // fallback only after it passes the same validator. No unvalidated masks.
  const scaffoldIndex = includeSpecialEleven ? -1 : (requestedScaffoldIndex ?? 0);
  const sourceRows = includeSpecialEleven ? (requestedPattern ?? SPECIAL_SCAFFOLD) : STANDARD_SCAFFOLDS[scaffoldIndex];
  const normalized = normalizeScaffold(sourceRows, includeSpecialEleven);
  const fallback = normalized
    ? inspectCandidate(normalized, includeSpecialEleven, maxTwoLetterSlots)
    : null;

  if (fallback) {
    return {
      ok: true,
      seed,
      attempts: maxAttempts + 1,
      scaffoldIndex,
      mutationCount: 0,
      mutationTries: mutationBudget,
      topology: fallback,
      rejectedAttempts: maxAttempts,
      diagnostics: ['VALIDATED_SCAFFOLD_FALLBACK', ...history.slice(-6)]
    };
  }

  return {
    ok: false,
    reason: 'NO_VALID_TOPOLOGY',
    seed,
    attempts: maxAttempts,
    rejectedAttempts: maxAttempts,
    diagnostics: history.slice(-12),
    message: 'Ни одна исходная схема не прошла независимую проверку топологии 8×12.'
  };
}

export function getTopologyScaffolds() {
  return [
    ...STANDARD_SCAFFOLDS.map(rows => normalizeScaffold(rows, false)),
    normalizeScaffold(SPECIAL_SCAFFOLD, true)
  ];
}

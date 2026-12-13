import { CONFIG } from './config.js';
import { createEmptyGrid } from './grid.js';
import { createRng } from './rng.js';
import { deriveWordSlots, validateTopology } from './topology.js';

/*
 * Production layout: clue starts run across the top and left borders, with
 * several interior clue cells. The former full right-hand clue boundary is
 * replaced by one vertical answer that ends at the lower-right corner.
 * Regular candidates are drawn from a deterministic scaffold bank. Each
 * candidate is independently validated before use; a failed mask advances
 * to the next scaffold instead of retrying the same invalid geometry.
 */
const STANDARD_SCAFFOLD = Object.freeze([
  '.#..#..#',
  '#.....#.',
  '#....#..',
  '#....#..',
  '#....#..',
  '#....##.',
  '#.....#.',
  '#...#...',
  '#...#...',
  '#....#..',
  '#.....#.',
  '#......#'
]);

const STANDARD_SCAFFOLD_VARIANT_2 = Object.freeze([
  '.#..#..#',
  '#.....#.',
  '#....#..',
  '#....#..',
  '#...#...',
  '#....##.',
  '#.....#.',
  '#...#.#.',
  '#...#...',
  '#....#..',
  '#.....#.',
  '#......#'
]);

const STANDARD_SCAFFOLD_VARIANT_3 = Object.freeze([
  '.#..#..#',
  '#.....#.',
  '#.....#.',
  '#....#..',
  '#...#...',
  '#...#...',
  '#....#..',
  '#....#..',
  '#.....#.',
  '#...#...',
  '#....#..',
  '#.....##'
]);

const SCAFFOLD_VARIANTS = Object.freeze([
  STANDARD_SCAFFOLD,
  STANDARD_SCAFFOLD_VARIANT_2,
  STANDARD_SCAFFOLD_VARIANT_3
]);

/*
 * Retained as a validated special-case seed for the optional eleven-letter
 * answer. It uses only a small number of right-edge clue cells, never a full
 * question column.
 */
const LOW_SHORT_SCAFFOLD = Object.freeze([
  '.#...###',
  '#...#...',
  '#...#...',
  '#...#...',
  '#......#',
  '#....##.',
  '#...#...',
  '#...#...',
  '#...#..#',
  '#....##.',
  '#.....#.',
  '#......#'
]);

function createScaffold(extraRows) {
  const variantIndex = Array.isArray(extraRows)
    ? extraRows.reduce((sum, row) => sum + Number(row || 0), 0) % SCAFFOLD_VARIANTS.length
    : 0;
  return SCAFFOLD_VARIANTS[variantIndex].map(row => row);
}

const REGULAR_VARIATION_POINTS = Object.freeze([
  [2, 5], [3, 6], [7, 4], [7, 6], [10, 4], [11, 5]
]);
const REGULAR_VARIATION_MASKS = Object.freeze([
  0, 1, 2, 4, 5, 6, 8, 12, 16, 17, 18, 20, 21, 22, 24, 28,
  32, 33, 34, 36, 37, 38, 40, 44, 48, 49, 50, 52, 53, 54, 56, 60
]);
const REGULAR_SCAFFOLDS = Object.freeze(SCAFFOLD_VARIANTS.flatMap(baseRows =>
  REGULAR_VARIATION_MASKS.map(mask => {
    const rows = baseRows.map(row => [...row]);
    REGULAR_VARIATION_POINTS.forEach(([row, col], bit) => {
      if (mask & (1 << bit)) rows[row][col] = '#';
    });
    return rows.map(row => row.join(''));
  })
));
const SCAFFOLDS = Object.freeze([
  ...REGULAR_SCAFFOLDS,
  LOW_SHORT_SCAFFOLD
]);

function cloneRows(rows) {
  return rows.map(row => row.split(''));
}

function toRoleGrid(matrix) {
  const grid = createEmptyGrid();
  for (let row = 0; row < CONFIG.HEIGHT; row++) {
    for (let col = 0; col < CONFIG.WIDTH; col++) {
      if (row === 0 && col === 0) continue;
      const cell = grid[row][col];
      cell.type = matrix[row][col] === '#' ? 'question' : 'letter';
      cell.letter = cell.type === 'letter' ? 'А' : null;
    }
  }
  return grid;
}

function inspectCandidate(matrix, includeSpecialEleven, maxTwoLetterSlots = 5, minimumInteriorQuestionCells = 6, diagnostics = null) {
  const reject = (reason, details = {}) => {
    diagnostics?.push({ reason, ...details });
    return null;
  };
  if (matrix.length !== CONFIG.HEIGHT || matrix.some(row => row.length !== CONFIG.WIDTH)) return reject('INVALID_MATRIX_SHAPE');
  if (matrix[0][0] !== '.' || matrix[0][1] !== '#') return reject('INVALID_TOP_LEFT');
  if (countTopQuestions(matrix) < 3) return reject('INSUFFICIENT_TOP_QUESTIONS', { actual: countTopQuestions(matrix) });
  const interiorQuestionCells = countInteriorQuestions(matrix);
  const centerQuestionCells = countCenterQuestions(matrix);
  if (interiorQuestionCells < minimumInteriorQuestionCells || centerQuestionCells < 5) return reject('INSUFFICIENT_INTERIOR_OR_CENTER', { interiorQuestionCells, minimumInteriorQuestionCells, centerQuestionCells });
  // Keep column 3 letter-only for special puzzles: otherwise a left-border
  // crossing can become a short slot dictated by the eleven-letter answer.
  if (includeSpecialEleven && matrix.some(row => row[3] === '#')) return reject('SPECIAL_COLUMN_THREE_OCCUPIED');

  for (let row = 1; row < CONFIG.HEIGHT; row++) {
    if (matrix[row][0] !== '#') return reject('LEFT_BORDER_GAP', { row });
    if (matrix[row][1] !== '.' || matrix[row][2] !== '.') return reject('FORCED_LEFT_CROSSING_BLOCKED', { row, col1: matrix[row][1], col2: matrix[row][2] });
  }

  const grid = toRoleGrid(matrix);
  const topologyOptions = {
    requireConnected: true,
    allowSpecialElevenBoundary: includeSpecialEleven
  };
  const validation = validateTopology(grid, topologyOptions);
  if (!validation.valid || validation.metrics.totalCells !== CONFIG.TOTAL_CELLS) return reject('GEOMETRY_VALIDATION_FAILED', { errors: validation.errors.slice(0, 12), metrics: validation.metrics });
  if (validation.metrics.questionCells < 20 || validation.metrics.letterCells < 30) return reject('CELL_DENSITY_FAILED', { metrics: validation.metrics });

  const derived = deriveWordSlots(grid, { allowSpecialElevenBoundary: includeSpecialEleven });
  const minimumSlots = 19 + (includeSpecialEleven ? 1 : 0);
  const twoLetterSlots = derived.slots.filter(slot => slot.length === 2).length;
  const longSlots = derived.slots.filter(slot => slot.length >= 3).length;
  if (derived.errors.length || derived.slots.length < minimumSlots) return reject('SLOT_STRUCTURE_FAILED', { errors: derived.errors.slice(0, 8), slotCount: derived.slots.length, minimumSlots });
  // Production uses a cap of four short answers; the low-short scaffold starts
  // at two and allows seeded, validator-approved mutations for variety.
  if (twoLetterSlots < 2 || twoLetterSlots > maxTwoLetterSlots || longSlots < 12) return reject('SLOT_LENGTH_DISTRIBUTION_FAILED', { twoLetterSlots, maxTwoLetterSlots, longSlots, slotCount: derived.slots.length });

  return {
    grid,
    slots: derived.slots,
    validation,
    pattern: matrix.map(row => row.join('')),
    metrics: {
      totalCells: CONFIG.TOTAL_CELLS,
      questionCells: validation.metrics.questionCells,
      interiorQuestionCells,
      centerQuestionCells,
      letterCells: validation.metrics.letterCells,
      slotCount: derived.slots.length,
      horizontalSlots: validation.metrics.horizontalSlots,
      verticalSlots: validation.metrics.verticalSlots,
      crossingsPotential: validation.metrics.coveredLetters
    }
  };
}

function countTopQuestions(matrix) {
  return matrix[0].slice(1).filter(value => value === '#').length;
}

function countInteriorQuestions(matrix) {
  return matrix.slice(1).reduce(
    (total, row) => total + row.slice(1, CONFIG.WIDTH - 1).filter(value => value === '#').length,
    0
  );
}

function countCenterQuestions(matrix) {
  return matrix.slice(3, 9).reduce(
    (total, row) => total + row.slice(3, 6).filter(value => value === '#').length,
    0
  );
}

/**
 * Apply bounded seeded mutations only to internal cells. A mutation is kept
 * only when the independent geometry validator still proves complete letter
 * coverage, connected clue structure, valid answer lengths and active clues.
 */
function mutateValidatedScaffold(baseRows, includeSpecialEleven, random, budget = 96, maxTwoLetterSlots = 8) {
  const matrix = cloneRows(baseRows);
  let candidate = inspectCandidate(matrix, includeSpecialEleven, maxTwoLetterSlots);
  if (!candidate) return { candidate: null, accepted: 0, tried: 0 };

  // The special 11-letter layout keeps its crossing rows intact. Ordinary
  // layouts receive a bounded number of seeded mutations.
  const targetMutations = includeSpecialEleven ? 0 : 10 + Math.floor(random() * 5);
  const touched = new Set();
  let accepted = 0;
  let tried = 0;

  for (let attempt = 0; attempt < budget && accepted < targetMutations; attempt++) {
    // Move a clue rather than simply adding/removing one. Paired swaps preserve
    // clue density while allowing the independent validator to reject any
    // mutation that disconnects the clue graph or damages a real answer slot.
    const minMutationColumn = includeSpecialEleven ? 4 : 3;
    const mutationColumnCount = CONFIG.WIDTH - 1 - minMutationColumn;
    const pickCell = () => ({
      row: 1 + Math.floor(random() * (CONFIG.HEIGHT - 1)),
      col: minMutationColumn + Math.floor(random() * mutationColumnCount)
    });
    const first = pickCell();
    const second = pickCell();
    const firstKey = first.row + ',' + first.col;
    const secondKey = second.row + ',' + second.col;
    if (firstKey === secondKey || touched.has(firstKey) || touched.has(secondKey)) continue;
    if (matrix[first.row][first.col] === matrix[second.row][second.col]) continue;
    touched.add(firstKey);
    touched.add(secondKey);
    tried++;

    const firstValue = matrix[first.row][first.col];
    const secondValue = matrix[second.row][second.col];
    matrix[first.row][first.col] = secondValue;
    matrix[second.row][second.col] = firstValue;
    const next = inspectCandidate(matrix, includeSpecialEleven, maxTwoLetterSlots, 6);

    if (next) {
      candidate = next;
      accepted++;
    } else {
      matrix[first.row][first.col] = firstValue;
      matrix[second.row][second.col] = secondValue;
    }
  }

  const requiredInterior = 6;
  if ((candidate?.metrics.interiorQuestionCells ?? 0) < requiredInterior) {
    return { candidate: null, accepted, tried };
  }
  return { candidate, accepted, tried };
}

/**
 * Selects a seeded, fully validated role mask. Every topology begins with a
 * known-safe scaffold, then receives bounded, validator-approved mutations;
 * no answer letters are stored in this stage.
 */
export function generateTopology(options = {}) {
  const seed = options.seed ?? 1;
  const random = createRng(seed);
  const includeSpecialEleven = options.includeSpecialEleven === true;
  const maxAttempts = Math.max(1, Math.min(512, options.maxAttempts ?? 96));
  const mutationBudget = Math.max(1, Math.min(512, options.mutationBudget ?? 160));
  const maxTwoLetterSlots = Math.max(2, Math.min(5, options.maxTwoLetterSlots ?? 5));
  const requestedScaffoldIndex = Number.isInteger(options.scaffoldIndex)
    && options.scaffoldIndex >= 0
    && options.scaffoldIndex < REGULAR_SCAFFOLDS.length
    ? options.scaffoldIndex
    : null;
  const history = [];
  const rejectionDetails = [];
  let fallback = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const specialRows = Array.isArray(options.specialSplitRows)
      && options.specialSplitRows.length === 3
      && new Set(options.specialSplitRows).size === 3
      && options.specialSplitRows.every(row => Number.isInteger(row) && row >= 1 && row < CONFIG.HEIGHT)
      ? [...options.specialSplitRows].sort((a, b) => a - b)
      : [3, 7, 10];
    const startingScaffoldIndex = requestedScaffoldIndex ?? ((seed >>> 0) % REGULAR_SCAFFOLDS.length);
    const scaffoldIndex = includeSpecialEleven
      ? -1
      : (startingScaffoldIndex + attempt - 1) % REGULAR_SCAFFOLDS.length;
    const scaffold = includeSpecialEleven
      ? (Array.isArray(options.specialPattern) ? options.specialPattern : createScaffold(specialRows))
      : REGULAR_SCAFFOLDS[scaffoldIndex];
    const mutated = mutateValidatedScaffold(
      scaffold,
      includeSpecialEleven,
      random,
      mutationBudget,
      maxTwoLetterSlots
    );
    if (!mutated.candidate) {
      history.push('TOPOLOGY_REJECTED');
      continue;
    }

    if (!fallback) fallback = { candidate: mutated.candidate, scaffoldIndex, mutations: mutated.accepted };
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

  if (fallback) {
    return {
      ok: true,
      seed,
      attempts: maxAttempts + 1,
      scaffoldIndex: fallback.scaffoldIndex,
      mutationCount: fallback.mutations,
      mutationTries: mutationBudget,
      topology: fallback.candidate,
      rejectedAttempts: maxAttempts,
      diagnostics: ['SEEDED_MUTATION_BUDGET_EXHAUSTED', 'VALIDATED_SCAFFOLD_FALLBACK', ...history.slice(-6)]
    };
  }

  return {
    ok: false,
    reason: 'NO_VALID_TOPOLOGY',
    seed,
    attempts: maxAttempts,
    rejectedAttempts: maxAttempts,
    diagnostics: history.slice(-12),
    rejectionDetails: rejectionDetails.slice(0, 8),
    message: 'Не удалось построить геометрически корректную топологию 8×12.'
  };
}

export function getTopologyScaffolds() {
  return SCAFFOLDS.map(rows => [...rows]);
}

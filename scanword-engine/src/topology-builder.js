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

function createSpecialScaffold(baseRows) {
  const rows = cloneRows(baseRows);
  // (0,1) belongs exclusively to the eleven-letter vertical answer.
  // Move the first ordinary top-row answer to (0,2) so no letters are orphaned.
  rows[0][2] = '#';
  rows[0][4] = '.';
  return rows.map(row => row.join(''));
}

const REGULAR_SCAFFOLDS = Object.freeze([
  Object.freeze([".#..#..#","#....##.","#....#..","#....#..","#....#..","#..#.##.","#...#...","#...#...","#...#...","#....#..","#..#..#.","#......#"]),
  Object.freeze([".#..#..#","#....##.","#....#..","#....#..","#....#..","#....#..","#.....#.","#...#...","#...##..","#....#..","#.....#.","#...#..#"]),
  Object.freeze([".#..#..#","#.....#.","#....#..","#....#..","#....#..","#....##.","#....##.","#...#...","#...#...","#....#..","#.....#.","#...#..#"]),
  Object.freeze([".#..#..#","#.....#.","#....#..","#....#..","#....#..","#..#.#..","#.....#.","#...#...","#...#...","#....#..","#..#..#.","#......#"]),
  Object.freeze([".#..#..#","#.....#.","#....##.","#....#..","#....#..","#....#..","#.....#.","#...#...","#...#...","#....##.","#.....#.","#...#..#"]),
  Object.freeze([".#..#..#","#.....#.","#.....#.","#....#..","#....#..","#....#..","#.....#.","#...#...","#....#..","#....#..","#.....#.","#...#..#"]),
  Object.freeze([".#..#..#","#....##.","#....#..","#....#..","#....#..","#...#...","#..#..#.","#...#...","#...#...","#....#..","#.....#.","#..#...#"]),
  Object.freeze([".#..#..#","#..#..#.","#....##.","#....#..","#....#..","#...#...","#.....#.","#...#...","#....#..","#....#..","#.....#.","#...#..#"]),
  Object.freeze([".#..#..#","#.....#.","#....#..","#....#..","#....#..","#...##..","#.....#.","#...#...","#....#..","#....##.","#.....#.","#...#..#"]),
  Object.freeze([".#..#..#","#.....#.","#....#..","#....#..","#....#..","#....#..","#.....#.","#...#...","#...#...","#....##.","#.....#.","#...#..#"]),
  Object.freeze([".#..#..#","#.....#.","#.....#.","#....#..","#...#...","#...#...","#....#..","#....##.","#.....#.","#...#...","#....#..","#.....##"]),
  Object.freeze([".#..#..#","#.....#.","#....#..","#....#..","#....#..","#.....#.","#....##.","#...#...","#...#...","#....#..","#.....#.","#...#..#"]),
  Object.freeze([".#..#..#","#.....#.","#.....#.","#....#..","#....#..","#....#..","#.....#.","#...#...","#...#...","#....##.","#.....#.","#...#..#"]),
  Object.freeze([".#..#..#","#....##.","#....#..","#....#..","#....#..","#....#..","#.....#.","#...#...","#...#...","#....##.","#.....#.","#...#..#"]),
  Object.freeze([".#..#..#","#.....#.","#....##.","#....#..","#....#..","#....#..","#....##.","#...#...","#...#...","#....#..","#.....#.","#...#..#"]),
  Object.freeze([".#..#..#","#.....#.","#.....#.","#....#..","#....#..","#....##.","#.....#.","#...#...","#...#...","#....#..","#....##.","#...#..#"]),
  Object.freeze([".#..#..#","#.....#.","#....#..","#....#..","#....#..","#....#..","#....#..","#...#...","#...#...","#....#..","#....##.","#...#..#"]),
  Object.freeze([".#..#..#","#....##.","#....#..","#....#..","#....#..","#...##..","#.....#.","#...#...","#....#..","#....#..","#....##.","#...#..#"]),
  Object.freeze([".#..#..#","#.....#.","#....#..","#....#..","#....#..","#....#..","#...#.#.","#.....#.","#...#...","#....#..","#.....#.","#...#..#"]),
  Object.freeze([".#..#..#","#.....#.","#.....#.","#....#..","#....#..","#....#..","#.....#.","#...#...","#...#...","#....#..","#....##.","#...#..#"]),
  Object.freeze([".#..#..#","#.....#.","#....#..","#....#..","#...#...","#...#...","#....#..","#....##.","#.....#.","#...#...","#....#..","#.....##"]),
  Object.freeze([".#..#..#","#....##.","#....#..","#....#..","#...#...","#...#...","#....#..","#....#..","#.....#.","#...#...","#....#..","#.....##"]),
  Object.freeze([".#..#..#","#.....#.","#....##.","#....#..","#...#...","#...#...","#....#..","#....#..","#.....#.","#...#...","#....#..","#.....##"]),
  Object.freeze([".#..#..#","#.....#.","#....#..","#....#..","#...#...","#...#...","#....#..","#....#..","#.....#.","#...#...","#....#..","#.....##"]),
  Object.freeze([".#..#..#","#.....#.","#.....#.","#....##.","#...#...","#...#...","#....#..","#....#..","#.....#.","#...#...","#....#..","#.....##"])
]);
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
  let accepted = 0;
  let tried = 0;

  // A scaffold may have disconnected clue islands or an invalid short-slot
  // distribution. Search single- and paired-cell role changes across interior
  // positions; accept a repair only after independent geometry and slot checks.
  if (!candidate && !includeSpecialEleven) {
    const repairable = [];
    for (let row = 1; row < CONFIG.HEIGHT; row++) {
      for (let col = 3; col < CONFIG.WIDTH - 1; col++) {
        repairable.push({ row, col });
      }
    }
    const repairCandidates = repairable.map(point => [point]);
    for (let first = 0; first < repairable.length; first++) {
      for (let second = first + 1; second < repairable.length; second++) {
        repairCandidates.push([repairable[first], repairable[second]]);
      }
    }
    for (let index = repairCandidates.length - 1; index > 0; index--) {
      const swapIndex = Math.floor(random() * (index + 1));
      [repairCandidates[index], repairCandidates[swapIndex]] = [repairCandidates[swapIndex], repairCandidates[index]];
    }
    for (const removal of repairCandidates.slice(0, budget)) {
      tried++;
      for (const point of removal) matrix[point.row][point.col] = matrix[point.row][point.col] === '#' ? '.' : '#';
      const repaired = inspectCandidate(matrix, false, maxTwoLetterSlots, 6);
      if (repaired) {
        candidate = repaired;
        accepted++;
        break;
      }
      for (const point of removal) matrix[point.row][point.col] = matrix[point.row][point.col] === '#' ? '.' : '#';
    }
  }

  if (!candidate) return { candidate: null, accepted, tried };

  // The special 11-letter layout keeps its crossing rows intact. Ordinary
  // layouts receive a bounded number of seeded mutations.
  const targetMutations = includeSpecialEleven ? 0 : 10 + Math.floor(random() * 5);

  const minMutationColumn = includeSpecialEleven ? 4 : 3;
  const mutationColumnCount = CONFIG.WIDTH - 1 - minMutationColumn;
  const positions = [];
  for (let row = 1; row < CONFIG.HEIGHT; row++) {
    for (let col = minMutationColumn; col < minMutationColumn + mutationColumnCount; col++) {
      positions.push({ row, col });
    }
  }
  // Seeded Fisher–Yates order makes the search reproducible while ensuring
  // every eligible cell is tested at most once in this mutation pass.
  for (let index = positions.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(random() * (index + 1));
    [positions[index], positions[swapIndex]] = [positions[swapIndex], positions[index]];
  }

  for (const point of positions) {
    if (accepted >= targetMutations) break;
    tried++;
    const previous = matrix[point.row][point.col];
    matrix[point.row][point.col] = previous === '#' ? '.' : '#';
    const next = inspectCandidate(matrix, includeSpecialEleven, maxTwoLetterSlots, 6);

    if (next) {
      candidate = next;
      accepted++;
    } else {
      matrix[point.row][point.col] = previous;
    }
  }

  // Some valid layouts require two coordinated role changes: either single
  // toggle can temporarily break a slot, while the pair restores connectivity.
  // Search a seeded bounded sample of distinct two-cell combinations.
  if (accepted < targetMutations) {
    const pairs = [];
    for (let first = 0; first < positions.length; first++) {
      for (let second = first + 1; second < positions.length; second++) {
        pairs.push([positions[first], positions[second]]);
      }
    }
    for (let index = pairs.length - 1; index > 0; index--) {
      const swapIndex = Math.floor(random() * (index + 1));
      [pairs[index], pairs[swapIndex]] = [pairs[swapIndex], pairs[index]];
    }

    for (const [first, second] of pairs.slice(0, budget)) {
      if (accepted >= targetMutations) break;
      tried++;
      const firstValue = matrix[first.row][first.col];
      const secondValue = matrix[second.row][second.col];
      matrix[first.row][first.col] = firstValue === '#' ? '.' : '#';
      matrix[second.row][second.col] = secondValue === '#' ? '.' : '#';
      const next = inspectCandidate(matrix, includeSpecialEleven, maxTwoLetterSlots, 6);

      if (next) {
        candidate = next;
        accepted++;
      } else {
        matrix[first.row][first.col] = firstValue;
        matrix[second.row][second.col] = secondValue;
      }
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
    const specialBasePattern = Array.isArray(options.specialPattern)
      ? options.specialPattern
      : Array.isArray(options.specialSplitRows)
        ? createScaffold(specialRows)
        : LOW_SHORT_SCAFFOLD;
    const scaffold = includeSpecialEleven
      ? createSpecialScaffold(specialBasePattern)
      : REGULAR_SCAFFOLDS[scaffoldIndex];
    const mutated = includeSpecialEleven
      ? mutateValidatedScaffold(scaffold, true, random, mutationBudget, maxTwoLetterSlots)
      : {
          candidate: inspectCandidate(cloneRows(scaffold), false, maxTwoLetterSlots, 6, rejectionDetails),
          accepted: 0,
          tried: 1
        };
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

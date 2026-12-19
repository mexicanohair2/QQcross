import { CONFIG } from './config.js';
import { createEmptyGrid } from './grid.js';
import { createRng } from './rng.js';
import { deriveWordSlots, validateTopology } from './topology.js';

/*
 * Production layout: clue starts run across the top and left borders, with
 * several interior clue cells. The former full right-hand clue boundary is
 * replaced by one vertical answer that ends at the lower-right corner.
 * The three regular entries intentionally share this validated seed mask;
 * bounded seeded mutations create the production topology variety.
 */
const STANDARD_SCAFFOLD = Object.freeze([
  '.#..#..#',
  '#.....#.',
  '#....#..',
  '#....#..',
  '#....#..',
  '#.....#.',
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
  '#.....#.',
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

const STANDARD_SCAFFOLD_VARIANT_4 = Object.freeze([
  '.#..#..#',
  '#.....#.',
  '#.....#.',
  '#....#..',
  '#...#...',
  '#...#...',
  '#....#..',
  '#....##.',
  '#.....#.',
  '#...#...',
  '#....#..',
  '#.....##'
]);

const STANDARD_SCAFFOLD_VARIANT_5 = Object.freeze([
  '.#..#..#',
  '#....##.',
  '#....#..',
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

const STANDARD_SCAFFOLD_VARIANT_6 = Object.freeze([
  '.#..#..#',
  '#.....#.',
  '#....#..',
  '#....#..',
  '#...#...',
  '#...#...',
  '#....#..',
  '#....##.',
  '#.....#.',
  '#...#...',
  '#....#..',
  '#.....##'
]);

const STANDARD_SCAFFOLD_VARIANT_7 = Object.freeze([
  '.#..#..#',
  '#.....#.',
  '#....#..',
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

const STANDARD_SCAFFOLD_VARIANT_8 = Object.freeze([
  '.#..#..#',
  '#.....#.',
  '#.....#.',
  '#....##.',
  '#...#...',
  '#...#...',
  '#....#..',
  '#....#..',
  '#.....#.',
  '#...#...',
  '#....#..',
  '#.....##'
]);

const STANDARD_SCAFFOLD_VARIANT_9 = Object.freeze([
  '.#..#..#',
  '#.....#.',
  '#....##.',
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

const STANDARD_SCAFFOLD_VARIANT_10 = Object.freeze([
  '.#....##',
  '#....#..',
  '#...#...',
  '#..#....',
  '#.....#.',
  '#....#..',
  '#...#..#',
  '#..#...#',
  '#...#...',
  '#......#',
  '#.....#.',
  '#...#..#',
]);

const STANDARD_SCAFFOLD_VARIANT_11 = Object.freeze([
  '.#....##',
  '#....#..',
  '#...#...',
  '#..#....',
  '#.....#.',
  '#....##.',
  '#...#..#',
  '#..#...#',
  '#...#...',
  '#......#',
  '#.....#.',
  '#...#..#',
]);

const STANDARD_SCAFFOLD_VARIANT_12 = Object.freeze([
  '.#....##',
  '#....#..',
  '#...#...',
  '#..#....',
  '#.....#.',
  '#....#..',
  '#...#..#',
  '#..#...#',
  '#...#...',
  '#......#',
  '#.....#.',
  '#...#..#',
]);

const STANDARD_SCAFFOLD_VARIANT_13 = Object.freeze([
  '.#....##',
  '#....#..',
  '#...#...',
  '#..#....',
  '#.....#.',
  '#....#..',
  '#...#..#',
  '#..#...#',
  '#...#...',
  '#......#',
  '#....##.',
  '#...#..#',
]);

const STANDARD_SCAFFOLD_VARIANT_14 = Object.freeze([
  '.#....##',
  '#....#..',
  '#...#...',
  '#..#....',
  '#.....#.',
  '#....##.',
  '#...#..#',
  '#..#...#',
  '#...#...',
  '#......#',
  '#.....#.',
  '#...#..#',
]);

const STANDARD_SCAFFOLD_VARIANT_15 = Object.freeze([
  '.#....##',
  '#....#..',
  '#...#...',
  '#..#....',
  '#.....#.',
  '#....##.',
  '#...#..#',
  '#..#...#',
  '#...#...',
  '#......#',
  '#....##.',
  '#...#..#',
]);

const STANDARD_SCAFFOLD_VARIANT_16 = Object.freeze([
  '.#....##',
  '#....#..',
  '#...#...',
  '#..#....',
  '#.....#.',
  '#....#..',
  '#...#..#',
  '#..##..#',
  '#...#...',
  '#......#',
  '#.....#.',
  '#..#...#',
]);

const SCAFFOLD_VARIANTS = Object.freeze([
  STANDARD_SCAFFOLD,
  STANDARD_SCAFFOLD_VARIANT_2,
  STANDARD_SCAFFOLD_VARIANT_3,
  STANDARD_SCAFFOLD_VARIANT_4,
  STANDARD_SCAFFOLD_VARIANT_5,
  STANDARD_SCAFFOLD_VARIANT_6,
  STANDARD_SCAFFOLD_VARIANT_7,
  STANDARD_SCAFFOLD_VARIANT_8,
  STANDARD_SCAFFOLD_VARIANT_9,
  STANDARD_SCAFFOLD_VARIANT_10,
  STANDARD_SCAFFOLD_VARIANT_11,
  STANDARD_SCAFFOLD_VARIANT_12,
  STANDARD_SCAFFOLD_VARIANT_13,
  STANDARD_SCAFFOLD_VARIANT_14,
  STANDARD_SCAFFOLD_VARIANT_15,
  STANDARD_SCAFFOLD_VARIANT_16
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
  '#......#',
  '#....##.',
  '#.....#.',
  '#......#'
]);

function createScaffold(extraRows) {
  // Special 11-letter planning depends on the original three validated
  // special-compatible masks. Keep that mapping stable when the ordinary
  // scaffold pool expands; additional masks are ordinary-only candidates.
  const specialCompatibleVariantCount = 3;
  const variantIndex = Array.isArray(extraRows)
    ? extraRows.reduce((sum, row) => sum + Number(row || 0), 0) % specialCompatibleVariantCount
    : 0;
  return SCAFFOLD_VARIANTS[variantIndex].map(row => row);
}

const SCAFFOLDS = Object.freeze([
  ...SCAFFOLD_VARIANTS,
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

// Every geometric slot must be orientable from a distinct clue cell.
// This is a feasibility check for the CSP's one-outgoing-answer ownership rule.
function hasUniqueClueOwnership(slots) {
  const options = slots.map(slot => [...new Set(
    (slot.directionOptions ?? [])
      // Match only production directions. LEFT/UP are not valid fallback
      // owners and must never make an impossible topology look feasible.
      .filter(option => option.direction === 'right' || option.direction === 'down')
      .map(option => option.clueCell.row + ',' + option.clueCell.col)
  )]);
  if (options.some(cells => cells.length === 0)) return false;
  options.sort((a, b) => a.length - b.length);
  const assigned = new Set();
  function match(index) {
    if (index === options.length) return true;
    for (const clueKey of options[index]) {
      if (assigned.has(clueKey)) continue;
      assigned.add(clueKey);
      if (match(index + 1)) return true;
      assigned.delete(clueKey);
    }
    return false;
  }
  return match(0);
}

function inspectCandidate(matrix, includeSpecialEleven, maxTwoLetterSlots = 5, minimumInteriorQuestionCells = 6, minimumCenterQuestionCells = 3) {
  if (matrix.length !== CONFIG.HEIGHT || matrix.some(row => row.length !== CONFIG.WIDTH)) return null;
  if (matrix[0][0] !== '.' || matrix[0][1] !== '#') return null;
  if (countTopQuestions(matrix) < 3) return null;
  const interiorQuestionCells = countInteriorQuestions(matrix);
  const centerQuestionCells = countCenterQuestions(matrix);
  if (interiorQuestionCells < minimumInteriorQuestionCells || centerQuestionCells < minimumCenterQuestionCells) return null;
  // Keep column 3 letter-only for special puzzles: otherwise a left-border
  // crossing can become a short slot dictated by the eleven-letter answer.
  if (includeSpecialEleven && matrix.some(row => row[3] === '#')) return null;

  for (let row = 1; row < CONFIG.HEIGHT; row++) {
    if (matrix[row][0] !== '#') return null;
    if (matrix[row][1] !== '.' || matrix[row][2] !== '.') return null;
  }

  const grid = toRoleGrid(matrix);
  const topologyOptions = {
    requireConnected: true,
    allowSpecialElevenBoundary: includeSpecialEleven
  };
  const validation = validateTopology(grid, topologyOptions);
  if (!validation.valid || validation.metrics.totalCells !== CONFIG.TOTAL_CELLS) return null;
  if (validation.metrics.questionCells < 20 || validation.metrics.letterCells < 30) return null;

  const derived = deriveWordSlots(grid, { allowSpecialElevenBoundary: includeSpecialEleven });
  const minimumSlots = 19 + (includeSpecialEleven ? 1 : 0);
  const twoLetterSlots = derived.slots.filter(slot => slot.length === 2).length;
  const longSlots = derived.slots.filter(slot => slot.length >= 3).length;
  if (derived.errors.length || derived.slots.length < minimumSlots) return null;
  if (!hasUniqueClueOwnership(derived.slots)) return null;
  // The right edge may close an answer as a terminal, but it must never start
  // an actionable DOWN answer. RIGHT is already impossible at the boundary.
  const actionableRightEdgeStart = derived.slots.some(slot =>
    slot.directionOptions?.some(option => option.clueCell?.row > 0 && option.clueCell?.col === CONFIG.WIDTH - 1 && option.direction === 'down')
  );
  if (actionableRightEdgeStart) return null;
  // Production uses a cap of four short answers; the low-short scaffold starts
  // at two and allows seeded, validator-approved mutations for variety.
  if (twoLetterSlots < 2 || twoLetterSlots > maxTwoLetterSlots || longSlots < 12) return null;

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

  const touched = new Set();
  let accepted = 0;
  let tried = 0;

  // Repair the center minimum incrementally. A candidate at four center clues
  // must be allowed to pass through a validated five-clue state; requiring
  // five on every intermediate mutation made the fourth-to-fifth transition
  // impossible for scaffolds that started below the threshold.
  const centerColumns = includeSpecialEleven ? [4, 5] : [3, 4, 5];
  const centerCandidates = [];
  for (let row = 3; row <= 8; row++) {
    for (const col of centerColumns) centerCandidates.push({ row, col });
  }
  for (let index = centerCandidates.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(random() * (index + 1));
    [centerCandidates[index], centerCandidates[swapIndex]] = [centerCandidates[swapIndex], centerCandidates[index]];
  }

  for (const { row, col } of centerCandidates) {
    if (candidate.metrics.centerQuestionCells >= 5) break;
    if (tried >= budget || matrix[row][col] !== '.') continue;
    tried++;
    const previous = matrix[row][col];
    matrix[row][col] = '#';
    const next = inspectCandidate(
      matrix,
      includeSpecialEleven,
      maxTwoLetterSlots,
      6,
      candidate.metrics.centerQuestionCells + 1
    );
    const preservesSpecialShortSlots = !includeSpecialEleven
      || next?.slots.filter(slot => slot.length === 2).length <= candidate.slots.filter(slot => slot.length === 2).length;

    if (next && next.metrics.centerQuestionCells > candidate.metrics.centerQuestionCells && preservesSpecialShortSlots) {
      candidate = next;
      accepted++;
    } else {
      matrix[row][col] = previous;
    }
  }

  if (candidate.metrics.centerQuestionCells < 5) {
    return { candidate: null, accepted, tried };
  }

  // Special 11-letter layouts keep their crossing rows intact after the
  // center repair. Ordinary layouts receive additional bounded mutations.
  const targetMutations = includeSpecialEleven ? 0 : 8 + Math.floor(random() * 5);
  const centerRepairAccepted = accepted;
  for (let attempt = 0; attempt < budget && accepted - centerRepairAccepted < targetMutations; attempt++) {
    if (tried >= budget) break;
    const row = 1 + Math.floor(random() * (CONFIG.HEIGHT - 1));
    const minMutationColumn = includeSpecialEleven ? 4 : 3;
    const mutationColumnCount = CONFIG.WIDTH - 1 - minMutationColumn;
    const col = minMutationColumn + Math.floor(random() * mutationColumnCount);
    const key = row + ',' + col;
    if (touched.has(key)) continue;
    touched.add(key);
    tried++;

    const previous = matrix[row][col];
    matrix[row][col] = previous === '#' ? '.' : '#';
    const next = inspectCandidate(matrix, includeSpecialEleven, maxTwoLetterSlots, 6, 5);
    const preservesSpecialShortSlots = !includeSpecialEleven
      || next?.slots.filter(slot => slot.length === 2).length <= candidate.slots.filter(slot => slot.length === 2).length;

    if (next && preservesSpecialShortSlots) {
      candidate = next;
      accepted++;
    } else {
      matrix[row][col] = previous;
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
  const mutationBudget = Math.max(1, Math.min(512, options.mutationBudget ?? 96));
  const maxTwoLetterSlots = Math.max(2, Math.min(5, options.maxTwoLetterSlots ?? 5));
  const requestedScaffoldIndex = Number.isInteger(options.scaffoldIndex)
    && options.scaffoldIndex >= 0
    && options.scaffoldIndex < SCAFFOLD_VARIANTS.length
    ? options.scaffoldIndex
    : null;
  const history = [];
  let fallback = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const specialRows = Array.isArray(options.specialSplitRows)
      && options.specialSplitRows.length === 3
      && new Set(options.specialSplitRows).size === 3
      && options.specialSplitRows.every(row => Number.isInteger(row) && row >= 1 && row < CONFIG.HEIGHT)
      ? [...options.specialSplitRows].sort((a, b) => a - b)
      : [3, 7, 10];
    const scaffoldIndex = includeSpecialEleven
      ? -1
      : requestedScaffoldIndex ?? Math.floor(random() * SCAFFOLD_VARIANTS.length);
    const scaffold = includeSpecialEleven
      ? (Array.isArray(options.specialPattern) ? options.specialPattern : createScaffold(specialRows))
      : SCAFFOLDS[scaffoldIndex];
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
    if (mutated.accepted === 0 && !includeSpecialEleven) {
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
    message: 'Не удалось построить геометрически корректную топологию 8×12.'
  };
}

export function getTopologyScaffolds() {
  return [...SCAFFOLD_VARIANTS.slice(0, 3), LOW_SHORT_SCAFFOLD].map(rows => [...rows]);
}

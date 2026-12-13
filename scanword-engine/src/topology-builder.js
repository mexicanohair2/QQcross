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

const SCAFFOLD_VARIANTS = Object.freeze([
  STANDARD_SCAFFOLD,
  STANDARD_SCAFFOLD_VARIANT_2,
  STANDARD_SCAFFOLD_VARIANT_3,
  STANDARD_SCAFFOLD_VARIANT_4,
  STANDARD_SCAFFOLD_VARIANT_5,
  STANDARD_SCAFFOLD_VARIANT_6,
  STANDARD_SCAFFOLD_VARIANT_7,
  STANDARD_SCAFFOLD_VARIANT_8,
  STANDARD_SCAFFOLD_VARIANT_9
]);

/*
 * Retained as a validated special-case seed for the optional eleven-letter
 * answer. It uses only a small number of right-edge clue cells, never a full
 * question column.
 */
const LOW_SHORT_SCAFFOLD = Object.freeze([
  '.##...##',
  '#...##..',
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
  const variantIndex = Array.isArray(extraRows)
    ? extraRows.reduce((sum, row) => sum + Number(row || 0), 0) % SCAFFOLD_VARIANTS.length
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

function inspectCandidate(matrix, includeSpecialEleven, maxTwoLetterSlots = 8, minimumInteriorQuestionCells = 6, minimumCenterQuestionCells = 5, minimumCenterActionableClueCells = 5) {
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
    if (includeSpecialEleven && (matrix[row][1] !== '.' || matrix[row][2] !== '.')) return null;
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
  const centerActionableClueCells = countCenterActionableClues(derived.slots);
  if (centerActionableClueCells < minimumCenterActionableClueCells) return null;
  const minimumSlots = 19 + (includeSpecialEleven ? 1 : 0);
  const twoLetterSlots = derived.slots.filter(slot => slot.length === 2).length;
  const longSlots = derived.slots.filter(slot => slot.length >= 3).length;
  if (derived.errors.length || derived.slots.length < minimumSlots) return null;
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
      centerActionableClueCells,
      letterCells: validation.metrics.letterCells,
      slotCount: derived.slots.length,
      twoLetterSlots,
      horizontalSlots: validation.metrics.horizontalSlots,
      verticalSlots: validation.metrics.verticalSlots,
      crossingsPotential: validation.metrics.coveredLetters
    }
  };
}

function diagnoseRejectedScaffold(rows, includeSpecialEleven) {
  const matrix = cloneRows(rows);
  const grid = toRoleGrid(matrix);
  const options = {
    requireConnected: true,
    allowSpecialElevenBoundary: includeSpecialEleven
  };
  const topology = validateTopology(grid, options);
  const slots = deriveWordSlots(grid, { allowSpecialElevenBoundary: includeSpecialEleven });
  const duplicateStartDetails = topology.errors
    .filter(error => error.type === 'MULTIPLE_OUTGOING_SLOTS_FROM_CLUE_CELL')
    .map(error => 'MULTIPLE_OUTGOING_SLOTS_FROM_CLUE_CELL@' + error.row + ',' + error.col);
  const codes = [
    ...duplicateStartDetails,
    ...topology.errors
      .filter(error => error.type !== 'MULTIPLE_OUTGOING_SLOTS_FROM_CLUE_CELL')
      .map(error => error.type),
    ...slots.errors.map(error => error.type)
  ];
  if (countTopQuestions(matrix) < 3) codes.push('TOP_ROW_ANCHORS_BELOW_MINIMUM');
  if (countInteriorQuestions(matrix) < 6) codes.push('INTERIOR_CLUES_BELOW_MINIMUM');
  if (countCenterQuestions(matrix) < (includeSpecialEleven ? 5 : 5)) codes.push('CENTER_CLUES_BELOW_MINIMUM');
  return [...new Set(codes)].slice(0, 8);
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

// Count only question cells that actually launch a RIGHT or DOWN answer.
// A question cell used solely as a terminal marker must not satisfy the
// central-clue requirement.
function countCenterActionableClues(slots) {
  const clueKeys = new Set();
  for (const slot of slots) {
    const clue = slot.directionOptions?.[0]?.clueCell;
    if (clue && clue.row >= 3 && clue.row <= 8 && clue.col >= 3 && clue.col <= 5) {
      clueKeys.add(clue.row + ',' + clue.col);
    }
  }
  return clueKeys.size;
}

function shufflePoints(points, random) {
  for (let index = points.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [points[index], points[other]] = [points[other], points[index]];
  }
  return points;
}

/**
 * Raise the number of actionable center clues without weakening geometry.
 * Every proposed toggle (or paired toggle) is accepted only when the full
 * topology validator passes, the actionable count strictly increases, and
 * the special board retains its two-short-slot contract.
 */
function repairCenterActionableClues(matrix, initialCandidate, includeSpecialEleven, random, maxTwoLetterSlots) {
  let candidate = initialCandidate;
  let accepted = 0;
  let tried = 0;
  const touched = new Set();
  const minimumRawCenter = includeSpecialEleven ? 4 : 5;
  const minimumColumn = includeSpecialEleven ? 4 : 3;
  const availablePoints = () => {
    const points = [];
    for (let row = 3; row <= 8; row++) {
      for (let col = minimumColumn; col <= 5; col++) {
        const key = row + ',' + col;
        if (!touched.has(key)) points.push({ row, col, key });
      }
    }
    return points;
  };
  const tryToggle = points => {
    const previous = points.map(point => matrix[point.row][point.col]);
    for (const point of points) matrix[point.row][point.col] = previous[points.indexOf(point)] === '#' ? '.' : '#';
    tried++;
    const next = inspectCandidate(matrix, includeSpecialEleven, maxTwoLetterSlots, 6, minimumRawCenter, 0);
    for (let index = 0; index < points.length; index++) matrix[points[index].row][points[index].col] = previous[index];
    const shortSlotsAllowed = includeSpecialEleven
      ? next?.metrics.twoLetterSlots === 2
      : (next?.metrics.twoLetterSlots ?? Infinity) <= maxTwoLetterSlots;
    if (!next || !shortSlotsAllowed
      || next.metrics.centerActionableClueCells <= candidate.metrics.centerActionableClueCells) return false;
    for (const point of points) {
      matrix[point.row][point.col] = matrix[point.row][point.col] === '#' ? '.' : '#';
      touched.add(point.key);
    }
    candidate = next;
    accepted++;
    return true;
  };

  for (let step = 0; step < 6 && candidate.metrics.centerActionableClueCells < 5; step++) {
    const points = shufflePoints(availablePoints(), random);
    let improved = false;
    for (const point of points) {
      if (tryToggle([point])) { improved = true; break; }
    }
    if (!improved) {
      const pairs = [];
      for (let left = 0; left < points.length; left++) {
        for (let right = left + 1; right < points.length; right++) pairs.push([points[left], points[right]]);
      }
      shufflePoints(pairs, random);
      for (const pair of pairs.slice(0, 48)) {
        if (tryToggle(pair)) { improved = true; break; }
      }
    }
    if (!improved) break;
  }

  return {
    candidate,
    accepted,
    tried,
    complete: candidate.metrics.centerActionableClueCells >= 5
  };
}

/**
 * Apply bounded seeded mutations only to internal cells. A mutation is kept
 * only when the independent geometry validator still proves complete letter
 * coverage, connected clue structure, valid answer lengths and active clues.
 */
function mutateValidatedScaffold(baseRows, includeSpecialEleven, random, budget = 96, maxTwoLetterSlots = 8) {
  const matrix = cloneRows(baseRows);

  // (0,4) already owns the top-row RIGHT answer. A question below it in
  // column 4 would create a second DOWN answer from the same clue cell.
  // Relocate that row's terminal marker to the next available cell so the
  // horizontal answer remains present without reusing the top clue.
  if (!includeSpecialEleven) {
    for (let row = 1; row < CONFIG.HEIGHT; row++) {
      if (matrix[row][4] !== '#') continue;
      matrix[row][4] = '.';
      if (matrix[row][5] === '.') matrix[row][5] = '#';
      else if (matrix[row][6] === '.') matrix[row][6] = '#';
    }
  }

  let candidate = inspectCandidate(matrix, includeSpecialEleven, maxTwoLetterSlots, 6, includeSpecialEleven ? 4 : 5, 0);
  if (!candidate) return { candidate: null, accepted: 0, tried: 0 };

  // The special 11-letter layout keeps its crossing rows intact. Ordinary
  // layouts receive a bounded number of seeded mutations.
  const targetMutations = includeSpecialEleven ? 1 : 5 + Math.floor(random() * 5);
  const touched = new Set();
  let accepted = 0;
  let tried = 0;

  const centerRepair = repairCenterActionableClues(
    matrix, candidate, includeSpecialEleven, random, maxTwoLetterSlots
  );
  candidate = centerRepair.candidate;
  accepted += centerRepair.accepted;
  tried += centerRepair.tried;
  if (!centerRepair.complete) {
    return {
      candidate: null, accepted, tried,
      reason: 'INSUFFICIENT_ACTIONABLE_CENTER_CLUES'
    };
  }
  if (includeSpecialEleven) return { candidate, accepted, tried };

  for (let attempt = 0; attempt < budget && accepted < targetMutations; attempt++) {
    const row = 1 + Math.floor(random() * (CONFIG.HEIGHT - 1));
    // The uninterrupted column-1 chain is required only by the optional 11-letter answer.
    // Ordinary boards may use columns 1 and 2 for additional clue topology.
    const minMutationColumn = includeSpecialEleven ? 4 : 1;
    const mutationColumnCount = CONFIG.WIDTH - 1 - minMutationColumn;
    const col = minMutationColumn + Math.floor(random() * mutationColumnCount);
    const key = row + ',' + col;
    if (touched.has(key)) continue;
    tried++;

    const previous = matrix[row][col];
    matrix[row][col] = previous === '#' ? '.' : '#';
    const next = inspectCandidate(matrix, includeSpecialEleven, maxTwoLetterSlots, 6, 5);

    if (next) {
      candidate = next;
      touched.add(key);
      accepted++;
    } else {
      matrix[row][col] = previous;
    }
  }

  // Batch swaps are validated atomically. Requiring every intermediate
  // one-swap state to be valid can trap the search in a tiny topology family:
  // two coordinated swaps may restore connectivity and slot coverage together.
  const targetSwaps = 2 + Math.floor(random() * 4);
  let acceptedSwaps = 0;
  for (let attempt = 0; attempt < budget && acceptedSwaps < targetSwaps; attempt++) {
    const questions = [];
    const letters = [];
    for (let row = 1; row < CONFIG.HEIGHT; row++) {
      for (let col = 1; col < CONFIG.WIDTH - 1; col++) {
        if (touched.has(row + ',' + col)) continue;
        if (matrix[row][col] === '#') questions.push({ row, col });
        else letters.push({ row, col });
      }
    }
    const pairCount = Math.min(2 + Math.floor(random() * 2), targetSwaps - acceptedSwaps);
    if (questions.length < pairCount || letters.length < pairCount) break;

    // Sample unique question and letter cells without replacement.
    const chosenQuestions = [];
    const chosenLetters = [];
    while (chosenQuestions.length < pairCount) {
      const point = questions[Math.floor(random() * questions.length)];
      if (!chosenQuestions.some(item => item.row === point.row && item.col === point.col)) chosenQuestions.push(point);
    }
    while (chosenLetters.length < pairCount) {
      const point = letters[Math.floor(random() * letters.length)];
      if (!chosenLetters.some(item => item.row === point.row && item.col === point.col)) chosenLetters.push(point);
    }

    tried += pairCount;
    for (let index = 0; index < pairCount; index++) {
      const question = chosenQuestions[index];
      const letter = chosenLetters[index];
      matrix[question.row][question.col] = '.';
      matrix[letter.row][letter.col] = '#';
    }

    const next = inspectCandidate(matrix, false, maxTwoLetterSlots, 6, 5);
    if (next) {
      candidate = next;
      for (const point of chosenQuestions) touched.add(point.row + ',' + point.col);
      for (const point of chosenLetters) touched.add(point.row + ',' + point.col);
      acceptedSwaps += pairCount;
      accepted += pairCount;
    } else {
      for (let index = 0; index < pairCount; index++) {
        const question = chosenQuestions[index];
        const letter = chosenLetters[index];
        matrix[question.row][question.col] = '#';
        matrix[letter.row][letter.col] = '.';
      }
    }
  }

  // Row-segment permutations explore a different topology neighborhood
  // while preserving the mandatory left border, the top anchors, and the
  // lower-right terminal. Each permutation is accepted only after a full
  // independent geometry/slot validation.
  const targetRowSwaps = 1 + Math.floor(random() * 3);
  const triedRowPairs = new Set();
  let acceptedRowSwaps = 0;
  for (let attempt = 0; attempt < budget && acceptedRowSwaps < targetRowSwaps; attempt++) {
    const firstRow = 1 + Math.floor(random() * (CONFIG.HEIGHT - 1));
    let secondRow = 1 + Math.floor(random() * (CONFIG.HEIGHT - 1));
    if (secondRow === firstRow) continue;
    const pairKey = Math.min(firstRow, secondRow) + ':' + Math.max(firstRow, secondRow);
    if (triedRowPairs.has(pairKey)) continue;
    triedRowPairs.add(pairKey);
    const first = matrix[firstRow].slice(1, CONFIG.WIDTH - 1);
    const second = matrix[secondRow].slice(1, CONFIG.WIDTH - 1);
    matrix[firstRow].splice(1, CONFIG.WIDTH - 2, ...second);
    matrix[secondRow].splice(1, CONFIG.WIDTH - 2, ...first);
    tried++;
    const next = inspectCandidate(matrix, false, maxTwoLetterSlots, 6, 5);
    if (next) {
      candidate = next;
      acceptedRowSwaps++;
      accepted++;
    } else {
      matrix[firstRow].splice(1, CONFIG.WIDTH - 2, ...first);
      matrix[secondRow].splice(1, CONFIG.WIDTH - 2, ...second);
    }
  }

  // Multi-cell toggles permit valid topologies whose intermediate
  // one-cell states are disconnected or contain temporary orphan clues.
  const targetBatches = 1 + Math.floor(random() * 3);
  let acceptedBatches = 0;
  for (let attempt = 0; attempt < budget && acceptedBatches < targetBatches; attempt++) {
    const available = [];
    for (let row = 1; row < CONFIG.HEIGHT; row++) {
      for (let col = 1; col < CONFIG.WIDTH - 1; col++) {
        const key = row + ',' + col;
        if (!touched.has(key)) available.push({ row, col, key, previous: matrix[row][col] });
      }
    }
    const batchSize = 2 + Math.floor(random() * 3);
    if (available.length < batchSize) break;
    const chosen = [];
    while (chosen.length < batchSize) {
      const point = available[Math.floor(random() * available.length)];
      if (!chosen.some(item => item.key === point.key)) chosen.push(point);
    }
    for (const point of chosen) matrix[point.row][point.col] = point.previous === '#' ? '.' : '#';
    tried += batchSize;
    const next = inspectCandidate(matrix, false, maxTwoLetterSlots, 6, 5);
    if (next) {
      candidate = next;
      for (const point of chosen) touched.add(point.key);
      acceptedBatches++;
      accepted += batchSize;
    } else {
      for (const point of chosen) matrix[point.row][point.col] = point.previous;
    }
  }

  const requiredInterior = 6;
  if ((candidate?.metrics.interiorQuestionCells ?? 0) < requiredInterior
    || (candidate?.metrics.centerQuestionCells ?? 0) < 5) {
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
  const maxTwoLetterSlots = Math.max(2, Math.min(8, options.maxTwoLetterSlots ?? 8));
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
      : requestedScaffoldIndex ?? ((Math.abs(Number(seed) || 0) + attempt - 1) % SCAFFOLD_VARIANTS.length);
    const scaffold = includeSpecialEleven
      ? (Array.isArray(options.specialPattern) ? options.specialPattern : LOW_SHORT_SCAFFOLD)
      : SCAFFOLDS[scaffoldIndex];
    const mutated = mutateValidatedScaffold(
      scaffold,
      includeSpecialEleven,
      random,
      mutationBudget,
      maxTwoLetterSlots
    );
    if (!mutated.candidate) {
      const rejectionCodes = diagnoseRejectedScaffold(scaffold, includeSpecialEleven);
      history.push('TOPOLOGY_REJECTED:' + scaffoldIndex + ':' + (rejectionCodes.join(',') || mutated.reason || 'UNCLASSIFIED'));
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
    message: 'Не удалось построить геометрически корректную топологию 8×12.'
  };
}

export function getTopologyScaffolds() {
  return [...SCAFFOLD_VARIANTS.slice(0, 3), LOW_SHORT_SCAFFOLD].map(rows => [...rows]);
}

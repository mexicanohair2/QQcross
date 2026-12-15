import { CONFIG } from './config.js';
import { createEmptyGrid } from './grid.js';
import { createRng } from './rng.js';
import { deriveWordSlots, validateTopology } from './topology.js';

const pointKey = point => point.row + ',' + point.col;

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
  '#...###.',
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

// Additional independently validated seed masks harvested from deterministic
// topology probes. They retain the same 8×12 border contract while widening
// the starting geometry pool so mutation search is not trapped in six masks.
const UNIQUE_OUTGOING_STANDARD_SCAFFOLD = Object.freeze([
  '.#....##',
  '#...#...',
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

const ADDITIONAL_SCAFFOLD_VARIANTS = Object.freeze([
  [
    '.#..#..#', '#.....#.', '#.....#.', '#....##.',
    '#...#...', '#...#...', '#....#..', '#....#..',
    '#.....#.', '#...#...', '#....#..', '#.....##'
  ],
  [
    '.#..#..#', '#.....#.', '#.....#.', '#....#..',
    '#...#...', '#...#...', '#....#..', '#....##.',
    '#.....#.', '#...#...', '#....#..', '#.....##'
  ],
  [
    '.#..#..#', '#.....#.', '#....#..', '#....#..',
    '#...#...', '#...#...', '#....#..', '#....##.',
    '#.....#.', '#...#...', '#....#..', '#.....##'
  ],
  [
    '.#..#..#', '#.....#.', '#....##.', '#....#..',
    '#...#...', '#...#...', '#....#..', '#....#..',
    '#.....#.', '#...#...', '#....#..', '#.....##'
  ],
  [
    '.#..#..#', '#....##.', '#....#..', '#....#..',
    '#...#...', '#...#...', '#....#..', '#....#..',
    '#.....#.', '#...#...', '#....#..', '#.....##'
  ],
  [
    '.#..#..#', '#.....#.', '#....#..', '#....#..',
    '#...#...', '#...#...', '#....#..', '#....#..',
    '#.....#.', '#...#...', '#....#..', '#.....##'
  ]
]);

const STANDARD_FROM_LOW_SHORT_SCAFFOLD = Object.freeze([
  '.#....##',
  '#....#..',
  '#...#...',
  '#...#...',
  '#....##.',
  '#....##.',
  '#...#...',
  '#...#...',
  '#.....#.',
  '#....##.',
  '#.....#.',
  '#......#'
]);

// This seed uses the two explicit left-border right-boundary answers on
// rows 1 and 2. They connect the upper-right vertical spine to the main
// horizontal network without adding clue cells to the rightmost column.
const BORDER_BOUNDARY_STANDARD_SCAFFOLD = Object.freeze([
  '.#..####',
  '#.......',
  '#.......',
  '#....#..',
  '#....#..',
  '#....#..',
  '#..#..#.',
  '#...#...',
  '#.....#.',
  '#.....#.',
  '#....#..',
  '#......#'
]);

const ALL_STANDARD_SCAFFOLD_VARIANTS = Object.freeze([
  ...SCAFFOLD_VARIANTS,
  ...ADDITIONAL_SCAFFOLD_VARIANTS,
  UNIQUE_OUTGOING_STANDARD_SCAFFOLD,
  STANDARD_FROM_LOW_SHORT_SCAFFOLD,
  BORDER_BOUNDARY_STANDARD_SCAFFOLD
]);

/*
 * Retained as a validated special-case seed for the optional eleven-letter
 * answer. It uses only a small number of right-edge clue cells, never a full
 * question column.
 */
const LOW_SHORT_SCAFFOLD = Object.freeze([
  '.##...##',
  '#....#..',
  '#...#...',
  '#...#...',
  '#...#...',
  '#.....#.',
  '#....#..',
  '#...#...',
  '#...#...',
  '#.....#.',
  '#....#..',
  '#......#'
]);

function createScaffold(extraRows) {
  // Start special boards from the dedicated low-short mask. Ordinary
  // scaffolds are not interchangeable here: their upper rows can leave
  // uncovered letters or disconnected clue components once the eleven-cell
  // boundary answer is enabled.
  const matrix = cloneRows(LOW_SHORT_SCAFFOLD);
  return matrix.map(row => row.join(''));
}

const SCAFFOLDS = Object.freeze([
  ...SCAFFOLD_VARIANTS,
  LOW_SHORT_SCAFFOLD,
  ...ADDITIONAL_SCAFFOLD_VARIANTS,
  UNIQUE_OUTGOING_STANDARD_SCAFFOLD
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

function inspectCandidate(matrix, includeSpecialEleven, maxTwoLetterSlots = 5, minimumInteriorQuestionCells = 6, minimumCenterQuestionCells = 3, requireUniqueOutgoing = true) {
  if (matrix.length !== CONFIG.HEIGHT || matrix.some(row => row.length !== CONFIG.WIDTH)) return null;
  if (matrix[0][0] !== '.' || matrix[0][1] !== '#' || matrix[0][CONFIG.WIDTH - 1] !== '#') return null;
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
    allowSpecialElevenBoundary: includeSpecialEleven,
    // The first two left-border clues may own rightward answers ending at
    // the board edge when no interior terminal exists. These are explicit
    // RIGHT answers; the rightmost column remains letter-only.
    allowLeftBorderRightBoundary: !includeSpecialEleven,
    allowRightEdgeBoundary: true
  };
  const validation = validateTopology(grid, topologyOptions);
  if (!validation.valid || validation.metrics.totalCells !== CONFIG.TOTAL_CELLS) return null;
  if (validation.metrics.questionCells < 20 || validation.metrics.letterCells < 30) return null;

  const derived = deriveWordSlots(grid, topologyOptions);
  const minimumSlots = 18 + (includeSpecialEleven ? 2 : 0);
  const twoLetterSlots = derived.slots.filter(slot => slot.length === 2).length;
  const longSlots = derived.slots.filter(slot => slot.length >= 3).length;
  if (derived.errors.length || derived.slots.length < minimumSlots) return null;
  if (requireUniqueOutgoing && !hasDistinctOutgoingClueMatching(derived.slots)) return null;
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
      uniqueClueStartMatching: true,
      twoLetterSlots,
      letterCells: validation.metrics.letterCells,
      slotCount: derived.slots.length,
      horizontalSlots: validation.metrics.horizontalSlots,
      verticalSlots: validation.metrics.verticalSlots,
      crossingsPotential: validation.metrics.coveredLetters
    }
  };
}

let strictStandardScaffoldCache = null;

function getStrictStandardScaffolds() {
  if (strictStandardScaffoldCache) return strictStandardScaffoldCache;

  const unique = new Set();
  const valid = [];
  const addIfValid = matrix => {
    const candidate = inspectCandidate(matrix, false, 5, 6, 5);
    if (!candidate) return;
    const key = candidate.pattern.join('/');
    if (unique.has(key)) return;
    unique.add(key);
    valid.push(candidate.pattern);
  };

  // Keep only masks that already satisfy the five-center production contract.
  // Then enumerate single-cell role changes and retain only independently
  // validated variants. This produces a deterministic, bounded seed pool.
  const sourceScaffolds = [...ALL_STANDARD_SCAFFOLD_VARIANTS];
  for (const scaffold of sourceScaffolds) {
    const matrix = cloneRows(scaffold);
    addIfValid(matrix);
    for (let row = 0; row < CONFIG.HEIGHT; row++) {
      const firstMutableColumn = row === 0 ? 2 : 3;
      for (let col = firstMutableColumn; col < CONFIG.WIDTH - 1; col++) {
        matrix[row][col] = matrix[row][col] === '#' ? '.' : '#';
        addIfValid(matrix);
        matrix[row][col] = matrix[row][col] === '#' ? '.' : '#';
      }
    }
  }

  // Expand the strict pool with a deterministic, validator-gated breadth-first
  // search over density-preserving role swaps. Random mutation walks can revisit
  // the same small neighborhood; this enumerates distinct two-cell exchanges
  // from every accepted mask and then explores up to three mutation layers.
  const queue = [];
  const explored = new Set();
  const collisionCount = slots => {
    const counts = new Map();
    for (const slot of slots) {
      for (const option of slot.directionOptions) {
        if (option.direction !== 'right' && option.direction !== 'down') continue;
        const key = pointKey(option.clueCell);
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    let collisions = 0;
    for (const count of counts.values()) collisions += Math.max(0, count - 1);
    return collisions;
  };
  const mutableCells = [];
  for (let row = 0; row < CONFIG.HEIGHT; row++) {
    const firstColumn = row === 0 ? 2 : 3;
    for (let col = firstColumn; col < CONFIG.WIDTH - 1; col++) {
      mutableCells.push({ row, col });
    }
  }

  // Existing production masks can be geometrically valid yet fail only the
  // single-outgoing-clue rule. Keep those as search origins instead of
  // discarding the entire neighborhood before it can be repaired.
  const enqueueExploration = (matrix, depth = 0) => {
    const candidate = inspectCandidate(matrix, false, 5, 6, 3, false);
    if (!candidate) return;
    const key = candidate.pattern.join('/');
    if (explored.has(key)) return;
    explored.add(key);
    queue.push({
      pattern: candidate.pattern,
      depth,
      score: collisionCount(candidate.slots) * 100
        + Math.max(0, 5 - candidate.metrics.centerQuestionCells) * 10
    });
    if (hasDistinctOutgoingClueMatching(candidate.slots)
      && candidate.metrics.centerQuestionCells >= 5
      && !unique.has(key)) {
      unique.add(key);
      valid.push(candidate.pattern);
    }
  };

  for (const scaffold of sourceScaffolds) {
    const matrix = cloneRows(scaffold);
    enqueueExploration(matrix);
    for (const cell of mutableCells) {
      const previous = matrix[cell.row][cell.col];
      matrix[cell.row][cell.col] = previous === '#' ? '.' : '#';
      enqueueExploration(matrix);
      matrix[cell.row][cell.col] = previous;
    }
  }

  // Search the closest-to-strict masks first. The earlier FIFO walk spent
  // most of its budget exploring geometrically valid but heavily colliding
  // masks before reaching candidates that needed only one ownership repair.
  queue.sort((left, right) => left.score - right.score
    || right.depth - left.depth
    || left.pattern.join('/').localeCompare(right.pattern.join('/')));

  let queueIndex = 0;
  let probes = 0;
  const maxProbes = 180000;
  const maxDepth = 5;
  while (queueIndex < queue.length && valid.length < 24 && probes < maxProbes) {
    const current = queue[queueIndex++];
    if (current.depth >= maxDepth) continue;
    const matrix = cloneRows(current.pattern);
    const questionCells = [];
    const letterCells = [];
    for (const cell of mutableCells) {
      if (matrix[cell.row][cell.col] === '#') questionCells.push(cell);
      else letterCells.push(cell);
    }

    for (const question of questionCells) {
      for (const letter of letterCells) {
        if (probes++ >= maxProbes || valid.length >= 24) break;
        matrix[question.row][question.col] = '.';
        matrix[letter.row][letter.col] = '#';
        const candidate = inspectCandidate(matrix, false, 5, 6, 3, false);
        matrix[question.row][question.col] = '#';
        matrix[letter.row][letter.col] = '.';
        if (!candidate) continue;

        const key = candidate.pattern.join('/');
        if (explored.has(key)) continue;
        explored.add(key);
        queue.push({
          pattern: candidate.pattern,
          depth: current.depth + 1,
          score: collisionCount(candidate.slots) * 100
            + Math.max(0, 5 - candidate.metrics.centerQuestionCells) * 10
        });

        if (candidate.metrics.centerQuestionCells >= 5
          && hasDistinctOutgoingClueMatching(candidate.slots)
          && !unique.has(key)) {
          unique.add(key);
          valid.push(candidate.pattern);
        }
      }
      if (valid.length >= 24 || probes >= maxProbes) break;
    }
  }

  strictStandardScaffoldCache = valid;
  return strictStandardScaffoldCache;
}

export function getStandardTopologyScaffolds() {
  return getStrictStandardScaffolds().map(rows => [...rows]);
}

function hasDistinctOutgoingClueMatching(slots) {
  const candidates = slots.map(slot => ({
    clueKeys: [...new Set(slot.directionOptions.filter(option => option.direction === 'right' || option.direction === 'down').map(option => pointKey(option.clueCell)))]
  })).sort((left, right) => left.clueKeys.length - right.clueKeys.length);
  const matchedByClue = new Map();

  function augment(candidate, visited) {
    for (const clueKey of candidate.clueKeys) {
      if (visited.has(clueKey)) continue;
      visited.add(clueKey);
      const previous = matchedByClue.get(clueKey);
      if (!previous || augment(previous, visited)) {
        matchedByClue.set(clueKey, candidate);
        return true;
      }
    }
    return false;
  }

  return candidates.every(candidate => candidate.clueKeys.length > 0 && augment(candidate, new Set()));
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
 * Replace one non-center question with one center question when a direct
 * center addition cannot preserve the topology. Both changes are accepted
 * only after the full geometry validator succeeds.
 */
function tryPairedMutation(matrix, includeSpecialEleven, random, maxTwoLetterSlots, minimumCenterQuestionCells, touched, requireCenterGain = false) {
  const currentCenter = countCenterQuestions(matrix);
  const minimumColumn = includeSpecialEleven ? 4 : 3;
  const centerLetters = [];
  const nonCenterQuestions = [];

  for (let row = 1; row < CONFIG.HEIGHT; row++) {
    for (let col = minimumColumn; col < CONFIG.WIDTH - 1; col++) {
      const key = row + ',' + col;
      if (touched.has(key)) continue;
      const isCenter = row >= 3 && row <= 8 && col >= 3 && col <= 5;
      if (isCenter && matrix[row][col] === '.') centerLetters.push({ row, col, key });
      else if (!isCenter && matrix[row][col] === '#') nonCenterQuestions.push({ row, col, key });
    }
  }

  for (let index = centerLetters.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [centerLetters[index], centerLetters[other]] = [centerLetters[other], centerLetters[index]];
  }
  for (let index = nonCenterQuestions.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [nonCenterQuestions[index], nonCenterQuestions[other]] = [nonCenterQuestions[other], nonCenterQuestions[index]];
  }

  let attempts = 0;
  for (const center of centerLetters) {
    for (const outside of nonCenterQuestions) {
      if (attempts++ >= 96) return null;
      matrix[center.row][center.col] = '#';
      matrix[outside.row][outside.col] = '.';
      const next = inspectCandidate(
        matrix, includeSpecialEleven, maxTwoLetterSlots, 6, minimumCenterQuestionCells
      );
      matrix[center.row][center.col] = '.';
      matrix[outside.row][outside.col] = '#';

      if (!next || next.metrics.twoLetterSlots > maxTwoLetterSlots) continue;
      if (requireCenterGain && next.metrics.centerQuestionCells <= currentCenter) continue;

      matrix[center.row][center.col] = '#';
      matrix[outside.row][outside.col] = '.';
      touched.add(center.key);
      touched.add(outside.key);
      return next;
    }
  }
  return null;
}

/**
 * Apply bounded seeded mutations only to internal cells. A mutation is kept
 * only when the independent geometry validator still proves complete letter
 * coverage, connected clue structure, valid answer lengths and active clues.
 */
function mutateValidatedScaffold(baseRows, includeSpecialEleven, random, budget = 96, maxTwoLetterSlots = 8) {
  const matrix = cloneRows(baseRows);
  let candidate = inspectCandidate(matrix, includeSpecialEleven, maxTwoLetterSlots, 6, 3);
  if (!candidate) return { candidate: null, accepted: 0, tried: 0 };

  // The special 11-letter layout keeps its crossing rows intact. Ordinary
  // layouts receive a bounded number of seeded mutations.
  const centerMutationsRequired = Math.max(0, 5 - candidate.metrics.centerQuestionCells);
  const targetMutations = includeSpecialEleven
    ? centerMutationsRequired + Math.floor(random() * 2)
    : 5 + Math.floor(random() * 5);
  const touched = new Set();
  let accepted = 0;
  let tried = 0;

  for (let attempt = 0; attempt < budget && accepted < targetMutations; attempt++) {
    let row;
    let col;
    // Reach the five-cell center minimum before allowing mutations that could
    // remove a central clue. Special-eleven boards keep column 3 letter-only.
    if ((candidate?.metrics.centerQuestionCells ?? 0) < 5) {
      const minCenterColumn = includeSpecialEleven ? 4 : 3;
      const centerCandidates = [];
      const centerCandidatesPreservingShortSlots = [];
      for (let candidateRow = 3; candidateRow <= 8; candidateRow++) {
        for (let candidateCol = minCenterColumn; candidateCol <= 5; candidateCol++) {
          const candidateKey = candidateRow + ',' + candidateCol;
          if (matrix[candidateRow][candidateCol] !== '.' || touched.has(candidateKey)) continue;

          // Preview the center clue before committing it. Prefer cells that
          // reach the center minimum without increasing the number of short
          // answer slots, especially on the dedicated low-short special mask.
          matrix[candidateRow][candidateCol] = '#';
          const preview = inspectCandidate(matrix, includeSpecialEleven, maxTwoLetterSlots, 6, 3);
          matrix[candidateRow][candidateCol] = '.';
          if (!preview) continue;

          const option = { row: candidateRow, col: candidateCol };
          centerCandidates.push(option);
          if (preview.metrics.twoLetterSlots === candidate.metrics.twoLetterSlots) {
            centerCandidatesPreservingShortSlots.push(option);
          }
        }
      }
      const preferredCenterCandidates = centerCandidatesPreservingShortSlots.length
        ? centerCandidatesPreservingShortSlots
        : centerCandidates;
      if (!preferredCenterCandidates.length) {
        // The dedicated eleven-letter scaffold is deliberately low-short.
        // Never trade its two validated short slots for a different geometry:
        // if no center addition preserves that slot count, keep the seed intact.
        if (includeSpecialEleven) break;

        // A center clue may be impossible to add alone because it would create
        // a short slot or disconnect the role mask. Swap one non-center clue
        // with one center letter instead: question density stays constant,
        // while the center count increases by exactly one.
        const paired = tryPairedMutation(
          matrix,
          includeSpecialEleven,
          random,
          maxTwoLetterSlots,
          5,
          touched,
          true
        );
        if (!paired) break;
        candidate = paired;
        accepted++;
        tried++;
        continue;
      }
      const selected = preferredCenterCandidates[Math.floor(random() * preferredCenterCandidates.length)];
      row = selected.row;
      col = selected.col;
    } else {
      row = 1 + Math.floor(random() * (CONFIG.HEIGHT - 1));
      // Columns 1 and 2 stay letters. Special boards also keep column 3 clear.
      const minMutationColumn = includeSpecialEleven ? 4 : 3;
      const mutationColumnCount = CONFIG.WIDTH - 1 - minMutationColumn;
      col = minMutationColumn + Math.floor(random() * mutationColumnCount);
    }
    const key = row + ',' + col;
    if (touched.has(key)) continue;
    touched.add(key);
    tried++;

    const previous = matrix[row][col];
    matrix[row][col] = previous === '#' ? '.' : '#';
    // Before five center clues exist, allow a candidate to grow from the
    // validated scaffold baseline. Once the minimum is reached, preserve it:
    // subsequent mutations may add clues but may not remove one of the five.
    const minimumCenterForNext = candidate.metrics.centerQuestionCells >= 5 ? 5 : 3;
    const next = inspectCandidate(matrix, includeSpecialEleven, maxTwoLetterSlots, 6, minimumCenterForNext);

    if (next) {
      candidate = next;
      accepted++;
    } else {
      matrix[row][col] = previous;
    }
  }

  const requiredInterior = 6;
  const requiredCenter = 5;
  if ((candidate?.metrics.interiorQuestionCells ?? 0) < requiredInterior
    || (candidate?.metrics.centerQuestionCells ?? 0) < requiredCenter) {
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
  const standardScaffolds = getStrictStandardScaffolds();
  if (!includeSpecialEleven && standardScaffolds.length === 0) {
    return {
      ok: false,
      reason: 'NO_VALID_STANDARD_SCAFFOLDS',
      seed,
      attempts: 0,
      rejectedAttempts: 0,
      diagnostics: ['NO_VALID_STANDARD_SCAFFOLDS'],
      message: 'Не найдено ни одной топологии с пятью центральными клетками и уникальными стартами ответов.'
    };
  }
  const requestedScaffoldIndex = Number.isInteger(options.scaffoldIndex)
    && options.scaffoldIndex >= 0
    && options.scaffoldIndex < standardScaffolds.length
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
      : requestedScaffoldIndex ?? Math.floor(random() * standardScaffolds.length);
    const scaffold = includeSpecialEleven
      ? (Array.isArray(options.specialPattern) ? options.specialPattern : createScaffold(specialRows))
      : standardScaffolds[scaffoldIndex];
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
  return SCAFFOLDS.map(rows => [...rows]);
}

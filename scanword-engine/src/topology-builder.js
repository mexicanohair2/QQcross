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

const SCAFFOLD_VARIANTS = Object.freeze([
  STANDARD_SCAFFOLD,
  STANDARD_SCAFFOLD_VARIANT_2,
  STANDARD_SCAFFOLD_VARIANT_3
]);

// Additional independently validated seed masks harvested from deterministic
// topology probes. They retain the same 8×12 border contract while widening
// the starting geometry pool so mutation search is not trapped in six masks.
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

const ALL_STANDARD_SCAFFOLD_VARIANTS = Object.freeze([
  ...SCAFFOLD_VARIANTS,
  ...ADDITIONAL_SCAFFOLD_VARIANTS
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

const SPECIAL_ELEVEN_SCAFFOLD = Object.freeze([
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
  // The split rows remain part of the seeded mutation input, but the
  // mandatory eleven-letter column needs its own proven crossing scaffold.
  // Never reuse an ordinary top-anchor mask for this special layout.
  return SPECIAL_ELEVEN_SCAFFOLD.map(row => row);
}

const SCAFFOLDS = Object.freeze([
  ...SCAFFOLD_VARIANTS,
  SPECIAL_ELEVEN_SCAFFOLD,
  ...ADDITIONAL_SCAFFOLD_VARIANTS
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

function inspectCandidate(matrix, includeSpecialEleven, maxTwoLetterSlots = 5, minimumInteriorQuestionCells = 6, minimumCenterQuestionCells = 3, minimumCenterActionableClueCells = 0, diagnostics = null) {
  const reject = reason => {
    if (diagnostics) diagnostics[reason] = (diagnostics[reason] ?? 0) + 1;
    return null;
  };
  if (matrix.length !== CONFIG.HEIGHT || matrix.some(row => row.length !== CONFIG.WIDTH)) return reject('INVALID_SHAPE');
  if (matrix[0][0] !== '.' || matrix[0][1] !== '#' || matrix[0][CONFIG.WIDTH - 1] !== '#') return reject('ANCHOR_CONTRACT');
  const topQuestionCount = countTopQuestions(matrix);
  if (includeSpecialEleven) {
    if (matrix[0][2] !== '#' || topQuestionCount < 4) return reject('TOP_QUESTION_COUNT');
  } else if (matrix[0][6] !== '#' || topQuestionCount !== 3 || matrix[0][4] === '#') {
    return reject('TOP_QUESTION_COUNT');
  }
  const interiorQuestionCells = countInteriorQuestions(matrix);
  const centerQuestionCells = countCenterQuestions(matrix);
  if (interiorQuestionCells < minimumInteriorQuestionCells || centerQuestionCells < minimumCenterQuestionCells) return reject('INTERIOR_OR_CENTER_COUNT');
  // Keep column 3 letter-only for special puzzles: otherwise a left-border
  // crossing can become a short slot dictated by the eleven-letter answer.
  if (includeSpecialEleven && matrix.some(row => row[3] === '#')) return reject('SPECIAL_COLUMN_CONFLICT');

  for (let row = 1; row < CONFIG.HEIGHT; row++) {
    if (matrix[row][0] !== '#') return reject('LEFT_BORDER_MISSING');
    if (matrix[row][1] !== '.' || matrix[row][2] !== '.') return reject('LEFT_BORDER_LETTER_CONFLICT');
  }

  const grid = toRoleGrid(matrix);
  const topologyOptions = {
    requireConnected: true,
    allowSpecialElevenBoundary: includeSpecialEleven
  };
  const validation = validateTopology(grid, topologyOptions);
  if (!validation.valid || validation.metrics.totalCells !== CONFIG.TOTAL_CELLS) {
    if (diagnostics) for (const error of validation.errors) {
      const key = 'TOPOLOGY_ERROR:' + error.type;
      diagnostics[key] = (diagnostics[key] ?? 0) + 1;
      if (Number.isInteger(error.row) && Number.isInteger(error.col)) {
        const coordinateKey = key + '@' + error.row + ',' + error.col;
        diagnostics[coordinateKey] = (diagnostics[coordinateKey] ?? 0) + 1;
      }
    }
    return reject('VALIDATOR_REJECTED');
  }
  if (validation.metrics.questionCells < 20 || validation.metrics.letterCells < 30) return reject('CELL_DENSITY');

  const derived = deriveWordSlots(grid, { allowSpecialElevenBoundary: includeSpecialEleven });
  const centerActionableClueCells = countCenterActionableClues(derived.slots);
  if (centerActionableClueCells < minimumCenterActionableClueCells) return reject('ACTIONABLE_CENTER_COUNT');
  const minimumSlots = 19 + (includeSpecialEleven ? 1 : 0);
  const twoLetterSlots = derived.slots.filter(slot => slot.length === 2).length;
  const longSlots = derived.slots.filter(slot => slot.length >= 3).length;
  if (derived.errors.length || derived.slots.length < minimumSlots) return reject('SLOT_GEOMETRY');
  // Production uses a cap of four short answers; the low-short scaffold starts
  // at two and allows seeded, validator-approved mutations for variety.
  if (twoLetterSlots < 2 || twoLetterSlots > maxTwoLetterSlots || longSlots < 12) return reject('SLOT_DISTRIBUTION');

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
let strictStandardDiagnostics = null;

function getStrictStandardScaffolds() {
  if (strictStandardScaffoldCache) return strictStandardScaffoldCache;

  const unique = new Set();
  const valid = [];
  const searchSeeds = [];
  const diagnostics = {};
  const addIfValid = matrix => {
    const candidate = inspectCandidate(matrix, false, 8, 6, 3, 0, diagnostics);
    if (!candidate) return null;
    const key = candidate.pattern.join('/');
    if (unique.has(key)) return null;
    unique.add(key);
    valid.push(candidate.pattern);
    return candidate.pattern;
  };

  // Keep only masks that already satisfy the five-center production contract.
  // Then enumerate single-cell role changes and retain only independently
  // validated variants. This produces a deterministic, bounded seed pool.
  const sourceScaffolds = [...SCAFFOLD_VARIANTS, ...ADDITIONAL_SCAFFOLD_VARIANTS];
  for (const scaffold of sourceScaffolds) {
    const matrix = cloneRows(scaffold);
    // Ordinary layouts now use (0,6) as the vertical-column anchor. This
    // leaves columns 3–5 available for connected central vertical clues.
    matrix[0] = '.#....##'.split('');
    searchSeeds.push(matrix.map(row => row.join('')));
    addIfValid(matrix);
    for (let row = 0; row < CONFIG.HEIGHT; row++) {
      const firstMutableColumn = row === 0 ? 2 : 3;
      for (let col = firstMutableColumn; col < CONFIG.WIDTH - 1; col++) {
        // (0,4) owns the top horizontal answer. A question below it would
        // create a second outgoing DOWN answer from the same clue cell.
        if (col === 4) continue;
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
  const queued = new Set();
  for (const pattern of [...valid, ...searchSeeds]) {
    const key = pattern.join('/');
    if (queued.has(key)) continue;
    queued.add(key);
    queue.push({ pattern, depth: 0 });
  }
  const mutableCells = [];
  for (let row = 1; row < CONFIG.HEIGHT; row++) {
    for (let col = 3; col < CONFIG.WIDTH - 1; col++) {
      mutableCells.push({ row, col });
    }
  }

  // Deterministic constrained random seeds supplement the legacy masks.
  // Every row keeps at least one internal terminal; the full independent
  // validator still decides whether crossings, ownership and connectivity work.
  const seedRandom = createRng(0x51A7C0DE);
  const maxRandomSeeds = 40000;
  for (let attempt = 0; attempt < maxRandomSeeds && valid.length < 24; attempt++) {
    const matrix = cloneRows(Array.from({ length: CONFIG.HEIGHT }, (_, row) =>
      row === 0 ? '.#....##' : '#......#'
    ));
    for (let row = 1; row < CONFIG.HEIGHT; row++) {
      let markers = 0;
      for (const col of [3, 4, 5, 6]) {
        if (seedRandom() < 0.24) {
          matrix[row][col] = '#';
          markers++;
        }
      }
      if (markers === 0) {
        const col = [3, 4, 5, 6][Math.floor(seedRandom() * 4)];
        matrix[row][col] = '#';
      }
    }
    const key = matrix.map(row => row.join('')).join('/');
    if (queued.has(key)) continue;
    queued.add(key);
    searchSeeds.push(matrix.map(row => row.join('')));
    const acceptedPattern = addIfValid(matrix);
    if (acceptedPattern) queue.push({ pattern: acceptedPattern, depth: 0 });
  }

  let queueIndex = 0;
  let probes = 0;
  // Search remains deterministic and bounded; invalid intermediate masks
  // may be crossed, but only validator-approved masks enter the strict pool.
  const maxProbes = 60000;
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
        const mutatedPattern = matrix.map(row => row.join(''));
        // Seed scaffolds may begin with three center clues; the production mutation
        // stage is responsible for raising the final board to five actionable clues.
        const candidate = inspectCandidate(matrix, false, 8, 6, 3, 0, diagnostics);
        matrix[question.row][question.col] = '#';
        matrix[letter.row][letter.col] = '.';

        // Invalid intermediate masks are still explored: a second or third
        // density-preserving swap may repair connectivity and clue ownership.
        const key = mutatedPattern.join('/');
        if (queued.has(key)) continue;
        queued.add(key);
        if (candidate && !unique.has(key)) {
          unique.add(key);
          valid.push(candidate.pattern);
        }
        if (current.depth + 1 < maxDepth) {
          queue.push({ pattern: mutatedPattern, depth: current.depth + 1 });
        }
      }
      if (valid.length >= 24 || probes >= maxProbes) break;
    }
  }

  strictStandardScaffoldCache = valid;
  strictStandardDiagnostics = { ...diagnostics, acceptedScaffolds: valid.length, searchSeeds: searchSeeds.length, bfsProbes: probes, queuedPatterns: queued.size };
  return strictStandardScaffoldCache;
}

export function getStandardTopologyDiagnostics() {
  getStrictStandardScaffolds();
  return { ...(strictStandardDiagnostics ?? { acceptedScaffolds: 0 }) };
}

export function getStandardTopologyScaffolds() {
  return getStrictStandardScaffolds().map(rows => [...rows]);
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

function countCenterActionableClues(slots) {
  const keys = new Set();
  for (const slot of slots) {
    const clue = slot.directionOptions?.[0]?.clueCell;
    if (clue && clue.row >= 3 && clue.row <= 8 && clue.col >= 3 && clue.col <= 5) {
      keys.add(clue.row + ',' + clue.col);
    }
  }
  return keys.size;
}

/**
 * Replace one non-center question with one center question when a direct
 * center addition cannot preserve the topology. Both changes are accepted
 * only after the full geometry validator succeeds.
 */
function tryPairedMutation(matrix, includeSpecialEleven, random, maxTwoLetterSlots, minimumCenterQuestionCells, touched, requireCenterGain = false) {
  const baseline = inspectCandidate(matrix, includeSpecialEleven, maxTwoLetterSlots, 6, 3, 0);
  const currentCenter = baseline?.metrics.centerActionableClueCells ?? 0;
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
      if (requireCenterGain && next.metrics.centerActionableClueCells <= currentCenter) continue;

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
  // Start from a geometrically valid scaffold even if it temporarily has
  // up to eight two-letter slots. A targeted repair pass below reduces this
  // to the production cap without weakening the final acceptance rule.
  const seedShortSlotCap = Math.max(maxTwoLetterSlots, 8);
  let candidate = inspectCandidate(matrix, includeSpecialEleven, seedShortSlotCap, 6, 3);
  if (!candidate) return { candidate: null, accepted: 0, tried: 0 };

  // The special 11-letter layout keeps its crossing rows intact. Ordinary
  // layouts receive a bounded number of seeded mutations.
  const centerMutationsRequired = Math.max(0, 5 - candidate.metrics.centerActionableClueCells);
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
    if ((candidate?.metrics.centerActionableClueCells ?? 0) < 5) {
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
          const preview = inspectCandidate(matrix, includeSpecialEleven, seedShortSlotCap, 6, 3, 0);
          matrix[candidateRow][candidateCol] = '.';
          if (!preview || preview.metrics.centerActionableClueCells <= candidate.metrics.centerActionableClueCells) continue;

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
        // A center clue may be impossible to add alone because it would create
        // a short slot or disconnect the role mask. Swap one non-center clue
        // with one center letter instead: question density stays constant,
        // while the center count increases by exactly one.
        const paired = tryPairedMutation(
          matrix,
          includeSpecialEleven,
          random,
          seedShortSlotCap,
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
      const mutationColumns = includeSpecialEleven ? [4, 5, 6] : [3, 4, 5, 6];
      col = mutationColumns[Math.floor(random() * mutationColumns.length)];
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
    const minimumActionableCenterForNext = candidate.metrics.centerActionableClueCells >= 5 ? 5 : 0;
    const next = inspectCandidate(matrix, includeSpecialEleven, seedShortSlotCap, 6, minimumCenterForNext, minimumActionableCenterForNext);

    if (next) {
      candidate = next;
      accepted++;
    } else {
      matrix[row][col] = previous;
    }
  }

  // Reduce excess two-letter answers deliberately rather than relying on
  // random role flips. Every trial still passes the complete independent
  // topology validator and must preserve five actionable center clues.
  while (candidate.metrics.twoLetterSlots > maxTwoLetterSlots) {
    let best = null;
    const firstColumn = includeSpecialEleven ? 4 : 3;
    for (let candidateRow = 1; candidateRow < CONFIG.HEIGHT; candidateRow++) {
      for (let candidateCol = firstColumn; candidateCol < CONFIG.WIDTH - 1; candidateCol++) {
        if (matrix[candidateRow][candidateCol] !== '#') continue;
        matrix[candidateRow][candidateCol] = '.';
        const preview = inspectCandidate(
          matrix, includeSpecialEleven, seedShortSlotCap, 6, 5, 5
        );
        matrix[candidateRow][candidateCol] = '#';
        if (!preview || preview.metrics.twoLetterSlots >= candidate.metrics.twoLetterSlots) continue;
        if (!best || preview.metrics.twoLetterSlots < best.candidate.metrics.twoLetterSlots) {
          best = { row: candidateRow, col: candidateCol, candidate: preview };
        }
      }
    }
    if (!best) return { candidate: null, accepted, tried };
    matrix[best.row][best.col] = '.';
    candidate = best.candidate;
    touched.add(best.row + ',' + best.col);
    accepted++;
    tried++;
  }

  const requiredInterior = 6;
  const requiredCenter = 5;
  if ((candidate?.metrics.interiorQuestionCells ?? 0) < requiredInterior
    || (candidate?.metrics.centerQuestionCells ?? 0) < requiredCenter
    || (candidate?.metrics.centerActionableClueCells ?? 0) < requiredCenter) {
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
      diagnostics: ['STRICT_SCAFFOLD_POOL_EMPTY'],
      message: 'Не найдено ни одной стартовой топологии, прошедшей независимую проверку.'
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

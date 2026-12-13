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

function createScaffold(extraRows) {
  const variantIndex = Array.isArray(extraRows)
    ? extraRows.reduce((sum, row) => sum + Number(row || 0), 0) % SCAFFOLD_VARIANTS.length
    : 0;
  return SCAFFOLD_VARIANTS[variantIndex].map(row => row);
}

const SCAFFOLDS = Object.freeze([
  ...SCAFFOLD_VARIANTS,
  LOW_SHORT_SCAFFOLD,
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
  const sourceScaffolds = [...SCAFFOLD_VARIANTS, ...ADDITIONAL_SCAFFOLD_VARIANTS];
  for (const scaffold of sourceScaffolds) {
    const matrix = cloneRows(scaffold);
    addIfValid(matrix);
    for (let row = 1; row < CONFIG.HEIGHT; row++) {
      for (let col = 3; col < CONFIG.WIDTH - 1; col++) {
        matrix[row][col] = matrix[row][col] === '#' ? '.' : '#';
        addIfValid(matrix);
        matrix[row][col] = matrix[row][col] === '#' ? '.' : '#';
      }
    }
  }

  // Reordering interior rows keeps the mandatory top/left anchors intact
  // while exploring different vertical crossing patterns.
  const rowSwapSources = [...valid];
  for (const scaffold of rowSwapSources) {
    if (valid.length >= 24) break;
    const matrix = cloneRows(scaffold);
    for (let firstRow = 1; firstRow < CONFIG.HEIGHT - 1 && valid.length < 24; firstRow++) {
      for (let secondRow = firstRow + 1; secondRow < CONFIG.HEIGHT - 1 && valid.length < 24; secondRow++) {
        const first = matrix[firstRow];
        matrix[firstRow] = matrix[secondRow];
        matrix[secondRow] = first;
        addIfValid(matrix);
        const restore = matrix[firstRow];
        matrix[firstRow] = matrix[secondRow];
        matrix[secondRow] = restore;
      }
    }
  }

  // Single flips yield only a small number of valid masks. Bounded pair swaps
  // preserve clue density and expose substantially more connected layouts.
  const pairSwapSources = [...valid];
  for (const scaffold of pairSwapSources) {
    if (valid.length >= 24) break;
    const matrix = cloneRows(scaffold);
    const questionCells = [];
    const letterCells = [];
    for (let row = 1; row < CONFIG.HEIGHT; row++) {
      for (let col = 3; col < CONFIG.WIDTH - 1; col++) {
        (matrix[row][col] === '#' ? questionCells : letterCells).push({ row, col });
      }
    }
    for (const source of questionCells) {
      if (valid.length >= 24) break;
      for (const destination of letterCells) {
        matrix[source.row][source.col] = '.';
        matrix[destination.row][destination.col] = '#';
        addIfValid(matrix);
        matrix[source.row][source.col] = '#';
        matrix[destination.row][destination.col] = '.';
        if (valid.length >= 24) break;
      }
    }
  }

  // If one-for-one swaps cannot reach the target pool size, try bounded
  // two-for-two swaps. These preserve clue density while changing a larger
  // local pattern, which is often necessary to retain connectedness.
  if (valid.length < 24) {
    const pairSources = [...valid];
    for (let sourceIndex = 0; sourceIndex < pairSources.length && valid.length < 24; sourceIndex++) {
      const matrix = cloneRows(pairSources[sourceIndex]);
      const questions = [];
      const letters = [];
      for (let row = 1; row < CONFIG.HEIGHT; row++) {
        for (let col = 3; col < CONFIG.WIDTH - 1; col++) {
          (matrix[row][col] === '#' ? questions : letters).push({ row, col });
        }
      }
      const random = createRng(73001 + sourceIndex * 7919);
      for (let attempt = 0; attempt < 512 && valid.length < 24; attempt++) {
        const q1Index = Math.floor(random() * questions.length);
        let q2Index = Math.floor(random() * questions.length);
        if (q1Index === q2Index) continue;
        const l1Index = Math.floor(random() * letters.length);
        let l2Index = Math.floor(random() * letters.length);
        if (l1Index === l2Index) continue;

        const q1 = questions[q1Index];
        const q2 = questions[q2Index];
        const l1 = letters[l1Index];
        const l2 = letters[l2Index];
        matrix[q1.row][q1.col] = '.';
        matrix[q2.row][q2.col] = '.';
        matrix[l1.row][l1.col] = '#';
        matrix[l2.row][l2.col] = '#';
        addIfValid(matrix);
        matrix[q1.row][q1.col] = '#';
        matrix[q2.row][q2.col] = '#';
        matrix[l1.row][l1.col] = '.';
        matrix[l2.row][l2.col] = '.';
      }
    }
  }

  // If one- and two-cell neighborhoods are too constrained by slot
  // geometry, explore short validator-gated mutation walks from every known
  // valid seed. This avoids treating the first seven masks as the entire
  // production topology space. The search is deterministic and bounded.
  const mutationSources = [...valid];
  let probeSeed = 730201;
  for (const scaffold of mutationSources) {
    if (valid.length >= 24) break;
    for (let probe = 0; probe < 48 && valid.length < 24; probe++) {
      const mutated = mutateValidatedScaffold(
        scaffold,
        false,
        createRng(probeSeed++),
        48,
        5
      );
      if (!mutated.candidate || mutated.candidate.metrics.centerQuestionCells < 5) continue;
      const key = mutated.candidate.pattern.join('/');
      if (unique.has(key)) continue;
      unique.add(key);
      valid.push(mutated.candidate.pattern);
    }
  }

  strictStandardScaffoldCache = valid;
  return strictStandardScaffoldCache;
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

function tryPairedMutation(matrix, includeSpecialEleven, random, maxTwoLetterSlots, minimumCenterQuestionCells, touched, requireCenterGain = false) {
  const minimumColumn = includeSpecialEleven ? 4 : 3;
  const questionCells = [];
  const letterCells = [];
  const isCenter = (row, col) => row >= 3 && row <= 8 && col >= 3 && col <= 5;
  for (let row = 1; row < CONFIG.HEIGHT; row++) {
    for (let col = minimumColumn; col < CONFIG.WIDTH - 1; col++) {
      const key = row + ',' + col;
      if (touched.has(key)) continue;
      const point = { row, col, key };
      if (matrix[row][col] === '#') {
        if (!requireCenterGain || !isCenter(row, col)) questionCells.push(point);
      } else if (!requireCenterGain || isCenter(row, col)) {
        letterCells.push(point);
      }
    }
  }
  if (!questionCells.length || !letterCells.length) return null;

  const attempts = Math.min(8, questionCells.length * letterCells.length);
  for (let attempt = 0; attempt < attempts; attempt++) {
    const source = questionCells[Math.floor(random() * questionCells.length)];
    const destination = letterCells[Math.floor(random() * letterCells.length)];
    if (source.key === destination.key) continue;

    matrix[source.row][source.col] = '.';
    matrix[destination.row][destination.col] = '#';
    const candidate = inspectCandidate(
      matrix,
      includeSpecialEleven,
      maxTwoLetterSlots,
      6,
      minimumCenterQuestionCells
    );
    matrix[source.row][source.col] = '#';
    matrix[destination.row][destination.col] = '.';

    if (candidate) {
      touched.add(source.key);
      touched.add(destination.key);
      return candidate;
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
  const targetMutations = includeSpecialEleven ? 1 + Math.floor(random() * 2) : 5 + Math.floor(random() * 5);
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

      // A single-cell flip often breaks a connected topology. If it does,
      // try a bounded question/letter swap: this preserves question density
      // while exploring more valid masks than one-way additions alone.
      if ((candidate?.metrics.centerQuestionCells ?? 0) >= 5 && attempt % 4 === 0) {
        const paired = tryPairedMutation(
          matrix,
          includeSpecialEleven,
          random,
          maxTwoLetterSlots,
          5,
          touched
        );
        if (paired) {
          candidate = paired;
          accepted++;
          tried++;
        }
      }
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

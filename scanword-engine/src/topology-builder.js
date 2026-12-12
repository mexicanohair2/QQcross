import { CONFIG } from './config.js';
import { createEmptyGrid } from './grid.js';
import { createRng } from './rng.js';
import { analyzeRequiredBorderFeasibility, deriveWordSlots, selectDirectedWordSlots, validateTopology } from './topology.js';

/*
 * Production masks keep the full left clue border and a letter-only right
 * column. Every row receives a final 2–5-letter answer to the right boundary.
 * Three standard seed masks and one special low-short mask are varied only by
 * bounded mutations that pass the independent directed-topology validator.
 */
const STANDARD_SCAFFOLD = Object.freeze([
  '.#..##..',
  '#..#....',
  '#..#....',
  '#..##...',
  '#...#...',
  '#...#...',
  '#..##...',
  '#...#...',
  '#...#...',
  '#...#...',
  '#..#....',
  '#..#....'
]);

const STANDARD_SCAFFOLD_VARIANT_2 = Object.freeze([
  '.#..##..',
  '#..#....',
  '#...#...',
  '#..##...',
  '#...#...',
  '#...#...',
  '#..##...',
  '#...#...',
  '#...#...',
  '#...#...',
  '#..#....',
  '#...#...'
]);

const STANDARD_SCAFFOLD_VARIANT_3 = Object.freeze([
  '.#..##..',
  '#..#....',
  '#..#....',
  '#..##...',
  '#...#...',
  '#...#...',
  '#..##...',
  '#...#...',
  '#...#...',
  '#...#...',
  '#..#....',
  '#...#...'
]);

const SCAFFOLD_VARIANTS = Object.freeze([
  STANDARD_SCAFFOLD,
  STANDARD_SCAFFOLD_VARIANT_2,
  STANDARD_SCAFFOLD_VARIANT_3
]);

const LOW_SHORT_SCAFFOLD = Object.freeze([
  '.##..#..',
  '#...#...',
  '#...#...',
  '#..##...',
  '#...#...',
  '#...#...',
  '#..##...',
  '#...#...',
  '#...#...',
  '#...#...',
  '#..#....',
  '#..#....'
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

function normalizeScaffold(rows, includeSpecialEleven) {
  if (!Array.isArray(rows) || rows.length !== CONFIG.HEIGHT) return null;
  const matrix = rows.map(row => [...String(row ?? '')]);
  if (matrix.some(row => row.length !== CONFIG.WIDTH)) return null;

  // Preserve the single special 11-letter clue in (0,1). Ordinary top rows
  // use a simple rightward clue chain and a 3-letter right-edge answer.
  matrix[0] = (includeSpecialEleven ? '.##..#..' : '.#..##..').split('');

  for (let row = 1; row < CONFIG.HEIGHT; row++) {
    matrix[row][0] = '#';
    matrix[row][CONFIG.WIDTH - 1] = '.';

    if (includeSpecialEleven) matrix[row][1] = '.';

    // The final ordinary answer must end at the right boundary and contain
    // 2–5 letters. Move any old column-6/7 clue inward when needed.
    for (let col = CONFIG.WIDTH - 2; col >= 6; col--) matrix[row][col] = '.';
    const hasInteriorAnchor = matrix[row].slice(2, 6).some(value => value === '#');
    if (!hasInteriorAnchor) matrix[row][5] = '#';
  }

  return matrix.map(row => row.join(''));
}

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

export function diagnoseTopologyCandidate(sourceRows, includeSpecialEleven = false, maxTwoLetterSlots = 12) {
  if (!Array.isArray(sourceRows) || sourceRows.length !== CONFIG.HEIGHT) {
    return { valid: false, reason: 'INVALID_ROW_COUNT' };
  }
  const matrix = sourceRows.map(row => [...String(row ?? '')]);
  if (matrix.some(row => row.length !== CONFIG.WIDTH)) {
    return { valid: false, reason: 'INVALID_COLUMN_COUNT' };
  }

  const grid = toRoleGrid(matrix);
  const options = {
    requireConnected: true,
    requireRightEdgeCoverage: true,
    allowSpecialElevenBoundary: includeSpecialEleven,
    minimumLeftBorderQuestionCells: 6
  };
  const derived = deriveWordSlots(grid, options);
  const selection = selectDirectedWordSlots(grid, options);
  const questionCount = grid.flat().filter(cell => cell.type === 'question').length;
  const letterCount = grid.flat().filter(cell => cell.type === 'letter').length;
  const centerRows = new Set();
  const centerColumns = new Set();
  let centerCells = 0;
  for (let row = 2; row <= 9; row++) {
    for (let col = 2; col <= 5; col++) {
      if (grid[row][col]?.type === 'question') {
        centerCells++;
        centerRows.add(row);
        centerColumns.add(col);
      }
    }
  }

  let selectedLengths = {};
  let selectedTwoLetterCount = 0;
  let selectedLongCount = 0;
  let validation = null;
  if (selection.ok) {
    selectedLengths = Object.fromEntries([...new Set(selection.slots.map(slot => slot.length))]
      .sort((a, b) => a - b)
      .map(length => [length, selection.slots.filter(slot => slot.length === length).length]));
    selectedTwoLetterCount = selection.slots.filter(slot => slot.length === 2).length;
    selectedLongCount = selection.slots.filter(slot => slot.length >= 3).length;
    validation = validateTopology(grid, { ...options, selectedSlots: selection.slots });
  }

  return {
    valid: Boolean(selection.ok && validation?.valid),
    special: includeSpecialEleven,
    topRow: matrix[0].join(''),
    questionCount,
    letterCount,
    leftBorderQuestionCells: matrix.slice(1).filter(row => row[0] === '#').length,
    centerQuestionCells: centerCells,
    centerRows: [...centerRows].sort((a, b) => a - b),
    centerColumns: [...centerColumns].sort((a, b) => a - b),
    derivedSlots: derived.slots.length,
    derivedErrors: derived.errors,
    derivedWarnings: derived.warnings.filter(item => item.type !== 'SINGLE_LETTER_GAP').slice(0, 12),
    rightEdgeSlots: derived.slots.filter(slot => slot.special === 'RIGHT_EDGE_STANDARD_BOUNDARY').length,
    selection: selection.ok ? {
      ok: true, nodes: selection.nodes, slotCount: selection.slots.length,
      twoLetterCount: selectedTwoLetterCount, longCount: selectedLongCount,
      lengths: selectedLengths
    } : {
      ok: false,
      reason: selection.reason,
      nodes: selection.nodes,
      missing: selection.missing,
      uncoveredLetters: selection.uncoveredLetters,
      lastLeafDiagnostic: selection.lastLeafDiagnostic,
      candidateSlotCount: selection.candidateSlotCount
    },
    validationErrors: validation?.errors ?? []
  };
}

function inspectCandidate(sourceRows, includeSpecialEleven, maxTwoLetterSlots = 6, minimumInteriorQuestionCells = 6) {
  if (!Array.isArray(sourceRows) || sourceRows.length !== CONFIG.HEIGHT) return null;
  const matrix = sourceRows.map(row => [...String(row ?? '')]);
  if (matrix.some(row => row.length !== CONFIG.WIDTH)) return null;
  if (matrix[0][0] !== '.' || matrix[0][1] !== '#') return null;
  if (matrix[0].join('') !== (includeSpecialEleven ? '.##..#..' : '.#..##..')) return null;
  if (matrix.some(row => row[CONFIG.WIDTH - 1] === '#')) return null;
  if (matrix.slice(1).some(row => row[0] !== '#')) return null;
  if (includeSpecialEleven && matrix.slice(1).some(row => row[1] !== '.')) return null;

  const leftBorderQuestionCells = matrix.slice(1).filter(row => row[0] === '#').length;
  const interiorQuestionCells = countInteriorQuestions(matrix);
  const centerQuestionCells = countCenterQuestions(matrix);
  const centralRows = new Set();
  const centralColumns = new Set();
  for (let row = 2; row <= 9; row++) {
    for (let col = 2; col <= 5; col++) {
      if (matrix[row][col] === '#') {
        centralRows.add(row);
        centralColumns.add(col);
      }
    }
  }

  if (leftBorderQuestionCells < 6 || interiorQuestionCells < minimumInteriorQuestionCells) return null;
  if (centerQuestionCells < 5 || centralRows.size < 3 || centralColumns.size < 2) return null;

  const grid = toRoleGrid(matrix);
  const topologyOptions = {
    requireConnected: true,
    requireRightEdgeCoverage: true,
    allowSpecialElevenBoundary: includeSpecialEleven,
    minimumLeftBorderQuestionCells: 6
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
      centerQuestionCells,
      leftBorderQuestionCells,
      letterCells: validation.metrics.letterCells,
      slotCount: selectedSlots.length,
      horizontalSlots: validation.metrics.horizontalSlots,
      verticalSlots: validation.metrics.verticalSlots,
      rightEdgeSlots: selectedSlots.filter(slot => slot.special === 'RIGHT_EDGE_STANDARD_BOUNDARY').length,
      crossingsPotential: validation.metrics.coveredLetters,
      selectionNodes: selection.nodes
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
  return matrix.slice(2, 10).reduce(
    (total, row) => total + row.slice(2, 6).filter(value => value === '#').length,
    0
  );
}

/**
 * Apply bounded seeded mutations only to internal cells. A mutation is kept
 * only when the independent geometry validator still proves complete letter
 * coverage, connected clue structure, valid answer lengths and active clues.
 */
function mutateValidatedScaffold(baseRows, includeSpecialEleven, random, budget = 96, maxTwoLetterSlots = 6) {
  const matrix = cloneRows(baseRows);
  let candidate = inspectCandidate(matrix, includeSpecialEleven, maxTwoLetterSlots);
  if (!candidate) return { candidate: null, accepted: 0, tried: 0 };

  // Special 11-letter geometry stays stable; ordinary masks may vary only
  // inside the playable field, never changing the right-edge terminal run.
  const targetMutations = includeSpecialEleven ? 0 : 2 + Math.floor(random() * 4);
  const touched = new Set();
  let accepted = 0;
  let tried = 0;

  for (let attempt = 0; attempt < budget && accepted < targetMutations; attempt++) {
    const row = 1 + Math.floor(random() * (CONFIG.HEIGHT - 1));
    // Columns 1 and 2 stay letters. Special boards also keep column 3 clear.
    const minMutationColumn = includeSpecialEleven ? 4 : 3;
    const maxMutationColumn = includeSpecialEleven ? 5 : 5;
    const mutationColumnCount = maxMutationColumn - minMutationColumn + 1;
    const col = minMutationColumn + Math.floor(random() * mutationColumnCount);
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
  const geometryPreflight = analyzeRequiredBorderFeasibility();
  if (geometryPreflight.feasible === false) {
    return {
      ok: false,
      reason: 'CONTRADICTORY_TOPOLOGY_REQUIREMENTS',
      seed: options.seed ?? 1,
      attempts: 0,
      rejectedAttempts: 0,
      geometryPreflight,
      diagnostics: [],
      message: geometryPreflight.message
    };
  }
  const seed = options.seed ?? 1;
  const random = createRng(seed);
  const includeSpecialEleven = options.includeSpecialEleven === true;
  const maxAttempts = Math.max(1, Math.min(512, options.maxAttempts ?? 96));
  const mutationBudget = Math.max(1, Math.min(512, options.mutationBudget ?? 96));
  const maxTwoLetterSlots = Math.max(2, Math.min(12, options.maxTwoLetterSlots ?? 12));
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
    const sourceScaffold = includeSpecialEleven
      ? (Array.isArray(options.specialPattern) ? options.specialPattern : createScaffold(specialRows))
      : SCAFFOLDS[scaffoldIndex];
    const scaffold = normalizeScaffold(sourceScaffold, includeSpecialEleven);
    if (!scaffold) {
      history.push('INVALID_SCAFFOLD_DIMENSIONS');
      continue;
    }
    const mutated = mutateValidatedScaffold(
      scaffold,
      includeSpecialEleven,
      random,
      mutationBudget,
      maxTwoLetterSlots
    );
    if (!mutated.candidate) {
      history.push({
        type: 'TOPOLOGY_REJECTED',
        scaffoldIndex,
        diagnostic: diagnoseTopologyCandidate(scaffold, includeSpecialEleven, maxTwoLetterSlots)
      });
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
  return [
    ...SCAFFOLD_VARIANTS.map(rows => normalizeScaffold(rows, false)),
    normalizeScaffold(LOW_SHORT_SCAFFOLD, true)
  ];
}

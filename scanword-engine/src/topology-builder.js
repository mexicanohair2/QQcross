import { CONFIG } from './config.js';
import { createEmptyGrid } from './grid.js';
import { deriveWordSlots, validateTopology } from './topology.js';

/*
 * These masks are built around the v2.3 directed-slot contract:
 * - all seven top cells and all eleven left-border cells are clues;
 * - columns 1 and 2 are uninterrupted 11-letter vertical answers;
 * - every other clue owns exactly one RIGHT or DOWN slot;
 * - boundary-ending runs are normal answer slots;
 * - all letters are covered and the word graph is connected by letter crossings.
 *
 * The four variants are separately reviewed structural masks. They are separate
 * validated masks, not arbitrary mutations that can silently break ownership.
 */
const STANDARD_SCAFFOLD = Object.freeze([
  '.#######',
  '#.......',
  '#.......',
  '#.......',
  '#....##.',
  '#..#....',
  '#...#...',
  '#..#....',
  '#...###.',
  '#..#....',
  '#.......',
  '#..#....'
]);

const STANDARD_SCAFFOLD_VARIANT_2 = Object.freeze([
  '.#######',
  '#.......',
  '#.......',
  '#..#....',
  '#....##.',
  '#..#....',
  '#...#...',
  '#..#....',
  '#...###.',
  '#..#....',
  '#.......',
  '#..#....'
]);

const STANDARD_SCAFFOLD_VARIANT_3 = Object.freeze([
  '.#######',
  '#.......',
  '#.......',
  '#....#..',
  '#....##.',
  '#..#....',
  '#...#...',
  '#..#....',
  '#...###.',
  '#..#....',
  '#.......',
  '#..#....'
]);

const STANDARD_SCAFFOLD_VARIANT_4 = Object.freeze([
  '.#######',
  '#.......',
  '#.......',
  '#..##...',
  '#.....#.',
  '#...#...',
  '#...##..',
  '#.......',
  '#....##.',
  '#.....#.',
  '#...#...',
  '#..#....'
]);

const SCAFFOLD_VARIANTS = Object.freeze([
  STANDARD_SCAFFOLD,
  STANDARD_SCAFFOLD_VARIANT_2,
  STANDARD_SCAFFOLD_VARIANT_3,
  STANDARD_SCAFFOLD_VARIANT_4
]);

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

function countInteriorQuestions(matrix) {
  return matrix.slice(1).reduce(
    (total, row) => total + row.split('').slice(1, CONFIG.WIDTH - 1).filter(value => value === '#').length,
    0
  );
}

function countCenterQuestions(matrix) {
  return matrix.slice(3, 9).reduce(
    (total, row) => total + row.split('').slice(3, 6).filter(value => value === '#').length,
    0
  );
}

function inspectCandidate(rows, maxTwoLetterSlots = 6, minimumInteriorQuestionCells = 6) {
  if (!Array.isArray(rows) || rows.length !== CONFIG.HEIGHT
    || rows.some(row => typeof row !== 'string' || row.length !== CONFIG.WIDTH)) return null;
  if (rows[0] !== '.#######') return null;

  for (let row = 1; row < CONFIG.HEIGHT; row++) {
    if (rows[row][0] !== '#') return null;
    if (rows[row][1] !== '.' || rows[row][2] !== '.') return null;
  }

  const interiorQuestionCells = countInteriorQuestions(rows);
  const centerQuestionCells = countCenterQuestions(rows);
  if (interiorQuestionCells < minimumInteriorQuestionCells || centerQuestionCells < 6) return null;

  const grid = toRoleGrid(rows);
  const validation = validateTopology(grid, { requireConnected: true });
  if (!validation.valid || validation.metrics.totalCells !== CONFIG.TOTAL_CELLS) return null;

  const derived = deriveWordSlots(grid);
  const twoLetterSlots = derived.slots.filter(slot => slot.length === 2).length;
  const longSlots = derived.slots.filter(slot => slot.length >= 3 && slot.length <= 5).length;
  const questionCount = validation.metrics.questionCells;

  if (derived.errors.length || derived.slots.length !== questionCount) return null;
  if (derived.slots.some(slot => slot.directionOptions.length !== 1
    || !['right', 'down'].includes(slot.directionOptions[0]?.direction))) return null;
  if (twoLetterSlots > maxTwoLetterSlots || longSlots < 12) return null;

  return {
    grid,
    slots: derived.slots,
    validation,
    pattern: [...rows],
    metrics: {
      totalCells: CONFIG.TOTAL_CELLS,
      questionCells: questionCount,
      interiorQuestionCells,
      centerQuestionCells,
      letterCells: validation.metrics.letterCells,
      slotCount: derived.slots.length,
      horizontalSlots: validation.metrics.horizontalSlots,
      verticalSlots: validation.metrics.verticalSlots,
      twoLetterSlots,
      crossingsPotential: validation.metrics.coveredLetters
    }
  };
}

/**
 * Selects only masks that independently pass the strict v2.3 geometry rules.
 * No post-validation cell mutations are allowed to manufacture diversity.
 */
export function generateTopology(options = {}) {
  const seed = Number.isFinite(Number(options.seed)) ? Number(options.seed) >>> 0 : 1;
  const maxAttempts = Math.max(1, Math.min(64, options.maxAttempts ?? SCAFFOLD_VARIANTS.length));
  const maxTwoLetterSlots = Math.max(2, Math.min(12, options.maxTwoLetterSlots ?? 6));
  const requestedIndex = Number.isInteger(options.scaffoldIndex)
    && options.scaffoldIndex >= 0
    && options.scaffoldIndex < SCAFFOLD_VARIANTS.length
    ? options.scaffoldIndex
    : null;
  const preferredIndex = requestedIndex ?? (seed % SCAFFOLD_VARIANTS.length);
  const order = Array.from({ length: SCAFFOLD_VARIANTS.length }, (_, offset) =>
    (preferredIndex + offset) % SCAFFOLD_VARIANTS.length
  );
  const history = [];

  if (Array.isArray(options.specialPattern)) {
    const candidate = inspectCandidate(options.specialPattern, maxTwoLetterSlots);
    if (!candidate) {
      return {
        ok: false,
        reason: 'NO_VALID_TOPOLOGY',
        seed,
        attempts: 1,
        rejectedAttempts: 1,
        diagnostics: ['SUPPLIED_SPECIAL_PATTERN_REJECTED'],
        message: 'Переданная маска не соответствует направленной геометрии эталона v2.3.'
      };
    }
    return {
      ok: true,
      seed,
      attempts: 1,
      scaffoldIndex: -1,
      mutationCount: 0,
      mutationTries: 0,
      topology: candidate,
      rejectedAttempts: 0,
      diagnostics: ['STRICT_V23_MASK_ACCEPTED']
    };
  }

  const limit = Math.min(maxAttempts, SCAFFOLD_VARIANTS.length);
  for (let attempt = 0; attempt < limit; attempt++) {
    const scaffoldIndex = order[attempt];
    const candidate = inspectCandidate(SCAFFOLD_VARIANTS[scaffoldIndex], maxTwoLetterSlots);
    if (!candidate) {
      history.push('SCAFFOLD_' + scaffoldIndex + '_REJECTED');
      continue;
    }
    return {
      ok: true,
      seed,
      attempts: attempt + 1,
      scaffoldIndex,
      mutationCount: 0,
      mutationTries: 0,
      topology: candidate,
      rejectedAttempts: attempt,
      diagnostics: ['STRICT_V23_MASK_ACCEPTED', ...history]
    };
  }

  return {
    ok: false,
    reason: 'NO_VALID_TOPOLOGY',
    seed,
    attempts: limit,
    rejectedAttempts: limit,
    diagnostics: history,
    message: 'Не удалось выбрать проверенную топологию 8×12 с одним исходящим ответом на вопросную клетку.'
  };
}

export function getTopologyScaffolds() {
  return SCAFFOLD_VARIANTS.map(rows => [...rows]);
}

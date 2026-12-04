import { CONFIG } from './config.js';
import { createEmptyGrid } from './grid.js';
import { createRng } from './rng.js';
import { deriveWordSlots, validateTopology } from './topology.js';

const STANDARD_SEEDS = Object.freeze([
  [
    '.#..#...',
    '#..#....',
    '#...#...',
    '#....#..',
    '#..#....',
    '#...#...',
    '#....#..',
    '#..#....',
    '#...#...',
    '#....#..',
    '#..#....',
    '#...#...'
  ],
  [
    '.#...#..',
    '#...#...',
    '#..#....',
    '#....#..',
    '#...#...',
    '#..#....',
    '#....#..',
    '#...#...',
    '#..#....',
    '#....#..',
    '#...#...',
    '#..#....'
  ],
  [
    '.#..#...',
    '#...#...',
    '#....#..',
    '#..#....',
    '#...#...',
    '#....#..',
    '#..#....',
    '#...#...',
    '#....#..',
    '#..#....',
    '#...#...',
    '#....#..'
  ]
]);

const LOW_SHORT_SCAFFOLD = Object.freeze([
  '.##..#..',
  '#.###...',
  '#....#..',
  '#....#..',
  '#.###...',
  '#....#..',
  '#....#..',
  '#.###...',
  '#....#..',
  '#....#..',
  '#...#...',
  '#..#....'
]);

function cloneRows(rows) {
  return rows.map(row => rowCells(row));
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

function rowCells(row) {
  return Array.isArray(row) ? row : String(row ?? '').split('');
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

function countLeftQuestions(matrix) {
  return matrix.slice(1).filter(row => rowCells(row)[0] === '#').length;
}

function inspectCandidate(matrix, includeSpecialEleven, maxTwoLetterSlots = 5) {
  if (matrix.length !== CONFIG.HEIGHT || matrix.some(row => row.length !== CONFIG.WIDTH)) return null;
  if (rowCells(matrix[0])[0] !== '.' || rowCells(matrix[0])[1] !== '#') return null;
  if (matrix.some(row => rowCells(row)[CONFIG.WIDTH - 1] === '#')) return null;
  if (rowCells(matrix[0]).filter(value => value === '#').length < 2) return null;
  if (countLeftQuestions(matrix) < 6) return null;
  const centralQuestionCount = countCenterQuestions(matrix);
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
  if (centralQuestionCount < 5 || centralRows.size < 3 || centralColumns.size < 2) return null;

  if (includeSpecialEleven) {
    if (matrix[0][1] !== '#') return null;
    if (matrix.slice(1).some(row => rowCells(row)[1] !== '.')) return null;
  }

  const grid = toRoleGrid(matrix);
  const topologyOptions = {
    requireConnected: true,
    requireRightEdgeCoverage: true,
    minimumLeftBorderQuestionCells: 6,
    allowSpecialElevenBoundary: includeSpecialEleven,
    topRowDirections: includeSpecialEleven ? 'special' : 'right'
  };
  const validation = validateTopology(grid, topologyOptions);
  if (!validation.valid || validation.metrics.totalCells !== CONFIG.TOTAL_CELLS) return null;
  if (validation.metrics.questionCells < 20 || validation.metrics.letterCells < 30) return null;

  const derived = deriveWordSlots(grid, {
    requireRightEdgeCoverage: true,
    allowSpecialElevenBoundary: includeSpecialEleven,
    topRowDirections: includeSpecialEleven ? 'special' : 'right'
  });
  const twoLetterSlots = derived.slots.filter(slot => slot.length === 2).length;
  const longSlots = derived.slots.filter(slot => slot.length >= 3).length;
  const minimumSlots = includeSpecialEleven ? 20 : 19;
  if (derived.errors.length || derived.slots.length < minimumSlots) return null;
  if (twoLetterSlots > maxTwoLetterSlots || longSlots < 10) return null;
  if (includeSpecialEleven && validation.metrics.specialElevenLetterSlots !== 1) return null;

  return {
    grid,
    slots: derived.slots,
    validation,
    pattern: matrix.map(row => rowCells(row).join('')),
    metrics: {
      totalCells: CONFIG.TOTAL_CELLS,
      questionCells: validation.metrics.questionCells,
      interiorQuestionCells: countInteriorQuestions(matrix),
      centerQuestionCells: countCenterQuestions(matrix),
      leftBorderQuestionCells: countLeftQuestions(matrix),
      letterCells: validation.metrics.letterCells,
      slotCount: derived.slots.length,
      horizontalSlots: validation.metrics.horizontalSlots,
      verticalSlots: validation.metrics.verticalSlots,
      rightEdgeSlots: derived.slots.filter(slot => slot.special === 'RIGHT_EDGE_STANDARD_BOUNDARY').length,
      crossingsPotential: validation.metrics.coveredLetters
    }
  };
}

function setQuestion(matrix, row, col) {
  if (row >= 0 && row < CONFIG.HEIGHT && col >= 0 && col < CONFIG.WIDTH - 2) {
    matrix[row][col] = '#';
  }
}

function createRandomMask(random, includeSpecialEleven, specialSplitRows = []) {
  const matrix = Array.from({ length: CONFIG.HEIGHT }, () => Array(CONFIG.WIDTH).fill('.'));
  const edgeColumnByRow = [];

  if (includeSpecialEleven) {
    // (0,1) is reserved for the special eleven-letter vertical answer.
    setQuestion(matrix, 0, 1);
    setQuestion(matrix, 0, 2);
    setQuestion(matrix, 0, 5);
    edgeColumnByRow[0] = 5;
  } else {
    setQuestion(matrix, 0, 1);
    setQuestion(matrix, 0, 4);
    edgeColumnByRow[0] = 4;
  }

  const forcedLeftRows = new Set([1, 2, 4, 6, 9, 11]);
  const splitRows = new Set(
    Array.isArray(specialSplitRows)
      ? specialSplitRows.filter(row => Number.isInteger(row) && row > 0 && row < CONFIG.HEIGHT)
      : []
  );

  for (let row = 1; row < CONFIG.HEIGHT; row++) {
    // The final question anchor is placed at column 3 or 4 (occasionally 5),
    // giving a 3–4 (rarely 2) letter run to the letter-only right border.
    const hasLeftClue = forcedLeftRows.has(row) || (![3, 7].includes(row) && random() < 0.42);
    const edgeCol = hasLeftClue ? 4 : (random() < 0.5 ? 3 : 4);
    edgeColumnByRow[row] = edgeCol;
    setQuestion(matrix, row, edgeCol);

    if (hasLeftClue) setQuestion(matrix, row, 0);

    // Interior anchors are sampled sparsely. A candidate is retained only
    // when all single-cell gaps are covered by real crossing slots.
    const minCol = includeSpecialEleven ? 2 : 1;
    for (let col = minCol; col <= edgeCol - 2; col++) {
      const probability = splitRows.has(row) ? 0.48 : 0.22;
      if (random() < probability) setQuestion(matrix, row, col);
    }

    // A seeded split anchor can create alternate vertical crossings while
    // preserving the final right-edge run.
    if (splitRows.has(row) && edgeCol >= 4) {
      const splitCol = edgeCol - 2;
      setQuestion(matrix, row, splitCol);
    }
  }

  // A paired centre column creates a real down slot at (3,2)–(7,2),
  // so the central question distribution is irregular and still connected.
  setQuestion(matrix, 3, 2);
  setQuestion(matrix, 7, 2);

  // The centre rule is a hard mask constraint, not a score bonus.
  let centerCount = countCenterQuestions(matrix);
  for (let attempts = 0; centerCount < 5 && attempts < 24; attempts++) {
    const row = 3 + Math.floor(random() * 6);
    const maxCol = Math.max(2, edgeColumnByRow[row] - 2);
    const col = 2 + Math.floor(random() * Math.max(1, maxCol - 1));
    if (matrix[row][col] !== '#') {
      setQuestion(matrix, row, col);
      centerCount = countCenterQuestions(matrix);
    }
  }

  return matrix.map(row => row.join(''));
}

/**
 * Seeded topology sampler. A role mask is accepted only after independent
 * geometry, full-cell coverage, right-edge, border-zone and connectivity
 * checks. Failed masks are discarded; no partial topology is returned.
 */
export function generateTopology(options = {}) {
  const seed = options.seed ?? 1;
  const random = createRng(seed);
  const includeSpecialEleven = options.includeSpecialEleven === true;
  const maxAttempts = Math.max(1, Math.min(2048, options.maxAttempts ?? 256));
  const maxTwoLetterSlots = Math.max(2, Math.min(10, options.maxTwoLetterSlots ?? 5));
  const history = [];
  const requestedPattern = Array.isArray(options.specialPattern) ? options.specialPattern : null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const matrix = requestedPattern && includeSpecialEleven
      ? cloneRows(requestedPattern)
      : createRandomMask(random, includeSpecialEleven, options.specialSplitRows);
    const candidate = inspectCandidate(matrix, includeSpecialEleven, maxTwoLetterSlots);

    if (!candidate) {
      history.push('TOPOLOGY_REJECTED');
      continue;
    }

    return {
      ok: true,
      seed,
      attempts: attempt,
      scaffoldIndex: includeSpecialEleven ? -1 : Math.floor(random() * STANDARD_SEEDS.length),
      mutationCount: 0,
      mutationTries: attempt,
      topology: candidate,
      rejectedAttempts: attempt - 1,
      diagnostics: history.slice(-8)
    };
  }

  return {
    ok: false,
    reason: 'NO_VALID_TOPOLOGY',
    seed,
    attempts: maxAttempts,
    rejectedAttempts: maxAttempts,
    diagnostics: history.slice(-12),
    message: 'Не удалось построить геометрически корректную топологию 8×12 без вопросных клеток в правом столбце.'
  };
}

export function getTopologyScaffolds() {
  return [
    ...STANDARD_SEEDS.map(rows => [...rows]),
    [...LOW_SHORT_SCAFFOLD]
  ];
}

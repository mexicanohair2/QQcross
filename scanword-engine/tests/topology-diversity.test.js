import test from 'node:test';
import assert from 'node:assert/strict';
import { generateTopology, getTopologyScaffolds, getStandardTopologyScaffolds } from '../src/topology-builder.js';
import { createEmptyGrid } from '../src/grid.js';
import { deriveWordSlots, validateTopology } from '../src/topology.js';

test('seeded topology generation produces broad geometric variety while preserving the playable border contract', () => {
  const patterns = new Set();
  const questionCounts = new Set();
  const patternMutationCounts = new Map();

  for (let seed = 1; seed <= 64; seed++) {
    const result = generateTopology({
      seed,
      includeSpecialEleven: false,
      maxAttempts: 192
    });

    assert.equal(result.ok, true, 'seed=' + seed + ' ' + JSON.stringify(result));
    assert.equal(result.topology.validation.valid, true, 'seed=' + seed);
    assert.equal(result.topology.metrics.totalCells, 96);
    assert.equal(result.topology.pattern.length, 12);
    assert.ok(result.topology.pattern.every(row => row.length === 8));

    const rows = result.topology.pattern;
    assert.equal(rows[0][0], '.', 'the upper-left corner must remain the only blank corner');
    assert.equal(rows[0][1], '#', 'the required top anchor must remain a question cell');
    for (let row = 1; row < 12; row++) {
      assert.equal(rows[row][0], '#', 'left border question missing at row ' + row + ', seed=' + seed);
    }

    assert.ok(result.topology.slots.length >= 18, 'too few real answer slots on seed=' + seed);
    assert.ok(result.topology.slots.every(slot => slot.length >= 2));
    assert.ok(result.topology.validation.metrics.letterCells >= 30);
    assert.ok(result.topology.validation.metrics.questionCells >= 20);
    assert.ok(result.topology.metrics.interiorQuestionCells >= 6, 'boards need at least six interior question cells; seed=' + seed);
    assert.ok(result.topology.metrics.centerQuestionCells >= 5, 'boards need at least five central question cells; seed=' + seed);
    assert.equal(result.topology.metrics.uniqueClueStartMatching, true, 'seed=' + seed);
    assert.ok(rows[0].slice(1).split('').filter(cell => cell === '#').length >= 3, 'top row must retain at least three clue anchors');
    for (let row = 1; row < 11; row++) {
      assert.equal(rows[row][7], '.', 'the right edge must not remain a full clue column; row=' + row + ', seed=' + seed);
    }
    assert.equal(rows[11][7], '#', 'the lower-right terminal cell must close the long vertical answer');
    const patternKey = rows.join('/');
    patterns.add(patternKey);
    patternMutationCounts.set(patternKey, result.mutationCount);
    questionCounts.add(result.topology.validation.metrics.questionCells);
  }

  assert.ok(
    patterns.size >= 12,
    '64 seeds should exercise at least twelve strict five-center topologies; got ' + patterns.size + '; mutationCounts=' + [...patternMutationCounts.values()].join(',') + '; patterns=' + [...patterns].join(' || ')
  );
  assert.ok(
    questionCounts.size >= 2,
    'topology clue density should retain more than one valid level after removing false edge starts; got ' + [...questionCounts].join(', ')
  );
});

test('special eleven-letter topologies always satisfy the five-center minimum', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const result = generateTopology({
      seed,
      includeSpecialEleven: true,
      maxAttempts: 128
    });
    assert.equal(result.ok, true, 'special seed=' + seed + ' ' + JSON.stringify(result));
    assert.ok(result.topology.metrics.centerQuestionCells >= 5, 'special seed=' + seed);
    assert.equal(result.topology.metrics.uniqueClueStartMatching, true, 'special seed=' + seed);
    assert.equal(
      result.topology.slots.filter(slot => slot.special === 'ELEVEN_LETTER_BOTTOM_BOUNDARY').length,
      1
    );
  }
});

test('topology generation is deterministic for a fixed seed', () => {
  const options = { seed: 90317, includeSpecialEleven: true, maxAttempts: 192 };
  const first = generateTopology(options);
  const second = generateTopology(options);

  assert.equal(first.ok, true, JSON.stringify(first));
  assert.equal(second.ok, true, JSON.stringify(second));
  assert.deepEqual(first.topology.pattern, second.topology.pattern);
  assert.deepEqual(
    first.topology.slots.map(slot => ({
      id: slot.id,
      directionOptions: slot.directionOptions.map(option => option.direction)
    })),
    second.topology.slots.map(slot => ({
      id: slot.id,
      directionOptions: slot.directionOptions.map(option => option.direction)
    }))
  );
});


test('every production scaffold can produce a five-center valid topology', () => {
  const productionScaffolds = getStandardTopologyScaffolds();
  assert.ok(productionScaffolds.length >= 12, 'expected at least twelve strict production scaffold variants; got ' + productionScaffolds.length);
  for (let scaffoldIndex = 0; scaffoldIndex < productionScaffolds.length; scaffoldIndex++) {
    const result = generateTopology({
      seed: 481500 + scaffoldIndex,
      scaffoldIndex,
      includeSpecialEleven: false,
      maxAttempts: 1,
      mutationBudget: 1
    });
    assert.equal(result.ok, true, 'scaffoldIndex=' + scaffoldIndex + ' ' + JSON.stringify(result));
    assert.ok(result.topology.metrics.centerQuestionCells >= 5);
    assert.equal(result.topology.metrics.uniqueClueStartMatching, true);
    assert.equal(result.topology.validation.valid, true);
  }
});

test('low-short scaffold is accepted only with its mandatory 11-letter crossing chain', () => {
  const scaffolds = getTopologyScaffolds();
  assert.equal(scaffolds.length, 11);
  const specialPattern = scaffolds[3];
  assert.deepEqual(specialPattern, [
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

  const result = generateTopology({
    seed: 481516,
    includeSpecialEleven: true,
    specialPattern,
    maxTwoLetterSlots: 4,
    maxAttempts: 1
  });

  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.topology.validation.valid, true);
  assert.ok(result.topology.metrics.interiorQuestionCells >= 3);
  assert.equal(result.topology.metrics.totalCells, 96);
  assert.equal(result.topology.pattern.length, 12);
  assert.ok(result.topology.pattern.every(row => row.length === 8));
  assert.equal(result.topology.pattern[0][0], '.');
  assert.equal(result.topology.pattern[0][1], '#');
  for (let row = 1; row < 12; row++) assert.equal(result.topology.pattern[row][0], '#');
  assert.equal(result.topology.slots.filter(slot => slot.special === 'ELEVEN_LETTER_BOTTOM_BOUNDARY').length, 1);
  const shortSlots = result.topology.slots.filter(slot => slot.length === 2).length;
  assert.equal(shortSlots, 2);
  assert.ok(result.topology.slots.length >= 20);
});

test('diagnostic: report why strict ordinary and special masks are rejected', () => {
  const inspect = (rows, special = false) => {
    const grid = createEmptyGrid();
    for (let row = 0; row < 12; row++) {
      for (let col = 0; col < 8; col++) {
        if (row === 0 && col === 0) continue;
        grid[row][col].type = rows[row][col] === '#' ? 'question' : 'letter';
        grid[row][col].letter = rows[row][col] === '#' ? null : 'А';
      }
    }
    const topology = validateTopology(grid, { requireConnected: true, allowSpecialElevenBoundary: special, allowRightEdgeBoundary: true });
    const derived = deriveWordSlots(grid, { allowSpecialElevenBoundary: special, allowRightEdgeBoundary: true });
    const counts = new Map();
    for (const slot of derived.slots) {
      for (const key of new Set(slot.directionOptions
        .filter(option => option.direction === 'right' || option.direction === 'down')
        .map(option => option.clueCell.row + ',' + option.clueCell.col))) {
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    return {
      topologyValid: topology.valid,
      topologyErrors: topology.errors,
      slotErrors: derived.errors,
      slots: derived.slots.length,
      twoLetterSlots: derived.slots.filter(slot => slot.length === 2).length,
      centerQuestionCells: rows.slice(3, 9).reduce((sum, row) => sum + [...row.slice(3, 6)].filter(cell => cell === '#').length, 0),
      duplicateOutgoingStarts: [...counts].filter(([, count]) => count > 1),
      outgoingStartCounts: Object.fromEntries(counts)
    };
  };

  const standard = [
    '.#..####', '#.......', '#.......', '#....#..', '#....#..',
    '#...###.', '#.....#.', '#...#...', '#...#...', '#....#..',
    '#.....#.', '#......#'
  ];
  const specialSplit = [
    '.##...##', '#.......', '#.......', '#....#..', '#....#..',
    '#....##.', '#.....#.', '#...#...', '#...#...', '#....#..',
    '#.....#.', '#......#'
  ];
  const specialLowShort = [
    '.##...##', '#...#...', '#...#...', '#...#...', '#....#.#',
    '#....##.', '#...#...', '#...#...', '#......#', '#....##.',
    '#.....#.', '#......#'
  ];
  console.log('TOPOLOGY_DIAGNOSTICS ' + JSON.stringify({
    strictStandardPool: getStandardTopologyScaffolds().length,
    standard: inspect(standard, false),
    specialSplit: inspect(specialSplit, true),
    specialLowShort: inspect(specialLowShort, true),
    scaffoldCandidates: getTopologyScaffolds().map((rows, index) => ({
      index,
      rows,
      ...inspect(rows, index === 3)
    }))
  }));
});

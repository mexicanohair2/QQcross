import test from 'node:test';
import assert from 'node:assert/strict';
import { generateTopology, getTopologyScaffolds } from '../src/topology-builder.js';
import { deriveWordSlots, validateTopology } from '../src/topology.js';

test('diagnostic one-cell neighbors of the valid regular scaffold', () => {
  const rows = getTopologyScaffolds()[2].map(row => [...row]);
  const valid = [];
  for (let row = 1; row < 12; row++) {
    for (let col = 3; col <= 6; col++) {
      const previous = rows[row][col];
      rows[row][col] = previous === '#' ? '.' : '#';
      const grid = rows.map((line, r) => line.map((cell, c) => ({
        row: r, col: c, type: r === 0 && c === 0 ? 'corner' : cell === '#' ? 'question' : 'letter',
        letter: cell === '#' || (r === 0 && c === 0) ? null : 'А', questionIds: [], wordIds: []
      })));
      const v = validateTopology(grid, { requireConnected: true });
      const d = deriveWordSlots(grid);
      const shorts = d.slots.filter(slot => slot.length === 2).length;
      const longs = d.slots.filter(slot => slot.length >= 3).length;
      const center = v.metrics.centerQuestionCells;
      const interior = v.metrics.interiorQuestionCells;
      if (v.valid && v.metrics.questionCells >= 20 && v.metrics.letterCells >= 30
        && d.slots.length >= 19 && shorts >= 2 && shorts <= 5 && longs >= 12
        && center >= 5 && interior >= 6
        && rows.slice(1, 11).every(line => line[7] === '.') && rows[11][7] === '#') {
        valid.push({ row, col, from: previous, to: rows[row][col], shorts, longs, center, interior, pattern: rows.map(line => line.join('')) });
      }
      rows[row][col] = previous;
    }
  }
  console.log('VALID_ONE_CELL_NEIGHBORS=' + JSON.stringify(valid));
});

test('diagnostic valid combinations of known topology mutations', () => {
  const base = getTopologyScaffolds()[2].map(row => [...row]);
  const flips = [[2, 5], [3, 6], [7, 4], [7, 6], [10, 4], [11, 5]];
  const valid = [];
  for (let mask = 1; mask < (1 << flips.length); mask++) {
    const rows = base.map(row => [...row]);
    for (let bit = 0; bit < flips.length; bit++) if (mask & (1 << bit)) {
      const [row, col] = flips[bit];
      rows[row][col] = '#';
    }
    const grid = rows.map((line, r) => line.map((cell, c) => ({
      row: r, col: c, type: r === 0 && c === 0 ? 'corner' : cell === '#' ? 'question' : 'letter',
      letter: cell === '#' || (r === 0 && c === 0) ? null : 'А', questionIds: [], wordIds: []
    })));
    const v = validateTopology(grid, { requireConnected: true });
    const d = deriveWordSlots(grid);
    const shorts = d.slots.filter(slot => slot.length === 2).length;
    const longs = d.slots.filter(slot => slot.length >= 3).length;
    if (v.valid && v.metrics.questionCells >= 20 && v.metrics.letterCells >= 30
      && d.slots.length >= 19 && shorts >= 2 && shorts <= 5 && longs >= 12
      && v.metrics.centerQuestionCells >= 5 && v.metrics.interiorQuestionCells >= 6
      && rows.slice(1, 11).every(line => line[7] === '.') && rows[11][7] === '#') {
      valid.push({ mask, shorts, longs, center: v.metrics.centerQuestionCells, pattern: rows.map(line => line.join('')) });
    }
  }
  console.log('VALID_MUTATION_COMBINATIONS=' + JSON.stringify(valid));
});

test('diagnostic scaffold acceptance metrics', () => {
  const report = getTopologyScaffolds().map((rows, index) => {
    const grid = rows.map((line, row) => [...line].map((cell, col) => ({
      row, col, type: row === 0 && col === 0 ? 'corner' : cell === '#' ? 'question' : 'letter',
      letter: cell === '#' || (row === 0 && col === 0) ? null : 'А',
      questionIds: [], wordIds: []
    })));
    const validation = validateTopology(grid, { requireConnected: true, allowSpecialElevenBoundary: index === 3 });
    const derived = deriveWordSlots(grid, { allowSpecialElevenBoundary: index === 3 });
    return { index, valid: validation.valid, errors: validation.errors.map(x => x.type), center: validation.metrics.centerQuestionCells,
      interior: validation.metrics.interiorQuestionCells, question: validation.metrics.questionCells,
      slots: derived.slots.length, shorts: derived.slots.filter(x => x.length === 2).length,
      longs: derived.slots.filter(x => x.length >= 3).length };
  });
  console.log('SCAFFOLD_DIAGNOSTICS=' + JSON.stringify(report));
});

test('seeded topology generation produces broad geometric variety while preserving the playable border contract', () => {
  const patterns = new Set();
  const questionCounts = new Set();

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
    assert.equal(rows[0].slice(1).split('').filter(cell => cell === '#').length, 3, 'top row must carry the three main clue anchors');
    for (let row = 1; row < 11; row++) {
      assert.equal(rows[row][7], '.', 'the right edge must not remain a full clue column; row=' + row + ', seed=' + seed);
    }
    assert.equal(rows[11][7], '#', 'the lower-right terminal cell must close the long vertical answer');
    patterns.add(rows.join('/'));
    questionCounts.add(result.topology.validation.metrics.questionCells);
  }

  assert.ok(
    patterns.size >= 12,
    '64 seeds should generate at least 12 distinct topologies; got ' + patterns.size + ': ' + JSON.stringify([...patterns])
  );
  assert.ok(
    questionCounts.size >= 2,
    'topology clue density should retain more than one valid level after removing false edge starts; got ' + [...questionCounts].join(', ')
  );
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


test('low-short scaffold is accepted only with its mandatory 11-letter crossing chain', () => {
  const scaffolds = getTopologyScaffolds();
  assert.equal(scaffolds.length, 4);
  const specialPattern = scaffolds[3];
  assert.deepEqual(specialPattern, [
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
  assert.ok(shortSlots >= 2 && shortSlots <= 4, 'special scaffold must stay within the four short-answer cap');
  assert.ok(result.topology.slots.length >= 20);
});

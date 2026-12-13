import test from 'node:test';
import assert from 'node:assert/strict';
import { generateTopology, getTopologyScaffolds } from '../src/topology-builder.js';

test('seeded topology generation produces broad geometric variety while preserving the playable border contract', () => {
  const patterns = new Set();
  const questionCounts = new Set();
  const patternsByScaffold = new Map();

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
    assert.equal(rows[0].slice(1).split('').filter(cell => cell === '#').length, 3, 'top row must carry the three main clue anchors');
    for (let row = 1; row < 11; row++) {
      assert.equal(rows[row][7], '.', 'the right edge must not remain a full clue column; row=' + row + ', seed=' + seed);
    }
    assert.equal(rows[11][7], '#', 'the lower-right terminal cell must close the long vertical answer');
    const pattern = rows.join('/');
    patterns.add(pattern);
    if (!patternsByScaffold.has(result.scaffoldIndex)) patternsByScaffold.set(result.scaffoldIndex, new Set());
    patternsByScaffold.get(result.scaffoldIndex).add(pattern);
    questionCounts.add(result.topology.validation.metrics.questionCells);
  }

  assert.ok(
    patterns.size >= 12,
    '64 seeds should generate at least 12 distinct topologies; got ' + patterns.size + '; per scaffold=' + JSON.stringify([...patternsByScaffold].map(([index, values]) => [index, values.size])) + ': ' + [...patterns].join(' | ')
  );
  assert.ok(
    questionCounts.size >= 2,
    'topology clue density should retain more than one valid level after removing false edge starts; got ' + [...questionCounts].join(', ')
  );
});

test('all standard scaffolds pass the production five-short-answer cap', () => {
  for (let scaffoldIndex = 0; scaffoldIndex < 9; scaffoldIndex++) {
    const result = generateTopology({
      seed: 12000 + scaffoldIndex,
      scaffoldIndex,
      includeSpecialEleven: false,
      maxTwoLetterSlots: 5,
      maxAttempts: 1
    });
    assert.equal(result.ok, true, 'scaffold=' + scaffoldIndex + ' ' + JSON.stringify(result));
    assert.equal(result.topology.validation.valid, true, 'scaffold=' + scaffoldIndex);
    assert.ok(result.topology.metrics.centerQuestionCells >= 5, 'scaffold=' + scaffoldIndex);
    assert.ok(result.topology.slots.filter(slot => slot.length === 2).length <= 5, 'scaffold=' + scaffoldIndex);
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


test('low-short scaffold is accepted only with its mandatory 11-letter crossing chain', () => {
  const scaffolds = getTopologyScaffolds();
  assert.equal(scaffolds.length, 4);
  const specialPattern = scaffolds[3];
  assert.deepEqual(specialPattern, [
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

  const result = generateTopology({
    seed: 481516,
    includeSpecialEleven: true,
    specialPattern,
    maxTwoLetterSlots: 4,
    maxAttempts: 1
  });

  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.topology.validation.valid, true);
  assert.ok(result.topology.metrics.interiorQuestionCells >= 6);
  assert.ok(result.topology.metrics.centerQuestionCells >= 5);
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

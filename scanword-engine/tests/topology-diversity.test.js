import test from 'node:test';
import assert from 'node:assert/strict';
import { generateTopology, getTopologyScaffolds } from '../src/topology-builder.js';

test('64 seeds retain the board contract and generate multiple distinct role masks', () => {
  const patterns = new Set();
  const questionCounts = new Set();

  for (let seed = 1; seed <= 64; seed++) {
    const result = generateTopology({ seed, includeSpecialEleven: false, maxAttempts: 512 });
    assert.equal(result.ok, true, 'seed=' + seed + ' ' + JSON.stringify(result));
    const topology = result.topology;
    assert.equal(topology.validation.valid, true, 'seed=' + seed);
    assert.equal(topology.metrics.totalCells, 96);
    assert.equal(topology.pattern.length, 12);
    assert.ok(topology.pattern.every(row => row.length === 8));
    assert.equal(topology.pattern[0][0], '.');
    assert.equal(topology.pattern[0][1], '#');
    assert.ok(topology.metrics.leftBorderQuestionCells >= 6);
    assert.ok(topology.metrics.centerQuestionCells >= 5);
    assert.ok(topology.metrics.interiorQuestionCells >= 6);
    assert.ok(topology.metrics.questionCells >= 20);
    assert.ok(topology.metrics.letterCells >= 30);
    assert.ok(topology.slots.length >= 19);

    for (let row = 0; row < 12; row++) {
      assert.notEqual(topology.pattern[row][7], '#', 'rightmost column has a question at row=' + row);
      const edge = topology.slots.find(slot =>
        slot.special === 'RIGHT_EDGE_STANDARD_BOUNDARY' && slot.endpoints[0].row === row
      );
      assert.ok(edge, 'missing right-edge answer at row=' + row);
      assert.ok(edge.length >= 2 && edge.length <= 5);
    }

    patterns.add(topology.pattern.join('/'));
    questionCounts.add(topology.metrics.questionCells);
  }

  assert.ok(patterns.size >= 12, 'expected broad topology variety, got ' + patterns.size);
  assert.ok(questionCounts.size >= 2, 'expected more than one clue density, got ' + [...questionCounts].join(', '));
});

test('topology generation is deterministic for a fixed seed', () => {
  const options = { seed: 90317, includeSpecialEleven: true, maxAttempts: 512 };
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

test('all exposed topology seeds obey the no-rightmost-clue invariant', () => {
  const scaffolds = getTopologyScaffolds();
  assert.equal(scaffolds.length, 4);
  for (const rows of scaffolds) {
    assert.equal(rows.length, 12);
    assert.ok(rows.every(row => row.length === 8));
    for (let row = 0; row < 12; row++) {
      assert.notEqual(rows[row][7], '#', 'scaffold has a rightmost question in row=' + row);
    }
  }
});

test('special topology preserves the exact 11-letter path and 0..4 picture-independent geometry', () => {
  const result = generateTopology({ seed: 481516, includeSpecialEleven: true, maxAttempts: 512 });
  assert.equal(result.ok, true, JSON.stringify(result));
  const topology = result.topology;
  const special = topology.slots.filter(slot =>
    slot.special === 'ELEVEN_LETTER_BOTTOM_BOUNDARY'
  );
  assert.equal(special.length, 1);
  assert.equal(special[0].length, 11);
  assert.deepEqual(special[0].directionOptions.map(item => item.direction), ['down']);
  assert.deepEqual(special[0].coordinates[0], { row: 1, col: 1 });
  assert.deepEqual(special[0].coordinates[10], { row: 11, col: 1 });
  assert.equal(topology.slots.filter(slot =>
    slot.special === 'RIGHT_EDGE_STANDARD_BOUNDARY'
  ).length, 12);
  assert.ok(topology.metrics.centerQuestionCells >= 5);
  assert.ok(topology.metrics.leftBorderQuestionCells >= 6);
  for (let row = 1; row < 12; row++) {
    assert.notEqual(topology.pattern[row][1], '#');
    assert.notEqual(topology.pattern[row][7], '#');
  }
});

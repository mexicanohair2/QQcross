import test from 'node:test';
import assert from 'node:assert/strict';
import { generateTopology, getTopologyScaffolds } from '../src/topology-builder.js';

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
    // Every slot must be assignable using RIGHT/DOWN only, with one distinct
    // outgoing clue owner per slot. Reverse orientations are not fallbacks.
    const ownershipOptions = result.topology.slots.map(slot => [...new Set(
      (slot.directionOptions ?? [])
        .filter(option => option.direction === 'right' || option.direction === 'down')
        .map(option => option.clueCell.row + ',' + option.clueCell.col)
    )]);
    assert.ok(ownershipOptions.every(options => options.length > 0), 'every slot needs a legal outgoing clue; seed=' + seed);
    ownershipOptions.sort((a, b) => a.length - b.length);
    const assignedClues = new Set();
    function canAssign(index) {
      if (index === ownershipOptions.length) return true;
      for (const clueKey of ownershipOptions[index]) {
        if (assignedClues.has(clueKey)) continue;
        assignedClues.add(clueKey);
        if (canAssign(index + 1)) return true;
        assignedClues.delete(clueKey);
      }
      return false;
    }
    assert.equal(canAssign(0), true, 'all slots need distinct RIGHT/DOWN clue owners; seed=' + seed);
    assert.ok(result.topology.validation.metrics.letterCells >= 30);
    assert.ok(result.topology.validation.metrics.questionCells >= 20);
    assert.ok(result.topology.metrics.interiorQuestionCells >= 6, 'boards need at least six interior question cells; seed=' + seed);
    assert.equal(rows[0].slice(1).split('').filter(cell => cell === '#').length, 3, 'top row must carry the three main clue anchors');
    const actionableRightEdgeStarts = result.topology.slots.flatMap(slot => slot.directionOptions ?? [])
      .filter(option => option.clueCell?.row > 0 && option.clueCell?.col === 7 && option.direction === 'down');
    assert.equal(actionableRightEdgeStarts.length, 0, 'right-edge question cells may only be terminal endpoints; seed=' + seed);
    assert.ok(rows.slice(1, 11).filter(row => row[7] === '#').length < 11, 'the right edge must not become a question strip; seed=' + seed);
    assert.equal(rows[11][7], '#', 'the lower-right terminal cell must close the long vertical answer');
    patterns.add(rows.join('/'));
    questionCounts.add(result.topology.validation.metrics.questionCells);
  }

  assert.ok(
    patterns.size >= 12,
    '64 seeds should generate at least 12 distinct topologies; got ' + patterns.size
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


test('rejects low-short special scaffold when right-edge cells would start downward answers', () => {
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

  assert.equal(result.ok, false);
  assert.equal(result.reason, 'NO_VALID_TOPOLOGY');
});

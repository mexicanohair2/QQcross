import test from 'node:test';
import assert from 'node:assert/strict';
import { generateTopology, getTopologyScaffolds } from '../src/topology-builder.js';

test('seeded generation selects only strict v2.3 masks with complete directed ownership', () => {
  const patterns = new Set();

  for (let seed = 1; seed <= 64; seed++) {
    const result = generateTopology({ seed, maxAttempts: 96, maxTwoLetterSlots: 6 });
    assert.equal(result.ok, true, 'seed=' + seed + ' ' + JSON.stringify(result));
    assert.equal(result.topology.validation.valid, true, 'seed=' + seed);

    const rows = result.topology.pattern;
    assert.equal(rows.length, 12);
    assert.ok(rows.every(row => row.length === 8));
    assert.equal(rows[0], '.#######');
    for (let row = 1; row < 12; row++) {
      assert.equal(rows[row][0], '#');
      assert.equal(rows[row][1], '.');
      assert.equal(rows[row][2], '.');
      assert.notEqual(rows[row][7], '#', 'interior rightmost-column cells must remain letters');
    }

    const questionCount = result.topology.validation.metrics.questionCells;
    const slots = result.topology.slots;
    assert.equal(slots.length, questionCount);
    assert.ok(slots.length >= 28);
    assert.ok(slots.every(slot => slot.length >= 2 && slot.length <= 11));
    assert.ok(slots.every(slot => slot.directionOptions.length === 1));
    assert.ok(slots.every(slot => ['right', 'down'].includes(slot.directionOptions[0].direction)));
    assert.ok(result.topology.metrics.centerQuestionCells >= 6);
    assert.ok(result.topology.metrics.interiorQuestionCells >= 6);
    assert.ok(result.topology.metrics.twoLetterSlots <= 6);

    const mandatory = slots.filter(slot =>
      slot.length === 11 && slot.directionOptions[0].direction === 'down'
      && slot.clueCell.row === 0 && [1, 2].includes(slot.clueCell.col)
    );
    assert.equal(mandatory.length, 2);
    assert.equal(slots.filter(slot => slot.special === 'ELEVEN_LETTER_BOTTOM_BOUNDARY').length, 1);

    const outgoing = new Map();
    for (const slot of slots) {
      const key = slot.clueCell.row + ',' + slot.clueCell.col;
      outgoing.set(key, (outgoing.get(key) ?? 0) + 1);
    }
    for (let row = 0; row < 12; row++) {
      for (let col = 0; col < 8; col++) {
        if (rows[row][col] === '#') assert.equal(outgoing.get(row + ',' + col), 1);
      }
    }

    assert.equal(result.topology.validation.metrics.coveredLetters, result.topology.validation.metrics.letterCells);
    patterns.add(rows.join('/'));
  }

  assert.equal(patterns.size, 4, 'all four vetted scaffold variants should be reachable');
});

test('all supplied scaffold masks pass independent geometry validation', () => {
  const scaffolds = getTopologyScaffolds();
  assert.equal(scaffolds.length, 4);
  for (const pattern of scaffolds) {
    const result = generateTopology({ seed: 1, specialPattern: pattern, maxAttempts: 1, maxTwoLetterSlots: 6 });
    assert.equal(result.ok, true);
    assert.equal(result.topology.validation.valid, true);
  }
});

test('thematic flag does not change mandatory structural slots', () => {
  const ordinary = generateTopology({ seed: 17, includeSpecialEleven: false });
  const marked = generateTopology({ seed: 17, includeSpecialEleven: true });
  assert.equal(ordinary.ok, true);
  assert.equal(marked.ok, true);
  assert.deepEqual(ordinary.topology.pattern, marked.topology.pattern);
  for (const result of [ordinary, marked]) {
    const slots = result.topology.slots.filter(slot =>
      slot.length === 11 && slot.clueCell.row === 0 && [1, 2].includes(slot.clueCell.col)
    );
    assert.equal(slots.length, 2);
  }
});

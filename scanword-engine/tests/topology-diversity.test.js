import test from 'node:test';
import assert from 'node:assert/strict';
import { generateTopology, getTopologyScaffolds } from '../src/topology-builder.js';

test('all topology seeds fail fast on the fixed v2.3 border contradiction', () => {
  for (let seed = 1; seed <= 64; seed++) {
    const result = generateTopology({ seed, includeSpecialEleven: false, maxAttempts: 192 });
    assert.equal(result.ok, false);
    assert.equal(result.reason, 'CONTRADICTORY_TOPOLOGY_REQUIREMENTS');
    assert.equal(result.attempts, 0);
    assert.deepEqual(result.geometryPreflight.conflicts[0].coordinate, { row: 0, col: 7 });
  }
});
test('topology preflight is deterministic for a fixed seed', () => {
  const options = { seed: 90317, includeSpecialEleven: true, maxAttempts: 192 };
  const first = generateTopology(options);
  const second = generateTopology(options);
  assert.equal(first.ok, false);
  assert.equal(second.ok, false);
  assert.equal(first.reason, 'CONTRADICTORY_TOPOLOGY_REQUIREMENTS');
  assert.deepEqual(first.geometryPreflight, second.geometryPreflight);
});


test('low-short scaffold is accepted only with its mandatory 11-letter crossing chain', () => {
  const scaffolds = getTopologyScaffolds();
  assert.equal(scaffolds.length, 4);
  const specialPattern = scaffolds[3];
  assert.equal(specialPattern.length, 12);
  assert.ok(specialPattern.every(row => row.length === 8));
  assert.equal(specialPattern[0], '.##..#..');
  assert.ok(specialPattern.every(row => row[7] !== '#'));

  const result = generateTopology({
    seed: 481516,
    includeSpecialEleven: true,
    specialPattern,
    maxTwoLetterSlots: 8,
    maxAttempts: 1
  });

  assert.equal(result.ok, false);
  assert.equal(result.reason, 'CONTRADICTORY_TOPOLOGY_REQUIREMENTS');
  assert.equal(result.attempts, 0);
  assert.deepEqual(result.geometryPreflight.conflicts[0].coordinate, { row: 0, col: 7 });
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { generateTopology, getTopologyScaffolds } from '../src/topology-builder.js';
import { analyzeRequiredBorderFeasibility } from '../src/topology.js';

test('topology sampling fails closed for every seed under contradictory immutable borders', () => {
  const patterns = new Set();
  for (let seed = 1; seed <= 64; seed++) {
    const result = generateTopology({ seed, includeSpecialEleven: seed % 4 === 0, maxAttempts: 192 });
    assert.equal(result.ok, false, 'seed=' + seed);
    assert.equal(result.reason, 'CONTRADICTORY_TOP_RIGHT_CLUE');
    assert.equal(result.attempts, 0);
    patterns.add(result.reason);
  }
  assert.equal(patterns.size, 1);
  assert.equal(analyzeRequiredBorderFeasibility().conflicts[0].coordinate.col, 7);
});

test('legacy scaffolds remain inspectable but are never accepted as valid topology under the conflict', () => {
  const scaffolds = getTopologyScaffolds();
  assert.equal(scaffolds.length, 4);
  for (const [index] of scaffolds.entries()) {
    const result = generateTopology({ seed: index + 10, scaffoldIndex: index, maxAttempts: 1 });
    assert.equal(result.ok, false);
    assert.equal(result.reason, 'CONTRADICTORY_TOP_RIGHT_CLUE');
  }
});

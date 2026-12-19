import test from 'node:test';
import assert from 'node:assert/strict';
import { enforceArcConsistency } from '../src/arc-consistency.js';

test('AC-3 removes unsupported values and propagates revisions to neighboring arcs', () => {
  const domains = new Map([
    ['a', ['A1', 'A2']],
    ['b', ['B1', 'B2']],
    ['c', ['C1']]
  ]);
  const arcs = [
    { leftId: 'a', rightId: 'b' },
    { leftId: 'b', rightId: 'a' },
    { leftId: 'b', rightId: 'c' },
    { leftId: 'c', rightId: 'b' }
  ];
  const compatibility = {
    'A1:B1': true,
    'A2:B2': true,
    'B1:C1': false,
    'B2:C1': true
  };
  const result = enforceArcConsistency({
    domains,
    arcs,
    buildSupportIndex: values => new Set(values),
    hasSupport: (value, support, arc) => [...support].some(candidate =>
      compatibility[[value, candidate].sort().join(':')] === true
    )
  });

  assert.equal(result.consistent, true);
  assert.equal(result.complete, true);
  assert.deepEqual(result.domains.get('a'), ['A2']);
  assert.deepEqual(result.domains.get('b'), ['B2']);
  assert.deepEqual(result.domains.get('c'), ['C1']);
  assert.ok(result.removedValues >= 2);
  assert.deepEqual(domains.get('a'), ['A1', 'A2'], 'input domains remain unchanged');
});

test('AC-3 reports an empty domain as a contradiction', () => {
  const result = enforceArcConsistency({
    domains: new Map([['a', ['A']], ['b', ['B']]]),
    arcs: [{ leftId: 'a', rightId: 'b' }],
    buildSupportIndex: values => new Set(values),
    hasSupport: () => false
  });

  assert.equal(result.consistent, false);
  assert.equal(result.complete, true);
  assert.equal(result.emptiedVariable, 'a');
  assert.equal(result.domains.get('a').length, 0);
});

test('AC-3 stops within its operation budget and preserves sound partial pruning', () => {
  const result = enforceArcConsistency({
    domains: new Map([['a', ['A1', 'A2']], ['b', ['B1', 'B2']]]),
    arcs: [{ leftId: 'a', rightId: 'b' }],
    buildSupportIndex: values => new Set(values),
    hasSupport: () => true,
    maxOperations: 1
  });

  assert.equal(result.consistent, true);
  assert.equal(result.budgetExceeded, true);
  assert.equal(result.complete, false);
  assert.ok(result.operations <= 1, 'operation count must stay within the configured cap');
});


test('AC-3 reports an initially empty domain even when the variable has no arcs', () => {
  const result = enforceArcConsistency({
    domains: new Map([['isolated', []], ['other', ['X']]]),
    arcs: [],
    buildSupportIndex: values => new Set(values),
    hasSupport: () => true
  });

  assert.equal(result.consistent, false);
  assert.equal(result.complete, true);
  assert.equal(result.emptiedVariable, 'isolated');
});


test('AC-3 honors revision and elapsed-time budgets before processing arcs', () => {
  const base = {
    domains: new Map([['a', ['A']], ['b', ['B']]]),
    arcs: [{ leftId: 'a', rightId: 'b' }],
    buildSupportIndex: values => new Set(values),
    hasSupport: () => true
  };
  const revisionLimited = enforceArcConsistency({
    ...base,
    maxRevisions: 0
  });
  assert.equal(revisionLimited.budgetExceeded, true);
  assert.equal(revisionLimited.revisions, 0);
  assert.equal(revisionLimited.complete, false);

  const timeLimited = enforceArcConsistency({
    ...base,
    maxTimeMs: 0,
    now: () => 100
  });
  assert.equal(timeLimited.budgetExceeded, true);
  assert.equal(timeLimited.revisions, 0);
  assert.equal(timeLimited.complete, false);
});

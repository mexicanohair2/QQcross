/**
 * Bounded AC-3 domain propagation for binary CSP constraints.
 *
 * The caller owns domain values and supplies an index builder plus a support
 * predicate. Domains are copied before mutation; the input map is not changed.
 */
export function enforceArcConsistency({
  domains,
  arcs,
  buildSupportIndex,
  hasSupport,
  maxRevisions = 10000,
  maxOperations = 2000000,
  maxTimeMs = 150,
  now = () => Date.now()
}) {
  const started = now();
  const nextDomains = new Map(
    [...domains].map(([key, values]) => [key, [...values]])
  );
  const queue = [...arcs];
  let queueIndex = 0;
  const incoming = new Map();

  for (const arc of arcs) {
    if (!incoming.has(arc.rightId)) incoming.set(arc.rightId, []);
    incoming.get(arc.rightId).push(arc);
  }

  let revisions = 0;
  let operations = 0;
  let removedValues = 0;
  let budgetExceeded = false;
  let emptiedVariable = [...nextDomains].find(([, values]) => values.length === 0)?.[0] ?? null;

  while (emptiedVariable === null && queueIndex < queue.length) {
    if (
      revisions >= maxRevisions
      || operations >= maxOperations
      || now() - started >= maxTimeMs
    ) {
      budgetExceeded = true;
      break;
    }

    const arc = queue[queueIndex++];
    revisions++;
    const left = nextDomains.get(arc.leftId) ?? [];
    const right = nextDomains.get(arc.rightId) ?? [];
    // Account for both support-index construction and every left-domain check
    // before starting this revision. Never exceed the configured operation cap.
    if (operations + right.length + left.length > maxOperations) {
      budgetExceeded = true;
      break;
    }
    const supportIndex = buildSupportIndex(right, arc);
    operations += right.length;
    if (now() - started >= maxTimeMs) {
      budgetExceeded = true;
      break;
    }

    const revised = [];
    for (const value of left) {
      if (operations >= maxOperations || now() - started >= maxTimeMs) {
        budgetExceeded = true;
        revised.push(value);
        continue;
      }
      operations++;
      if (hasSupport(value, supportIndex, arc)) revised.push(value);
    }

    if (revised.length === left.length) continue;

    removedValues += left.length - revised.length;
    nextDomains.set(arc.leftId, revised);
    if (revised.length === 0) {
      emptiedVariable = arc.leftId;
      break;
    }

    for (const incomingArc of incoming.get(arc.leftId) ?? []) {
      if (incomingArc.leftId !== arc.rightId) queue.push(incomingArc);
    }
    if (budgetExceeded) break;
  }

  return {
    consistent: emptiedVariable === null,
    complete: !budgetExceeded && queueIndex === queue.length,
    budgetExceeded,
    emptiedVariable,
    revisions,
    operations,
    removedValues,
    remainingArcs: queue.length - queueIndex,
    elapsedMs: now() - started,
    domains: nextDomains
  };
}

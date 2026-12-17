# QQCross scheduler policy — stage D

This module implements the deterministic scheduling policy for the orchestrator:
- P0 → P1 → P2 → P3 priority ordering;
- dependency readiness (all dependencies must be completed);
- deterministic tie-breaking by creation time and task ID;
- a global concurrency cap that counts assigned and in-progress tasks;
- explicit reporting of missing or unfinished dependencies;
- stale active-task detection for human/independent reconciliation.

## Use

```js
import { selectReadyTasks, findDependencyBlockers, findStaleTasks } from "./policy.mjs";

const candidates = selectReadyTasks(taskProjection, { maxParallel: 2 });
const blocked = findDependencyBlockers(taskProjection);
const stale = findStaleTasks(taskProjection, {
  now: Date.now(),
  staleAfterMs: 15 * 60 * 1000
});
```

## Safety boundary

This is a pure policy module, not an always-on scheduler. It does not:
- claim tasks atomically;
- write task state;
- launch GitHub Actions or other workers;
- retry failed tasks;
- requeue stale tasks;
- run after the user session closes.

The caller must atomically claim a selected task in the persistent store before dispatch. A stale assignment is reported as `needs_review`; it is never automatically requeued because the original worker may still be running.

Persistent Supabase storage and the GitHub Actions adapter are staged in parent PRs #185 and #187. The database migration is still not applied to the live Supabase project, and the GitHub Actions dispatch credential is not provisioned. Therefore this stage is not operationally activated.

## Tests

```sh
node --test autonomous/scheduler/policy.test.mjs
```

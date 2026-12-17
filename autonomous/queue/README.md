# QQCross Autonomous Task Queue — v1 contract

This is the first implementation slice for issue #181. It defines a versioned task record and a deterministic, dependency-free validator. It is not yet a scheduler, persistent store, worker adapter, or always-on service.

## Task record

Every task includes the fields in `task.schema.json`: identity, ownership, area, priority, lifecycle status, dependencies, acceptance criteria, branch, timestamps, bounded attempt count, last error, result, and next action.

Allowed statuses: `queued`, `assigned`, `in_progress`, `blocked`, `needs_review`, `failed`, `completed`, `cancelled`.

## Validation

Run:

```sh
node --test autonomous/queue/validate-task.test.mjs
```

The validator rejects unknown/missing fields, unsupported enums, malformed IDs and timestamps, self/duplicate dependencies, duplicate queue IDs, unresolved dependencies, dependency cycles, and invalid attempt counts.

## Deliberate limitations

- No state is written to production Supabase, Cloudflare KV/D1, or any other live service.
- No worker is launched and no model API is simulated.
- Persistence, locking/idempotency, scheduling, retry policy, worker adapters, independent result QA, and deployment are later stages. Dependency-cycle detection is implemented in this contract.
- A task is not considered completed by this schema; independent QA and durable audit evidence are still required.

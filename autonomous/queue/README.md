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

## Audit event contract (stage B foundation)

`../state/events.schema.json` defines versioned append-only event records with event IDs, task IDs, actor, timestamps, idempotency keys, and payloads. `../state/event-store.mjs` validates event batches, enforces task creation before later events, rejects duplicate creation and unsupported lifecycle statuses, and replays accepted event sequences into a deterministic in-memory task projection.

Run both contract suites:

```sh
node --test autonomous/queue/validate-task.test.mjs autonomous/state/event-store.test.mjs
```

This is an event contract and pure replay layer only. It does not write to durable cloud storage, provide atomic append/locking, or survive process restarts by itself. A storage adapter and restart/concurrency tests are still required before persistent state can be considered implemented.

## Deliberate limitations

- No state is written to production Supabase, Cloudflare KV/D1, or any other live service.
- No worker is launched and no model API is simulated.
- Persistence, locking/idempotency, scheduling, retry policy, worker adapters, independent result QA, and deployment are later stages. Dependency-cycle detection is implemented in this contract.
- A task is not considered completed by this schema; independent QA and durable audit evidence are still required.

## Durable Supabase storage adapter — migration prepared, not applied

Stage B now includes an additive SQL migration at `supabase/migrations/202612170001_qqcross_autonomous_state_store.sql` and a server-only RPC adapter at `../state/supabase-event-store.mjs`.

The migration creates a private append-only event table and a task projection, enables RLS, denies direct client/service-role table DML, and exposes only two SECURITY DEFINER RPCs to the `service_role`: atomic event append and bounded state read. Per-task advisory transaction locks serialize concurrent appends; unique event and idempotency keys protect retries. Event insert and projection update happen in one database transaction.

The JavaScript adapter accepts an injected `fetch` implementation, validates event shape before network access, enforces HTTPS for remote Supabase endpoints, bounds read pagination, and never logs or returns credentials. The service-role key must remain in a trusted server environment; it must never be embedded in browser code.

Run the adapter contract tests with:

```sh
node --test autonomous/state/supabase-event-store.test.mjs
```

**Not yet activated:** the migration has not been applied to any database, no service-role secret was read or configured, and no Worker is wired to this adapter. Database execution, RLS behavior, concurrent append, idempotent retry, and process-restart recovery still require isolated staging integration tests before this can be called production-ready.

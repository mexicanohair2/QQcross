import test from "node:test";
import assert from "node:assert/strict";
import { validateAuditEvent, replayAuditEvents } from "./event-store.mjs";

const event = (overrides = {}) => ({
  schema_version: 1,
  event_id: "event-0001",
  task_id: "task-0001",
  event_type: "task.created",
  actor: "github-actions",
  occurred_at: "2026-12-17T12:00:00Z",
  idempotency_key: "task-0001-created",
  payload: { title: "Persist task" },
  ...overrides
});

test("accepts a valid audit event", () => assert.deepEqual(validateAuditEvent(event()), []));

test("rejects malformed event fields", () => {
  const errors = validateAuditEvent(event({ event_type: "task.deleted", actor: " ", payload: [] }));
  assert.ok(errors.some(x => x.includes("event_type")));
  assert.ok(errors.some(x => x.includes("actor")));
  assert.ok(errors.some(x => x.includes("payload")));
});

test("replay builds deterministic task projection", () => {
  const events = [
    event(),
    event({ event_id: "event-0002", event_type: "task.status_changed", occurred_at: "2026-12-17T12:01:00Z", idempotency_key: "task-0001-status", payload: { status: "in_progress" } }),
    event({ event_id: "event-0003", event_type: "task.checkpoint_saved", occurred_at: "2026-12-17T12:02:00Z", idempotency_key: "task-0001-checkpoint", payload: { commit_sha: "abc123" } })
  ];
  const result = replayAuditEvents(events);
  assert.deepEqual(result.errors, []);
  assert.equal(result.tasks["task-0001"].event_count, 3);
  assert.equal(result.tasks["task-0001"].status, "in_progress");
  assert.deepEqual(result.tasks["task-0001"].last_checkpoint, { commit_sha: "abc123" });
});

test("replay rejects duplicate IDs and idempotency keys", () => {
  const first = event();
  const second = event();
  const result = replayAuditEvents([first, second]);
  assert.ok(result.errors.some(x => x.includes("duplicate event_id")));
  assert.ok(result.errors.some(x => x.includes("duplicate idempotency_key")));
});

test("replay rejects timestamps that move backwards", () => {
  const result = replayAuditEvents([
    event(),
    event({ event_id: "event-0002", idempotency_key: "task-0001-second", occurred_at: "2026-12-17T11:59:00Z" })
  ]);
  assert.ok(result.errors.some(x => x.includes("timestamp moved backwards")));
});


test("rejects unsupported task status values", () => {
  const errors = validateAuditEvent(event({ event_type: "task.status_changed", payload: { status: "running" } }));
  assert.ok(errors.some(x => x.includes("payload.status")));
});

test("replay requires task.created before subsequent task events", () => {
  const result = replayAuditEvents([
    event({ event_type: "task.status_changed", payload: { status: "in_progress" } })
  ]);
  assert.ok(result.errors.some(x => x.includes("occurred before task.created")));
});

test("replay rejects a second task.created event", () => {
  const result = replayAuditEvents([
    event(),
    event({ event_id: "event-0002", idempotency_key: "task-0001-created-again", occurred_at: "2026-12-17T12:01:00Z" })
  ]);
  assert.ok(result.errors.some(x => x.includes("duplicate task.created")));
});

test("replay rejects non-array input", () => {
  assert.deepEqual(replayAuditEvents(null), { errors: ["events must be an array"], tasks: {} });
});

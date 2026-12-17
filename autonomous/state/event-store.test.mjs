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
  payload: { title: "Persist task", status: "queued" },
  ...overrides
});

test("accepts a valid audit event and requires new tasks to start queued", () => {
  assert.deepEqual(validateAuditEvent(event()), []);
  assert.ok(validateAuditEvent(event({ payload: { status: "in_progress" } })).some(x => x.includes("must be queued")));
});

test("rejects malformed event fields", () => {
  const errors = validateAuditEvent(event({ event_type: "task.deleted", actor: " ", payload: [] }));
  assert.ok(errors.some(x => x.includes("event_type")));
  assert.ok(errors.some(x => x.includes("actor")));
  assert.ok(errors.some(x => x.includes("payload")));
});

test("assignment and start events require worker and run identifiers", () => {
  const assignmentErrors = validateAuditEvent(event({
    event_type: "task.assigned",
    payload: { worker_id: " " }
  }));
  const startErrors = validateAuditEvent(event({
    event_type: "task.started",
    payload: { run_id: "" }
  }));
  assert.ok(assignmentErrors.some(x => x.includes("worker_id")));
  assert.ok(startErrors.some(x => x.includes("run_id")));
});

test("replay enforces atomic assignment, start, result review and QA completion", () => {
  const events = [
    event(),
    event({ event_id: "event-0002", event_type: "task.assigned", actor: "scheduler", occurred_at: "2026-12-17T12:01:00Z", idempotency_key: "task-0001-assigned", payload: { worker_id: "github-actions" } }),
    event({ event_id: "event-0003", event_type: "task.started", actor: "github-actions", occurred_at: "2026-12-17T12:02:00Z", idempotency_key: "task-0001-started", payload: { run_id: "run-001" } }),
    event({ event_id: "event-0004", event_type: "task.checkpoint_saved", occurred_at: "2026-12-17T12:03:00Z", idempotency_key: "task-0001-checkpoint", payload: { commit_sha: "abc123" } }),
    event({ event_id: "event-0005", event_type: "task.result_recorded", occurred_at: "2026-12-17T12:04:00Z", idempotency_key: "task-0001-result", payload: { summary: "Implemented" } }),
    event({ event_id: "event-0006", event_type: "task.status_changed", occurred_at: "2026-12-17T12:05:00Z", idempotency_key: "task-0001-review", payload: { status: "needs_review" } }),
    event({ event_id: "event-0007", event_type: "task.qa_recorded", actor: "independent-qa", occurred_at: "2026-12-17T12:06:00Z", idempotency_key: "task-0001-qa", payload: { accepted: true } }),
    event({ event_id: "event-0008", event_type: "task.status_changed", actor: "independent-qa", occurred_at: "2026-12-17T12:07:00Z", idempotency_key: "task-0001-completed", payload: { status: "completed" } })
  ];
  const result = replayAuditEvents(events);
  assert.deepEqual(result.errors, []);
  assert.equal(result.tasks["task-0001"].event_count, 8);
  assert.equal(result.tasks["task-0001"].status, "completed");
  assert.deepEqual(result.tasks["task-0001"].assignment, { worker_id: "github-actions" });
  assert.deepEqual(result.tasks["task-0001"].last_checkpoint, { commit_sha: "abc123" });
  assert.deepEqual(result.tasks["task-0001"].result, { summary: "Implemented" });
  assert.deepEqual(result.tasks["task-0001"].qa, { accepted: true });
});

test("replay rejects duplicate IDs and idempotency keys", () => {
  const first = event();
  const second = event();
  const result = replayAuditEvents([first, second]);
  assert.ok(result.errors.some(x => x.includes("duplicate event_id")));
  assert.ok(result.errors.some(x => x.includes("duplicate idempotency_key")));
  assert.ok(result.errors.some(x => x.includes("duplicate task.created")));
});

test("replay rejects timestamps that move backwards", () => {
  const result = replayAuditEvents([
    event(),
    event({ event_id: "event-0002", event_type: "task.error_recorded", idempotency_key: "task-0001-error", occurred_at: "2026-12-17T11:59:00Z" })
  ]);
  assert.ok(result.errors.some(x => x.includes("timestamp moved backwards")));
});

test("rejects unsupported task status values", () => {
  const errors = validateAuditEvent(event({ event_type: "task.status_changed", payload: { status: "running" } }));
  assert.ok(errors.some(x => x.includes("payload.status")));
});

test("replay requires task.created before subsequent task events", () => {
  const result = replayAuditEvents([
    event({ event_type: "task.status_changed", payload: { status: "blocked" } })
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

test("replay rejects direct completion and duplicate assignment", () => {
  const result = replayAuditEvents([
    event(),
    event({ event_id: "event-0002", event_type: "task.status_changed", occurred_at: "2026-12-17T12:01:00Z", idempotency_key: "task-0001-complete-too-early", payload: { status: "completed" } }),
    event({ event_id: "event-0003", event_type: "task.assigned", occurred_at: "2026-12-17T12:02:00Z", idempotency_key: "task-0001-assigned", payload: { worker_id: "worker-a" } }),
    event({ event_id: "event-0004", event_type: "task.assigned", occurred_at: "2026-12-17T12:03:00Z", idempotency_key: "task-0001-assigned-again", payload: { worker_id: "worker-b" } })
  ]);
  assert.ok(result.errors.some(x => x.includes("invalid task status transition: queued -> completed")));
  assert.ok(result.errors.some(x => x.includes("task.assigned requires queued status")));
});

test("replay rejects non-array input", () => {
  assert.deepEqual(replayAuditEvents(null), { errors: ["events must be an array"], tasks: {} });
});

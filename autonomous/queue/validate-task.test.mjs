import test from "node:test";
import assert from "node:assert/strict";
import { validateTask, validateTaskQueue } from "./validate-task.mjs";

const validTask = (overrides = {}) => ({
  schema_version: 1,
  task_id: "orch-queue-v1",
  title: "Validate task queue records",
  description: "Introduce a versioned task contract and deterministic validation.",
  project_area: "orchestrator",
  owner: null,
  priority: "P2",
  status: "queued",
  dependencies: [],
  acceptance_criteria: ["Valid task records are accepted", "Invalid records are rejected"],
  branch: null,
  created_at: "2026-12-17T12:00:00Z",
  updated_at: "2026-12-17T12:00:00Z",
  attempts: 0,
  last_error: null,
  result: null,
  next_action: "Implement persistence after review",
  ...overrides
});

test("accepts a complete v1 task", () => assert.deepEqual(validateTask(validTask()), []));

test("rejects unknown status, missing criteria and negative attempts", () => {
  const errors = validateTask(validTask({ status: "running", acceptance_criteria: [], attempts: -1 }));
  assert.ok(errors.some(x => x.includes("status")));
  assert.ok(errors.some(x => x.includes("acceptance_criteria")));
  assert.ok(errors.some(x => x.includes("attempts")));
});

test("rejects unknown fields and missing required fields", () => {
  const task = validTask({ surprise: true });
  delete task.owner;
  const errors = validateTask(task);
  assert.ok(errors.some(x => x.includes("unknown field")));
  assert.ok(errors.some(x => x.includes("missing required field: owner")));
});

test("rejects self-dependency and duplicate dependencies", () => {
  const errors = validateTask(validTask({ dependencies: ["orch-queue-v1", "orch-queue-v1"] }));
  assert.ok(errors.some(x => x.includes("cannot depend on itself")));
  assert.ok(errors.some(x => x.includes("duplicates")));
});

test("rejects timestamps where updated_at precedes created_at", () => {
  const errors = validateTask(validTask({ updated_at: "2026-12-16T12:00:00Z" }));
  assert.ok(errors.some(x => x.includes("earlier")));
});

test("queue validation rejects duplicate IDs and unresolved dependencies", () => {
  const first = validTask({ task_id: "task-one" });
  const second = validTask({ task_id: "task-two", dependencies: ["missing-task"] });
  const errors = validateTaskQueue({ schema_version: 1, tasks: [first, second, first] });
  assert.ok(errors.some(x => x.includes("duplicate task_id")));
  assert.ok(errors.some(x => x.includes("unresolved dependency")));
});

test("queue validation rejects dependency cycles", () => {
  const first = validTask({ task_id: "task-one", dependencies: ["task-two"] });
  const second = validTask({ task_id: "task-two", dependencies: ["task-three"] });
  const third = validTask({ task_id: "task-three", dependencies: ["task-one"] });
  const errors = validateTaskQueue({ schema_version: 1, tasks: [first, second, third] });
  assert.ok(errors.some(x => x.includes("dependency cycle detected")));
});

test("rejects acceptance criteria longer than schema maximum", () => {\n  const errors = validateTask(validTask({ acceptance_criteria: ["x".repeat(1001)] }));\n  assert.ok(errors.some(x => x.includes("acceptance_criteria")));\n});\n\ntest("queue validation rejects malformed envelope", () => {
  assert.deepEqual(validateTaskQueue({ schema_version: 2, tasks: [] }), ["queue must be an object with schema_version 1 and a tasks array"]);
});
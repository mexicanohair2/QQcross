import test from "node:test";
import assert from "node:assert/strict";
import { findDependencyBlockers, findStaleTasks, selectReadyTasks } from "./policy.mjs";

const task = (task_id, overrides = {}) => ({
  schema_version: 1,
  task_id,
  title: task_id,
  description: "Test task",
  project_area: "orchestrator",
  owner: null,
  priority: "P2",
  status: "queued",
  dependencies: [],
  acceptance_criteria: ["The task is validated"],
  branch: null,
  created_at: "2026-12-17T10:00:00Z",
  updated_at: "2026-12-17T10:00:00Z",
  attempts: 0,
  last_error: null,
  result: null,
  next_action: "Run tests",
  ...overrides
});

test("selects only queued tasks whose dependencies are completed", () => {
  const tasks = [
    task("task-base", { status: "completed" }),
    task("task-ready", { dependencies: ["task-base"] }),
    task("task-wait", { dependencies: ["task-running"] }),
    task("task-running", { status: "in_progress" }),
    task("task-assigned", { status: "assigned" })
  ];
  assert.deepEqual(selectReadyTasks(tasks, { maxParallel: 2 }).map(item => item.task_id), ["task-ready"]);
});

test("sorts ready tasks by priority, then creation time, then task id", () => {
  const tasks = [
    task("later-p1", { priority: "P1", created_at: "2026-12-17T11:00:00Z" }),
    task("p0", { priority: "P0" }),
    task("earlier-p1", { priority: "P1", created_at: "2026-12-17T09:00:00Z" }),
    task("alpha-p2"),
    task("beta-p2")
  ];
  assert.deepEqual(selectReadyTasks(tasks).map(item => item.task_id), ["p0"]);
  assert.deepEqual(selectReadyTasks(tasks, { maxParallel: 5 }).map(item => item.task_id), [
    "p0", "earlier-p1", "later-p1", "alpha-p2", "beta-p2"
  ]);
});

test("respects the global parallelism cap including assigned and running tasks", () => {
  const tasks = [
    task("active-one", { status: "assigned" }),
    task("active-two", { status: "in_progress" }),
    task("ready-one", { priority: "P0" }),
    task("ready-two", { priority: "P1" })
  ];
  assert.deepEqual(selectReadyTasks(tasks, { maxParallel: 2 }), []);
  assert.deepEqual(selectReadyTasks(tasks, { maxParallel: 3 }).map(item => item.task_id), ["ready-one"]);
  assert.deepEqual(selectReadyTasks(tasks, { maxParallel: 4 }).map(item => item.task_id), ["ready-one", "ready-two"]);
});

test("returns no tasks when all queued tasks have unfinished dependencies", () => {
  const tasks = [
    task("dependency", { status: "blocked" }),
    task("dependent", { dependencies: ["dependency"] })
  ];
  assert.deepEqual(selectReadyTasks(tasks), []);
});

test("explains missing and unfinished dependencies without mutating tasks", () => {
  const tasks = [
    task("blocked-one", { dependencies: ["missing-task", "running-task"] }),
    task("running-task", { status: "in_progress" })
  ];
  const before = structuredClone(tasks);
  assert.deepEqual(findDependencyBlockers(tasks), [{
    task_id: "blocked-one",
    missing: ["missing-task"],
    incomplete: [{ task_id: "running-task", status: "in_progress" }]
  }]);
  assert.deepEqual(tasks, before);
});

test("finds stale active tasks for review but never requeues them", () => {
  const tasks = [
    task("stale-assigned", { status: "assigned", updated_at: "2026-12-17T09:00:00Z" }),
    task("fresh-running", { status: "in_progress", updated_at: "2026-12-17T09:59:30Z" }),
    task("old-queued", { updated_at: "2026-12-17T08:00:00Z" })
  ];
  const stale = findStaleTasks(tasks, {
    now: Date.parse("2026-12-17T10:00:00Z"),
    staleAfterMs: 60 * 60 * 1000
  });
  assert.deepEqual(stale, [{
    task_id: "stale-assigned",
    status: "assigned",
    updated_at: "2026-12-17T09:00:00Z",
    age_ms: 60 * 60 * 1000,
    recommended_action: "needs_review"
  }]);
  assert.equal(tasks[0].status, "assigned");
});

test("rejects duplicate IDs and invalid concurrency or stale thresholds", () => {
  assert.throws(() => selectReadyTasks([task("same"), task("same")]), /duplicate task_id/);
  assert.throws(() => selectReadyTasks([], { maxParallel: 0 }), /maxParallel/);
  assert.throws(() => findStaleTasks([], { staleAfterMs: 0 }), /staleAfterMs/);
});

test("does not mutate the queue while selecting candidates", () => {
  const tasks = [task("second", { priority: "P1" }), task("first", { priority: "P0" })];
  const before = structuredClone(tasks);
  selectReadyTasks(tasks, { maxParallel: 2 });
  assert.deepEqual(tasks, before);
});

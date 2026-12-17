const PRIORITY_ORDER = Object.freeze({ P0: 0, P1: 1, P2: 2, P3: 3 });
const ACTIVE_STATUSES = new Set(["assigned", "in_progress"]);

function assertTaskList(tasks) {
  if (!Array.isArray(tasks)) throw new TypeError("tasks must be an array");
  const ids = new Set();
  for (const task of tasks) {
    if (!task || typeof task !== "object" || Array.isArray(task)) {
      throw new TypeError("every task must be an object");
    }
    if (typeof task.task_id !== "string" || !task.task_id) {
      throw new TypeError("every task must have a non-empty task_id");
    }
    if (ids.has(task.task_id)) throw new TypeError(`duplicate task_id: ${task.task_id}`);
    ids.add(task.task_id);
  }
  return new Map(tasks.map(task => [task.task_id, task]));
}

function compareTasks(left, right) {
  const priority = (PRIORITY_ORDER[left.priority] ?? 99) - (PRIORITY_ORDER[right.priority] ?? 99);
  if (priority) return priority;
  const leftTime = Date.parse(left.created_at ?? "") || 0;
  const rightTime = Date.parse(right.created_at ?? "") || 0;
  if (leftTime !== rightTime) return leftTime - rightTime;
  return left.task_id.localeCompare(right.task_id);
}

/**
 * Deterministic scheduling policy. This function only selects candidates:
 * it does not claim tasks, write state, launch workers, or provide a lock.
 * A caller must atomically claim each returned task before dispatching it.
 */
export function selectReadyTasks(tasks, { maxParallel = 1 } = {}) {
  const byId = assertTaskList(tasks);
  if (!Number.isInteger(maxParallel) || maxParallel < 1 || maxParallel > 32) {
    throw new RangeError("maxParallel must be an integer from 1 to 32");
  }

  const activeCount = tasks.filter(task => ACTIVE_STATUSES.has(task.status)).length;
  const availableSlots = Math.max(0, maxParallel - activeCount);
  if (availableSlots === 0) return [];

  const ready = tasks.filter(task => {
    if (task.status !== "queued") return false;
    if (!Array.isArray(task.dependencies)) return false;
    return task.dependencies.every(dependencyId => byId.get(dependencyId)?.status === "completed");
  });

  return ready.sort(compareTasks).slice(0, availableSlots);
}

/**
 * Explains why queued tasks are not currently eligible. Missing dependencies
 * are surfaced explicitly; the queue validator should reject them before use.
 */
export function findDependencyBlockers(tasks) {
  const byId = assertTaskList(tasks);
  const blockers = [];

  for (const task of tasks) {
    if (task.status !== "queued" || !Array.isArray(task.dependencies)) continue;
    const missing = [];
    const incomplete = [];
    for (const dependencyId of task.dependencies) {
      const dependency = byId.get(dependencyId);
      if (!dependency) missing.push(dependencyId);
      else if (dependency.status !== "completed") {
        incomplete.push({ task_id: dependencyId, status: dependency.status ?? null });
      }
    }
    if (missing.length || incomplete.length) {
      blockers.push({ task_id: task.task_id, missing, incomplete });
    }
  }
  return blockers.sort((a, b) => a.task_id.localeCompare(b.task_id));
}

/**
 * Finds stale assignments for reconciliation. It deliberately does not
 * requeue or cancel them: a slow worker may still be running.
 */
export function findStaleTasks(tasks, { now = Date.now(), staleAfterMs } = {}) {
  assertTaskList(tasks);
  if (!Number.isFinite(now)) throw new TypeError("now must be a finite timestamp");
  if (!Number.isSafeInteger(staleAfterMs) || staleAfterMs < 1) {
    throw new RangeError("staleAfterMs must be a positive safe integer");
  }

  const stale = [];
  for (const task of tasks) {
    if (!ACTIVE_STATUSES.has(task.status)) continue;
    const updatedAt = Date.parse(task.updated_at ?? "");
    if (!Number.isFinite(updatedAt)) continue;
    const ageMs = now - updatedAt;
    if (ageMs >= staleAfterMs) {
      stale.push({
        task_id: task.task_id,
        status: task.status,
        updated_at: task.updated_at,
        age_ms: ageMs,
        recommended_action: "needs_review"
      });
    }
  }
  return stale.sort((a, b) => a.age_ms - b.age_ms || a.task_id.localeCompare(b.task_id));
}

export { ACTIVE_STATUSES, PRIORITY_ORDER };

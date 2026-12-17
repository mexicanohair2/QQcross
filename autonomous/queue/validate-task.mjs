const STATUSES = new Set(["queued", "assigned", "in_progress", "blocked", "needs_review", "failed", "completed", "cancelled"]);
const PRIORITIES = new Set(["P0", "P1", "P2", "P3"]);
const AREAS = new Set(["generator_core", "dictionary", "cloud_companion", "premium_ui", "orchestrator", "cross_area"]);
const ID = /^[a-z0-9][a-z0-9._-]{2,99}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function isDateTime(value) {
  return typeof value === "string" && ISO_DATE.test(value) && Number.isFinite(Date.parse(value));
}
export function validateTask(task) {
  const errors = [];
  if (!isRecord(task)) return ["task must be a JSON object"];
  const required = ["schema_version", "task_id", "title", "description", "project_area", "owner", "priority", "status", "dependencies", "acceptance_criteria", "branch", "created_at", "updated_at", "attempts", "last_error", "result", "next_action"];
  for (const key of required) if (!(key in task)) errors.push(`missing required field: ${key}`);
  for (const key of Object.keys(task)) if (!required.includes(key)) errors.push(`unknown field: ${key}`);
  if (task.schema_version !== 1) errors.push("schema_version must equal 1");
  if (typeof task.task_id !== "string" || !ID.test(task.task_id)) errors.push("task_id has invalid format");
  for (const key of ["title", "description", "next_action"]) if (typeof task[key] !== "string" || task[key].trim().length === 0) errors.push(`${key} must be a non-empty string`);
  if (typeof task.title === "string" && task.title.length > 200) errors.push("title exceeds 200 characters");
  if (typeof task.description === "string" && task.description.length > 10000) errors.push("description exceeds 10000 characters");
  if (!AREAS.has(task.project_area)) errors.push("project_area is unsupported");
  if (!(task.owner === null || (typeof task.owner === "string" && task.owner.length <= 120))) errors.push("owner must be null or a string up to 120 characters");
  if (!PRIORITIES.has(task.priority)) errors.push("priority is unsupported");
  if (!STATUSES.has(task.status)) errors.push("status is unsupported");
  if (!Array.isArray(task.dependencies) || task.dependencies.some(id => typeof id !== "string" || !ID.test(id))) errors.push("dependencies must be an array of valid task IDs");
  else {
    if (new Set(task.dependencies).size !== task.dependencies.length) errors.push("dependencies must not contain duplicates");
    if (task.dependencies.includes(task.task_id)) errors.push("task cannot depend on itself");
  }
  if (!Array.isArray(task.acceptance_criteria) || task.acceptance_criteria.length === 0 || task.acceptance_criteria.some(x => typeof x !== "string" || !x.trim() || x.length > 1000)) errors.push("acceptance_criteria must contain non-empty strings");
  if (!(task.branch === null || (typeof task.branch === "string" && task.branch.length <= 255))) errors.push("branch must be null or a string up to 255 characters");
  if (!isDateTime(task.created_at)) errors.push("created_at must be an ISO 8601 date-time");
  if (!isDateTime(task.updated_at)) errors.push("updated_at must be an ISO 8601 date-time");
  if (isDateTime(task.created_at) && isDateTime(task.updated_at) && Date.parse(task.updated_at) < Date.parse(task.created_at)) errors.push("updated_at cannot be earlier than created_at");
  if (!Number.isInteger(task.attempts) || task.attempts < 0 || task.attempts > 100) errors.push("attempts must be an integer from 0 to 100");
  if (!(task.last_error === null || (typeof task.last_error === "string" && task.last_error.length <= 10000))) errors.push("last_error must be null or a string up to 10000 characters");
  if (!(task.result === null || isRecord(task.result))) errors.push("result must be null or a JSON object");
  if (typeof task.next_action === "string" && task.next_action.length > 2000) errors.push("next_action exceeds 2000 characters");
  return errors;
}
export function validateTaskQueue(queue) {
  if (!isRecord(queue) || queue.schema_version !== 1 || !Array.isArray(queue.tasks)) return ["queue must be an object with schema_version 1 and a tasks array"];
  const errors = [];
  const ids = new Set();
  for (let i = 0; i < queue.tasks.length; i++) {
    for (const error of validateTask(queue.tasks[i])) errors.push(`tasks[${i}]: ${error}`);
    const id = queue.tasks[i]?.task_id;
    if (typeof id === "string") {
      if (ids.has(id)) errors.push(`duplicate task_id: ${id}`);
      ids.add(id);
    }
  }
  const graph = new Map();
  for (let i = 0; i < queue.tasks.length; i++) {
    const task = queue.tasks[i];
    if (typeof task?.task_id !== "string" || !ID.test(task.task_id)) continue;
    const dependencies = Array.isArray(task.dependencies)
      ? task.dependencies.filter(dep => typeof dep === "string" && ids.has(dep))
      : [];
    graph.set(task.task_id, dependencies);
    if (Array.isArray(task.dependencies)) {
      for (const dep of task.dependencies) {
        if (typeof dep === "string" && !ids.has(dep)) errors.push(`tasks[${i}]: unresolved dependency: ${dep}`);
      }
    }
  }

  const visiting = new Set();
  const visited = new Set();
  const reportedCycles = new Set();
  function visit(taskId, path = []) {
    if (visiting.has(taskId)) {
      const cycleStart = path.indexOf(taskId);
      const cycle = [...path.slice(cycleStart), taskId];
      const signature = [...new Set(cycle.slice(0, -1))].sort().join("|");
      if (!reportedCycles.has(signature)) {
        reportedCycles.add(signature);
        errors.push(`dependency cycle detected: ${cycle.join(" -> ")}`);
      }
      return;
    }
    if (visited.has(taskId)) return;
    visiting.add(taskId);
    for (const dependency of graph.get(taskId) ?? []) visit(dependency, [...path, taskId]);
    visiting.delete(taskId);
    visited.add(taskId);
  }
  for (const taskId of graph.keys()) visit(taskId);
  return errors;
}
export { STATUSES, PRIORITIES, AREAS };

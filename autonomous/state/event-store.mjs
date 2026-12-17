const ID = /^[a-z0-9][a-z0-9._-]{2,99}$/;
const ISO_DATE = /^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d+)?(?:Z|[+-]\\d{2}:\\d{2})$/;
export const TASK_STATUSES = new Set(["queued", "assigned", "in_progress", "blocked", "needs_review", "failed", "completed", "cancelled"]);
export const EVENT_TYPES = new Set([
  "task.created", "task.assigned", "task.started", "task.status_changed",
  "task.result_recorded", "task.error_recorded", "task.checkpoint_saved", "task.qa_recorded"
]);

export const TASK_STATUS_TRANSITIONS = Object.freeze({
  queued: new Set(["blocked", "cancelled"]),
  assigned: new Set(["queued", "blocked", "failed", "cancelled"]),
  in_progress: new Set(["needs_review", "blocked", "failed", "cancelled"]),
  needs_review: new Set(["completed", "queued", "failed", "blocked", "cancelled"]),
  blocked: new Set(["queued", "cancelled"]),
  failed: new Set(["queued", "cancelled"]),
  completed: new Set(),
  cancelled: new Set()
});

export function isAllowedTaskStatusTransition(from, to) {
  return TASK_STATUS_TRANSITIONS[from]?.has(to) === true;
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function isDateTime(value) {
  return typeof value === "string" && ISO_DATE.test(value) && Number.isFinite(Date.parse(value));
}

export function validateAuditEvent(event) {
  const errors = [];
  if (!isRecord(event)) return ["event must be a JSON object"];
  const required = ["schema_version", "event_id", "task_id", "event_type", "actor", "occurred_at", "idempotency_key", "payload"];
  for (const key of required) if (!(key in event)) errors.push(`missing required field: ${key}`);
  for (const key of Object.keys(event)) if (!required.includes(key)) errors.push(`unknown field: ${key}`);
  if (event.schema_version !== 1) errors.push("schema_version must equal 1");
  if (typeof event.event_id !== "string" || !ID.test(event.event_id)) errors.push("event_id has invalid format");
  if (typeof event.task_id !== "string" || !ID.test(event.task_id)) errors.push("task_id has invalid format");
  if (!EVENT_TYPES.has(event.event_type)) errors.push("event_type is unsupported");
  if (typeof event.actor !== "string" || !event.actor.trim() || event.actor.length > 120) errors.push("actor must be a non-empty string up to 120 characters");
  if (!isDateTime(event.occurred_at)) errors.push("occurred_at must be an ISO 8601 date-time");
  if (typeof event.idempotency_key !== "string" || event.idempotency_key.length < 8 || event.idempotency_key.length > 160) errors.push("idempotency_key must contain 8 to 160 characters");
  if (!isRecord(event.payload)) errors.push("payload must be a JSON object");
  if (event.event_type === "task.created" && isRecord(event.payload) && event.payload.status !== "queued") {
    errors.push("task.created payload.status must be queued");
  }
  if (event.event_type === "task.assigned" && isRecord(event.payload) && (typeof event.payload.worker_id !== "string" || !event.payload.worker_id.trim())) {
    errors.push("task.assigned payload.worker_id must be a non-empty string");
  }
  if (event.event_type === "task.started" && isRecord(event.payload) && (typeof event.payload.run_id !== "string" || !event.payload.run_id.trim())) {
    errors.push("task.started payload.run_id must be a non-empty string");
  }
  if (event.event_type === "task.status_changed" && isRecord(event.payload) && !TASK_STATUSES.has(event.payload.status)) {
    errors.push("task.status_changed payload.status is unsupported");
  }
  return errors;
}

/**
 * Validates and replays append-only events into a deterministic task projection.
 * The database adapter enforces the same transitions atomically under a task lock.
 */
export function replayAuditEvents(events) {
  if (!Array.isArray(events)) return { errors: ["events must be an array"], tasks: {} };
  const errors = [];
  const eventIds = new Set();
  const idempotencyKeys = new Set();
  const lastTimestampByTask = new Map();
  const createdTasks = new Set();
  const tasks = {};

  for (let index = 0; index < events.length; index++) {
    const event = events[index];
    for (const error of validateAuditEvent(event)) errors.push(`events[${index}]: ${error}`);
    if (!isRecord(event)) continue;

    if (typeof event.event_id === "string") {
      if (eventIds.has(event.event_id)) errors.push(`events[${index}]: duplicate event_id: ${event.event_id}`);
      eventIds.add(event.event_id);
    }
    if (typeof event.idempotency_key === "string") {
      if (idempotencyKeys.has(event.idempotency_key)) errors.push(`events[${index}]: duplicate idempotency_key: ${event.idempotency_key}`);
      idempotencyKeys.add(event.idempotency_key);
    }
    if (typeof event.task_id !== "string" || !ID.test(event.task_id) || !isDateTime(event.occurred_at)) continue;

    const firstCreation = event.event_type === "task.created" && !createdTasks.has(event.task_id);
    if (event.event_type === "task.created") {
      if (createdTasks.has(event.task_id)) errors.push(`events[${index}]: duplicate task.created event for ${event.task_id}`);
      createdTasks.add(event.task_id);
    } else if (!createdTasks.has(event.task_id)) {
      errors.push(`events[${index}]: ${event.event_type} occurred before task.created for ${event.task_id}`);
    }

    const timestamp = Date.parse(event.occurred_at);
    const previous = lastTimestampByTask.get(event.task_id);
    if (previous !== undefined && timestamp < previous) errors.push(`events[${index}]: event timestamp moved backwards for task ${event.task_id}`);
    lastTimestampByTask.set(event.task_id, Math.max(previous ?? timestamp, timestamp));

    if (!tasks[event.task_id]) {
      tasks[event.task_id] = {
        task_id: event.task_id, event_count: 0, last_event_id: null, last_event_type: null,
        last_event_at: null, status: null, result: null, last_error: null, last_checkpoint: null, qa: null
      };
    }
    const projection = tasks[event.task_id];
    projection.event_count++;
    projection.last_event_id = event.event_id ?? null;
    projection.last_event_type = event.event_type ?? null;
    projection.last_event_at = event.occurred_at;

    if (!isRecord(event.payload)) continue;
    if (firstCreation) {
      projection.status = event.payload.status;
      continue;
    }

    if (event.event_type === "task.assigned") {
      if (projection.status !== "queued") {
        errors.push(`events[${index}]: task.assigned requires queued status, found ${projection.status}`);
      } else {
        projection.status = "assigned";
        projection.assignment = event.payload;
      }
    } else if (event.event_type === "task.started") {
      if (projection.status !== "assigned") {
        errors.push(`events[${index}]: task.started requires assigned status, found ${projection.status}`);
      } else {
        projection.status = "in_progress";
      }
    } else if (event.event_type === "task.status_changed") {
      const nextStatus = event.payload.status;
      if (!isAllowedTaskStatusTransition(projection.status, nextStatus)) {
        errors.push(`events[${index}]: invalid task status transition: ${projection.status} -> ${nextStatus}`);
      } else {
        projection.status = nextStatus;
      }
    } else if (event.event_type === "task.result_recorded") {
      if (projection.status !== "in_progress") errors.push(`events[${index}]: task.result_recorded requires in_progress status`);
      else projection.result = event.payload;
    } else if (event.event_type === "task.error_recorded") {
      projection.last_error = event.payload;
    } else if (event.event_type === "task.checkpoint_saved") {
      if (projection.status !== "in_progress") errors.push(`events[${index}]: task.checkpoint_saved requires in_progress status`);
      else projection.last_checkpoint = event.payload;
    } else if (event.event_type === "task.qa_recorded") {
      if (projection.status !== "needs_review") errors.push(`events[${index}]: task.qa_recorded requires needs_review status`);
      else projection.qa = event.payload;
    }
  }
  return { errors, tasks };
}

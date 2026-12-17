import test from "node:test";
import assert from "node:assert/strict";
import { createSupabaseEventStore } from "./supabase-event-store.mjs";

const validEvent = {
  schema_version: 1,
  event_id: "event-0001",
  task_id: "task-0001",
  event_type: "task.created",
  actor: "github-actions",
  occurred_at: "2026-12-17T12:00:00Z",
  idempotency_key: "task-0001-created",
  payload: { title: "Persist task", status: "queued" }
};

function response(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) };
}

test("append calls the atomic server-side RPC with the event", async () => {
  let request;
  const store = createSupabaseEventStore({
    supabaseUrl: "https://example.supabase.co/",
    serviceRoleKey: "s".repeat(32),
    fetchImpl: async (url, init) => {
      request = { url, init };
      return response({ inserted: true, duplicate: false, sequence_no: 1 });
    }
  });
  const result = await store.append(validEvent);
  assert.deepEqual(result, { inserted: true, duplicate: false, sequence_no: 1 });
  assert.equal(request.url, "https://example.supabase.co/rest/v1/rpc/qqcross_autonomous_append_event");
  assert.equal(request.init.method, "POST");
  assert.equal(request.init.headers.apikey, "s".repeat(32));
  assert.deepEqual(JSON.parse(request.init.body), { p_event: validEvent });
});

test("read enforces bounded pagination and calls the read RPC", async () => {
  let request;
  const store = createSupabaseEventStore({
    supabaseUrl: "https://example.supabase.co",
    serviceRoleKey: "s".repeat(32),
    fetchImpl: async (url, init) => {
      request = { url, init };
      return response({ events: [], tasks: [], next_sequence: 8, has_more: false });
    }
  });
  assert.deepEqual(await store.read({ afterSequence: 8, limit: 50 }), { events: [], tasks: [], next_sequence: 8, has_more: false });
  assert.equal(request.url, "https://example.supabase.co/rest/v1/rpc/qqcross_autonomous_read_state");
  assert.deepEqual(JSON.parse(request.init.body), { p_after_sequence: 8, p_limit: 50 });
  await assert.rejects(() => store.read({ limit: 501 }), RangeError);
  await assert.rejects(() => store.read({ afterSequence: -1 }), RangeError);
});

test("append rejects malformed events before network access", async () => {
  let calls = 0;
  const store = createSupabaseEventStore({
    supabaseUrl: "https://example.supabase.co",
    serviceRoleKey: "s".repeat(32),
    fetchImpl: async () => { calls++; return response({}); }
  });
  await assert.rejects(() => store.append({ ...validEvent, event_type: "task.deleted" }), /Invalid audit event/);
  assert.equal(calls, 0);
});

test("HTTP errors preserve status and safe diagnostic fields", async () => {
  const store = createSupabaseEventStore({
    supabaseUrl: "https://example.supabase.co",
    serviceRoleKey: "s".repeat(32),
    fetchImpl: async () => response({ message: "duplicate event_id", code: "23505" }, 409)
  });
  await assert.rejects(async () => store.append(validEvent), error => {
    assert.equal(error.status, 409);
    assert.equal(error.code, "23505");
    assert.match(error.message, /duplicate event_id/);
    return true;
  });
});

test("rejects insecure remote URLs and missing credentials", () => {
  assert.throws(() => createSupabaseEventStore({ supabaseUrl: "http://example.supabase.co", serviceRoleKey: "s".repeat(32) }), /HTTPS/);
  assert.throws(() => createSupabaseEventStore({ supabaseUrl: "https://example.supabase.co", serviceRoleKey: "short" }), /serviceRoleKey/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../../supabase/migrations/202612170001_qqcross_autonomous_state_store.sql", import.meta.url), "utf8");

test("migration is transactional and creates private append-only state tables", () => {
  assert.match(sql, /^--[\s\S]*?begin;/i);
  assert.match(sql, /create table if not exists private\.qqcross_autonomous_events/i);
  assert.match(sql, /create table if not exists private\.qqcross_autonomous_task_projection/i);
  assert.match(sql, /unique\s*\n?\s*check \(char_length\(idempotency_key\)/i);
  assert.match(sql, /unique\s*\n?\s*check \(event_id/i);
  assert.match(sql, /commit;\s*$/i);
});

test("tables deny direct client access and RPCs are restricted to service_role", () => {
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /revoke all on table private\.qqcross_autonomous_events from public, anon, authenticated, service_role/i);
  assert.match(sql, /revoke all on table private\.qqcross_autonomous_task_projection from public, anon, authenticated, service_role/i);
  assert.match(sql, /revoke all on function public\.qqcross_autonomous_append_event\(jsonb\) from public, anon, authenticated/i);
  assert.match(sql, /grant execute on function public\.qqcross_autonomous_append_event\(jsonb\) to service_role/i);
  assert.match(sql, /grant execute on function public\.qqcross_autonomous_read_state\(bigint, integer\) to service_role/i);
});

test("append RPC uses fixed search_path, task-level transaction lock and atomic projection update", () => {
  assert.match(sql, /security definer\s+set search_path = pg_catalog, private/i);
  assert.match(sql, /pg_advisory_xact_lock\(hashtextextended\(v_task_id, 0\)\)/i);
  assert.match(sql, /insert into private\.qqcross_autonomous_events[\s\S]*?insert into private\.qqcross_autonomous_task_projection/i);
  assert.match(sql, /update private\.qqcross_autonomous_task_projection/i);
  assert.match(sql, /idempotency key already used for a different event/i);
  assert.match(sql, /event timestamp moved backwards/i);\n  assert.match(sql, /task\.assigned requires queued status/i);\n  assert.match(sql, /task\.started requires assigned status/i);\n  assert.match(sql, /task\.assigned requires worker_id/i);\n  assert.match(sql, /task\.started requires run_id/i);\n  assert.match(sql, /invalid task status transition/i);\n  assert.match(sql, /pg_advisory_xact_lock[\\s\\S]*?for update/i);
});

test("RPC input validation rejects null schema, event type and status", () => {
  assert.match(sql, /schema_version' is distinct from '1'/i);
  assert.match(sql, /v_event_type is null or v_event_type not in/i);
  assert.match(sql, /v_status is null or v_status not in/i);
});

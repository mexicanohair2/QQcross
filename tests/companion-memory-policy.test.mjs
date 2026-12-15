import test from "node:test";
import assert from "node:assert/strict";
import {
  canReadMemory,
  filterMemoryForPrompt,
  validateMemoryCommand,
} from "../supabase/functions/_shared/companion-memory-policy.mjs";

test("memory is disabled by default and cannot be read while disabled", () => {
  assert.equal(canReadMemory(), false);
  assert.deepEqual(filterMemoryForPrompt([
    { category: "communication_preference", memory_key: "response_detail", memory_value: "concise", source: "user_explicit" },
  ]), []);
});

test("saving a preference requires memory consent", () => {
  assert.throws(() => validateMemoryCommand({
    action: "upsert",
    category: "communication_preference",
    key: "response_detail",
    value: "concise",
  }), (error) => error.code === "memory_disabled");
});

test("only explicit allowlisted preferences can be stored", () => {
  const valid = validateMemoryCommand({
    action: "upsert",
    category: "communication_preference",
    key: "response_detail",
    value: "concise",
  }, { memoryEnabled: true });
  assert.equal(valid.source, "user_explicit");
  assert.throws(() => validateMemoryCommand({
    action: "upsert",
    category: "private_information",
    key: "home_address",
    value: "somewhere",
  }, { memoryEnabled: true }));
  assert.throws(() => validateMemoryCommand({
    action: "upsert",
    category: "communication_preference",
    key: "response_detail",
    value: "private address",
  }, { memoryEnabled: true }));
});

test("prompt memory accepts only explicit, schema-valid rows", () => {
  const rows = [
    { category: "communication_preference", memory_key: "response_detail", memory_value: "concise", source: "user_explicit" },
    { category: "communication_preference", memory_key: "response_detail", memory_value: "detailed", source: "inferred" },
    { category: "private_information", memory_key: "address", memory_value: "hidden", source: "user_explicit" },
  ];
  assert.deepEqual(filterMemoryForPrompt(rows, { memoryEnabled: true }), [
    { category: "communication_preference", key: "response_detail", value: "concise" },
  ]);
});

test("delete and delete-all remain available when memory is disabled", () => {
  assert.deepEqual(validateMemoryCommand({ action: "delete_all" }), { action: "delete_all" });
  assert.deepEqual(validateMemoryCommand({
    action: "delete",
    id: "8b90b6c7-1e36-4fd5-8a6c-123456789012",
  }), { action: "delete", id: "8b90b6c7-1e36-4fd5-8a6c-123456789012" });
});

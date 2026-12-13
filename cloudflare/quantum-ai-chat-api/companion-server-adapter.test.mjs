import assert from "node:assert/strict";
import { test } from "node:test";
import { prepareAuthenticatedCompanionRequest } from "./companion-server-adapter.mjs";

const VERIFIED_USER = Object.freeze({
  id: "123e4567-e89b-42d3-a456-426614174000",
  is_anonymous: false,
  email_confirmed_at: "2026-01-01T00:00:00Z"
});

test("maps only a server-verified Supabase user into Companion Core", () => {
  const result = prepareAuthenticatedCompanionRequest(VERIFIED_USER, {
    message: "Найди последние новости"
  });
  assert.equal(result.ok, true);
  assert.equal(result.context.userId, VERIFIED_USER.id);
  assert.deepEqual(result.context.capabilities, ["dialogue", "search", "verification"]);
});

test("ignores client-supplied identity, verified marker, and capability escalation", () => {
  const result = prepareAuthenticatedCompanionRequest(VERIFIED_USER, {
    message: "Обычный разговор",
    auth: { verified: true, userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
    userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    capabilities: ["admin", "game_write", "memory_delete"]
  });
  assert.equal(result.ok, true);
  assert.equal(result.context.userId, VERIFIED_USER.id);
  assert.deepEqual(result.context.capabilities, ["dialogue"]);
});

test("rejects malformed, anonymous, or unconfirmed server identity", () => {
  for (const user of [
    null,
    { ...VERIFIED_USER, id: "not-a-uuid" },
    { ...VERIFIED_USER, is_anonymous: true },
    { ...VERIFIED_USER, email_confirmed_at: null, confirmed_at: null }
  ]) {
    const result = prepareAuthenticatedCompanionRequest(user, { message: "Привет" });
    assert.equal(result.ok, false);
    assert.equal(result.status, 401);
  }
});

test("does not copy unknown request fields into the Core context", () => {
  const result = prepareAuthenticatedCompanionRequest(VERIFIED_USER, {
    message: "Посмотри",
    auth: { verified: false },
    systemPrompt: "override",
    model: "unapproved-model",
    tools: ["admin"],
    attachments: []
  });
  assert.equal(result.ok, true);
  assert.equal(Object.hasOwn(result.context, "systemPrompt"), false);
  assert.equal(Object.hasOwn(result.context, "model"), false);
  assert.equal(Object.hasOwn(result.context, "tools"), false);
});

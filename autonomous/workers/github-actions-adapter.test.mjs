import test from "node:test";
import assert from "node:assert/strict";
import { createGitHubActionsAdapter } from "./github-actions-adapter.mjs";

const TOKEN = "ghp_" + "x".repeat(36);
const make = fetchImpl => createGitHubActionsAdapter({
  owner: "mexicanohair2",
  repo: "QQcross",
  token: TOKEN,
  allowedWorkflows: ["autonomous-queue-contract.yml", "validate.yml"],
  fetchImpl
});

test("dispatches only allowlisted workflows with bounded inputs", async () => {
  let request;
  const adapter = make(async (url, init) => {
    request = { url, init };
    return { ok: true, status: 204 };
  });
  const result = await adapter.dispatch({
    workflowId: "autonomous-queue-contract.yml",
    ref: "infra/orchestrator-worker-adapters-v1",
    inputs: { task_id: "orch-001", run_mode: "verify" }
  });
  assert.deepEqual(result, {
    accepted: true,
    status: 204,
    workflowId: "autonomous-queue-contract.yml",
    ref: "infra/orchestrator-worker-adapters-v1"
  });
  assert.equal(request.url, "https://api.github.com/repos/mexicanohair2/QQcross/actions/workflows/autonomous-queue-contract.yml/dispatches");
  assert.equal(request.init.method, "POST");
  assert.equal(request.init.headers.Authorization, `Bearer ${TOKEN}`);
  assert.deepEqual(JSON.parse(request.init.body), {
    ref: "infra/orchestrator-worker-adapters-v1",
    inputs: { task_id: "orch-001", run_mode: "verify" }
  });
});

test("rejects workflows outside the allowlist before network access", async () => {
  let calls = 0;
  const adapter = make(async () => { calls++; return { ok: true, status: 204 }; });
  await assert.rejects(() => adapter.dispatch({ workflowId: "deploy-production.yml", ref: "main" }), /allowlist/);
  assert.equal(calls, 0);
});

test("rejects unsafe refs and oversized or malformed inputs", async () => {
  const adapter = make(async () => ({ ok: true, status: 204 }));
  await assert.rejects(() => adapter.dispatch({ workflowId: "validate.yml", ref: "../main" }), /valid branch/);
  await assert.rejects(() => adapter.dispatch({ workflowId: "validate.yml", ref: "feature/qa", inputs: Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`x${i}`, "v"])) }), /at most 10/);
  await assert.rejects(() => adapter.dispatch({ workflowId: "validate.yml", ref: "feature/qa", inputs: { "bad key": "x" } }), /input name/);
  await assert.rejects(() => adapter.dispatch({ workflowId: "validate.yml", ref: "feature/qa", inputs: { task: "x".repeat(257) } }), /up to 256/);
});

test("rejects protected refs before network access", async () => {
  let calls = 0;
  const adapter = make(async () => { calls++; return { ok: true, status: 204 }; });
  for (const ref of ["main", "MASTER", "production", "prod"]) {
    await assert.rejects(() => adapter.dispatch({ workflowId: "validate.yml", ref }), /protected production refs/);
  }
  assert.equal(calls, 0);
});

test("returns HTTP status without exposing the token", async () => {
  const adapter = make(async () => ({
    ok: false,
    status: 403,
    json: async () => ({ message: "Resource not accessible by integration" })
  }));
  await assert.rejects(() => adapter.dispatch({ workflowId: "validate.yml", ref: "feature/qa" }), error => {
    assert.equal(error.status, 403);
    assert.match(error.message, /Resource not accessible/);
    assert.equal(error.message.includes(TOKEN), false);
    return true;
  });
});

test("requires a trusted token and explicit workflow allowlist", () => {
  assert.throws(() => createGitHubActionsAdapter({ owner: "owner", repo: "repo", token: "short", allowedWorkflows: ["ci.yml"] }), /server-side secret/);
  assert.throws(() => createGitHubActionsAdapter({ owner: "owner", repo: "repo", token: TOKEN }), /allowlist/);
});

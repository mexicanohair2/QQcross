# QQCross worker adapters and executor inventory

## GitHub Actions adapter

`github-actions-adapter.mjs` dispatches a workflow through the GitHub REST API. It requires a token supplied by a trusted server-side secret with `actions:write`, an explicit workflow allowlist, and a validated non-production branch/tag ref. Protected refs (`main`, `master`, `production`, `prod`) are rejected before network access. It never accepts arbitrary API URLs or workflows and never logs the credential.

Example server-side construction:

```js
const adapter = createGitHubActionsAdapter({
  owner: "mexicanohair2",
  repo: "QQcross",
  token: env.GITHUB_ACTIONS_DISPATCH_TOKEN,
  allowedWorkflows: ["autonomous-queue-contract.yml"]
});
await adapter.dispatch({
  workflowId: "autonomous-queue-contract.yml",
  ref: "infra/autonomous-task-queue-v1",
  inputs: { task_id: "orch-001", run_mode: "verify" }
});
```

The adapter is implemented and contract-tested, but **not configured or callable from a persistent worker yet**: no external dispatch token is provisioned. Do not put a personal token in source, issue comments, browser code, or a committed environment file.

## Executor inventory

`agents.json` is a timestamped capability snapshot, not live discovery. It distinguishes working GitHub Actions CI from external workflow dispatch and explicitly marks ChatGPT API, Claude API, and unprovisioned Replit worker execution unavailable/unverified.

Normal ChatGPT/Claude chat sessions are not treated as callable model APIs. Supabase and Cloudflare connected tools are available for limited control-plane inspection; production writes remain approval-gated.

## Tests

```sh
node --test autonomous/workers/github-actions-adapter.test.mjs
```

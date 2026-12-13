# Cloudlet Worker source snapshot

- Worker: `quantum-ai-chat-api`
- Captured: 2026-12-13
- Source: active deployed Cloudflare Worker, fetched read-only through the connected Cloudflare account.
- This file is a source snapshot for review and future tests. It is not a deployment instruction.
- No environment variable values, API keys, or Cloudflare secrets are included.
- Do not deploy this snapshot directly. First review it, add tests, reconcile the Cloudlet requirements, and use an explicitly approved deployment process.

## Companion Core request contracts

The experimental pure Companion Core boundary is in `companion-core.mjs`. Its contract tests are in `companion-core.test.mjs`. Run the complete local suite with:

```sh
node --test *.test.mjs
```

The module includes request validation, deterministic routing, and server-injected module orchestration. Search evidence is marked untrusted before Verification; module failures are isolated. It is currently isolated and is not wired into the Worker or deployed service.

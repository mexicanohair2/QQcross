# QQCross Companion — baseline audit

**Date:** 2026-12-13  
**Repository:** `mexicanohair2/QQcross`  
**Audited ref:** `main` at commit `826fbf9e507c0e2952d51bd1bcf70420d6efd0ec`  
**Audit branch:** `companion/baseline-audit-2026-12-13`

## Purpose

Record the verified starting point for the standalone QQCross Companion workstream. This is a repository and deployed-configuration inspection, not a claim that the Companion is complete or that live requests have been tested.

## Existing reusable components

| Component | Evidence | Current observed responsibility |
|---|---|---|
| Supabase Edge Function `qqcross-ai-turn` | `supabase/functions/qqcross-ai-turn/index.ts` | Authenticated AI question endpoint and scanword-opponent move generation. Calls OpenAI Chat Completions with a fixed `gpt-4.1-mini` model. |
| AI request quota | `consume_qqcross_ai_turn_limit` RPC and migration `20261107001000_qqcross_ai_turn_rate_limit.sql` | Per-user hourly request limiting (30 requests per hour). Ledger table and privileged RPC are not exposed to client roles. |
| Quantum AI chat Worker | Cloudflare Worker `quantum-ai-chat-api` | A deployed Worker was found through the connected Cloudflare account. Its deployed source was retrieved read-only. Uses Cloudflare Workers AI model `@cf/qwen/qwen3.8-27b`, a bound `AI` resource, an allowlisted QQCross origin, authenticated Supabase sessions, and a 30-second default model timeout. |
| Quantum AI quota Worker | `supabase/functions/qqcross-ai-neuron-quota/index.ts` | Authenticated balance/reserve/settle API for Quantum AI neuron accounting. Requires a confirmed, non-anonymous account. |
| Quantum AI client | `quantum-ai-chat.js`, `quantum-ai-chat.css` | Mobile-oriented chat UI, image attachment, connection status, quota display, and request handling. |
| Existing setup notes | `AI_SETUP.md` | Documents the OpenAI secret requirement for `qqcross-ai-turn`, anonymous sign-in for guest game use, and current rate limit. |
| Browser chat history | `quantum-ai-chat.js` | Stores up to 80 messages in browser `localStorage`, namespaced by user ID; sends up to the last 8 messages to the chat Worker. |

## Deployed Quantum AI Worker — verified source observations

- Cloudflare API reported Worker `quantum-ai-chat-api` deployed, with its workers.dev hostname enabled. The observed deployment was created on 2026-11-23; the currently observed version had 100% traffic allocation at audit time.
- The Worker has an `AI` resource binding and calls `env.AI.run(MODEL, ...)`; the selected model is hard-coded as `@cf/qwen/qwen3.8-27b`.
- The Worker supports text chat, image input (JPEG/PNG/WebP data URLs), and a model-invoked web-search tool. It caps the message history to 8 messages, total history text to 9,000 characters, individual messages to 1,800 characters, and request bodies to 2,000,000 characters.
- It reserves per-user daily neuron quota through the existing Supabase Edge Function, settles usage after a successful response, and attempts to refund failed turns. The quota tables and RPCs are service-role-only; client roles are explicitly denied access.
- The Worker authenticates the Supabase bearer token by calling the Supabase Auth user endpoint and rejects anonymous or unconfirmed accounts.
- Cloudflare reports Worker logs enabled and traces disabled.
- The Worker is **not** a durable-memory service. It receives recent conversation messages supplied by the browser. The browser's `localStorage` history is not cross-device, server-managed long-term memory, or a consent-controlled profile.
- The Cloudflare Worker source is deployed outside this GitHub repository. Its current source was inspected through the connected Cloudflare account; it has not yet been brought under version control in this repository.

## Verified gaps against the Companion specification

1. **No dedicated Companion subsystem found in the repository search.** The current code is split between the existing scanword AI Edge Function and the Quantum AI chat client/Worker.
2. **No server-side durable Companion memory was found in the inspected database migrations.** Browser `localStorage` is device/browser-local history, not account-synchronized long-term memory.
3. **No explicit memory consent, inspect/edit/delete workflow was found in the inspected chat client or deployed Worker.**
4. **No dedicated game-context contract for natural-language Companion dialogue was found.** The scanword opponent receives a constrained rack/questions payload, which is not the same as a read-only player/game context API.
5. **There are already two model integrations, but no provider-neutral adapter.** The scanword Edge Function uses OpenAI `gpt-4.1-mini`; the Quantum AI Worker uses Cloudflare Workers AI Qwen. Both are model-bound in their respective handlers.
6. **No verified Companion-level event integration was found.** There is no established read-only subscription/API contract for match completion, achievements, player progression, or clue assistance.
7. **Production request health is not yet verified.** Cloudflare confirms a deployed Worker configuration, but the live `/health` endpoint could not be independently reached through the available web check. Supabase Edge Function deployment state and production secrets were not inspected.

## Security and reliability observations

- The existing `qqcross-ai-turn` handler validates a Supabase bearer session before processing requests and keeps the OpenAI key server-side.
- It uses a service-role Supabase client only inside the Edge Function to call the per-user quota RPC. No service-role key is present in the inspected browser code.
- The same handler currently sends `Access-Control-Allow-Origin: *`. CORS is not authentication; the bearer-token check remains the relevant access control. A dedicated Companion endpoint should use an explicit allowed-origin policy where practical.
- The natural-language `ask` path validates question length (2–500 characters), but the inspected handler does not impose a total request-body byte limit before JSON parsing. A new endpoint should enforce one.
- The Quantum AI Worker uses an explicit origin allowlist, validates the Supabase user session, caps request size, bounds model history, and applies a timeout.
- The inspected Quantum AI client restores chat history from local storage and sends recent messages to the external Worker. This should not be described as protected server-side long-term memory.
- The existing quota SQL uses row locking for reservations/settlement, idempotent settlement, a daily per-user allowance, stale-reservation cleanup, and denies client-role access to quota ledgers. Reuse its quota service rather than introducing a second quota ledger, subject to further RPC review.
- Model-generated web-search requests are constrained to one supported tool call in the current Worker. The Companion must not expand this into arbitrary tool execution or game-state mutation.

## Architecture decisions for the next implementation stage

1. Keep Companion as a separate subsystem and do not replace the scanword opponent or existing Quantum AI flow.
2. Reuse Supabase Auth, the existing Supabase project, and the current neuron quota service where suitable.
3. Introduce a provider-neutral model adapter at the server boundary; do not expose provider keys to the browser. Existing OpenAI and Cloudflare/Qwen integrations are candidates for adapters, not proof that model switching is already implemented.
4. Keep game context read-only. The Companion may explain or recommend, but cannot mutate score, inventory, moves, match status, or rewards.
5. Separate conversation transcript retention from long-term memory. Store only explicitly permitted memory facts, with per-user access controls and user-facing inspect/edit/delete operations.
6. Treat all model output and client-supplied game context as untrusted. Validate context server-side and never execute model-generated commands directly.
7. Do not create duplicate quota tables or auth mechanisms before inspecting the existing quota SQL functions and deployed Worker contract.
8. Keep the existing Quantum AI service operational during Companion development; integrate behind a separate Companion API and UI entry point after tests pass.

## Next tasks

### P0 — continue repository and service audit
- Complete review of all quota SQL functions, grants, RLS, and failure/cleanup behavior.
- Verify Supabase Edge Function deployment state and required secrets without exposing secret values.
- Verify the live Worker health endpoint using an authenticated/appropriate HTTP check; inspect recent logs without exposing user prompts or secrets.
- Review existing Playwright test coverage and run it in an available CI/runtime; do not report tests as passed unless actually executed.
- Produce a current provider comparison for OpenAI and Cloudflare Workers AI, plus viable alternatives, including Russian quality, latency, cost, privacy/data handling, and structured-output support.

### P0 — implementation design
- Define the Companion request/response contract and read-only game-context schema.
- Define memory categories, consent states, retention limits, and user deletion semantics.
- Define server-side rate limits, per-user budget accounting, request-size limits, timeouts, retry policy, and observability fields.
- Decide whether Companion chat should use the existing Cloudflare Worker through a provider adapter or a separate Edge Function after measuring deployment, latency, and cost constraints.
- Only then add the smallest set of migrations and Edge Functions required.


## Additional Supabase project and quota review (2026-12-13)

### Project availability

- Supabase Management API reports project `QQCross` (`lzpkronttfzbubbfggsb`, region `eu-west-1`) status **INACTIVE**.
- Database version metadata is available, but database introspection and migration-list calls time out or report that the database is not accessible.
- Supabase Management API lists two Edge Functions as `ACTIVE` metadata records:
  - `qqcross-ai-neuron-quota`, version 2, `verify_jwt=false`.
  - `qqcross-ai-turn`, version 5, `verify_jwt=true`.
- Function metadata being ACTIVE does not establish that the paused project's runtime dependencies or database calls currently work. Do not claim production request health.
- Supabase security checks are unavailable because the project is inactive; the empty issue list is not a clean security assessment.
- No attempt was made to restore/resume the project. Resuming may restart compute and incur billing; this requires explicit user authorization.

### Existing quota SQL review

Reviewed migrations:
- `20261107001000_qqcross_ai_turn_rate_limit.sql`
- `20261122010550_qqcross_ai_per_player_neuron_quotas.sql`
- `20261122010722_fix_qqcross_ai_neuron_balance_and_settlement.sql`
- `20261122010915_deny_client_access_to_ai_neuron_ledgers.sql`
- `20261123003600_release_stale_qqcross_ai_neuron_reservations.sql`

Findings:
- Hourly AI turn usage is stored per user and limited to 30 requests per hour; its table has RLS enabled and no client table grants. The consuming RPC is executable only by `service_role`.
- Quantum AI has a daily 10,000-neuron per-user allowance, a separate reservation ledger, and row-locked reservations/settlements.
- Quota ledger tables have RLS enabled, explicit deny policies for `anon` and `authenticated`, and table grants limited to `service_role`.
- Privileged quota RPC execution is revoked from public/client roles and granted to `service_role`.
- Settlement is idempotent and charges no more than the reservation. Stale pending reservations older than three minutes are released by a service-role-only cleanup RPC.
- The deployed quota Edge Function sets `verify_jwt=false`, but performs its own Supabase `auth.getUser(token)` check and rejects anonymous/unconfirmed accounts. This is intentional custom authentication, not an unauthenticated endpoint.
- No additional quota ledger is needed for Companion. A separate Companion request cap may be added later without duplicating neuron balance accounting.


### Existing test coverage

- The repository contains `tests/quantum-ai.spec.js`, configured under the root Playwright suite for desktop Chromium and Pixel 7 mobile Chromium.
- The current test mocks the Cloudflare Worker routes and checks the existing Quantum AI UI behavior when a chat turn returns a timeout/error. It does not call the deployed model or verify live inference, durable memory, consent, cross-user access, or Companion game context.
- Root `package.json` declares `@playwright/test` 1.65.0 and `test:e2e` / `test:e2e:mobile` scripts. The Playwright web server starts `scripts/serve-static.cjs`.
- Test files and configuration were inspected; tests were **not executed** in this audit session.


### Important integration caveat

The current Quantum AI quota function requires confirmed, non-anonymous email accounts. This is stricter than the general QQCross guest-game session model. Companion must not silently bypass that requirement. A guest Companion mode, if ever needed, requires an explicit low-risk quota/privacy policy and server-side enforcement.


## Verification status

- Repository files inspected: **yes**.
- Cloudflare Worker deployment configuration inspected: **yes**.
- Deployed Cloudflare Worker source retrieved read-only: **yes**.
- Branch created: **yes**.
- Companion code changed: **no**.
- Database migrations applied: **no**.
- Supabase project status: **INACTIVE**; database calls unavailable.
- Supabase Edge Function metadata: both existing functions listed ACTIVE (versions 2 and 5); runtime health unverified.
- Live Worker health endpoint: **not verified**.
- Existing quota SQL migrations reviewed: **yes**.
- Automated tests executed: **no**.
- Companion API/memory/security design document created: **yes**.
- Production Companion readiness: **not established**.

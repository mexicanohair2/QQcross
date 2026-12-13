# QQCross Companion — baseline audit

**Date:** 2026-12-13  
**Repository:** `mexicanohair2/QQcross`  
**Audited ref:** `main` at commit `826fbf9e507c0e2952d51bd1bcf70420d6efd0ec`  
**Branch:** `companion/baseline-audit-2026-12-13`

## Purpose

Record the verified starting point for the standalone QQCross Companion workstream. This is a repository inspection, not a claim that the Companion is deployed or operational.

## Existing reusable components

| Component | Evidence | Current observed responsibility |
|---|---|---|
| Supabase Edge Function `qqcross-ai-turn` | `supabase/functions/qqcross-ai-turn/index.ts` | Authenticated AI question endpoint and scanword-opponent move generation. Calls OpenAI Chat Completions with a fixed `gpt-4.1-mini` model. |
| AI request quota | `consume_qqcross_ai_turn_limit` RPC called by `qqcross-ai-turn` | Per-user hourly request limiting for the existing AI endpoint. |
| Quantum AI quota Worker | `supabase/functions/qqcross-ai-neuron-quota/index.ts` | Authenticated balance/reserve/settle API for Quantum AI neuron accounting. Requires a confirmed, non-anonymous account. |
| Quantum AI client | `quantum-ai-chat.js`, `quantum-ai-chat.css` | Mobile-oriented chat UI, image attachment, connection status, quota display, and request handling. |
| Existing setup notes | `AI_SETUP.md` | Documents the OpenAI secret requirement for `qqcross-ai-turn`, anonymous sign-in for guest game use, and current rate limit. |
| Browser chat history | `quantum-ai-chat.js` | Stores up to 80 messages in browser `localStorage`, namespaced by user ID; sends up to the last 8 messages to the chat Worker. |

## Verified gaps against the Companion specification

1. **No dedicated Companion subsystem found in the repository search.** The current code is split between the existing scanword AI Edge Function and the Quantum AI chat client.
2. **No server-side durable Companion memory was found in the inspected initial database migration.** Browser `localStorage` is device/browser-local history, not account-synchronized long-term memory.
3. **No explicit memory consent, inspect/edit/delete workflow was found in the inspected chat client.**
4. **No dedicated game-context contract for natural-language Companion dialogue was found.** The scanword opponent receives a constrained rack/questions payload, which is not the same as a read-only player/game context API.
5. **The existing OpenAI Edge Function is model-bound.** The provider and model are embedded in the handler rather than behind a provider-neutral adapter.
6. **The Quantum AI chat backend is external to this repository.** The client calls `https://quantum-ai-chat-api.qq-ai-cloud.workers.dev`; the Worker implementation was not available in the inspected repository files, so its server-side controls, provider selection, data retention, and deployment state remain unverified.
7. **No evidence in this audit proves that the external Worker, Supabase Edge Functions, or production secrets are currently deployed and healthy.** Repository presence and a client-side health-check implementation do not prove live service availability.

## Security and reliability observations

- The existing `qqcross-ai-turn` handler validates a Supabase bearer session before processing requests and keeps the OpenAI key server-side.
- It uses a service-role Supabase client only inside the Edge Function to call the per-user quota RPC. No service-role key is present in the inspected browser code.
- The same handler currently sends `Access-Control-Allow-Origin: *`. CORS is not authentication; the bearer-token check remains the relevant access control. A dedicated Companion endpoint should use an explicit allowed-origin policy where practical.
- The natural-language `ask` path validates question length (2–500 characters), but the inspected handler does not impose a total request-body byte limit before JSON parsing. A new endpoint should enforce one.
- The inspected Quantum AI client restores chat history from local storage and sends recent messages to the external Worker. This should not be described as protected server-side long-term memory.
- The existing quota Worker validates the user session and checks confirmed-account status before quota operations. Its quota reservation design may be reusable only after reviewing its SQL RPCs and Worker implementation.

## Architecture decisions for the next implementation stage

1. Keep Companion as a separate subsystem and do not replace the scanword opponent or existing Quantum AI flow.
2. Reuse Supabase Auth and the existing Supabase project where suitable.
3. Introduce a provider-neutral model adapter at the server boundary; do not expose provider keys to the browser.
4. Keep game context read-only. The Companion may explain or recommend, but cannot mutate score, inventory, moves, match status, or rewards.
5. Separate conversation transcript retention from long-term memory. Store only explicitly permitted memory facts, with per-user access controls and user-facing inspect/edit/delete operations.
6. Treat all model output and client-supplied game context as untrusted. Validate context server-side and never execute model-generated commands directly.
7. Do not create duplicate quota tables or auth mechanisms before inspecting the existing quota SQL functions and external Worker.

## Next tasks

### P0 — continue repository and service audit
- Inspect all migrations for existing AI quota tables/RPCs and their grants/RLS.
- Inspect the Cloudflare Worker source/configuration through the connected Cloudflare account or obtain a verified source export.
- Verify Supabase Edge Function deployment state and required secrets without exposing secret values.
- Review existing Playwright test coverage and run it in an available CI/runtime; do not report tests as passed unless actually executed.
- Produce a provider comparison for current model APIs, including Russian quality, latency, cost, privacy/data handling, and structured-output support.

### P0 — implementation design
- Define the Companion request/response contract and read-only game-context schema.
- Define memory categories, consent states, retention limits, and user deletion semantics.
- Define server-side rate limits, per-user budget accounting, request-size limits, timeouts, retry policy, and observability fields.
- Only then add the smallest set of migrations and Edge Functions required.

## Verification status

- Repository files inspected: **yes**.
- Branch created: **yes**.
- Companion code changed: **no**.
- Database migrations applied: **no**.
- Edge Functions deployed: **not verified**.
- External Cloudflare Worker health: **not verified**.
- Automated tests executed: **no**.
- Production Companion readiness: **not established**.

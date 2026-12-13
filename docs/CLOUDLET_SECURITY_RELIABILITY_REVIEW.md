# Cloudlet — security and reliability review

Status: source review on isolated branch; not a production penetration test.  
Review date: 2026-12-13.

## Scope reviewed

- Cloudflare Worker snapshot: `cloudflare/quantum-ai-chat-api/worker.mjs`
- Supabase quota Edge Function on `main`: `supabase/functions/qqcross-ai-neuron-quota/index.ts`
- Neuron quota migrations on `main`
- Existing browser client: `quantum-ai-chat.js`

## Confirmed controls

1. Worker validates the Supabase access token against `/auth/v1/user` before chat and balance operations.
2. Anonymous and unconfirmed-email users are rejected by both Worker and quota Edge Function.
3. Quota Edge Function independently validates the bearer token and derives the user ID from the verified Supabase user; it does not trust a caller-provided user ID.
4. Service-role credentials are read from server environment and used only inside the Edge Function.
5. Quota ledger tables have RLS enabled and direct anon/authenticated table privileges revoked in the reviewed migrations.
6. Quota RPCs are restricted to `service_role` in the reviewed migrations.
7. Worker bounds request size, message count, message length, image data URL size, model completion tokens, search result count, and search duration.
8. Failed model turns are settled with zero charged neurons; settlement is retried once for transient errors.
9. Search output is explicitly wrapped and described as untrusted external data before the synthesis model call.
10. Browser client stores a bounded history locally (up to 80 messages) and sends only the last eight messages per turn.

## Changes made on the isolated branch

- Added a 10-second AbortController timeout to Worker calls to Supabase Auth and the neuron quota Edge Function.
- Added a regression assertion that quota requests carry an AbortSignal.
- CI workflow completed successfully after this change (run #7, worker-tests job: success).

## Findings and residual risks

### R1 — Legacy identity and product naming

The reviewed Worker and browser client still identify themselves as `Quantum-AI`. This is a legacy runtime surface, not the approved Cloudlet product architecture. Do not copy its branding or treat it as the final Companion Core.

**Action:** introduce Cloudlet naming at the UI/API boundary only when the replacement integration is ready; avoid a cosmetic rename that leaves parallel AI systems.

### R2 — Browser-only chat history

The existing client stores up to 80 messages in `localStorage`, keyed by user ID. This is not synchronized history and is not durable memory. Browser storage can be cleared or accessed by scripts running in the same origin.

**Action:** move history to owner-scoped server storage after the Supabase schema and RLS are verified. Keep durable memory separate and explicitly reviewable.

### R3 — No explicit request-frequency throttle in this Worker path

The Worker uses daily neuron reservations, but the reviewed Worker request path does not invoke the existing hourly turn-limit RPC. A daily quota limits total model consumption, but it is not equivalent to a short-window request-frequency limit.

The existing `consume_qqcross_ai_turn_limit` RPC is used by `qqcross-ai-turn` for game turns and its in-game ask mode. Reusing it for Cloudlet would couple companion traffic to the game's hourly allowance and could consume the player's game quota.

**Action:** prefer a separate Cloudlet request-frequency limiter, independent from game-turn accounting and the daily neuron ledger. The exact threshold and whether to include an IP-level abuse guard remain product/security decisions; do not invent a limit or silently reuse the game quota.

### R4 — Search results are snippets, not source verification

Tavily results are capped and URL-scheme filtered, but the Worker does not fetch and independently inspect the source pages. Search metadata is returned to the client.

**Action:** keep source verification as a separate module; distinguish search snippets from independently verified claims and surface publication dates/uncertainty.

### R5 — External service timeout coverage

The Worker now bounds Supabase Auth and quota fetches at 10 seconds, model inference at a configured maximum of 45 seconds, and Tavily search at 12 seconds. The browser has a 90-second request timeout. These are separate limits; monitor end-to-end behavior and ensure the client timeout remains above the maximum expected server execution time.

### R6 — Quota settlement caps charge at reservation

The SQL settlement function charges `least(actual_neurons, reserved_neurons)`. This prevents a charge exceeding the reservation but can undercharge if actual usage exceeds the estimate. The current Worker estimate reserves for two maximum completions and image allowance, but the provider's actual token accounting should be validated against production usage metadata before changing settlement semantics.

**Action:** collect non-sensitive aggregate telemetry for estimated versus actual usage and alert on reservation overruns. Do not silently change quota semantics.

## Not verified

- Live Cloudflare deployment source matches the repository snapshot.
- Worker secrets and environment values are correctly configured.
- Supabase production policies and migrations match repository history.
- Real-world request timeout behavior and provider usage accounting.
- Cross-user isolation through live RLS integration tests.
- Penetration testing, fuzzing, or independent external security assessment.

## Next actions

1. Confirm the intended development Supabase project is active and inspect its migration inventory.
2. Decide the Cloudlet rate-limit policy and whether to reuse the existing hourly turn limiter.
3. Add database-level RLS and ownership tests before any history/memory migration.
4. Build a source-verification contract for Search and Knowledge modules.
5. Keep the existing Worker isolated until Cloudlet Core has a reviewed integration plan.

## Q-01 — repeated settlement response mismatch

See `docs/CLOUDLET_QUOTA_SETTLEMENT_IDEMPOTENCY_REVIEW.md`. The first settlement caps the ledger charge at the reservation, while the idempotent retry branch can report the uncapped raw actual usage as `charged_neurons`. This does not demonstrate duplicate charging; it is a response/accounting consistency defect. Proposed SQL correction and required DB regression cases are documented but not applied because the connected Supabase project was observed as INACTIVE.

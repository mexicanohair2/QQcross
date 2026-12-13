# Cloudlet — current engineering handoff

Updated: 2026-12-13  
Repository: `mexicanohair2/QQcross`  
Working branch: `cloudlet/p0-audit-baseline`  
Production/main: not modified by this workstream.

## Product scope

This workstream owns Cloudlet, the single QQCross AI companion. It does not own the scanword generator, dictionary, or game infrastructure. Do not revive a separate QQ AI product. Existing Quantum-AI-named Worker/client code is treated as a legacy runtime to audit and potentially adapt behind Cloudlet contracts, not as the final product identity.

## Current target architecture

QQCross mobile UI -> authenticated Cloudlet API -> Companion Core -> optional modules:
- Dialogue and context
- Personality policy
- Memory (separate from history)
- Search and evidence verification
- Education
- Vision
- server-side model adapter

Supabase stores authenticated conversation history and durable memory with owner-scoped RLS. External content and uploaded documents are untrusted. Cloudlet has no authority to mutate game state, purchases, inventory, ratings, or matches.

## Confirmed work completed

1. Audited the existing Cloudflare Worker snapshot and Supabase quota Edge Function source.
2. Captured the Worker source on this isolated branch for reproducible review; it is not a deployment artifact.
3. Added a Node.js unit-test workflow.
4. Fixed the test request authorization fixture.
5. Added an explicit untrusted-data boundary for search results before synthesis.
6. Added 10-second AbortController timeouts for Worker outbound Supabase Auth and quota calls.
7. Added unit tests for message normalization, reservation estimates, successful chat, web search, refund behavior, malformed images, origin rejection, missing bearer token, unconfirmed accounts, and timeout-signal wiring.
8. Designed Memory Engine tables and owner-isolation requirements; no migration applied.
9. Designed Companion Core module contracts.
10. Defined personality, education, and mobile UI specifications.
11. Recorded security and reliability findings, including rate-limit separation and reservation accounting risk.
12. Defined the 15 specialist work roles. Twelve roles were activated for scoped design/review work in this assistant/tool session; no independent model instances were launched.

## Key files

- `docs/CLOUDLET_P0_AUDIT.md`
- `docs/CLOUDLET_SECURITY_RELIABILITY_REVIEW.md`
- `docs/CLOUDLET_MULTI_AGENT_OPERATING_MODEL.md`
- `docs/CLOUDLET_MEMORY_ENGINE_DESIGN.md`
- `docs/CLOUDLET_COMPANION_CORE_DESIGN.md`
- `docs/CLOUDLET_WORKER_CORE_INTEGRATION_CONTRACT.md`
- `docs/CLOUDLET_PERSONALITY_POLICY.md`
- `docs/CLOUDLET_EDUCATION_MODULE_DESIGN.md`
- `docs/CLOUDLET_MOBILE_UI_SPEC.md`
- `cloudflare/quantum-ai-chat-api/worker.mjs`
- `cloudflare/quantum-ai-chat-api/worker.test.mjs`
- `cloudflare/quantum-ai-chat-api/README.md`
- `cloudflare/quantum-ai-chat-api/TESTING.md`
- `.github/workflows/cloudlet-worker-tests.yml`

## Verification

- GitHub Actions run #7: Worker tests job succeeded after adding bounded Supabase outbound requests.
- GitHub Actions run #8: Worker tests job succeeded after adding origin/auth/account-gate tests.
- GitHub Actions run #9: Worker tests job succeeded after adding the assertion that Supabase Auth calls receive an AbortSignal.
- The current Worker test file contains 11 test cases. Unit tests are mocked. No live Supabase, deployed Worker, real model, or production search test has been performed.

## Findings and blockers

1. Connected Supabase project was observed as INACTIVE. Do not restore or mutate it without explicit user authorization. Database introspection and live RLS validation remain blocked.
2. Existing browser chat client stores up to 80 messages in localStorage and sends the last eight to the Worker. This is neither server-synced history nor durable memory.
3. Existing hourly turn limiter is used by the game AI Edge Function for game turns and its in-game ask mode. Cloudlet should have a separate limiter to avoid consuming game allowance.
4. Search returns snippets and metadata; independent source-page verification is not implemented.
5. Settlement SQL caps charge at reserved neurons. Measure production estimate-versus-actual usage before changing accounting.
6. Existing browser request timeout is 90 seconds; worst-case server-side call chain may exceed this. Align end-to-end timeouts before rollout.
7. Live Cloudflare deployment equivalence, secrets, environment configuration, and production DB state have not been verified.

## Exact next tasks

### P0 — finish audit and safeguards
1. Refresh CI run #9 and resolve any test failure.
2. Review request timeout budget end-to-end; avoid client abort before server settlement completes.
3. Design a dedicated Cloudlet request-frequency limiter independent from the game AI limiter and daily neuron ledger.
4. Add explicit test coverage for retry/idempotency and concurrent reservations.

### P1 — prepare implementation
5. Once the intended Supabase development project is active and authorized for inspection, inspect live migration inventory and schema.
6. Reconcile Memory Engine design against actual schema; then add a migration on this branch with RLS and ownership tests.
7. Build Companion Core as a pure, mockable router before connecting model providers.
8. Integrate the legacy Worker only through a stable Cloudlet API adapter after contracts and safety tests pass.

## Safety and change-control

- Do not merge to `main`, deploy Worker code, apply Supabase migrations, restore an inactive project, rotate secrets, or modify production without explicit authorization.
- Do not claim tests passed unless the current CI run confirms it.
- Do not claim 15 independent agents were launched; report role-based contributions accurately.

## Companion Core implementation update (2026-12-13)

- Added `cloudflare/quantum-ai-chat-api/companion-core.mjs`: pure request validation, deterministic capability routing, image attachment allowlisting, and specialist result-envelope validation.
- Added `cloudflare/quantum-ai-chat-api/companion-core.test.mjs`: 12 focused contract tests.
- Updated CI and TESTING.md to run all `*.test.mjs` files rather than only the legacy Worker tests.
- GitHub Actions run #16 completed successfully: **23 tests passed, 0 failed** (12 Companion Core tests + 11 Worker tests).
- The core is not connected to the existing Worker or UI. It is not a deployed API and does not yet perform JWT verification, DB access, memory/history persistence, module execution, or idempotency.

## Companion Core orchestration update (2026-12-13)

- Added `executeCompanionModules` with allowlisted capability execution, fixed ordering, safe partial failures, and explicit untrusted Search evidence passed to Verification.
- Added tests for selected-module execution, search-to-verification trust boundary, skipped verification when search is unavailable, isolated module failures, missing modules, and malformed module registry.
- GitHub Actions run #22 completed successfully: **28 tests passed, 0 failed** (17 Companion Core tests + 11 Worker tests).

## Quota accounting follow-up (2026-12-13)

- Added two Worker regression tests: transient settlement retry uses the same reservation ID and actual usage payload; denied reservation prevents model execution and settlement.
- GitHub Actions run #24 passed **30 tests, 0 failed** (17 Companion Core + 13 Worker).
- Source review found a repeated-settlement response inconsistency: the first settlement caps the ledger charge at the reserved amount but stores raw actual usage; the repeated-settlement branch may return raw usage as `charged_neurons`. A correction proposal and database regression cases are documented in `docs/CLOUDLET_QUOTA_SETTLEMENT_IDEMPOTENCY_REVIEW.md`.
- No SQL or database change was applied. Concurrency and row-lock behavior remain unverified against a live database.

## Rate-limit architecture update (2026-12-13)

- Added `docs/CLOUDLET_RATE_LIMIT_DESIGN.md`.
- Proposed an authenticated per-user sliding-window limiter, independent from game AI turn accounting and daily neuron reservations.
- Specified duplicate request handling, a separate request lifecycle/idempotency record, safe retry-after errors, concurrency requirements, and required database/API tests.
- Numeric thresholds remain intentionally unset pending product/security decisions.
- No SQL, Edge Function, database, or production setting was changed.

## Latest verified test baseline

- GitHub Actions run #24: **30 passed, 0 failed**.
- Breakdown: 17 Companion Core tests and 13 Worker tests.
- Latest implementation commit under test: `a5c2c20eab20c0c436156f334d8d41d36417d93f`.
- Later changes in this branch are documentation-only.

## Current prioritized next work

1. Preserve the quota settlement response finding Q-01 and prepare a reviewed SQL patch only after the intended Supabase development environment is active.
2. Build disposable-database tests for concurrent reservations and repeated settlements; do not infer database concurrency correctness from mocked Worker tests.
3. Add a request lifecycle/idempotency adapter and dedicated rate-limit RPC only after Supabase schema and migration history are available.
4. Implement a server adapter that derives verified identity from JWT and passes that identity to the pure Companion Core; never accept the Core's `auth.verified` marker from raw client JSON.
5. Connect module adapters incrementally behind feature flags; keep the existing Worker and UI unchanged until contract, security, and regression tests pass.

The existing Supabase INACTIVE blocker and no-production-change rule remain in force.


## Server authentication boundary follow-up (2026-12-13)

- Re-reviewed the current Worker route: both `/api/chat` and `/api/balance` call `authenticatePlayer` before quota or model work.
- Authentication is delegated to the Supabase Auth `GET /auth/v1/user` endpoint with the incoming Bearer token. The Worker does not decode an untrusted client JWT payload or accept a client-supplied user ID.
- Hardened the authenticated user response check: the returned `user.id` must be a UUID, the account must not be anonymous, and email confirmation must be present.
- Added three Worker tests: malformed identity is rejected before quota access; Supabase Auth rejection of malformed/expired/wrong-audience token cases blocks quota access; a valid UUID from Supabase Auth is used while client-supplied identity is ignored.
- Latest commits: Worker validation `85cdc57d945c600b553dc25c0550144386025766`; auth-boundary tests `5a8ae27a36c0015a8a620bfd54d186e5a70da633`.
- CI lookup for the test commit returned no workflow run. Therefore these new tests are committed but **not yet CI-verified**. The previously verified 30/30 result applies to the earlier code baseline only.
- These tests mock Supabase Auth responses; they verify the Worker boundary and delegation contract, not Supabase's real cryptographic JWT validation, expiry handling, issuer/audience policy, or live project behavior.
- Companion Core is still not wired into the Worker route. The next implementation step is a narrow server-only adapter that takes the identity returned by `authenticatePlayer`, maps it into the Core's internal authenticated context, and never reads identity/capability flags from request JSON. It must remain isolated from the existing legacy chat path until regression tests pass.


## Companion server adapter follow-up (2026-12-13)

- Added `cloudflare/quantum-ai-chat-api/companion-server-adapter.mjs`.
- The adapter accepts a server-verified Supabase user object and a request body, re-checks UUID/non-anonymous/confirmed-account properties, and constructs the internal Core auth context from the server identity only.
- It copies only the Core's allowed request fields. Client `auth`, `userId`, `capabilities`, model, tools, and system-prompt override fields are ignored.
- Added `companion-server-adapter.test.mjs` with four tests covering valid mapping, identity/capability spoofing, invalid server identity, and unknown-field stripping.
- The adapter is a pure server-side mapping helper. It does **not** itself validate a JWT, and it is not yet called by the Worker route. The required call chain is: Worker request -> `authenticatePlayer` -> Supabase Auth `/auth/v1/user` success -> adapter -> Companion Core. Integration remains gated until request-contract translation, persistence/quota behavior, and regression tests are designed and verified.
- At the time this section was first written, CI lookup had not yet surfaced a run. This was superseded by the successful run #28 recorded in the later CI verification update below.


## Worker-to-Core integration contract review (2026-12-13)

- The pure Core/adapter contract and the legacy Worker request contract are not yet wire-compatible.
- The adapter expects a single `message`, optional `conversationId`, `locale`, and attachment metadata objects containing `id`, `mimeType`, and `sizeBytes`.
- The current Worker route accepts `messages` (a user/assistant history array) and optional inline `imageDataUrl`; it does not currently create attachment records or pass the adapter's expected request shape.
- Do not pass raw Worker JSON directly to the adapter or bypass existing quota settlement. A dedicated Cloudlet endpoint or an explicit, tested translation layer is required, with clear history ownership, attachment storage/authorization, quota reservation/settlement, request idempotency, and response compatibility.
- No integration code was changed. The legacy `/api/chat` route and UI remain untouched.


## Worker/Core integration contract baseline (2026-12-13)

- Added `docs/CLOUDLET_WORKER_CORE_INTEGRATION_CONTRACT.md` as a design-only contract for a future text-only `POST /api/companion/chat` route.
- The legacy `POST /api/chat` remains unchanged; do not silently repurpose its `messages`/inline `imageDataUrl` request shape.
- Contract separates authentication, server-owned history, request idempotency, daily neuron quota, request-frequency limiting, module execution, and attachment storage.
- First slice is text-only; Vision/attachments remain disabled until private storage ownership checks and signed access are implemented.
- Core's current capability routing is an intent hint, not a permission grant. Only server-injected module handlers may execute.
- No Worker/frontend/DB code changed in this stage. No Supabase recovery, migration, production deployment, or `main` modification.
- Next: design the pure Worker orchestration adapter and test matrix for the text-only endpoint, explicitly preserving the existing neuron reservation/settlement lifecycle. Do not implement the route until idempotency and persistence dependencies are resolved.


## CI verification update (2026-12-13)

- The earlier conclusion that the workflow had to exist on `main` was incorrect. GitHub Actions successfully ran the workflow defined on the pushed `cloudlet/**` branch; adding the workflow to `main` is not required for branch push testing.
- Run #28, ID `49054289592`, checked out exact commit `26212082da666db9645335bb2120f794d4b4ba75` from `cloudlet/p0-audit-baseline`.
- Job `worker-tests`, ID `150890421768`, completed successfully on Node.js `22.23.5`.
- The log confirms **37 tests passed, 0 failed, 0 skipped**: 17 Companion Core, 4 Companion server adapter, and 16 Worker tests.
- This verifies the code at commit `26212082...` with mocked external services. It does not verify live Supabase JWT behavior, database concurrency/RLS, Cloudflare deployment, production configuration, or real model/search integrations.
- The later branch tip `e4e4b58bb8412bdc24b73ab1449645d03533ff4d` is documentation-only relative to the tested code paths; the workflow path filters therefore did not create a new run for that docs-only update.
- The workflow remains branch-scoped and is intentionally not added to `main`. No production, main-branch, or Supabase changes were made.

## Worker orchestration design update (2026-12-13)

- Expanded `docs/CLOUDLET_WORKER_CORE_INTEGRATION_CONTRACT.md` with a reviewed dependency contract, ordered lifecycle, crash-recovery semantics, dialogue synthesis boundary, response/failure behavior, and a 17-case adapter test matrix.
- Design keeps authentication in the Worker, Core preparation in the server adapter, and persistence/idempotency/quota/provider operations behind trusted injected dependencies.
- Important newly explicit blocker: current quota reservation does not accept a request idempotency key. A crash after reserve succeeds but before the reservation ID is saved can otherwise create a second reservation on retry. Gate B must make reserve idempotent by `(user_id, request_id)` or make reservation and lifecycle claim atomic.
- Another hard boundary: Companion Core currently routes/executes specialist modules but does not generate a final assistant reply. A separate trusted `dialogue.generate` provider contract is required; specialist module results must not be presented as the chat response.
- Durable candidate response must be saved before quota settlement; retries in settlement-pending state must resume settlement with the same reservation and must never invoke the model again.
- This is documentation/design only. No Worker/Core runtime, tests, frontend, database, Supabase, Cloudflare deployment, or `main` branch changed. No new CI run was triggered or claimed.
- Next: independently audit the existing quota Edge Function and migration for whether request-key idempotent reservation can be added safely, and prepare a DB-side design/test specification. This remains blocked from implementation until the intended Supabase development project is active and authorized for inspection.

## Quota request-idempotency source audit (2026-12-13)

- Added `docs/CLOUDLET_QUOTA_REQUEST_IDEMPOTENCY_DESIGN.md` after reviewing the quota Edge Function and the three relevant quota migrations.
- New finding Q-02: `reserve_qqcross_ai_neurons(p_user_id, p_neurons)` creates a fresh UUID reservation on every successful call and has no request key. The daily usage row lock prevents over-allocation but does not deduplicate retries for the same logical request.
- Confirmed crash window: reserve can commit before the Worker persists its reservation ID; retry then creates another reservation. This is a safe-retry blocker, not proof of duplicate neuron charges.
- Additional cleanup risk: the existing stale-reservation RPC releases all pending reservations older than three minutes without checking an active Cloudlet request lease or settlement-pending response. Cloudlet needs lifecycle-aware cleanup/recovery; legacy cleanup behavior must remain compatible.
- Existing settlement by reservation ID is designed to be idempotent through row locking/status checks; the repeated-settlement capped-charge response correction is present in the source migration. Neither property has been exercised against a live database in this workstream.
- The quota Edge Function currently forwards only the neuron amount to reserve; it does not accept or pass requestId. RLS denies direct client access to the ledger tables; privileged operations use the service-role RPC path.
- Source review only: no live schema introspection, no SQL execution, no migration, no Edge Function deployment, no tests against Postgres, no Worker/UI change, and no main/production change.
- Next: write a precise additive migration/RPC design that preserves legacy reservation calls, introduces atomic request-key reservation and lifecycle-aware stale recovery, and specifies concurrency/UTC rollover tests. Keep it proposal-only until the intended Supabase development project is active and authorized for inspection.

## Additive quota migration design update (2026-12-13)

- Added `docs/CLOUDLET_QUOTA_ADDITIVE_MIGRATION_SPEC.md` as a proposal-only database design. No executable SQL was committed.
- The design preserves the legacy quota RPC signatures and legacy `/api/chat` behavior; Cloudlet gets additive lifecycle and request-key reservation primitives.
- Refined reservation uniqueness to `(user_id, cloudlet_request_id, cloudlet_attempt)`: duplicate deliveries in one attempt converge on one reservation, while a confirmed retryable provider failure may advance to a new attempt only after the previous reservation is settled at zero.
- Added lease fencing requirements so stale Workers cannot persist responses or settle after losing ownership. A lease must not be stolen while a prior provider execution may still be active.
- Identified required legacy cleanup compatibility change: legacy cleanup must target only rows with no Cloudlet request link; Cloudlet-linked cleanup must inspect lifecycle/lease state and never release settlement-pending or completed work.
- Added UTC rollover, concurrent retry, daily-cap, cross-user isolation, RLS/grant, stale-cleanup, and legacy regression scenarios.
- Source-only design review. No live Supabase schema inspection, SQL execution, migration, Edge Function/Worker/frontend change, database test, CI run, deployment, or main-branch change. Supabase remains previously observed INACTIVE; no recovery was attempted.
- Next: independently review the state machine and RPC transaction/lock ordering, then prepare a migration implementation checklist with explicit preflight queries. Actual implementation remains blocked on an active, authorized development database and schema reconciliation.

## Quota transaction/lock-order review (2026-12-13)

- Reviewed the additive quota state machine after introducing attempt-scoped reservation uniqueness.
- Added a transaction lock-order section to `docs/CLOUDLET_QUOTA_ADDITIVE_MIGRATION_SPEC.md`: Cloudlet lifecycle -> reservation -> per-day quota row; legacy cleanup is restricted to unlinked reservations; avoid any path that locks quota rows and then waits for a Cloudlet lifecycle row.
- Clarified that the atomic claim-and-reserve transaction must create lifecycle and reservation together; candidate response plus settlement_pending must be atomic; retry after settlement outage resumes from persisted candidate data.
- Removed the unused accepted state from the proposed lifecycle status set: the initial atomic claim enters processing directly.
- Documented unresolved decisions instead of guessing: request-hash canonicalization, response retention/deletion, timeout ambiguity and lease duration, retryable failure classification, usage estimation, quota-denied retry semantics, and whether settlement needs a shared internal helper.
- This remains source/design review only. No Postgres execution, SQL, live schema inspection, tests, CI, deployment, Edge Function/Worker/frontend change, or main-branch change.
- Next: prepare a preflight inspection checklist and an implementation review checklist that can be used once the intended development Supabase project is active and read-only inspection is authorized.

## Supabase preflight checklist prepared (2026-12-13)

- Added `docs/CLOUDLET_SUPABASE_QUOTA_PREFLIGHT_CHECKLIST.md`.
- Contains read-only SQL for database identity/version, migration history, quota schema/constraints/indexes, RLS/policies/grants, RPC definitions/owners/execute privileges, triggers, and aggregate-only ledger state.
- Includes repository-to-live-schema reconciliation, implementation PR gates, and explicit stop conditions.
- Queries are preparation only and have not been executed. No project activation/recovery, live inspection, SQL mutation, migration, or database test occurred.
- Immediate next step when authorized: confirm the intended development Supabase project is active and read-only inspection is permitted; then execute the checklist against that project only. If it remains inactive, continue independent repository-level design/review and do not attempt recovery.

## Timeout/cancellation source review (2026-12-13)

- Added `docs/CLOUDLET_TIMEOUT_AND_RECOVERY_SEMANTICS_REVIEW.md`.
- New finding Q-03: Worker-side timeout of the quota Edge Function fetch does not prove that the separate Edge Function stopped before committing its reserve/settle RPC. Retrying the current legacy reserve action can therefore create a second reservation.
- New finding Q-03: Worker runModel uses Promise.race around env.AI.run without an AbortSignal or provider cancellation acknowledgement. A local timeout can stop waiting while inference may still be running; the current legacy catch path then settles zero. This is a material recovery limitation for Cloudlet.
- Updated `CLOUDLET_QUOTA_ADDITIVE_MIGRATION_SPEC.md` with provider_outcome_unknown. Do not release quota or advance attempt, and do not call the model again, while provider outcome is uncertain. Lease expiry/fencing is not provider cancellation.
- Updated the Supabase preflight checklist to query only migration version/name metadata rather than SELECT *.
- Source rechecked: worker.mjs timeout and quota call paths; quota Edge Function; original reserve/settle migration; stale-reservation cleanup migration. No live provider contract/status lookup was verified.
- No runtime code, SQL, database, Worker route, frontend, CI, deployment, or main branch changed. Supabase remains previously observed INACTIVE; no recovery or activation attempted.
- Next: decide whether the selected Cloudflare model provider exposes operation IDs, cancellation acknowledgement, or status lookup. If not, design a conservative unknown-outcome policy and response UX before any retry implementation. Then perform a final state-machine and lock-order review of the updated proposal.

## Unknown provider outcome incorporated into quota state machine (2026-12-13)

- Refined `CLOUDLET_QUOTA_ADDITIVE_MIGRATION_SPEC.md` after source review: added provider_outcome_unknown to lifecycle states and the API response contract.
- Recovery may not release the reservation, mark failed_retryable, advance attempt, or invoke the model again while provider completion/termination is uncertain.
- Added explicit tests for local timeout with provider still running, late provider result reconciliation, unknown usage, stale Worker fencing, and settlement replay.
- Cloudlet stale cleanup must protect provider_outcome_unknown as well as settlement_pending and completed.
- The quota Edge Function's existing Worker fetch timeout is independent of its server execution; the current legacy reserve path remains non-idempotent. The model execution timeout is a Promise.race without cancellation acknowledgement.
- Updated the preflight migration-history example to select only version/name metadata.
- No runtime code, SQL, database, CI, deployment, or main branch changed. The new timeout review is documentation-only; no live provider capability or cancellation semantics were verified.
- Next: verify the exact Cloudflare Workers AI binding contract for operation IDs/cancellation/status lookup. If there is no reliable operation reconciliation mechanism, Cloudlet must keep uncertain outcomes in a non-retryable unknown state until an operator or bounded provider-specific policy resolves them. Then review lock ordering and the full lifecycle matrix one final time.

## Cloudflare AI provider-contract check (2026-12-13)

- Reviewed Cloudflare's official Workers AI/AI Gateway binding and asynchronous Batch API documentation. The standard env.AI.run() docs expose AI Gateway log IDs and getLog() for observability, but do not document a general synchronous inference operation ID, cancellation acknowledgement, or status-polling contract.
- Cloudflare has a separate asynchronous Batch API that returns request_id and supports status polling. The documented example is batch embeddings; this does not prove compatibility with the current interactive Qwen chat request and is not adopted.
- Service-binding cancellation documentation does not prove that cancelling a request cancels an already-dispatched model inference.
- Conclusion: the current interactive binding has no verified recovery contract in the reviewed docs. Cloudlet must keep uncertain post-dispatch outcomes in provider_outcome_unknown, retain the reservation, and avoid automatic duplicate inference unless a provider-specific terminal status/result can be established.
- Evidence URLs and scope limitations are recorded in `CLOUDLET_TIMEOUT_AND_RECOVERY_SEMANTICS_REVIEW.md`.
- Updated the quota migration design so stale cleanup protects provider_outcome_unknown and its response contract includes that state.
- Public documentation review only; no live Cloudflare account call, Worker deployment, or inference cancellation test was performed.
- Next: final consistency review of state transitions and cleanup matrix, then prepare a small pure orchestration state-machine model and tests only if its contracts can be specified without inventing provider cancellation behavior.

## Provider-dispatch state machine finalized at design level (2026-12-13)

- Expanded the request lifecycle proposal with a durable provider-dispatch boundary: persist provider_dispatched_at under the active fencing token before calling the external model.
- Added optional provider_operation_id and provider terminal-state metadata for a future provider that exposes an authoritative operation/status contract.
- Added a request lifecycle decision matrix covering not-dispatched, dispatched-but-unknown, provider_outcome_unknown, settlement_pending, completed, failed_retryable, failed_final, and quota_denied.
- Conservative crash rule: a crash after the dispatch marker but before the provider call may be a false-positive unknown outcome. Do not retry inference or release the reservation until provider non-execution/terminal state is proven.
- Expanded database test matrix with dispatch-marker failure and crash-between-marker-and-provider cases.
- Cloudflare docs review: standard env.AI.run docs expose AI Gateway log IDs/getLog for observability, but do not document a general synchronous inference operation ID or terminal status polling. The separate Batch API does return request_id and supports polling, but the reviewed example is batch embeddings and does not prove suitability for the current interactive Qwen chat. No migration to Batch API is approved.
- Updated source-backed review document with official Cloudflare documentation URLs and limitations.
- No runtime implementation, SQL, database mutation, tests, CI, deployment, or main-branch change. All current-turn changes remain documentation-only.
- Next: final consistency pass across the additive quota spec, timeout review, and handoff; ensure every unknown-outcome state is protected from cleanup and every retry requires provider terminal proof. Only after that, determine whether a provider adapter with a real operation-status contract can be designed without changing the existing chat path.

## Final lifecycle consistency pass — release_pending added (2026-12-13)

- A state-machine review found that successful candidate settlement and failure-side zero release had been described too similarly. They now have separate durable states and recovery paths.
- Added `release_pending` to the request lifecycle enum and Edge Function response contract.
- Confirmed provider failure or confirmed non-dispatch transitions to release_pending first. A retry in this state only settles the original reservation at zero; it never invokes the provider.
- The request becomes failed_retryable/failed_final only after zero settlement is confirmed. Only then can a new attempt be claimed.
- Expired request with no provider dispatch marker is recoverable as not_dispatched because the protocol requires that marker to commit before the provider call. Expired request with a dispatch marker and no terminal result remains provider_outcome_unknown.
- Added `not_dispatched` as a server-only terminal outcome, valid only when provider_dispatched_at IS NULL. New attempts reset current-attempt dispatch/terminal/candidate fields after the previous reservation has been settled.
- Generic stale cleanup must protect release_pending, provider_outcome_unknown, and settlement_pending reservations.
- Updated the lifecycle decision matrix and test matrix; test numbering corrected.
- No runtime code, SQL, database, CI, deployment, or main branch changed. Documentation-only commits; no tests/CI run.
- Next: verify every lifecycle transition and status contract against the Worker orchestration needs, then draft a pure state transition helper/test suite only if it can stay provider-agnostic and does not imply actual provider cancellation. Keep all live DB work blocked pending explicit environment authorization and project activation.

## Executable lifecycle reference model and CI verification (2026-12-13)

- Added `cloudflare/quantum-ai-chat-api/cloudlet-lifecycle.mjs`: a pure, provider-agnostic reference planner for Cloudlet lifecycle decisions. It performs no network/database I/O and is not connected to the Worker route.
- Added `cloudflare/quantum-ai-chat-api/cloudlet-lifecycle.test.mjs`: covers duplicate delivery, one-time dispatch after marker commit, expired dispatched vs non-dispatched requests, timeout uncertainty, late result recovery, confirmed failure release, settlement retry, retry eligibility, terminal replay, and stale lease rejection.
- Tightened the planner so result persistence, provider-failure transitions, and settlement completion require the current lease/fencing ownership. Requests without a valid lease must first claim a recovery lease before reconciliation or settlement.
- CI run #33: https://github.com/mexicanohair2/QQCross/actions/runs/49098283496 — job `worker-tests` succeeded. Logs confirm 50 tests passed, 0 failed, 0 skipped. The tested commit is `b752044bffdb5704c5d07844e2d3ec4728d20306`.
- Earlier CI run #30 also passed 49/49 before the stale-lease test was added. The latest run #33 is the authoritative verification for the lifecycle helper and test suite.
- Scope: unit/reference-model tests only. No live Supabase, provider cancellation, concurrent DB, Worker deployment, frontend, or production behavior is verified. The helper is deliberately not integrated into `/api/chat` or `/api/companion/chat`.
- Latest runtime commit: `b752044bffdb5704c5d07844e2d3ec4728d20306`. The current handoff update is documentation-only.
- Next: review the helper and database proposal side-by-side for missing transitions; then specify the narrow Worker orchestration adapter contract and its dependency interfaces. Do not connect a route until durable DB idempotency, recovery RPCs, and response synthesis are implemented and tested against an authorized active development database.


## Product direction correction — search-first Cloudlet UI (2026-12-13)

- Clarified product positioning: Cloudlet is QQCross's built-in search engine and source browser, not a standalone AI-chat-first product.
- Search, built-in sites/categories, and source results are the primary interface. Intelligent query handling, summarization, and follow-up explanations are supporting capabilities.
- Updated docs/CLOUDLET_MOBILE_UI_SPEC.md with a search-first mobile layout and compact component rules.
- Site/category/status chips must be content-width, pill-shaped (border-radius: 999px), compact, and naturally wrap. They must not stretch across the screen. Compact visual styling must still preserve accessible touch targets.
- Search results show title, domain, excerpt, and open action; verification labels require actual verification evidence.
- The existing quantum-ai-chat.js / quantum-ai-chat.css files are legacy chat UI, not the Cloudlet search-first implementation. They were inspected but intentionally not repurposed in this change: the current backend contract is still a chat endpoint and does not provide a verified search-engine UI/data flow.
- No frontend runtime, Worker route, database, Supabase, Cloudflare deployment, production, or main branch changed. Documentation-only change; CI was not rerun.
- Next: define the built-in site registry and search provider contract, then implement the search-first UI on the isolated branch only after the backend returns structured source results. Keep legacy /api/chat unchanged.


## Search product research and provider contract (2026-12-13)

- Researched Brave Search, Kagi Lenses/Search API, Arc Search, Material Design chips, and Apple search-field guidance using official product and design documentation.
- Translated the patterns into Cloudlet requirements: direct search results remain primary; optional concise answers are secondary; site/topic scopes are compact; results retain visible source links; mobile search entry and reading are low-clutter.
- Added docs/CLOUDLET_SEARCH_PROVIDER_AND_SITE_REGISTRY.md with the proposed built-in site registry, normalized provider interface, result validation, provider comparison, teen-facing strict SafeSearch default, privacy constraints, and staged delivery gates.
- Existing Worker search path was inspected: it calls Tavily from an LLM tool-call flow, limits output to four results, and synthesizes a reply. It is not a standalone paginated search endpoint and must not be mistaken for one.
- Brave Search API is a technically strong SERP candidate, but official quickstart requires activating a plan and adding a payment card. No account, payment, API key, or provider activation was attempted. Kagi is also only a candidate pending cost/quality evaluation. No paid service selected.
- Initial built-in site registry proposal: Wikipedia RU, Wiktionary RU, Khan Academy, PhET, OpenStax, MDN, and GitHub Docs. Site search should use server-side allowlisted IDs/domain scopes; do not invent per-site query templates.
- No runtime frontend, Worker route, database, Supabase, Cloudflare deployment, production, or main branch changed. Documentation-only; CI was not rerun.
- Next: implement a pure provider-result normalization/validation module with unit tests, then review the site registry for URL and search-scope correctness. Provider selection and paid activation remain separate decisions.


## Search result contract validator (2026-12-13)

- Added cloudflare/quantum-ai-chat-api/search-contract.mjs, a pure provider-neutral normalizer for untrusted search-provider responses.
- It validates HTTP(S) result and thumbnail URLs, rejects embedded URL credentials and unsupported schemes, derives domains from parsed URLs, strips markup/control characters from display text, caps fields/results/cursors/warnings, de-duplicates URLs, and only retains parseable publication dates.
- The normalized result deliberately contains no "verified" flag. Search presence alone is not independent verification.
- Added cloudflare/quantum-ai-chat-api/search-contract.test.mjs with 13 unit tests for normalization, unsafe URLs, credentials, malformed entries, text cleanup, duplicates, limits, dates, thumbnails, cursors/warnings, provider IDs, and malformed payloads.
- This module is not wired to a provider or Worker route. It does not fetch URLs, verify source content, select a provider, or implement rate limiting.
- Next: run branch CI and review test logs. Then add registry validation/tests; provider selection remains pending approval and cost/quality evaluation.


## Search contract validator CI verification (2026-12-13)

- GitHub Actions run #37, ID 49099505748, checked the search-contract hardening commit a409d1f64b726eb7e4f29d891c9a1c15262aaa19 on cloudlet/p0-audit-baseline.
- Job worker-tests completed successfully on Node.js 22: 63 tests passed, 0 failed, 0 skipped.
- The 13 new search-contract tests include removal of script/style blocks from snippets. Search result content remains rendered as text; this validator itself does not fetch or verify pages.
- A preceding intermediate commit triggered a run against the older test expectation and failed; the follow-up commit updated the test to match the stricter sanitizer, and run #37 passed against the final code/test pair.
- Non-blocking runner warnings remain for the punycode dependency and GitHub actions that still target Node.js 20. They did not fail the test job.
- The test suite uses mocked inputs and does not verify a live search provider, provider pricing/terms, browser navigation, or deployed Worker behavior.


## Built-in site registry module (2026-12-13)

- Added cloudflare/quantum-ai-chat-api/site-registry.mjs with seven curated initial entries: Russian Wikipedia, Russian Wiktionary, Khan Academy, PhET, OpenStax, MDN, and GitHub Docs.
- Registry IDs, labels, categories, canonical domains, and HTTPS home URLs are server-owned. Client input can select IDs only; arbitrary domains and raw URLs are rejected.
- resolveSiteScopes returns only allowlisted domain/category metadata for the future provider adapter. An empty selection means global search.
- Added site-registry.test.mjs with eight tests for registry contents, HTTPS hosts, defensive copies, global search, domain resolution, de-duplication, unknown IDs, and malformed/oversized selections.
- The registry is not yet connected to a search endpoint or frontend chips. No external site search templates are assumed.


## Built-in site registry CI verification (2026-12-13)

- GitHub Actions run #39, ID 49099598077, checked commit 0fe1172bc0f5d35ba1d3acac760344fcb9084e4a.
- The worker-tests job completed successfully: 71 tests passed, 0 failed, 0 skipped.
- This includes eight site-registry tests and thirteen search-contract tests, plus the existing Cloudlet suite.
- CI uses Node.js 22 and mocked/local test inputs. It does not test live provider access, external website search, production secrets, Supabase, or deployed Worker behavior.


## Cloudlet search-first UI, page reader, and local history (2026-12-13)

Current implementation branch: `cloudlet/p0-audit-baseline`.

- Search-first UI is loaded through `cloudlet-search.js` and `cloudlet-search.css`; the old Quantum-AI chat JS/CSS are no longer loaded by `index.html`. Legacy source files remain available for rollback.
- The QQCross navigation item is now labelled `Поиск`; word lookup routes into Cloudlet's search field.
- Search endpoint: authenticated `POST /api/companion/search`; SafeSearch is requested, query input is bounded, client site scopes resolve only against the server-owned registry, result links require HTTPS, and provider output is normalized.
- In-app reader: authenticated `POST /api/companion/read`; extraction is limited to HTTPS hosts in the built-in registry, output is text-only, bounded to 12,000 characters, and marked as untrusted external content. The UI uses `textContent`, not HTML. The original source remains available as a separate link.
- Local search history stores up to eight successful queries in browser local storage. It is not sent to Supabase and can be cleared by the user.
- A conservative query-policy guard is applied server-side. It is not a complete moderation system and must not be represented as a guarantee of perfect blocking.
- Both search and read routes require the `CLOUDLET_RATE_LIMITER` binding keyed by the verified Supabase user ID. Missing binding fails closed (503); denied requests return 429.
- Rate-limit setup is documented in `docs/CLOUDLET_RATE_LIMIT_SETUP.md`. No Wrangler config exists in the Worker folder, so the actual binding has not been configured. Cloudflare's binding is approximate per location; strict global limits require a centralized design such as Durable Objects.
- Tavily Extract keyless access and live SafeSearch behavior have not been verified. All tests mock the provider.
- The feature branch has not been deployed. No changes were made to `main`, production Cloudflare, or Supabase.

### Verification

- GitHub Actions run #62, ID `49101085261`: 87 passed, 0 failed, 0 skipped.
- GitHub Actions run #63, ID `49101148372`: 87 passed, 0 failed, 0 skipped after unloading the legacy chat assets from `index.html`.
- Both runs passed browser script syntax checks and the complete Worker test suite.

### Remaining work

1. Locate and review the actual Cloudflare Worker deployment configuration; add the rate-limit binding without replacing existing settings.
2. Verify live Tavily search SafeSearch and Extract access in a controlled staging environment.
3. Add a dedicated summary/explanation layer that treats extracted text as untrusted data and never follows instructions found in pages.
4. Perform Android browser visual and interaction checks.
5. Obtain explicit user approval before any deployment or merge to `main`.


## Cloudlet bounded provider responses (2026-12-13)

- Added streaming response-size limits before JSON parsing: 1 MB for search provider responses and 2 MB for page extraction responses.
- Search result URLs now require HTTPS.
- GitHub Actions run #66 (ID `49101250580`) passed: 88 tests, 0 failures, 0 skipped. The browser JavaScript syntax checks also passed.
- These tests use mock provider responses and do not validate live provider behavior.


## Cloudlet mobile UI refinement and cache validation (2026-12-13)

- Increased touch targets for source chips, reader controls, and local history controls.
- Updated the source-filter heading to clarify that the chips scope searches.
- Bumped Cloudlet JS/CSS cache versions in `index.html`.
- GitHub Actions run #69 (ID `49101375770`) passed: 88 tests, 0 failures, 0 skipped; browser syntax checks passed.


## Cloudlet streaming request-body bounds (2026-12-13)

- Both search and page-reading endpoints now enforce a 4 KB request-body limit while streaming, before JSON parsing.
- Added route tests proving oversized requests are rejected without reaching Tavily.
- GitHub Actions run #71 (ID `49101459332`) passed: 89 tests, 0 failures, 0 skipped.


## Live Cloudflare Worker audit (2026-12-13)

- Performed read-only inspection of the connected Cloudflare account. The active `quantum-ai-chat-api` deployment is dated 2026-11-23; one version receives 100% of traffic.
- The deployed Worker has `AI`, `SUPABASE_URL`, and `SUPABASE_PUBLISHABLE_KEY` bindings. No `CLOUDLET_RATE_LIMITER` binding is configured. Secret/key values are intentionally excluded from documentation.
- Live source exposes `GET /health`, `GET /api/balance`, and `POST /api/chat`; it does not expose the new `POST /api/companion/search` or `POST /api/companion/read` routes.
- Cloudflare architecture inspection reports the `workers.dev` hostname enabled; no custom domain or route was reported.
- The live script still contains the legacy chat-flow Tavily search. The Cloudlet Extract route is not deployed; live Tavily SafeSearch and Extract behavior remain unverified.
- Detailed read-only findings and release blockers: `docs/CLOUDLET_LIVE_WORKER_AUDIT_2026-12-13.md`.
- This confirms a release gap between the feature branch and the deployed Worker. Do not upload the branch over the live Worker without a staging target, binding/config reconciliation, regression tests for existing chat/quota behavior, and explicit deployment approval.
- No production settings, Worker code, secrets, routes, Supabase resources, or `main` branch were changed.
- Next: identify a separate staging Worker/configuration that can safely receive the feature branch; if none exists, prepare a non-destructive staging/deployment checklist and continue source-level security/integration review.

- Follow-up read-only account inventory found only two Workers: `qq-ai-cloud-api` and `quantum-ai-chat-api`. No dedicated staging Worker exists in the account inventory. The other Worker was not assumed to be safe staging and was not changed. This is recorded in the live audit document.

- Official Tavily API contract review: Search reference documents `safe_search`; the branch sets it true, but live enforcement remains unverified. Extract reference documents Bearer-token authorization; the branch currently sends the undocumented `X-Tavily-Access-Mode: keyless` header without Authorization. A read-only live Worker secret-binding query returned no secret entries. Treat page reading as blocked pending an authorized staging credential/provider path and live verification; never put the key in source or browser code. Details and references are in `docs/CLOUDLET_LIVE_WORKER_AUDIT_2026-12-13.md`.


## Exact-host reader allowlist hardening (2026-12-13)

- Follow-up review identified wildcard subdomain acceptance in the in-app reader. The registry now carries explicit exact reader-host lists; server validation and browser read-button visibility use those lists. This removes implicit trust in arbitrary subdomains.
- Regression coverage rejects attacker-controlled subdomains and verifies defensive copies of the allowlists.
- GitHub Actions run 49110502029 passed: 90 tests, 0 failed, 0 skipped; browser script syntax checks passed.
- Latest code commit at this checkpoint: `0c1f8f1ac70254ad322490a259ab2608b19a57b9`. This remains feature-branch-only and is not deployed.

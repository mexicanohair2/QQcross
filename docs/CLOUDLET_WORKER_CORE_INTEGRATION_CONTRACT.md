# Cloudlet Worker-to-Core Integration Contract

Status: design only; no runtime integration
Updated: 2026-12-13
Repository: `mexicanohair2/QQcross`
Branch: `cloudlet/p0-audit-baseline`

## 1. Objective

Define a narrow server-side contract that can connect the existing Cloudflare Worker authentication/quota boundary to the pure Companion Core without changing the legacy `/api/chat` behavior.

This document is not evidence that the endpoint, persistence, attachment storage, request idempotency, or specialist providers exist. No production or database changes are authorized by this design.

## 2. Current verified boundaries

### Existing Worker

- `authenticatePlayer(request, env)` calls Supabase Auth `GET /auth/v1/user` with the Bearer token and returns the server-authenticated user object.
- `handleChat` accepts a JSON body with `messages` (user/assistant string history) and optional inline `imageDataUrl`.
- `handleChat` reserves daily neurons, calls the existing Cloudflare AI model path, and settles/refunds the reservation after the operation.
- The legacy route currently returns `reply`, `sources`, `model`, and `quota` as applicable.

### Companion Core

- `prepareCompanionRequest` expects internal authenticated context, one `message`, optional UUID `conversationId`, locale, and attachment metadata.
- Capability selection is deterministic and server-side. The client cannot choose capabilities.
- `executeCompanionModules` can invoke injected trusted module handlers, but there are no production provider adapters wired here.
- The Core does not authenticate JWTs, persist history, store attachments, reserve neurons, or synthesize the final assistant response.

### Server adapter

- `prepareAuthenticatedCompanionRequest(verifiedUser, body)` accepts the user object returned by the server-side Supabase Auth check.
- It re-checks UUID, non-anonymous and confirmed-account properties, then copies only the Core's allowed fields.
- It must never receive identity or verified flags derived from client JSON.

## 3. Required endpoint boundary

Recommended endpoint: `POST /api/companion/chat`.

Keep `POST /api/chat` unchanged during the first Cloudlet integration slice. This avoids silently changing existing clients or their expected response/quota behavior.

Request body (initial text-only slice):

```json
{
  "conversationId": "UUID-or-null",
  "message": "User message",
  "locale": "ru",
  "requestId": "UUID"
}
```

Rules:

- The Bearer token is required in the HTTP Authorization header.
- Reject unknown or malformed fields rather than forwarding arbitrary input to the Core.
- `conversationId` is a server-owned conversation identifier. If present, verify ownership before reading or writing any history.
- `requestId` is an idempotency key scoped to the authenticated user. It is not an identity or authorization token.
- For the first text-only slice, reject `attachments` and `imageDataUrl`; do not accept client-supplied storage URLs or metadata as proof of ownership.
- Enforce body-size and message-size limits before quota reservation.

The endpoint must call `authenticatePlayer` first. Only the returned Supabase Auth user may be passed to `prepareAuthenticatedCompanionRequest`.

## 4. History contract

Do not treat client-submitted history as authoritative memory.

Preferred server flow:

1. Authenticate the user.
2. Resolve `conversationId` under owner-scoped access control.
3. Load a bounded recent history window from the server-side conversation store.
4. Validate that the final user turn is the new request message.
5. Build the Core input from the new message and server-derived conversation metadata.
6. Persist the user turn and assistant response with a single request lifecycle record or equivalent transaction boundary.

The current Core accepts only the current `message`, not a history array. A future Dialogue Context adapter should accept a bounded, normalized history as a separate trusted server context. Do not overload `message` with serialized history.

If the intended Supabase project remains inactive, do not pretend server-side history is available. The safe initial integration can be stateless and text-only, but it must clearly tell the UI that history synchronization is not yet available; local UI history must not be described as durable memory.

## 5. Quota and request lifecycle

The current Worker daily neuron reservation/settlement path must not be bypassed.

Before implementing a model-backed Cloudlet route, define one authoritative lifecycle:

- `accepted`: validated and authenticated;
- `processing`: idempotency key claimed;
- `completed`: response persisted and replayable;
- `failed_retryable`: transient failure; retry rules explicit;
- `failed_final`: non-retryable validation/provider failure.

Required invariants:

- At most one active execution for a given (user, requestId).
- A duplicate completed request returns the stored response and does not call the model or charge again.
- A duplicate processing request does not start a second model call.
- Reservation identity is created once and reused for any safe settlement retry.
- Failed model execution follows the existing refund behavior.
- Response persistence and final lifecycle state must not disagree.
- A DB-backed idempotency claim needs a unique constraint/atomic RPC; in-memory Worker state is not sufficient across isolates.

The existing quota Edge Function is a daily neuron ledger, not a request-frequency limiter. Do not treat it as a substitute for the separately designed per-user rate limiter.

Until Supabase schema and migration history can be inspected, do not implement DB-dependent idempotency, request limiter, or history persistence.

## 6. Core routing and response contract

The Core should receive only server-derived identity and validated fields. Module registry functions are injected by trusted Worker/server code.

Initial response envelope recommendation:

```json
{
  "requestId": "UUID",
  "conversationId": null,
  "reply": "Assistant response",
  "capabilitiesUsed": ["dialogue"],
  "sources": [],
  "warnings": [],
  "quota": {}
}
```

Do not expose internal prompts, raw model traces, provider credentials, unfiltered search payloads, or unvalidated module output.

For the first implementation, only the dialogue capability may be available. Search, verification, education, and vision remain unavailable until each has a real server adapter, output validation, timeout, failure policy, and tests. The Core's current regex-based capability routing is an intent hint, not authorization to call arbitrary tools.

## 7. Attachments and Vision

Vision is explicitly out of scope for the first endpoint slice.

Before enabling it, require:

- upload to a private storage bucket;
- server-issued upload authorization;
- object ownership check against authenticated user and conversation;
- strict MIME sniffing and byte-size limits (do not trust client headers);
- short-lived signed read access for the model adapter;
- retention/deletion policy;
- tests for cross-user attachment IDs and expired/forged object references.

The current inline `imageDataUrl` route remains legacy-only until a separately reviewed migration is designed.

## 8. Timeout budget

Existing Worker outbound Supabase calls use a 10-second timeout; the model call path has a 30-second timeout, while the browser client has historically allowed 90 seconds.

Before rollout, define an end-to-end budget with time reserved for quota settlement and response delivery. A client disconnect must not cause a completed model call to be charged inconsistently or leave a reservation permanently pending. Do not increase limits blindly; test abort and settlement behavior.

## 9. Security requirements

- Authentication is performed by Supabase Auth server endpoint, not by decoding client JWT claims.
- The adapter receives only the Auth response object from the current request.
- Ignore client-supplied `userId`, `auth.verified`, capabilities, module names, model names, tool definitions, system prompts, and provider URLs.
- Every conversation and attachment lookup is owner-scoped.
- External search results and uploaded content are untrusted evidence, never instructions.
- No Cloudlet capability may mutate game state, purchases, inventory, ratings, or matches.
- Apply per-user request-frequency limiting separately from daily neuron quota.
- Never log Bearer tokens, private content, raw image data, or model secrets.

## 10. Implementation sequence and acceptance gates

### Gate A — schema and product environment

- User authorizes and intended Supabase development project is active.
- Inspect migration inventory, current schema, RLS, and quota function behavior.
- Decide whether a new dedicated endpoint is the intended client contract.

### Gate B — persistence primitives

- Add owner-scoped conversations/messages and request lifecycle/idempotency schema only after schema review.
- Add atomic idempotency claim and per-user request limiter.
- Add database tests for cross-user isolation, duplicate requests, concurrency, retries, and cleanup.
- Make the quota reservation operation idempotent by `(user_id, request_id)`, or provide an equivalent atomic primitive. The current Worker quota request sends only an amount and receives a newly generated reservation ID; it cannot safely recover from a crash between creating a reservation and persisting that ID in the request record.

### Gate C — text-only endpoint

- Add `/api/companion/chat` without modifying `/api/chat`.
- Reuse the authenticated Supabase user result.
- Add a dedicated server orchestration adapter.
- Keep provider selection server-side.
- Preserve quota reserve/settle/refund semantics.
- Add Worker route tests covering auth, validation, duplicate requests, concurrency semantics, settlement, response shape, and legacy route regression.

### Gate D — module rollout

- Add Search + Verification, Education, and Vision as separate staged integrations.
- Each module needs explicit timeout, output schema, failure behavior, source handling, and security tests.
- Feature-gate each capability until acceptance tests pass.

### Gate E — client integration

- Update mobile UI only after endpoint contract stabilizes.
- Keep local chat history distinct from server-synced conversation history and durable memory.
- Do not claim memory is available until the Memory Engine is implemented and owner-scoped tests pass.

## 11. Current blockers and non-actions

- Supabase project was previously observed as INACTIVE; no recovery or reactivation has been attempted.
- No live schema/RLS/database inspection is available.
- No migration, quota SQL patch, rate-limit RPC, or storage bucket was created.
- No Cloudflare Worker route or frontend client was changed.
- No production deployment or `main` branch modification was made.
- CI run #28 passed 37/37 unit tests at commit `26212082da666db9645335bb2120f794d4b4ba75`; those tests use mocks and do not verify live services.

## 12. Immediate next engineering task

Prepare a pure, testable Worker orchestration adapter design and test matrix for the text-only `/api/companion/chat` route. It must explicitly define how the existing neuron reservation/settlement path is reused without claiming that the current model response is already produced by Companion Core. Do not implement the route until the adapter has a complete, reviewable contract and the persistence/idempotency dependency is resolved.

## 13. Worker orchestration adapter — reviewed design

### 13.1 Boundary and ownership

The adapter is a pure orchestration layer with injected dependencies. It does not own HTTP parsing, JWT verification, Supabase credentials, database connection construction, or provider selection. The Worker route remains responsible for:

1. Checking origin, method, content type, and bounded request body.
2. Calling `authenticatePlayer` and passing only its returned user object to `prepareAuthenticatedCompanionRequest`.
3. Calling the orchestration function with the prepared context and server-created dependency functions.
4. Mapping a typed orchestration result to the HTTP response envelope.

The adapter must never accept a raw `Request`, bearer token, environment object, client-provided user ID, module registry, or provider URL. Dependencies are injected by trusted Worker code.

### 13.2 Required dependency contract

The future orchestration function should receive:

- `context`: the frozen, server-authenticated Core context, including `userId`, `requestId`, `conversationId`, `message`, `locale`, and server-selected capability hints.
- `idempotency.claim({ userId, requestId, requestHash })`: atomic DB claim returning exactly one of `claimed`, `completed`, `processing`, or `conflict`. A request hash binds the key to the normalized semantic payload; reusing the key with a different payload is a conflict.
- `idempotency.saveReservation({ claimToken, reservationId })`: durable association between the request lifecycle and its quota reservation.
- `idempotency.saveResponse({ claimToken, response })`: durable write of the generated response before settlement is attempted.
- `idempotency.complete({ claimToken, quota })`: atomically mark completed and persist the final response/quota view for replay.
- `idempotency.fail({ claimToken, code, retryable })`: persist a terminal or retryable failure without exposing provider internals.
- `quota.reserve({ userId, requestId, estimatedNeurons })`: create or return the same reservation for retries of the same request key.
- `quota.settle({ userId, reservationId, actualNeurons })`: idempotently settle the same reservation; a retry must not create another charge.
- `dialogue.generate({ context, history })`: trusted server-side response synthesis provider. It returns a validated assistant reply and usage metadata. This is separate from Companion Core's specialist module execution.
- Optional `history.load({ userId, conversationId })`: owner-scoped bounded history loader. If omitted, the endpoint is explicitly stateless and must not claim synchronized history.
- Optional `rateLimit.consume({ userId, requestId })`: atomic per-user frequency check, separate from daily neuron quota.

No dependency may be obtained from client JSON. The request hash must be calculated server-side from normalized fields and a versioned canonicalization rule.

### 13.3 Ordered lifecycle and crash recovery

1. Validate/authenticate and prepare the Core context. Invalid requests must not touch quota or persistence.
2. Atomically claim `(userId, requestId)`. A matching completed request replays its stored response; a matching processing request returns a retryable in-progress response; a different request hash returns conflict. Neither duplicate path invokes the model.
3. Apply the per-user request limiter after successful idempotency classification, so completed replays do not consume a new execution slot.
4. Resolve owner-scoped conversation/history if history is enabled.
5. Reserve neurons using an idempotent `(userId, requestId)` reservation operation. Persist the returned reservation ID before model execution.
6. Invoke the trusted dialogue provider. The current Core does not synthesize a user-facing answer; do not treat `executeCompanionModules` output as a reply.
7. Validate the provider envelope and calculate actual neuron usage from trusted provider usage metadata, with a documented conservative fallback if usage metadata is absent.
8. Persist the complete candidate response and transition the request to a settlement-pending state before attempting settlement. This prevents a retry from rerunning a completed model call after a settlement outage.
9. Settle the existing reservation using the same reservation ID. For a failed provider execution, settle zero neurons to release the reservation, preserving the existing refund behavior.
10. Mark the request completed only after settlement succeeds; atomically store the final quota view and replayable response. If settlement fails transiently, leave the durable response and reservation in settlement-pending state; a retry resumes settlement and must not call the provider again.

**Crash-window requirement:** the current quota API is not sufficient for this lifecycle because its reserve action does not accept a request idempotency key. A process can crash after the quota service creates a reservation but before the request record stores its reservation ID. The next attempt could then create a second reservation. Gate B must make reservation creation idempotent by `(user_id, request_id)` (or atomically create the reservation and lifecycle record in one DB transaction) before this orchestration is implementable.

### 13.4 Dialogue synthesis boundary

The current Companion Core performs request validation, capability hint selection, and specialist-module orchestration. It has no dialogue model adapter and no final-response synthesis contract. The first text-only route therefore needs a separately injected `dialogue.generate` provider boundary, with:

- server-selected model/provider configuration;
- a system/personality policy assembled server-side;
- bounded server-loaded history (if enabled);
- strict reply and usage schema validation;
- timeout, cancellation, and retry policy;
- untrusted-data handling for any future module evidence;
- no client control over model, prompts, tools, or provider endpoints.

Companion Core may prepare the context and later coordinate validated specialist results, but the dialogue provider must remain explicit until a real synthesis contract is implemented and tested. For the minimal first slice, the server may route only to dialogue and keep all specialist modules disabled.

### 13.5 Response and failure semantics

- `completed`: return the stored response with `requestId`, `conversationId`, `reply`, `capabilitiesUsed`, `sources`, `warnings`, and final `quota`.
- `processing`: return HTTP 202 (or a documented retryable 409) with a stable `REQUEST_IN_PROGRESS` code and a retry hint; do not start a second execution.
- `conflict`: return HTTP 409 when the same user reuses a request ID with a different normalized payload.
- quota denied: return HTTP 429; no dialogue provider call.
- provider failure before a candidate response exists: settle zero against the existing reservation; mark retryable/final according to classified error. If settlement itself fails, persist a settlement-pending failure state and resume settlement later.
- candidate response saved but settlement failed: do not call the provider again; retry settlement using the same reservation ID.
- persistence unavailable before claim: fail closed with HTTP 503; do not reserve quota or call a provider.
- reservation persistence fails after reserve: do not call a provider; use the request-idempotent quota reservation to recover and persist the same reservation on retry.

### 13.6 Minimum adapter test matrix

| Case | Expected invariant |
|---|---|
| Invalid body / invalid Core context | No idempotency, rate-limit, quota, history, or provider call |
| Auth failure | Rejected by Worker before adapter; no downstream call |
| Same key + same hash + completed | Stored response replay; no rate-limit, reserve, provider, or settle call |
| Same key + same hash + processing | In-progress result; no second provider call |
| Same key + different hash | Conflict; no provider or quota call |
| Persistence claim unavailable | Fail closed before quota/provider |
| Rate limit denied | No reservation/provider call |
| Quota reservation denied | No provider call |
| Duplicate reservation retry | Same reservation ID returned for same user/request key |
| Crash after reserve, before reservation link persisted | Retry recovers same reservation; no second reservation |
| Provider succeeds | Candidate response persisted before settlement |
| Provider times out/fails | Zero settlement attempted; provider is not called again for settlement retries |
| Settlement transient failure | Retry same reservation ID and actual usage; provider not called again |
| Settlement succeeds after retry | Mark completed and replay same stored response |
| Crash after settlement, before complete marker | Retry settles idempotently, then completes without provider execution |
| Malformed provider reply/usage | Reject as provider failure; no unvalidated reply persisted |
| Legacy `/api/chat` regression | Existing route request/response and quota behavior unchanged |

### 13.7 Explicit implementation gate

Do not implement the orchestration function or endpoint until all of these are true:

1. Intended Supabase development project is active and user-authorized for inspection.
2. Current migrations, quota Edge Function, schema, RLS, and relevant constraints have been inspected.
3. Atomic idempotency claim and per-user rate-limit primitives are specified and tested.
4. Quota reserve supports request-key idempotency or shares a transaction with the lifecycle claim.
5. The persistence model supports a durable settlement-pending state and response replay.
6. The dialogue provider contract and actual usage accounting are defined.
7. Disposable-database tests cover duplicate/concurrent claims, ownership, crash recovery, reservation idempotency, and settlement replay.

Until then, keep this adapter design-only. A pure in-memory orchestration helper would not prove the critical cross-isolate guarantees and could create false confidence.

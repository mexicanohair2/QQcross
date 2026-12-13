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

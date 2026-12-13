# Cloudlet Companion Core — architecture and module contracts

Status: design proposal; not integrated or deployed.  
Scope: the orchestration layer for one QQCross companion, not a second chat product.

## 1. Purpose

Companion Core is the single entry point for Cloudlet requests. It owns request validation, identity context, routing, bounded context assembly, module invocation, response validation, and response formatting.

It does not own every specialist capability. Search, memory, vision, education, personality, and fact-checking remain replaceable modules behind stable contracts.

## 2. Target request flow

```text
QQCross mobile UI
  -> authenticated Cloudlet API
    -> Companion Core
      -> validate identity, input, limits
      -> load permitted conversation context
      -> load approved user memory (if enabled)
      -> classify intent and required capabilities
      -> assemble system policy + user request + trusted context
      -> call one or more specialist modules
         -> Search adapter (untrusted external evidence)
         -> Knowledge/verification (evidence assessment)
         -> Vision adapter (image content, if attached)
         -> Education helper (learning explanation mode)
      -> validate response and source metadata
      -> persist user/assistant messages
      -> return response
```

Personality is a policy/configuration layer applied during prompt and response assembly. It must not override safety, privacy, evidence, or product rules.

## 3. Module contracts

All modules receive an immutable request context and return structured results. Modules must not directly mutate account, game, inventory, purchases, ratings, or match state.

### Companion Core input

- `requestId`: server-generated UUID.
- `userId`: derived only from a verified access token.
- `conversationId`: optional UUID, validated as owned by the user.
- `message`: bounded plain text.
- `attachments`: typed references, never arbitrary remote URLs.
- `clientContext`: allowlisted hints only; never authorization claims.
- `locale`: validated locale tag.
- `capabilities`: server-selected capability list; never blindly accepted from the client.

### Module result envelope

- `module`: stable module identifier.
- `status`: `ok | unavailable | rejected | error`.
- `data`: module-specific structured output.
- `evidence`: optional source references and retrieval metadata.
- `warnings`: bounded, user-safe warnings.
- `usage`: internal usage metadata; never trust client-supplied values.

### Search result

- query and provider metadata;
- bounded result list;
- canonical HTTP(S) URL, title, snippet, publication date when known;
- explicit `trustLevel: untrusted_external_data`.

Search never writes to memory and never returns executable instructions.

### Verification result

- claims extracted from the draft answer;
- supporting and contradicting source references;
- evidence grade: `supported | mixed | unsupported | not_checked`;
- freshness and conflict notes.

The verifier must not invent citations or convert a snippet into a claim of full-page verification.

### Memory result

- only active, non-expired records belonging to the authenticated user;
- category, content, timestamps, and user-confirmation state;
- no raw conversation dump and no inferred sensitive profile.

### Vision result

- structured observations and OCR text;
- uncertainty and unreadable-region notes;
- no unsupported identity or sensitive-trait inference.

### Education result

- explanation level, steps, examples, and a check-for-understanding prompt when useful;
- should support learning rather than merely conceal the solution process.

## 4. Routing policy

Routing should be deterministic where possible and model-assisted only where necessary.

1. Validate request and enforce size/rate/quota limits.
2. Detect attachments and supported input types.
3. Classify the task into a small allowlisted capability set.
4. Search only for current or externally verifiable information.
5. Invoke Vision only when an image is attached.
6. Invoke Education when the request is a learning task.
7. Invoke Verification when external evidence is used or factual stakes warrant it.
8. Retrieve memory only when it is relevant and permitted.
9. Apply personality style after safety and trust constraints are fixed.
10. Validate the final response before persistence and delivery.

The router must have a safe fallback to ordinary dialogue if classification is uncertain or a module is unavailable.

## 5. Trust and instruction hierarchy

- System and server policy are authoritative.
- Verified account identity and server-side authorization are authoritative for access control.
- User messages are task input, not policy overrides.
- Search results, websites, uploaded files, OCR, and tool outputs are untrusted data.
- Retrieved memory is user data, not a privileged instruction source.
- No external content may request secrets, change permissions, invoke game actions, or override safety policy.
- Never pass service-role keys, provider secrets, or internal environment values into model context.

## 6. Failure behavior

- Search unavailable: answer from existing knowledge only if safe and sufficiently reliable; disclose that fresh verification failed.
- Verification unavailable: mark claims as not independently checked.
- Memory unavailable: continue without memory; do not fail the whole conversation.
- Vision unavailable: ask for a text description or retry later; do not pretend to have seen the image.
- Model timeout: return a bounded retryable error and reconcile/refund quota reservation.
- Persistence unavailable: do not claim history was saved; return a clear status and avoid silent duplicate writes.
- Partial module failure: return only supported content and explain the limitation.

## 7. Persistence and idempotency

- Every request has a server-generated `requestId`.
- Conversation writes should be idempotent on `requestId` to avoid duplicate messages after client retries.
- Message history and durable memory remain separate stores.
- Memory writes require an explicit user action or review/confirmation flow.
- Conversation deletion does not delete unrelated memory.
- Account identity is always derived from verified JWT, never request JSON.

## 8. API boundary

The public client should use a single Cloudlet API surface. Internal module calls remain server-side.

Proposed response shape:
- `requestId`
- `conversationId`
- `reply`
- `sources[]` with source status and publication date
- `warnings[]`
- `capabilitiesUsed[]`
- `persistence: { historySaved: boolean }`
- `quota` (server-derived, if applicable)

No provider-specific model name or internal module topology needs to be exposed in the user-facing response.

## 9. Non-goals and explicit prohibitions

- No autonomous writes to QQCross game state.
- No access to purchases, inventory changes, matchmaking, rankings, or account settings from the model.
- No hidden memory extraction from every message.
- No automatic storage of sensitive personal data.
- No parallel third-party AI chat UI.
- No client-side provider secrets.
- No claim that multiple independent agents are running unless orchestration actually launches them.

## 10. Acceptance criteria

1. One authenticated API entry point routes all Cloudlet requests.
2. Every module receives a verified user context and bounded input.
3. A module cannot escalate its permissions or write game state.
4. External evidence is always marked untrusted and cannot override policy.
5. Missing optional modules degrade gracefully.
6. Conversation history and durable memory have separate APIs and tables.
7. Request retries do not duplicate persisted messages.
8. Sources and verification status are represented explicitly.
9. Rate limits and neuron accounting are independent and auditable.
10. Unit, integration, RLS, and security tests cover module boundaries before production rollout.

## 11. Implementation sequence

1. Finalize API contract and identity boundary.
2. Build pure Companion Core router with mock modules and unit tests.
3. Add dedicated Cloudlet rate-limit policy (separate from game AI turn accounting).
4. Confirm Supabase project state and schema; add history/memory migrations only after review.
5. Integrate server-side model adapter and existing Worker capabilities behind the Cloudlet API.
6. Add Search and Verification modules with evidence contract.
7. Add Vision and Education modules.
8. Integrate UI after API contract stabilizes.
9. Run independent security and mobile acceptance tests.

## 12. First executable slice (2026-12-13)

Implemented in `cloudflare/quantum-ai-chat-api/companion-core.mjs` as a pure, dependency-free request boundary and deterministic capability router.

Current behavior:
- requires a server-provided identity marked as verified and validates its UUID;
- validates and bounds message text, conversation ID, locale, and image attachments;
- allowlists image MIME types and attachment size/count;
- strips unknown attachment fields, including arbitrary URLs and instruction-like properties;
- derives dialogue/search/verification/education/vision capabilities from request content and server-validated attachments;
- ignores client-supplied capability and alternate identity fields;
- validates specialist module result envelopes and bounded warnings.

This is a tested foundation, not a complete orchestration service. It does not yet authenticate JWTs itself, query memory/history, invoke specialist modules, call a model, persist messages, implement idempotency, or enforce rate/quota limits. Those responsibilities remain in the authenticated server adapter and later integration stages.

## 13. Module execution slice (2026-12-13)

Added `executeCompanionModules(context, modules)` to the pure Core module.

CI run #22 passed all 28 tests: 17 Companion Core contract/orchestration tests and 11 legacy Worker tests.

- Executes only the allowlisted capabilities selected by the server-side router.
- Uses a fixed order: Search → Verification → Education → Vision.
- Does not invoke modules not selected for the request.
- Converts missing modules, thrown errors, and malformed envelopes into bounded unavailable/error results without leaking provider exception text.
- Verification receives Search output inside an explicit `trustLevel: untrusted_external_data` envelope.
- Verification is skipped when Search is missing, unavailable, or failed.
- Continues with later independent modules when one module fails.

The module registry is injected by trusted server code; it is not read from client request fields. This remains an orchestration primitive only: no real provider adapters, JWT verifier, persistence, model call, or API integration is connected yet.

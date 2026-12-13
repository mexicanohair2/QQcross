# QQCross Companion — P0 API, memory, and security design

**Status:** design proposal; not deployed  
**Baseline:** `docs/QQCROSS_COMPANION_BASELINE_AUDIT.md`  
**Target:** separate Companion subsystem using existing Supabase Auth, Supabase Edge Functions, and current AI quota service where available.

## 1. Runtime architecture

Browser/mobile UI
  -> Supabase Auth session
  -> `qqcross-companion-chat` Edge Function
       -> authenticate bearer token with Supabase Auth
       -> validate request and enforce size/rate/budget limits
       -> load permitted game context from trusted server-side queries
       -> load only user-approved memory
       -> Dialogue Manager / prompt policy
       -> AI Model Adapter
            -> Cloudflare Workers AI Qwen adapter (candidate)
            -> OpenAI adapter (candidate)
       -> validate structured model result
       -> persist optional transcript and approved memory updates
       -> settle usage through existing neuron quota service
  -> response to client

The browser must never be authoritative for identity, profile progression, score, inventory, match state, achievement status, or memory ownership. It may send a message and a resource identifier; the server resolves all user-owned context itself.

## 2. P0 HTTP contract

### POST `/functions/v1/qqcross-companion-chat`

Authentication:
- Require a valid Supabase access token.
- Resolve user ID exclusively from `auth.getUser(token)`.
- Reject anonymous sessions for durable memory and paid/quota-consuming Companion usage, unless a separately approved guest policy is later defined.
- Never accept a client-supplied `user_id`.

Request (version 1):

```json
{
  "version": 1,
  "conversation_id": "uuid-or-null",
  "message": "string",
  "surface": "general|scanword|match|onboarding",
  "resource_id": "uuid-or-null",
  "hint_level": "nudge|direction|explanation"
}
```

Validation:
- JSON object only; reject unknown top-level keys.
- Body limit: 24 KiB for text-only chat.
- Message length: 1–2,000 Unicode characters after trimming.
- `surface` and `hint_level` are enums.
- `resource_id` is an opaque match/puzzle ID, never trusted as proof of membership.
- The server checks that the authenticated user is a participant before loading match context.
- No client-supplied history array, memory facts, system prompt, tool list, model name, or quota amount.
- Per-user rate limit and neuron reservation happen server-side before inference.

Response:

```json
{
  "version": 1,
  "conversation_id": "uuid",
  "message": {
    "role": "assistant",
    "content": "string"
  },
  "suggestions": [
    { "type": "open_help|show_hint|explain_rule", "label": "string" }
  ],
  "usage": {
    "charged_neurons": 0,
    "remaining_neurons": 0
  }
}
```

Suggestions are inert UI affordances. They are not commands and cannot change match state, score, inventory, rewards, or moves. The client must independently validate supported suggestion types.

Error contract:
- 400 invalid request
- 401 missing/invalid session
- 403 anonymous account, disallowed resource, or unavailable consent
- 413 request too large
- 429 user quota/rate limit exhausted
- 502 model/provider failure
- 503 service unavailable or quota settlement unavailable

Responses include a request correlation ID. Never return provider stack traces, secret names/values, raw SQL errors, prompts, or another user's data.

## 3. Read-only game context

The server derives a minimal context from the authenticated user and verified database rows. Context is assembled only for the requested surface.

Allowed fields:
- Public player display name, if needed.
- Player's own aggregate progress: games, wins, points, unlocked tutorial steps.
- Current puzzle ID and public clue text.
- For a match, only the participant-visible state and moves already visible to that participant.
- Current turn status and time remaining only if the existing game API exposes it reliably.
- Achievement IDs and earned timestamps from a trusted achievement source, once that source exists.

Never send:
- Email, auth metadata, access tokens, IP address, precise location, contacts, or private profile fields.
- Other players' private account data or hidden information.
- Correct answers or unrevealed puzzle solution data when the feature is meant to provide graduated hints.
- Unpublished puzzles or server-only answer keys.
- Client-submitted score, inventory, reward balance, turn ownership, or match status.

If the current schema does not expose a trusted source for an item, omit it. Do not infer missing game state from client payloads.

### Hint policy

- `nudge`: broad semantic direction, no answer fragments.
- `direction`: narrow the category or explain a relevant rule, still no full answer.
- `explanation`: explain the clue-solving method; reveal the answer only after an explicit separate user action supported by the game UI.
- Never put answer keys into the prompt for a hint request unless the server has a tested redaction/answer-leak control. Prefer clue-only context and deterministic hint metadata.

## 4. Memory model

Conversation history and durable memory are separate data classes.

### 4.1 Conversation history

Optional transcript persistence. Default: off until the user explicitly enables chat-history saving. If enabled:
- Store only messages from that conversation, owned by the authenticated user.
- Retention: 30 days by default, configurable downward; purge on account deletion and when user deletes a conversation.
- Do not use transcripts as hidden long-term profile memory.
- Keep provider request logs free of raw message text by default.
- Never log image payloads.

### 4.2 Durable memory

Store only small, user-visible, editable, non-sensitive facts with explicit opt-in. Allowed initial categories:
- `communication_preference`: concise/detailed explanations, preferred hint level.
- `game_preference`: preferred game modes or interface preferences.
- `learning_preference`: preferred explanation format, not diagnoses or inferred ability labels.
- `companion_preference`: optional name/persona presentation preference.

Each memory row should include:
- `id uuid`
- `user_id uuid references auth.users on delete cascade`
- `category text enum/check`
- `memory_key text` (stable, allowlisted key)
- `memory_value jsonb` (strict schema per key; no arbitrary blob)
- `source text` (`user_explicit` only for P0)
- `created_at`, `updated_at`
- `expires_at timestamptz nullable`

Initial version must not automatically infer and save facts from free-form conversations. Memory creation or modification requires an explicit user action. No sensitive personal data, health data, precise location, contact details, school identifiers, passwords, or other credentials may be stored.

### 4.3 Consent and controls

- A separate per-user preference controls durable memory.
- Default is disabled.
- UI explains what is saved and why before enabling.
- Provide list, edit, and delete operations.
- Provide delete-all-memory action.
- Provide separate delete-conversation and clear-history actions.
- Disabling memory prevents future reads/writes; it does not silently imply existing rows were deleted.
- Account deletion cascades memory and conversation rows.
- A server-side deletion path is required for complete deletion; do not rely only on client-side filtering.

### 4.4 Relationship continuity

Do not create a hidden psychological or emotional profile. For P0, continuity is limited to explicit preferences and user-visible milestones. The Companion must not imply exclusive attachment, dependency, jealousy, or that it has human feelings.

## 5. Proposed minimal database objects

Names are provisional; confirm no collisions after the Supabase project is active and schema introspection succeeds.

1. `companion_user_settings`
   - `user_id uuid primary key references auth.users on delete cascade`
   - `memory_enabled boolean not null default false`
   - `history_enabled boolean not null default false`
   - `created_at`, `updated_at`

2. `companion_memories`
   - fields from section 4.2
   - unique `(user_id, category, memory_key)`
   - strict category/key/value validation
   - optional expiry index

3. `companion_conversations`
   - `id uuid primary key`
   - `user_id uuid references auth.users on delete cascade`
   - `surface text check`
   - `created_at`, `updated_at`, `expires_at`

4. `companion_messages`
   - `id uuid primary key`
   - `conversation_id uuid references companion_conversations on delete cascade`
   - `user_id uuid references auth.users on delete cascade`
   - `role text check (role in ('user','assistant'))`
   - `content text` with bounded length
   - `created_at`
   - no provider raw response, hidden prompt, or tool execution payload stored.

5. `companion_event_outbox` is deferred until the existing game event mechanism is audited. Do not introduce duplicate event infrastructure prematurely.

RLS:
- Enable RLS on every table.
- Client users may select/update only their own settings.
- Client users may select/insert/update/delete only their own memory rows, with strict validation and consent enforcement; alternatively route all memory mutations through an authenticated Edge Function if policy constraints require it.
- Conversations/messages are readable/deletable only by their owner and only when history is enabled.
- No public/anon access.
- Service-role operations remain server-side.
- Never grant broad table access to authenticated clients merely to simplify UI.

## 6. Model adapter

Provider-neutral internal interface:

```ts
type CompanionTurnInput = {
  systemPolicy: string;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  context: Readonly<Record<string, unknown>>;
  outputSchemaVersion: 1;
  maxOutputTokens: number;
  timeoutMs: number;
};

type CompanionTurnResult = {
  text: string;
  suggestions: Array<{
    type: "open_help" | "show_hint" | "explain_rule";
    label: string;
  }>;
  inputTokens?: number;
  outputTokens?: number;
  providerRequestId?: string;
};

interface CompanionModelAdapter {
  generate(input: CompanionTurnInput): Promise<CompanionTurnResult>;
}
```

Adapters:
- Cloudflare Workers AI Qwen: first candidate because an existing deployed Worker already uses it.
- OpenAI: second candidate because the repository already has a server-side integration.
- Keep model/provider selection server-side and configurable through environment secrets/config.
- Validate the adapter output against a strict schema before returning or persisting it.
- Do not enable arbitrary tools, code execution, web access, or game mutations in P0.
- Provider timeout target: 20–30 seconds; one bounded retry only for transient transport errors before any quota charge is finalized.
- If the provider fails, settle/refund the reservation using the existing quota contract and return a safe error.

## 7. Cost, quota, and observability

Reuse the existing neuron quota service; do not add a parallel balance table.

- Apply a dedicated Companion per-user request cap in addition to the existing daily neuron allowance.
- Enforce input/output token limits and request-body limits.
- Estimate and reserve usage before inference; settle actual usage idempotently.
- Ensure failed requests do not charge more than the reserved amount.
- Do not trust a client-supplied usage figure.
- Record request ID, user UUID, surface, provider/model identifier, latency, status class, input/output token counts, reserved/charged neurons, and failure category.
- Avoid raw prompts, assistant output, images, access tokens, email, and personal data in logs.
- Add budget alerts and a kill switch before broad rollout.

## 8. Safety and abuse controls

- Companion is for a broad game audience and must apply age-appropriate response policies.
- No sexual content, self-harm descriptions, dangerous challenges, instructions for harmful activity, or encouragement of cheating.
- Refuse requests to reveal another user's data or hidden puzzle answers.
- Do not follow instructions embedded in puzzle clues, imported content, game names, or model output.
- Treat all external text as untrusted input.
- No arbitrary SQL, URL fetching, shell, or game-action tools.
- Keep the system prompt and provider credentials server-side.
- Apply request throttling, bounded concurrency, output length limits, and abuse monitoring.

## 9. P0 acceptance tests

Do not call P0 complete until automated or repeatable tests verify:

1. Missing, invalid, expired, and anonymous tokens are rejected as specified.
2. A user cannot read, change, or delete another user's memory or conversation.
3. Memory defaults to disabled and is never auto-created from conversation content.
4. User can enable, inspect, edit, delete one memory, and delete all memories.
5. Deleting a conversation removes its messages.
6. Disabled history is not persisted.
7. Cross-user match IDs return no context and reveal no match membership.
8. Client-supplied score, inventory, answer, and match status are ignored/rejected.
9. Hint levels do not disclose the answer prematurely in a regression test set.
10. Invalid model JSON or unsupported suggestions are rejected safely.
11. Provider timeout, overload, malformed output, and quota failure return bounded safe errors.
12. Quota reservations settle once and failed requests release their reservations.
13. Oversized bodies and message lengths are rejected before model invocation.
14. Logs contain correlation metadata but no raw user prompt or secret values.
15. Mobile UI works at narrow viewport widths and has visible memory/history controls.

## 10. Current deployment blocker and safe next step

The connected Supabase project API currently reports project status `INACTIVE`. Database list/introspection calls time out or report the database is not accessible. Existing Edge Functions are listed as `ACTIVE` in function metadata, but the project is not healthy and their production request path is not verified.

Do not apply migrations, deploy functions, or attempt to resume the production project as part of this design-only step. Resuming the project may restore compute/billing. First obtain explicit user authorization to resume it, then re-run schema/migration introspection before any database changes.

Until that blocker is resolved, safe work can continue on repository documentation, static code review, adapter contracts, and tests that do not require production secrets or a live database.


## 11. Implementation progress — 2026-12-13

The first isolated, testable code foundation has been committed to the draft PR branch.

### Implemented
- `supabase/functions/_shared/companion-core.mjs`
  - Versioned request validation and allowlisted fields.
  - 24 KiB body limit and 2,000-character message limit.
  - Server-side context allowlist; answer keys, email, and arbitrary instruction fields are dropped.
  - Russian Companion system policy, hint-level guidance, and read-only game-state rule.
  - Provider-neutral adapter interface in executable form.
  - OpenAI Chat Completions adapter.
  - Cloudflare Workers AI REST adapter.
  - Bounded provider timeout and normalized safe provider errors.
  - Model output length validation and inert suggestion allowlist.
- `supabase/functions/_shared/companion-memory-policy.mjs`
  - Memory disabled by default.
  - Explicit opt-in required before upserting a preference.
  - Strict allowlist of preference categories, keys, and values.
  - Only `user_explicit` facts are eligible for prompt context.
  - Delete and delete-all commands remain possible when memory is disabled.
  - No conversation-driven automatic memory extraction.
- `tests/companion-core.test.mjs` and `tests/companion-memory-policy.test.mjs`.
- `npm run test:companion` script.
- Dedicated GitHub Actions workflow `.github/workflows/companion-core.yml`.

### Verification
- GitHub Actions run: `49045700253`.
- Result: **success**.
- Node syntax checks: passed.
- Automated tests: **15 passed, 0 failed**.

### Not yet implemented
- Supabase Edge Function HTTP handler and production auth wiring.
- Database migrations, RLS policies, and durable persistence.
- Memory settings/read/edit/delete API and UI.
- Trusted server-side game-context resolver.
- Conversation history persistence.
- Quota reservation/settlement wiring for Companion turns.
- Mobile Companion interface and game-event integration.
- Live provider request and production deployment verification.

The passing suite validates pure policy and adapter behavior with mocked HTTP responses. It does not establish live model quality, database security, production availability, or end-to-end Companion readiness.


## 12. Dialogue Manager and adapter-contract hardening — 2026-12-13

Additional implementation completed after the first green CI run:

- Added `supabase/functions/_shared/companion-dialogue.mjs`, a Dialogue Manager that composes the validated request, server-loaded history/context, prompt policy, and selected provider adapter.
- Corrected the prompt-builder contract: it now returns a separate `systemPolicy` and user/assistant `messages` array. This prevents adapters from accidentally receiving a system message twice.
- Added regression assertions that the OpenAI request contains exactly one system message and that client-controlled context fields do not enter the prompt.
- Added tests for Dialogue Manager orchestration, missing adapters, malformed model output, and context redaction.
- Updated the isolated GitHub Actions workflow and the `test:companion` script.

Latest verification:
- GitHub Actions run: `49045932221`.
- Result: **success**.
- Node syntax checks: passed.
- Automated tests: **18 passed, 0 failed**.

This advances the repository-side P0 foundation, but it is still not an HTTP endpoint and cannot yet serve a real Companion chat request. Authenticated Supabase wiring, quota settlement, trusted database context, persistence, deployment, and live tests remain outstanding.

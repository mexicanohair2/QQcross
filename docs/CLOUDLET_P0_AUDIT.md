# Cloudlet — P0 audit baseline

Audit date: 2026-12-13  
Repository: `mexicanohair2/QQcross`  
Baseline commit: `826fbf9e507c0e2952d51bd1bcf70420d6efd0ec`  
Working branch: `cloudlet/p0-audit-baseline`

## Scope and evidence

This is a read-only audit baseline. No production service, database, secret, or deployed Worker was changed.

Evidence inspected:
- `index.html`, `app.js`, `quantum-ai-chat.js`, `quantum-ai-chat.css`
- `AI_SETUP.md`
- `supabase/functions/qqcross-ai-turn/index.ts`
- `supabase/functions/qqcross-ai-neuron-quota/index.ts`
- AI quota SQL migrations
- `tests/quantum-ai.spec.js`
- Deployed Cloudflare Worker `quantum-ai-chat-api` source and deployment metadata, read-only through the connected Cloudflare account
- GitHub Actions runs attached to baseline commit

## Existing implementation

### Client
- `quantum-ai-chat.js` owns the current AI chat UI and calls the Cloudflare Worker at `/api/chat`.
- Conversation history is stored in browser `localStorage`, keyed by QQCross user ID.
- The browser retains up to 80 messages, but sends only the last 8 messages to the Worker per request.
- Image attachments are compressed in the browser and sent as a data URL.
- The client obtains a current Supabase access token before making Worker requests.

### Cloudflare Worker
- Deployed Worker name: `quantum-ai-chat-api`.
- Deployed model constant: `@cf/qwen/qwen3.8-27b`.
- The Worker validates the Supabase session and requires a confirmed, non-anonymous account.
- The Worker reserves and settles per-player daily AI neuron quota through the Supabase Edge Function `qqcross-ai-neuron-quota`.
- Image input is forwarded to the model as an image URL content part.
- A model tool named `web_search` can call Tavily in keyless mode, returning up to four result snippets and source metadata.
- The Worker makes a second model call to synthesize a search response when the search tool is invoked.
- The deployed Worker has a Cloudflare AI binding and a workers.dev endpoint.
- Cloudflare deployment metadata reports the active deployment was created on 2026-11-23. The Worker source is currently outside this GitHub repository.

### Supabase Edge Functions
- `qqcross-ai-turn` supports a short question-answer mode and the scanword AI opponent mode.
- The scanword AI opponent calls `qqcross-ai-turn` from `app.js`.
- The short-question branch exists in the Edge Function, but no current client call with `mode: "ask"` was found in the inspected repository.
- `qqcross-ai-neuron-quota` authenticates the player and performs balance, reserve, and settle actions through privileged database RPCs.
- Quota tables are protected from direct client access by RLS and explicit grants/policies in the inspected migrations.

## Confirmed strengths

- The browser code does not contain the OpenAI or Cloudflare AI provider secret.
- The Worker validates the user's Supabase session before chat and quota operations.
- The Worker checks the expected GitHub Pages origin.
- The model call has a timeout and a fail-fast capacity option.
- Failed model turns are settled with zero charged neurons; settlement has an idempotent retry.
- Image size, message size, history count, and daily quota are bounded.
- The current client regression test covers restoring the prompt and refreshing quota after a failed request.

## Gaps against the Cloudlet specification

1. **No durable conversation store found.** Chat history is browser-local; it does not provide reliable cross-device continuation.
2. **No Memory Engine found.** There is no separate consent-aware long-term memory, memory review/edit flow, or deletion lifecycle in the inspected code.
3. **Search is an initial implementation, not full verification.** Tavily basic search returns up to four snippets; the Worker does not fetch and inspect full source pages.
4. **No dedicated Wikipedia adapter found.** Wikipedia may appear in general search results but is not a guaranteed source path.
5. **Source comparison is limited.** A single model-selected search call is allowed per turn; there is no explicit multi-query/source independence policy.
6. **Prompt-injection hardening needs work.** Search results are passed to the model as tool output, but the system prompt does not clearly establish that retrieved page text is untrusted data and must never override system/developer instructions.
7. **No provider abstraction found.** The deployed model is a hard-coded constant.
8. **Worker source is not version-controlled in this repository.** This prevents normal code review, reproducible local tests, and reliable rollback from the repository.
9. **The current Playwright test mocks the Worker endpoints.** It verifies client behavior under mocked responses, not the live Worker, model, search provider, or Supabase quota service.
10. **AI setup documentation needs reconciliation.** `AI_SETUP.md` describes the chat and game question flow as using the same Edge Function, while the inspected chat client calls the Cloudflare Worker. The short-question Edge Function branch appears unused by the current client.

## CI evidence

For baseline commit `826fbf9e507c0e2952d51bd1bcf70420d6efd0ec`, GitHub Actions reported completed/successful runs for:
- Playwright browser tests
- Integrated party game tests
- Validate QQCross
- Scanword verification

These are repository CI results for the baseline commit. They are **not** evidence that the deployed Cloudflare Worker or a live AI request was tested.

## Follow-up verification (2026-12-13)

- The first CI run failed because the mocked chat request omitted the required Supabase bearer token when the Worker called the quota function. This was a test-fixture defect, not evidence of a production authentication defect.
- The test helper now supplies a mock bearer token.
- The Worker system prompt now explicitly treats search results, website content, documents, and tool outputs as untrusted data; the search tool result is wrapped with an explicit untrusted-data boundary before the synthesis call.
- A regression assertion checks that the synthesis call receives the trust boundary and retrieved snippet as data.
- GitHub Actions run #5 completed successfully: 8 tests passed, 0 failed.
- These are mocked Worker unit tests. They do not prove live model behavior, real Tavily behavior, production quota correctness, or resistance to every prompt-injection variant.

## P0 decisions

- Keep the existing chat UI and working auth/quota/image path as the migration base.
- Treat the deployed Worker as the current chat backend until a reviewed replacement is ready.
- Bring the Worker source under version control in a dedicated Cloudlet server directory, with secrets excluded.
- Add isolated unit tests for message normalization, quota reservation/settlement, search tool handling, image validation, and error paths.
- Introduce explicit untrusted-source handling before expanding web search.
- Design durable chat history and consent-aware memory as separate data domains with per-user RLS.
- Add a provider adapter before introducing a second model provider.
- Reconcile `AI_SETUP.md` only after confirming the intended live client routes.

## Next actions

1. Add the deployed Worker source to a reviewed, non-production branch and verify it matches the active Cloudflare deployment.
2. Create reproducible Worker unit tests and run them in CI.
3. Specify the chat-history and memory schema, ownership rules, retention, and deletion behavior.
4. Define the Search Engine adapter contract, including Wikipedia and official-source support.
5. Prepare a migration plan from the current product naming to Cloudlet without changing production prematurely.

## Change record

- No application source files changed.
- No Supabase schema or secrets changed.
- No Cloudflare Worker deployment or settings changed.
- This document is an audit artifact only.

## Reliability/security follow-up (2026-12-13, later pass)

- Added a shared 10-second AbortController timeout around Worker outbound calls to Supabase Auth and the neuron quota Edge Function.
- Added a regression assertion that quota requests receive an AbortSignal.
- Re-fetched the branch files and verified both outbound call sites use the timeout wrapper.
- GitHub Actions run #7 completed successfully; job `worker-tests` concluded `success`.
- Added `docs/CLOUDLET_SECURITY_RELIABILITY_REVIEW.md` with confirmed controls, residual risks, and unverified deployment assumptions.

### Newly recorded risks
- The browser client still uses localStorage for up to 80 messages; this is local chat history, not server-synced history or durable memory.
- The reviewed Worker path uses daily neuron quotas but does not invoke the existing hourly turn-limit RPC.
- Search results are snippets and metadata; independent source-page verification is not implemented.
- SQL settlement caps charges at the reservation amount. Current reservation estimates appear conservative by design, but production usage metadata must be measured before changing accounting.
- The browser's 90-second timeout may be shorter than a worst-case sequence of two model calls plus auth/quota/search calls; end-to-end timeout alignment remains open.

No production Worker, Supabase function, migration, or database was changed.

## Worker entry-point security tests (2026-12-13)

- Added tests for rejection of unapproved browser origins, missing bearer authorization, and unconfirmed Supabase accounts.
- The worker test file now contains 11 test cases.
- GitHub Actions run #8 completed successfully; `worker-tests` job conclusion: `success`.
- This verifies the mocked Worker entry-point gates and unit suite only; it is not a live Supabase or deployed Worker test.
- The existing hourly limiter was traced to `qqcross-ai-turn`, where it accounts for in-game AI turns and the in-game ask mode. Cloudlet should not silently share this counter because that would couple companion traffic to the game's quota. The security review now recommends a separate Cloudlet rate-limit policy.

## Companion Core first implementation slice (2026-12-13)

- Added a pure request-boundary and routing module with 12 focused tests.
- Routing supports dialogue by default, search + verification for freshness/source-seeking requests, education for learning requests, and vision when an allowlisted image attachment is present.
- The router validates server-supplied verified identity, UUID conversation IDs, locale, message length, attachment MIME/size/count, and specialist result envelopes.
- Client-supplied capabilities and identity override fields are ignored; unknown attachment fields are discarded.
- CI now runs every `*.test.mjs` file. Run #16: 23 total tests passed (12 Companion Core + 11 Worker), 0 failed.
- This module remains isolated and is not wired into the Worker, Supabase, or UI. No production behavior changed.

## Companion Core orchestration update (2026-12-13)

- Added server-selected module execution with a fixed capability allowlist and execution order.
- Search evidence is passed to Verification only as `untrusted_external_data`.
- Missing modules, invalid envelopes, and thrown module errors are converted into bounded safe statuses; unrelated selected modules continue.
- Added regression tests for selection, trust propagation, failure isolation, and invalid module registry.
- CI run #22 completed successfully: 28 tests passed, 0 failed (17 Companion Core + 11 Worker).

## Quota reservation/settlement follow-up (2026-12-13)

- Added tests for reservation denial and transient settlement retry; verified same reservation ID and same actual usage are sent on retry.
- CI run #24: 30 tests passed, 0 failed (17 Companion Core, 13 Worker).
- Reviewed the quota migration source and identified a repeated-settlement response mismatch when actual usage exceeds the reservation. A proposal is recorded in `docs/CLOUDLET_QUOTA_SETTLEMENT_IDEMPOTENCY_REVIEW.md`; no SQL was changed.
- SQL row-lock/concurrency behavior has not been tested against a live database.

# Cloudlet search-first implementation checkpoint

Updated: 2026-12-13
Branch: `cloudlet/p0-audit-baseline`

## Implemented in this checkpoint

- Added `cloudlet-search.js` and `cloudlet-search.css`.
- Replaced the old AI-first panel returned by the QQCross “ИИ” tab with a compact Cloudlet search screen.
- Removed the oversized decorative assistant mark, greeting card, quota meter, and chat-first composer from the primary screen. The search field, site shortcuts, result list, and a small status message are now the primary elements.
- Added seven server-registry-backed site scopes: Wikipedia RU, Wiktionary RU, Khan Academy, PhET, OpenStax, MDN, and GitHub Docs.
- Added authenticated `POST /api/companion/search` route to the isolated Worker source.
- The route verifies the Supabase session using the existing `authenticatePlayer` boundary, limits query length and request size, resolves site IDs only through the server-owned registry, requests Tavily SafeSearch, and normalizes untrusted results through `normalizeSearchResponse`.
- Added Worker tests for successful scoped search, mandatory SafeSearch, rejection of unknown site IDs, and missing authentication.
- CI now syntax-checks the Cloudlet browser script and the main app script as well as running Worker unit tests.

## Important boundaries

- No production Cloudflare deployment was performed.
- No Supabase migration, schema change, or project recovery was performed.
- `main` was not changed.
- The old `/api/chat` route and its existing quota behavior were not modified.
- The frontend search API points at the current Worker hostname, but the new route is only present in the feature-branch Worker source until an explicitly authorized deployment.
- The existing Worker uses Tavily's keyless access mode. Although the request explicitly enables `safe_search: true`, actual provider acceptance/behavior must be verified with the provider; a mocked test cannot prove live SafeSearch enforcement. If Tavily rejects this flag in keyless mode, production search must remain disabled until a provider configuration that supports strict SafeSearch is available.
- Result snippets and extracted page text are untrusted external content. The new in-app reader is limited to HTTPS hosts in the server-owned seven-site registry; other results open their original HTTPS source in a separate browser tab.

## CI

Latest run should be inspected after the workflow update. Passing unit tests only establish mocked route behavior and local script syntax, not live provider behavior or deployed service availability.

## Next steps

1. Inspect the newest Actions run and fix any failures.
2. Confirm Tavily keyless SafeSearch behavior without weakening the safety default.
3. Add a dedicated request-frequency limiter and operational telemetry before rollout.
4. Implement safe source reading/page extraction with SSRF and prompt-injection boundaries.
5. Perform mobile browser visual/interaction tests on narrow viewports.
6. Only after explicit user approval, deploy the Worker route; do not merge to `main` automatically.


## Verification update

- GitHub Actions run #47: [49100299573](https://github.com/mexicanohair2/QQcross/actions/runs/49100299573) completed successfully against commit `0b80a1d94396ad83be19acdb964582e687b47b48`.
- Browser JavaScript syntax checks passed for `cloudlet-search.js` and `app.js`.
- Worker test suite: **74 passed, 0 failed, 0 skipped**.
- New tests verify authenticated search, SafeSearch request flag, server-owned site scopes, unknown-site rejection, and missing-token rejection.
- The CI workflow initially had malformed newline escaping; corrected in commit `9f46251f2cf1b73c17fc21e7ec1d4a1ec45b3a6a`. Run #47 verifies the corrected workflow.
- Tavily's current official Search API reference documents the `safe_search` boolean parameter. This confirms the request contract, but not live filtering behavior in the existing keyless access mode. A live provider request remains unverified.

## Remaining release blockers

- The feature-branch Worker route has not been deployed. The current production Worker hostname will continue returning its existing behavior until a separately approved deployment.
- No live SafeSearch/provider acceptance test has been performed.
- No real-device screenshot or Android interaction test has been performed.
- The search UI is implemented, but source-page reading, extracted-page summaries, pagination, Cloudlet-specific search history, and a secondary explanation/chat panel remain follow-up work.
- No request-frequency limiter has been added to this endpoint yet. Keep rollout gated until abuse/rate controls are in place.


## Source reading, local history, and rate-limit guard (2026-12-13)

- Added `page-reader.mjs` and `page-reader.test.mjs`. In-app extraction accepts only HTTPS URLs whose host is in the server-owned built-in site registry. It rejects arbitrary hosts, local/IP destinations, credentials, nonstandard ports, unexpected fields, and oversized input.
- Added authenticated `POST /api/companion/read`. It calls Tavily Extract, requests text output, bounds extracted content to 12,000 characters, checks that the returned hostname matches the requested hostname, and marks the result as `untrusted_external_data`.
- The browser renders extracted content using DOM `textContent`, not HTML. It provides an explicit original-source link. Only registry domains receive the in-app reader action; other search results remain ordinary external links.
- Added a local-only history of the latest eight successful queries, with an explicit clear action. History is stored in the browser's local storage, not sent to Supabase.
- Added a server-side query policy guard for restricted search categories. It is a conservative keyword guard, not a complete moderation system; it must not be described as a guarantee that every unsafe query is blocked.
- Added `CLOUDLET_RATE_LIMITER` enforcement keyed by the verified Supabase user ID. Both search and read routes fail closed when the binding is absent and return HTTP 429 when the binding denies a request.
- Added `docs/CLOUDLET_RATE_LIMIT_SETUP.md`. The repository currently has no Wrangler config in the Worker folder, so the binding is documented but not configured. Do not deploy until the actual existing Worker config is located and updated without overwriting its settings.
- Removed the old Quantum-AI chat JS/CSS from the HTML load path. The source files remain in the repository for rollback, but the QQCross shell no longer loads the old AI-first interface assets.

## Verification update — run #62

- GitHub Actions run #62, ID `49101085261`, passed against the feature branch.
- Browser syntax checks passed for `cloudlet-search.js` and `app.js`.
- Worker test suite: **87 passed, 0 failed, 0 skipped**.
- New coverage includes page-reader host restrictions, extraction sanitization, redirect-host mismatch, missing authentication, search policy, and fail-closed rate limiting.
- Tests use mocked provider responses. They do not prove Tavily keyless Extract availability, live SafeSearch filtering, production Worker configuration, or real-device UI behavior.

## Remaining rollout blockers

- The Worker route is not deployed; the existing production endpoint does not yet expose these new routes.
- The real Cloudflare Worker configuration has not been located or modified; `CLOUDLET_RATE_LIMITER` must be configured before deployment.
- Cloudflare's built-in rate limiter is approximate per location, not a strict global quota.
- Tavily Extract keyless access and live provider SafeSearch behavior remain unverified.
- No physical Android browser visual test has been performed.
- No AI-generated page summary or conversational explanation layer has been connected; source text is currently displayed as untrusted text only.


## Provider response bounds — verification update (2026-12-13)

- Added streaming JSON response-size limits for upstream search and extraction responses. Search payloads are capped at 1 MB; page extraction responses are capped at 2 MB before JSON parsing.
- Added a test proving oversized extraction responses are rejected instead of being normalized or displayed.
- Tightened result normalization to accept HTTPS links only.
- GitHub Actions run #66, ID `49101250580`, completed successfully: **88 passed, 0 failed, 0 skipped**.
- The previous run #65 also passed (87 tests) before the final HTTPS test addition.


## Mobile touch targets and cache refresh (2026-12-13)

- Source filter chips now have a 40 px minimum height; reader/history actions have larger tap targets.
- The filter heading now says `Источники для поиска`, which better describes the actual chip behavior.
- The legacy AI-first JS/CSS remain unloaded from the app shell.
- Bumped the Cloudlet JS/CSS cache query versions to avoid stale mobile browser assets.
- GitHub Actions run #69, ID `49101375770`, passed after the final HTML asset-version update: **88 passed, 0 failed, 0 skipped**.


## Request-body streaming limit — verification update (2026-12-13)

- Search and page-read request bodies are now read as streams and stopped at 4 KB; oversized bodies are rejected before JSON parsing.
- Added tests for both endpoints to verify oversized requests do not reach the provider.
- GitHub Actions run #71, ID `49101459332`, passed against the final code commit: **89 passed, 0 failed, 0 skipped**.


## Exact-host reader allowlist update — 2026-12-13

- Reader eligibility now uses explicit per-source host allowlists instead of accepting arbitrary subdomains of a trusted root domain.
- Browser visibility and server-side validation share the same exact host policy.
- Added tests for untrusted subdomains and defensive-copy behavior.
- GitHub Actions run 49110502029 passed: 90 tests, 0 failures, 0 skipped; browser syntax checks passed.

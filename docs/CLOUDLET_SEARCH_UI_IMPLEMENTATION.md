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
- No independent page verification or safe page-reader has been implemented yet. Result snippets are untrusted excerpts; links open the original HTTPS source in a separate browser tab.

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

# Cloudlet live Worker audit — 2026-12-13

## Scope and method

Read-only inspection of the connected Cloudflare account and the GitHub feature branch. No Worker upload, setting update, secret change, route change, deployment, Supabase operation, or production mutation was performed.

Worker inspected: `quantum-ai-chat-api`.

## Live Cloudflare state observed

- The active deployment is dated 2026-11-23. One deployed version receives 100% of traffic.
- The deployed Worker has the Cloudflare AI binding named `AI`.
- Its configured application bindings include `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Values are intentionally omitted from this report.
- No `CLOUDLET_RATE_LIMITER` binding is present in the deployed Worker settings.
- The deployed entrypoint exposes `GET /health`, `GET /api/balance`, and `POST /api/chat`.
- The deployed script does not expose `POST /api/companion/search` or `POST /api/companion/read`.
- The Worker has its `workers.dev` hostname enabled. The architecture inspection did not report a custom domain or route for this Worker.
- The deployed source uses the existing Tavily keyless search path from the chat flow. It does not contain the new Cloudlet page-extraction route. Live Tavily SafeSearch behavior and Extract availability remain unverified.

## GitHub feature-branch state observed

The branch `cloudlet/p0-audit-baseline` contains:
- `POST /api/companion/search` and `POST /api/companion/read` routes in `cloudflare/quantum-ai-chat-api/worker.mjs`.
- A fail-closed `CLOUDLET_RATE_LIMITER` requirement for both routes.
- Search-result normalization, server-owned site scopes, page-reader validation, bounded request/provider response bodies, and unit tests.

The feature branch therefore contains capabilities that are not present in the currently deployed Cloudflare Worker.

## Release blockers

1. The actual Cloudflare rate-limit binding must be configured for a controlled non-production deployment before the new routes can pass their required fail-closed guard.
2. A staging deployment target and its existing settings must be identified before any deployment is attempted.
3. Tavily live Search SafeSearch behavior and Extract access must be verified in staging; mocked tests do not establish provider behavior.
4. The Android browser UI still needs real-device interaction and visual checks.
5. The safe source-summary/explanation layer remains a separate unfinished feature.

## Safety boundary

Do not upload the feature-branch Worker over the active Worker as a shortcut. The currently deployed script contains existing chat and quota behavior; a replacement must preserve and regression-test those paths. No production deployment or merge to `main` is authorized by this audit.

## Evidence limitation

This report records configuration and source state observed through read-only Cloudflare API calls and GitHub branch reads on 2026-12-13. It does not establish observed live request traffic, successful end-to-end search, Supabase health, or real-device behavior.


## Staging target discovery

- Listed Worker scripts in the connected Cloudflare account (read-only). The account contains only `qq-ai-cloud-api` and `quantum-ai-chat-api`.
- No separate staging Worker was found. The existing `quantum-ai-chat-api` is the live Worker described above; the other Worker is not assumed to be a safe staging target and was not modified or inspected as a substitute.
- Therefore there is currently no confirmed isolated Cloudlet staging deployment target in this account.


## Tavily API contract review

- Reviewed the current official Tavily Search API reference. It documents the `safe_search` boolean parameter; the feature-branch search request sets it to `true`. This confirms the parameter is part of the documented request contract, but does not prove that the deployed provider accepted or enforced it in a live request.
- Reviewed the current official Tavily Extract API reference. Its documented authorization is a required Bearer API token. The feature-branch reader currently sends `X-Tavily-Access-Mode: keyless` and no Authorization header. The reviewed Extract reference does not document this keyless mode.
- A read-only Cloudflare query of the live Worker secret-binding list returned no entries. No Tavily API secret is currently configured on the live Worker.
- Result: Tavily Extract keyless access is not established by the available documentation or account configuration. Treat the reader provider call as a release blocker until an authorized staging credential/provider path is available and tested. Do not place an API key in GitHub source or browser code.
- References: Tavily Search API: https://docs.tavily.com/documentation/api-reference/endpoint/search ; Tavily Extract API: https://docs.tavily.com/documentation/api-reference/endpoint/extract .


## Exact-host reader allowlist hardening (2026-12-13)

- A follow-up code review found that the reader accepted any subdomain of a registry domain. This was broader than the intended built-in source boundary.
- Replaced wildcard subdomain acceptance with per-site exact reader-host allowlists. Only explicitly listed hosts are now accepted; the initial aliases include `www.khanacademy.org` and `www.openstax.org` where needed.
- The browser now offers the in-app reader only for those same exact hosts, matching the server-side policy.
- Added regression tests rejecting `attacker.khanacademy.org` and `usercontent.openstax.org`, and tests that the returned allowlist is defensively copied.
- GitHub Actions run 49110502029 passed: 90 tests, 0 failures, 0 skipped. Browser JavaScript syntax checks also passed.
- This is source-level hardening on the feature branch only; no Worker deployment or Pages publication occurred.

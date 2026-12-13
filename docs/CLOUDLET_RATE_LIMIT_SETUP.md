# Cloudlet Worker rate-limit binding

Cloudlet's search and page-reading routes require the `CLOUDLET_RATE_LIMITER` binding. The Worker deliberately fails closed with HTTP 503 when this binding is absent.

## Recommended initial configuration

Add this binding to the existing Wrangler configuration for the Cloudlet Worker. Do not replace the current Worker name, entry point, compatibility date, variables, or other bindings.

```toml
[[ratelimits]]
name = "CLOUDLET_RATE_LIMITER"
namespace_id = "REPLACE_WITH_A_UNIQUE_ACCOUNT_INTEGER"

  [ratelimits.simple]
  limit = 30
  period = 60
```

- Replace the namespace placeholder with a positive integer unique within the Cloudflare account. Do not copy an ID already used by another rate-limit namespace in that account.
- The initial threshold is 30 calls per 60 seconds per authenticated QQCross user key.
- Search and in-app page reading share the same per-user allowance.
- The Worker uses the verified Supabase user ID as the key. It never trusts a user ID supplied by the browser.

## Accuracy limitation

Cloudflare's Rate Limiting binding is approximate and is evaluated separately in each Cloudflare location. It is useful as an abuse and cost guard, but it is not a strict global quota. A strict global limit would require a Durable Object or another centralized counter.

## Deployment gate

- This repository currently has no Wrangler configuration file in `cloudflare/quantum-ai-chat-api/`.
- Do not invent a Worker name or replace an existing configuration.
- Add the binding to the actual deployment configuration only after locating and reviewing it.
- Do not deploy the Worker until the binding is configured and the existing production settings are preserved.

Official documentation: https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/


## Required provider secret

The Cloudlet Search and page-reader routes also require a server-side Cloudflare secret named `TAVILY_API_KEY`. Configure it with the Worker secret-management interface only after an authorized Tavily account/key is available. The secret is sent to Tavily using the documented Bearer authorization header and is never exposed to the browser. Without it, both endpoints return HTTP 503 without making an upstream provider request.

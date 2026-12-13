# Cloudlet integration handoff

The integration branch is based on the current main branch and preserves the existing QQCross Cloud companion, chat scripts, and game shell. Cloudlet search UI is embedded beneath the existing companion entry rather than replacing it.

The search and page-reader Worker endpoints are included in source, but are not production-ready until the following are configured and verified:

- Cloudflare secret `TAVILY_API_KEY` (server-only, documented Bearer auth).
- Cloudflare `CLOUDLET_RATE_LIMITER` binding.
- A real Worker deployment configuration and a separate staging target.
- Live endpoint smoke tests with a valid Supabase session.
- Android browser checks and regression checks for the existing `/api/chat` and quota behavior.

The Worker fails closed when the provider key or rate-limit binding is missing. No production Worker, secret, route, Supabase resource, or main branch is modified by this integration work.

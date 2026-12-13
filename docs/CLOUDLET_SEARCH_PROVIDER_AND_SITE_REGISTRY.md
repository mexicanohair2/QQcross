# Cloudlet — Search Provider and Built-in Site Registry

Status: architecture specification; no search endpoint or provider adapter implemented.
Updated: 2026-12-13.
Branch: cloudlet/p0-audit-baseline.

## 1. Product decision

Cloudlet is a search-first surface inside QQCross. It should behave primarily like a compact mobile search engine with a curated set of built-in site shortcuts and source-rich results. It is not a full-screen chatbot.

The language model is optional supporting infrastructure for query interpretation, concise explanations, page summaries, and follow-up questions. It must not be required for a normal search results page.

## 2. Research translated into product principles

### Brave Search

Brave presents AI-assisted answers in the same results page as supporting websites, videos, and other result types. Its Search API explicitly separates human-facing ranked Web Search results from LLM Context intended for machine consumption. This maps well to Cloudlet: use structured Web Search results for the UI, and invoke synthesis only when it adds value.

Official references:
- https://brave.com/search/
- https://brave.com/whats-new/search/
- https://api-dashboard.search.brave.com/documentation/services/web-search
- https://api-dashboard.search.brave.com/documentation

### Kagi

Kagi Lenses constrain results to selected websites, topics, regions, dates, and file types. Cloudlet can adopt the concept as a small, understandable set of site/category shortcuts rather than exposing complex query syntax.

Official reference:
- https://help.kagi.com/kagi/features/lenses.html

### Arc Search

Arc's original mobile-search design emphasized immediate query entry, a clean reading surface, and fewer distractions. Cloudlet can borrow the mobile-first hierarchy, but not Arc's product identity or proprietary visuals. Arc has announced the sunset of its AI features and Android app in 2026, so this is a historical design reference, not a platform dependency.

Official references:
- https://arc.net/blog/arc-search
- https://resources.arc.net/hc/en-us/articles/25482329571479-Arc-for-iOS-Android-Arc-Search

### Material Design and Apple HIG

Material distinguishes assist, filter, input, and suggestion chips; chips are contextual options, not replacements for primary buttons. Its guidance recommends short labels, grouped inline presentation, wrapping, and usable touch targets. Apple recommends a clear search field, suggestions, scope filters, and concise prioritized results.

Official references:
- https://m3.material.io/components/chips/guidelines
- https://developer.apple.com/design/human-interface-guidelines/search-fields
- https://developer.apple.com/design/human-interface-guidelines/buttons

## 3. Built-in site registry — initial proposal

The registry is product-owned configuration, not arbitrary client-supplied URLs. Each entry has a stable ID, display label, canonical host, category, home URL, and a search-domain scope. The search backend constructs the provider query; the browser never sends a raw provider URL or arbitrary site filter as an authorization decision.

Initial categories and candidates:

| Category | Display label | Host / scope | Intended use |
|---|---|---|---|
| Reference | Википедия | ru.wikipedia.org | General reference and background |
| Reference | Викисловарь | ru.wiktionary.org | Word meanings and language |
| Learning | Khan Academy | khanacademy.org | Structured learning |
| Learning | PhET | phet.colorado.edu | Interactive science and math simulations |
| Learning | OpenStax | openstax.org | Open educational textbooks |
| Technology | MDN | developer.mozilla.org | Web platform and programming documentation |
| Technology | GitHub Docs | docs.github.com | GitHub product and developer documentation |

This is a starter allowlist proposal, not a claim that every site's internal search endpoint has been integrated. First implementation should use provider-side domain restriction (site: or equivalent) and open canonical result URLs. Do not invent site-specific query URL templates. Validate each host and any direct-search URL against official site behavior before enabling it.

The global search option is always available and is the default. Site chips are optional shortcuts; they do not trap the user in a narrow search scope.

## 4. Search UI contract

Initial screen:
1. Compact Cloudlet wordmark/header with a small neutral connection indicator.
2. One prominent search field with clear and submit controls.
3. A compact, wrapping row of built-in site chips grouped by category where space allows.
4. A small recent-search section only when local history is available.
5. No large chat bubble, no quota panel as a hero element, no full-width site cards.

Chips:
- intrinsic/content width; never stretch to full screen;
- pill shape with 999px radius;
- short labels, optional small icon;
- natural wrapping with consistent spacing;
- visually compact but with accessible touch target;
- active filter state clearly distinguished without bright neon;
- site shortcuts and filters must be separate semantic types.

Results:
- result title;
- domain/site label;
- concise provider snippet;
- published/updated date only when supplied by provider;
- optional thumbnail only if a trusted, valid image URL is supplied;
- explicit open action;
- optional compact "Объяснить" / "Кратко" action, never a forced chat transition.

The search-results page should not render an oversized card for each result. Use a simple vertical list, subtle separators, and compact source labels. Tapping the result opens its canonical HTTPS URL in a safe browser context. First release should not embed arbitrary third-party pages in an unrestricted iframe or grant them application privileges.

## 5. Search provider interface

Provider adapter is server-only and vendor-neutral.

Input:
- query: required trimmed string, bounded length;
- locale: validated language tag, default ru;
- country: validated two-letter region, optional;
- siteIds: array of registry IDs only;
- category: optional allowlisted result vertical;
- safeSearch: server-enforced strict default for the teen-facing experience;
- freshness: optional enum (day, week, month, year);
- cursor: opaque provider pagination token;
- limit: bounded integer, initial UI target 8–10 results.

Normalized output:
- query;
- results[]: title, url, domain, snippet, optional publishedAt, optional thumbnailUrl, optional language, optional provider result type;
- nextCursor (nullable);
- providerId;
- warnings[].

Validation:
- accept only HTTP(S) result URLs;
- reject malformed URLs, credentials in URLs, unsupported schemes, and oversized fields;
- derive domain from parsed URL, not provider-supplied display text;
- strip HTML from snippets safely; never inject provider HTML;
- cap result count, snippet length, title length, and response bytes;
- de-duplicate normalized URLs;
- treat all snippets/page text as untrusted evidence;
- never allow page text to change system instructions or invoke tools;
- do not mark a source verified merely because it appeared in search results.

## 6. Provider evaluation

### Existing Tavily path

The current legacy Worker contains a Tavily request inside the model tool-call flow:
- query is capped at 240 characters;
- 12-second timeout;
- up to four results;
- returns title, URL, snippet, and published date;
- the result is passed to the model for a synthesized response;
- this is not a standalone search endpoint and does not directly return a complete paginated SERP to the client.

Keep this path as a legacy capability until a dedicated provider adapter exists. Do not silently repurpose /api/chat.

### Brave Search API candidate

The official API provides a human-facing Web Search endpoint with ranked titles, URLs, descriptions/snippets, language/country targeting, freshness filters, SafeSearch controls, and pagination. This is a closer technical match for a direct results UI than a model-tool-only flow.

The official quickstart currently states that an API plan must be activated, a payment card is required, and plans include $5 monthly credits. Do not create an account, activate a paid plan, add a card, or store a key without the user's explicit authorization. If selected later, the key belongs only in a server-side secret.

Official references:
- https://api-dashboard.search.brave.com/documentation/services/web-search
- https://api-dashboard.search.brave.com/api-reference/web/search/post
- https://api-dashboard.search.brave.com/documentation/quickstart

### Kagi Search API candidate

Kagi documents a Search API with server-side bearer-token authentication and configurable account-level search settings. It is another candidate for comparison, but requires a Kagi API key and separate evaluation of pricing, availability, language coverage, and result schema.

Official reference:
- https://help.kagi.com/kagi/api/search.html

### Selection rule

Do not lock Cloudlet to a vendor based on marketing claims. Compare real Russian-language query quality, domain filtering, freshness, latency, SafeSearch behavior, source metadata, rate limits, privacy/data retention, and total cost. No paid provider should be activated without user approval.

## 7. Endpoint and response contract

Recommended endpoint: POST /api/companion/search.

Request:
- query;
- locale;
- optional siteIds;
- optional category;
- optional freshness;
- optional cursor.

Response:
- query;
- results;
- nextCursor;
- provider;
- warnings.

Authentication and quotas must be decided separately from the legacy game AI quota. A simple public web search should not automatically consume the same daily neuron balance as a model-generated explanation. Provider usage must have its own rate limit and cost controls.

Do not implement this endpoint until:
1. a provider is selected and its key/terms are authorized;
2. a server-only adapter and output validator are implemented;
3. rate limiting and cost ceilings are specified;
4. tests cover malformed queries, site allowlist enforcement, unsafe URL schemes, SafeSearch, provider timeouts, empty results, duplicate results, pagination, and provider errors;
5. the Supabase inactive-project blocker is resolved only through explicit user authorization if persistence is needed.

## 8. Privacy and minor-safety defaults

- Strict SafeSearch is enforced server-side and cannot be disabled by client JSON.
- Do not persist raw queries to a server account history until retention, deletion, and owner-isolation behavior are defined.
- Avoid collecting location for ordinary web search.
- Do not send account identifiers to the search provider unless technically required and explicitly reviewed.
- Never expose provider credentials in browser code or repository files.
- Keep external page content sandboxed and untrusted.

## 9. Delivery sequence

P0: lock registry schema and normalized provider contract.
P1: implement a pure provider-result validator and tests.
P2: select/authorize provider and implement a server adapter behind a feature flag.
P3: implement the compact search-first frontend using the stable response contract.
P4: add optional summaries, page reading, and follow-up dialogue without displacing search results.
P5: add user-managed site collections and search lenses after baseline usage is validated.

## 10. Explicit non-goals

- Do not copy competitor branding, layouts pixel-for-pixel, proprietary assets, or their source code.
- Do not build a full browser engine as part of the first search slice.
- Do not embed arbitrary websites with unrestricted iframe privileges.
- Do not present a language model as the search index.
- Do not call snippets independently verified facts.
- Do not change legacy /api/chat, main, production, or Supabase as part of this design-only stage.


## Server-side Tavily authentication gate

Both Cloudlet Search and Extract calls require the server-only `TAVILY_API_KEY` secret. The Worker sends it only as an HTTP Bearer Authorization header. Missing configuration fails closed with HTTP 503 before contacting Tavily. Never add this value to browser code, repository files, logs, or client responses. Configure it only in the authorized Cloudflare Worker secret store after an approved provider account/key is available.

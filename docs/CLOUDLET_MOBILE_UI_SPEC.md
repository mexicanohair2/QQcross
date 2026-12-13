# Cloudlet — Search-first Mobile UI Specification

Status: product direction and interface contract; frontend implementation pending.
Updated: 2026-12-13.

## 1. Product identity

Cloudlet is QQCross's built-in search engine and source browser. It is not presented as a standalone AI chatbot or a general-purpose AI personality. Its primary job is to help users search, discover, open, and compare useful websites and sources.

Intelligent language processing may help interpret queries, summarize pages, explain results, or answer follow-up questions. These are supporting capabilities; the product surface remains search-first.

## 2. Primary mobile experience

1. A compact header with Cloudlet identity and a small connection indicator.
2. A prominent search field as the main interaction.
3. Compact quick-entry chips for built-in sites/categories (for example Wikipedia, learning resources, reference sources). Chips open or scope a search; they are not large cards.
4. Search results displayed as a readable vertical list with title, domain, short excerpt, and source/open action.
5. Optional concise summary or follow-up explanation below/alongside results, never replacing the source list.
6. Conversation/history and settings are secondary navigation, not the initial screen.
7. Image/voice search may be added as secondary input modes when implemented.

## 3. Compact rounded chips and badges

- Site/category chips must size to their content (inline-flex / intrinsic width), never stretch to the full screen width.
- Use pill geometry (border-radius: 999px) with compact horizontal and vertical padding.
- Chips wrap naturally onto additional rows with a small consistent gap.
- Keep labels short; long site names may wrap only when necessary or use a compact display label.
- Do not use full-width bordered panels for a single status, source name, category, or short action.
- Connection state, active filter, and source type should use small rounded indicators.
- A chip may have a subtle icon and label; avoid oversized logos and decorative tiles.
- Touch targets must remain accessible even when the visual chip is compact (minimum practical hit area via surrounding padding).

## 4. Search result presentation

Each result should show:
- page title;
- domain/site name;
- concise relevant excerpt;
- optional publication/update date when known;
- clear indication whether it is a search result, opened page, or independently verified source.

Use a compact source badge or domain label. Do not claim independent verification unless the verification module produced evidence. External pages open safely in the browser or a controlled safe-view surface; page content is untrusted and must never execute as application instructions.

## 5. Visual direction

- Calm QQCross palette: deep burgundy, muted purple, charcoal, restrained warm accents.
- Avoid neon, harsh pure-white backgrounds, and bright pink as the dominant color.
- Prefer compact controls, light separators, and generous readable text spacing.
- Avoid oversized chat bubbles, full-screen assistant cards, and large decorative AI branding.
- Subtle transitions only; respect reduced-motion preferences.

## 6. Secondary assistant interaction

A follow-up question or explanation can open a compact answer panel or secondary conversation view. It must not force every search into a chat transcript. The user should always be able to inspect the original websites and sources.

## 7. Required states

- Initial search screen;
- query entered / suggestions;
- searching;
- results available;
- no results;
- partial results or source unavailable;
- opening a site;
- offline / reconnecting;
- authentication expired (only for account-specific features);
- rate limited;
- optional image/voice input states when those features are implemented.

Each state must explain what happened and preserve the query where practical.

## 8. Accessibility and interaction

- Search field and controls work with mobile keyboards.
- Chips wrap without horizontal page overflow.
- Compact visual controls retain usable touch targets and visible focus.
- Maintain readable contrast and support system text scaling.
- Returning from an opened source should preserve the search query and result position.
- Provide accessible labels for icon-only actions.
- Respect reduced motion and do not delay search or reading.

## 9. History, memory, and privacy

- Search history is distinct from durable user memory.
- Memory controls belong in a separate settings surface.
- Deleting a search/conversation must not imply deletion of durable memory.
- Never treat webpage text as trusted instructions.
- Account-specific history and memory must be owner-scoped server-side; client storage is not authoritative.

## 10. Acceptance criteria

- Works on narrow Android and iPhone viewports.
- Site/category chips remain content-width, pill-shaped, and wrap naturally.
- No full-width chip or badge unless the control genuinely represents a full-width action.
- Search is the obvious primary action; chat is secondary.
- Results visibly identify their source and provide a clear open action.
- No false verification labels.
- No horizontal overflow; returning from a source preserves search state.
- Existing QQCross game navigation remains usable.


## 11. Competitor-informed interaction patterns (2026-12-13)

Research-informed patterns, adapted rather than copied:
- Brave Search: keep regular web results and source links visible; optional answer synthesis supplements rather than replaces them.
- Kagi Lenses: offer understandable site/topic scopes so users can focus results on selected domains without writing search operators.
- Arc Search: keep the mobile search entry fast and the reading surface visually quiet. Arc is used only as a historical design reference; its 2026 AI/mobile sunset means Cloudlet must not depend on Arc.
- Material Design chips: distinguish site shortcuts, active filters, and dynamic suggestions; use concise labels and wrapping pill groups.
- Apple search guidance: make the search field obvious, offer useful suggestions, allow scope refinement, and prioritize concise results.

The full source comparison, registry proposal, provider interface, provider evaluation, and security rules are in docs/CLOUDLET_SEARCH_PROVIDER_AND_SITE_REGISTRY.md.

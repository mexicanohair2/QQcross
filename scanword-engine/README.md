# QQCross scanword engine — production integration

The scanword engine is the only production path for creating scanword boards in app.js. It runs in a module Web Worker in browsers and has a bounded main-thread fallback where Workers are unavailable. The previous greedy buildScanword() generator is no longer used by gameplay.

## Canonical board contract

- Exactly 8 columns × 12 rows = 96 cells.
- The upper-left cell (0,0) is the only reserved blank corner.
- The left border (rows 1–11, column 0) contains question/end cells.
- (0,1) is the required top-left anchor.
- Other top-row cells may be question cells or letters, but every letter must belong to a complete horizontal answer slot between question cells.
- Question cells may start an answer, terminate one, or do both. Terminal-only question cells remain associated with their incoming answer and are validated independently.
- Horizontal answers run right; vertical answers run down. Reverse directions are disabled in the production generator.
- The optional 11-letter special answer begins at (0,1), proceeds down column 1, and ends at the lower boundary. It is requested at about 25% frequency, not on every board.

## Pipeline

1. dictionary.js normalizes Russian answers and questions, rejects malformed records and answer leakage, preserves meaningful clue variants, and builds positional-letter indexes.
2. topology-builder.js generates a seeded role mask from multiple validated geometric seeds, applies randomized transforms and cell mutations, and independently rejects masks with uncovered letters, question cells without slots, or disconnected geometry.
3. topology.js derives every horizontal and vertical slot from consecutive question cells. It checks actual 8×12 geometry rather than forcing a complete top row.
4. csp.js assigns dictionary entries to all slots using positional indexes, crossing propagation, MRV, degree tie-breaking, bounded backtracking, unique answers/questions, zero to four distinct image assets (four by default) and at least three distinct logic-clue cells.
5. assembler.js reconstructs the cell grid and word/question links.
6. validator.js independently reconstructs all answer paths and geometric slots, verifies every one of the 96 cell roles, checks crossing letters, unique answer/question ownership, question/answer links, dictionary metadata, picture metadata, connectedness and the optional 11-letter exception.
7. scoring.js evaluates completeness, crossings, clue length/clarity proxies, direction variety, answer-length variety, theme diversity, picture count and logic clues. A score never overrides a validation failure.
8. legacy-adapter.js converts only a validated result into the data shape already consumed by QQCross's scanword renderer, rack, hints, saves, solo, friend and ChatGPT match flows.

## Bounded generation

The engine has seed-based randomness and explicit limits for topology attempts, CSP nodes and CSP time. It returns structured failure diagnostics rather than a partial board. The module worker keeps generation off the UI thread. There are no new runtime dependencies and no Supabase schema changes.

## Production dictionary status

The repository dictionary currently has 2,287 source records, 46 picture-key records, 83 answer records of exactly 11 letters, and 709 records tagged as logic before runtime normalization. Runtime counts are reported by prepareDictionary() and the CI scanword verification. This is not a 25,000- or 50,000-word scanword dictionary.

## Verification

- npm --prefix scanword-engine test runs isolated engine tests.
- npm run test:scanword checks the production source dictionary and performs 100 seeded end-to-end generator runs with repeatability checks.
- Playwright checks the actual GitHub Pages app, 8×12 geometry, all 96 cells, picture/logic quotas, clue interaction and mobile viewport constraints.
- A puzzle is accepted into the game only after the independent validator reports success.


## Dynamic topology sampling (seeded bridge patterns)

The production sampler now proposes seeded 8×12 role masks directly instead of mutating a single fixed scaffold. Each candidate is accepted only after slot derivation, full-cell coverage, clue-cell degree checks, and connected-topology validation. The 11-letter boundary path is enabled only for runs that explicitly request that optional feature. Rejected masks are discarded; the generator never emits a partial board.

## QQCross brand tile integration

The universal brand assets are local repository files: `icon.svg`, `assets/qqcross-logo.svg`, `assets/brand-tile.svg`, styled through `brand.css`. The scanword's reserved top-left coordinate (0,0) remains a logical `corner` cell; the renderer may display the signature tile there as decorative, non-interactive art. This is strictly presentation-only: it must never become a clue, answer, letter, word slot, image clue, hint target or scoring cell. Never put the tile into arbitrary empty cells or use it to hide topology gaps. Keep the 8×12/96-cell contract, all 95 other logical cell roles, validator rules, zero-to-four-picture-clue quota and every game mechanic unchanged. Missing SVGs must gracefully fall back to the normal corner background. Use the same universal icon/logo family across all game modes and adapt only surrounding theme colors/contrast.


## CSP arc consistency and diagnostics

The solver uses a bounded AC-3 pass before ordinary backtracking, including specialized boundary slots:

- Each variable is a geometric answer slot; each domain value is a dictionary-backed placement (entry, legal clue endpoint, direction and ordered coordinates).
- Binary arcs are created for intersecting slots and for slot pairs that can compete for the same clue cell.
- A placement remains in its domain only when the neighboring domain contains at least one placement with matching letters at every shared cell and a different outgoing clue owner.
- Arc revisions are re-queued only for neighboring arcs affected by a domain reduction. The search then uses the reduced placement allowlists with the existing MRV/degree selection and reversible backtracking.
- Duplicate answer, duplicate question, image/logic quotas, and full-board validation remain enforced by the existing search and validator; AC-3 is not a substitute for those global constraints.

The propagation is bounded by `maxArcRevisions` (default 10,000), `maxArcOperations` (default 2,000,000), `maxArcTimeMs` (default 150 ms), and `maxArcDomainValues` (default 40,000). If the initial domains exceed the domain-value limit, AC-3 is skipped rather than truncating domains. If the operation/time budget is reached, only values already proven unsupported are removed; the bounded search continues with the remaining domain values. Specialized 11-letter slots also pass through AC-3 for crossing and clue-ownership consistency, then retain their dedicated candidate-ranking path. This makes an impossible shared-clue anchor fail early instead of hiding the conflict in later backtracking.

Solver results that reach domain initialization include an additive `arcConsistency` diagnostic object. `generateScanword()` forwards the configured AC-3 budgets and includes the solver's AC-3 metrics in successful `stats` and failed attempt diagnostics:
- `enabled`, `complete`, `budgetExceeded`, `skippedReason`
- `revisions`, `operations`, `removedValues`, `arcCount`
- `initialDomainSizes`, `initialDomainValues`, `remainingDomainValues`, `elapsedMs`
- `contradiction`, `emptiedSlotId`

An AC-3 contradiction returns `ok: false`, `reason: 'NO_CSP_SOLUTION'`, and `lastDeadEnd.reason: 'AC3_EMPTY_DOMAIN'`; no partial board is emitted. Set `arcConsistency: false` only for controlled diagnostics or comparison runs, not as a production workaround.

# Online Match Trust-Boundary Audit

Review date: 2026-12-10  
Reviewed branch: `main`  
Reviewed main HEAD: `978709d49e71bac78dd2c36feddc5ba27ac05375`  
Status: static repository audit only. No runtime, migration, RLS or live-database changes were made.

## Scope

This audit follows the online scanword payload from browser creation through match start, state initialization, turns, reconnect and reward settlement. It complements `ONLINE_PUZZLE_VALIDATION_DESIGN.md`: that document defines the required snapshot validator; this document records the current trust boundaries and adjacent state-integrity risks.

The three main commits after the previously reviewed `c62d4332cc9ce9f95f9b5046a43ed4670734c71c` add curated scanword JSON content and a manifest. They do not change the online-match runtime path.

## Verified snapshot data flow

1. **Create:** `app.js:puzzleSnapshot()` serializes `puzzle`, `expected` and `letterBag`. `createOnlineMatch()` sends that object to `create_qqcross_match`.
2. **Persist:** the private implementation of `create_qqcross_match` inserts the submitted JSON into `public.matches.puzzle_snapshot`.
3. **Start:** `start_qqcross_match` changes match status/turn metadata and returns the stored snapshot to the host. It does not update the snapshot.
4. **Read/reconnect:** `get_qqcross_match` returns the stored snapshot and current `game_state` to an accepted, playing or finished match participant. The client subscribes to match UPDATE events and re-fetches through this RPC.
5. **Turns:** `init_qqcross_match_state` and `submit_qqcross_match_turn` update `game_state` and match metadata, not `puzzle_snapshot`.
6. **Leave/delete:** `delete_qqcross_match` either removes the match (host) or changes the requesting player's status. It does not replace the snapshot.

A default-branch code search for `puzzle_snapshot` returned four source files: `app.js` and migrations `20261105030000`, `20261105031000`, and `20261105032500`. The current migrations do not contain a later update assigning a new value to `puzzle_snapshot`.

## Snapshot write protection — current repository evidence

The initial migration enables RLS on `public.matches`, provides a participant SELECT policy, and revokes direct INSERT, UPDATE and DELETE from `anon` and `authenticated`. The privileged-RPC migration moves the implementations into `private`, revokes broad function access, and exposes authenticated public wrappers using `SECURITY INVOKER`.

Within the repository's current client-facing paths, the snapshot is therefore written at match creation and read afterwards; the later match RPCs only change other columns. This is evidence from the checked-in migration chain, **not** a live privilege verification. Supabase was previously observed as inactive, so actual deployed grants, policies and function definitions remain unverified.

The migration grants `authenticated` schema usage on `private` and EXECUTE on all functions in that schema, while public wrappers are `SECURITY INVOKER`. The repository does not contain a `supabase/config.toml` (the checked-in `supabase/` directory contains migrations and functions only), so the PostgREST exposed-schema allowlist cannot be verified from source. Before relying on `private` as non-exposed, confirm the Supabase project's API exposed schemas exclude `private`; this dashboard setting could not be checked while the project is inactive.

Do not describe the snapshot as permanently immutable: there is no dedicated immutable-column trigger or database constraint in the reviewed migrations. Keep a regression test that proves authenticated users cannot modify it directly and that every exposed RPC leaves it unchanged.

## Confirmed gap: creation does not validate the board

The current private `create_qqcross_match` implementation checks that `puzzle_data` is a JSON object and is no larger than 200 KB. It then inserts it. It does not validate dimensions, answer coordinates, direction, question-cell ownership, intersections, coverage, `expected`, or `letterBag`.

This leaves the original structural-validation blocker unchanged. Implement the checks from `ONLINE_PUZZLE_VALIDATION_DESIGN.md` before the INSERT, after the generator owner supplies canonical real fixtures.

## Adjacent integrity findings

### 1. The complete answer map is returned to every participant

The snapshot includes `expected`, the coordinate-to-letter answer map. Both the start response and `get_qqcross_match` response include the full `puzzle_snapshot`; the client copies `s.expected` into its local `expected` map.

Consequently, every authorized participant's browser receives the solution. The leak is broader than `expected`: `puzzle.words[]` also contains the answer strings. `get_qqcross_match` permits participant status `accepted` and does not require `matches.status='active'`, so an invitee who has accepted can request the complete snapshot before the host starts. In addition, the initial migration grants table-level `SELECT` on `public.matches` to `authenticated` and the RLS policy allows joined participants to read their match row; there is no column-level restriction on `puzzle_snapshot`. An accepted participant can therefore query `public.matches.puzzle_snapshot` directly instead of using the RPC. The `matches` table is also added to `supabase_realtime`, and `app.js` subscribes to its UPDATE events; the client ignores the event payload and refetches via RPC, but the publication is another route that must be treated as potentially exposing the row until verified against live Realtime behavior. A player can inspect the solution in memory, direct REST results or event data. This is not a confidentiality boundary. If competitive fairness matters, separate safe match metadata and clue-only puzzle content from the private answer map, restrict raw table reads accordingly, and evaluate submitted actions server-side.

### 2. The public match row exposes every player's rack and the remaining letter bag

The browser's `serializeOnlineState()` includes the full `playerRacks` array and the complete remaining `letterBag`, alongside current turn and progress. The initial migration grants authenticated users table-level SELECT on `public.matches`, and the participant RLS policy allows a joined player to read the entire row. The `get_qqcross_match` RPC also returns the complete `game_state`; `matches` is published to Realtime.

Therefore, any participant can inspect all seat racks and the remaining draw bag through direct table access/RPC (and potentially the Realtime row payload), even though the game renderer displays only the currently active `state.letters` rack. Confirm whether shared visibility is an intentional cooperative rule. If racks or future draws are meant to be private, move the full deck and per-player racks to server-only storage and expose only the current viewer's permitted rack plus public state. Do not put hidden values in any column of a table that participants can SELECT.

### 3. Initial game state is client-supplied and only size/type checked

The host constructs `serializeOnlineState()` in the browser and passes it to `init_qqcross_match_state`. The RPC checks for a JSON object and a 200 KB limit, then stores it as `game_state` when the host initializes the newly started match. It does not derive or validate racks, scores, filled cells, completed words, timers, or ownership from the stored puzzle.

This is separate from snapshot validation. A valid snapshot does not make an untrusted initial game state valid.

### 4. Turn state and points are not authoritatively recomputed by the database

The browser serializes the full next game state and passes `points_earned` to `submit_qqcross_match_turn`. The SQL checks authentication, active match/current player, optimistic `state_version`, JSON type/size, a numeric points range of 0–1000, and next-player membership. It then:
- adds the client-provided `points_earned` to `match_players.score`;
- stores the client-provided `next_state` as `matches.game_state`.

It does not recompute correct placements, word completion, score, racks or the resulting state from trusted actions and the saved puzzle. Version checks prevent stale concurrent writes; they do not prove that the submitted state or score is genuine.

**Required architecture direction:** submit a compact player action (or validated move list), not an entire client-authoritative state. The server should validate the action against the stored puzzle and prior state, calculate points, then construct and persist the next state transactionally. Until then, server-stored scores are persisted client claims, not independently verified scores.

### 5. Reward settlement uses a shared client-maintained score field

The browser's serialized state contains both `scores` and `playerScores`. In the current game code, `scores` increments for successful placements and completed words regardless of which player's turn it is; `playerScores` tracks individual player totals separately.

The online UUID branch of `private.award_qqcross_match_result` reads `game_state->>'scores'` for each finished participant. It does not use that participant's `match_players.score`. Each finished participant is credited with the same aggregate score and a win. Confirm whether online scanword is intentionally cooperative. If individual results are intended, this is a reward-calculation defect in addition to the client-trust issue.

### 6. Image keys are rendered as local paths without an asset allowlist

The game renderer builds image clue URLs as `./assets/scanword/` + escaped `imageKey` + `.svg`. HTML escaping protects markup delimiters but does not validate path segments or prove that a key belongs to the bundled scanword asset set. A client-supplied snapshot can therefore select an unexpected same-origin path. This is not evidence of script execution, but it is an avoidable asset-path integrity issue.

Require 0–4 image clues, unique image keys and clue cells, and membership in a trusted, versioned asset manifest before adapting/rendering a snapshot. Do not accept arbitrary URLs or filesystem-like paths from the payload.

### 7. Leaving an active match can desynchronize turn ownership and player indexes

The current `private.delete_qqcross_match` allows a non-host participant with status `accepted`, `playing` or `finished` to change their player status to `declined`. It reads `matches.status` into `v_match_status` but does not use it to restrict or coordinate an active-game exit.

For an active match, this is unsafe:
- `get_qqcross_match` returns only players whose status is `accepted`, `playing` or `finished`, so the departed player disappears from the returned player array.
- The stored `game_state.playerRacks`, `playerScores`, `rackNeedsRefill` and other per-seat arrays are not compacted or remapped. `applyOnlineMatch()` sets `partySize` from the shortened player list, then uses that new list index to index the original seat arrays.
- `current_turn_user_id` is not reassigned when the departing participant owns the turn. The turn RPC checks that the caller matches `current_turn_user_id`, but does not independently require that caller's `match_players.status` remains `playing`. Remaining players can be blocked, while a departed current player may still satisfy the current-turn identity check through a stale client.

**Required architecture decision:** either forbid a non-host from leaving after match status becomes `active` (and make the UI explain that restriction), or implement an explicit server-side leave transition. A supported active exit must keep immutable seat indexes, mark a seat as departed without collapsing arrays, skip/reassign the turn transactionally, and reject actions from a departed player.

### 8. Reconnect restores a different clue-key set

`startOnlineMatch()` reconstructs `puzzle.clueKeys` from the saved `clueKeys` or the word clue coordinates. `applyOnlineMatch()`, used by reconnect and refresh, instead sets `clueKeys` to an empty Set. The current renderer builds visible clue cells from each word's `clueCell`, so this audit has not established a visible regression; however, the in-memory puzzle differs between fresh start and reconnect. Normalize both restore paths and add a same-snapshot equivalence test when game-owner changes are approved.

## Adapter boundary validation gap in PR #126

The current PR #126 branch's `scanword-engine/src/legacy-adapter.js` validates the 8×12 grid shape, corner/right-column role, RIGHT/DOWN direction, clue coordinates, answer coordinate progression, and the two named boundary geometries. However, `toLegacyPuzzle()` does not independently:
- count outgoing words by clue coordinate and reject duplicate outgoing answers from the same question cell;
- compare each `grid[row][col].letter` with the corresponding character of `word.answer`;
- reconstruct letter ownership and reject orphan letter cells;
- ensure every question cell is linked to exactly one outgoing word.

The generator happy path currently calls the independent generator validator first, but the integration contract requires the adapter itself to fail closed for any caller or restored snapshot. Add a bounded validation pass before mapping, plus malformed-fixture tests for duplicate outgoing clue, mismatched grid letter, orphan letter and unlinked question. Preserve the existing legacy output shape.

## Generator geometry conflict tracked separately

Issue [#128 — right-edge boundary component and connectivity contract](https://github.com/mexicanohair2/QQcross/issues/128) records the formal incompatibility between full column-7 coverage, RIGHT/DOWN only, one outgoing answer per clue, and a single globally connected graph. Its proposed exception—one isolated top-row RIGHT boundary component and one connected main component—is not approved yet. Do not disable `requireConnected` or change the validator until the architecture owner approves a precise graph contract.

## Priority order

| Priority | Work | Owner / dependency |
|---|---|---|
| P0 | Validate the entire 8×12 snapshot before INSERT; reject malformed or incomplete boards | Generator owner must freeze the schema and supply real fixtures; architecture owner approves invariants |
| P0 | Make `toLegacyPuzzle()` fail closed on duplicate outgoing clues, grid/answer letter mismatches, orphan letters and unlinked question cells | Generator/game integration owners |
| P1 | Make initial game-state creation server-derived or fully validated | Game/infrastructure owner |
| P1 | Decide whether racks/draw bag are private; if so, remove hidden per-player rack/deck data from the participant-readable row | Product/architecture decision, then game/infrastructure owner |
| P1 | Define and enforce safe departure semantics for active online matches; preserve seat identity and turn ownership | Game/infrastructure owner; architecture decision required |
| P1 | Replace client-supplied full-state/points writes with server-validated actions and server scoring | Game/infrastructure owner; coordinate with architect |
| P1 | Decide cooperative vs competitive reward semantics; use participant-specific authoritative scores when applicable | Product/architecture decision, then game/infrastructure owner |
| P1 | Stop disclosing the full `expected` map if online play requires fair hidden-answer gameplay | Game/infrastructure and generator owners |
| P1 | Limit picture clues to 0–4 and validate `imageKey` against a trusted asset manifest before constructing local asset paths | Generator and game/infrastructure owners |
| P2 | Make fresh-start and reconnect puzzle restoration equivalent, including `clueKeys` | Game/infrastructure owner |

## Required regression tests

- Adapter fixtures prove exactly one outgoing word per clue, matching grid letters, complete letter ownership and no unlinked questions before legacy mapping.
- A valid canonical snapshot is stored safely; invalid dimensions/directions, missing top anchor `(0,1)`, a dead additional top-row clue, invalid left-border/centre layout under the owner-approved fixture set, any question in column 7, duplicate clue cells, malformed 11-letter or (if approved) right-edge boundary answers, coordinate maps, intersections, role coverage and bag frequencies are rejected before any match/invite rows are created. Do not hard-code all 11 left-border clues or five interior coordinates until the conflicting generator sources are resolved.
- Authenticated direct INSERT/UPDATE/DELETE against `public.matches` remains denied.
- The stored `puzzle_snapshot` remains byte-for-byte/JSONB-equivalent after start, initial-state setup, ordinary turns, finished turns and reconnect.
- A non-member cannot fetch the snapshot; a merely accepted invitee cannot read private answer material through RPC, direct table SELECT or Realtime; active clients receive only clue/puzzle fields required to play, not answer strings or the solution map.
- If racks are meant to be private, a participant cannot read another seat's rack or the remaining draw bag through direct SELECT, RPC or Realtime.
- Forged initial state, fabricated score, premature finish, incorrect move, altered rack, stale version and invalid turn-transition attempts are rejected or reconstructed from authoritative server data.
- Active exit is tested for host, non-host current player and non-current player; no remaining player can receive another player's rack/score index, the turn cannot deadlock, and a departed account cannot submit further actions.
- Reward settlement is idempotent and uses the intended per-player/cooperative scoring rule, tested with different participant scores.
- Fresh start and reconnect produce equivalent in-memory puzzle structures.
- Zero and four valid picture clues render; five, duplicate, colliding or unknown image keys are rejected without requesting an unapproved path.

## Generator merge gate cross-check

The current generator PRs were also checked because the game integration must not proceed against an unverified engine:

- PR #115 is open and not merged at head `c51e88909b9dc43f3b3bb7cf08301f4bffa5dfca`. Its latest observed scanword verification (`NO_COMPATIBLE_SPECIAL_ELEVEN_PLAN`), Playwright and 10k stress runs fail; engine unit tests, integrated party-game tests and general QQCross validation pass.
- PR #120 is open, draft and not merged at head `282f7ad863f3354d3a1771248573235a6356cfa0`. Its latest observed verification, Playwright, 10k stress and engine unit-test runs fail; integrated party-game tests and general QQCross validation pass. The stress job did not execute a 10,000-board sample: it stopped after its first failed generation with 0 valid boards.
- The PR #120 logs show the stress job completes only 1 requested run, with 0 valid puzzles and `NO_VALID_TOPOLOGY` across 16 retries. The engine unit tests include six seeded `NO_VALID_TOPOLOGY` failures after 512 attempts, with diagnostics including `CLUE_WITHOUT_OUTGOING_SLOT`, `ORPHAN_LETTER`, `DISCONNECTED_TOPOLOGY`, `TOO_FEW_SLOTS`, `TWO_LETTER_SLOT_COUNT` and `TOO_FEW_LONG_SLOTS`. The verification job reports that no production 11-letter scanword passed independent validation. Browser tests fail to reach the game/board because scanword generation exhausts its bounded retries and returns `NO_VALID_SCANWORD`.

Additional code-level findings from the current PR #120 branch:

- `generator.js:chooseSpecialElevenPlan()` enumerates `rows` variants and passes them as `specialSplitRows` to `generateTopology()` while setting `specialPattern: null`.
- `topology-builder.js:generateTopology()` currently reads `options.specialPattern` into `requestedPattern`; for special mode it uses that pattern or the single fixed `SPECIAL_SCAFFOLD`. It does not read `specialSplitRows`. Therefore different `specialSplitRows` values do not create different special geometries, and the planner may treat repeated geometry as separate candidates.
- `inspectCandidate()` and `diagnoseRejectedScaffold()` use different `topRowDirections` options for ordinary candidates (`mixed` versus `right`). Rejection diagnostics therefore do not fully mirror production selection.
- The current `app.js` integration maintains a local 1-based sequence and passes `sequenceIndex`. In the PR #120 generator, that path selects the special board every fifth scanword (`sequenceIndex % 5 === 0`), which is within the required 4–6 range. Direct generator calls without the sequence index instead use probability fallback. Because the sequence is stored client-side, it cannot be trusted to enforce a server-wide online cadence; if cadence must be enforced across accounts or matches, the sequence must be assigned by a trusted server.
- The current `buildScanwordInWorker()` uses main-thread generation only when the browser has no `Worker` API. A module Worker construction/runtime/generation error or timeout rejects that attempt; it does not fall back to main-thread generation during the same attempt. Keep this explicit in the mobile retry/timeout tests.

These failures are generator-owned. This integration audit does not change generator algorithms or attempt to patch those PRs. Keep both out of `main` until the generator owner repairs the causes and the full required test matrix passes on the exact proposed merge head.

- **PR #126 is not ready to merge:** current head `70b9a0915a024759e20c85424276eed1aa4be1cf` is open and Draft. Its 10 December engine unit, scanword verification, 10k stress and desktop/mobile Playwright runs fail. Unit logs: seed 1 returns `NO_VALID_TOPOLOGY` after 512 attempts; seeds 90317 and 481516 return `DISCONNECTED_DIRECTED_SELECTION`. Verification returns `NO_COMPATIBLE_SPECIAL_ELEVEN_PLAN`; no production 11-letter board passes the independent validator. Stress records `completedRuns=1`, `successfulRuns=0`, `failedRuns=1`, not a completed 10k sample. Desktop and mobile Playwright each report 16 failed / 43 passed; Practice does not produce `.game-screen` or `.scanword-board`.
- **PR #126 special-plan regression:** `chooseSpecialElevenPlan()` sends `specialSplitRows`, but the branch's `topology-builder.js` ignores it and uses a fixed scaffold. Current `main` does read `specialSplitRows`, but maps row sums to three fixed scaffold variants; different triples with the same sum modulo 3 can still yield identical matrices. Add matrix-level tests for a genuinely row-aware constructor and deduplicate by actual matrix, not `patternKey`.
- **PR #126 connectivity mismatch:** `selectDirectedWordSlots().connected()` adds both shared-letter and shared-question-endpoint edges; `validateTopology()` reconstructs connectivity only from shared letter coordinates. This is not the same graph contract and can cause the independent validator to reject a selection the selector considered connected. Freeze one graph definition and test both endpoint-only connectivity and fully disconnected sets.
- **PR #126 adapter gap:** the adapter checks directions and coordinate progression, but does not independently reject multiple outgoing answers per clue, mismatched grid/answer letters, orphan letters or unlinked clue cells. Add fail-closed adapter checks and fixtures; do not rely solely on upstream caller ordering.

## Repository release protection

The GitHub branch endpoint currently reports `main` as unprotected, with required status-check enforcement disabled and no required check contexts. That means the repository does not enforce the PR/CI gate at the branch level. Recommend enabling a protected-branch policy that requires PR-based merges and the relevant successful generator, browser, stress and integration checks. No repository protection settings were changed in this audit.

## Limits of this audit

This is a static review of checked-in `main` source and migrations. It is not proof that the deployed Supabase database has applied those migrations, that live grants match the repository, that `private` is excluded from the deployed PostgREST exposed-schema list, or that online gameplay currently works. No SQL was executed and no live project was activated.

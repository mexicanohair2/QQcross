# QQCross scanword integration contract

Status: integration design / audit baseline  
Branch: `docs/scanword-integration-contract-20261207`  
Base: `main`  
Scope: boundary between the independent scanword generator, the browser game and Supabase online matches.

This document records the current implementation and the acceptance contract for a safe integration. It does not replace the generator's technical specification and does not authorize changing its algorithm.

## 1. Non-negotiable game invariants

- Grid dimensions are exactly 8 columns by 12 rows (96 cells).
- The only permitted answer directions are `right` and `down`.
- The top-left cell (0,0) is the reserved corner.
- Every other cell has an explicit role: question or letter.
- Every answer has one question cell, a non-empty clue and a contiguous sequence of letter coordinates.
- Each question cell starts at most one answer total; it cannot carry separate right and down questions.
- No invalid, incomplete or unvalidated puzzle may enter a playable game or an online match.
- Existing account, profile, inventory, store, friend, match, Team Word and QQ Draw behavior must remain intact.

The direction rule is stricter than the current main-branch adapter and must be enforced at the integration boundary even if an upstream generator branch temporarily emits other directions.

## 2. Current data path (verified in main)

1. `buildScanwordInWorker()` in `app.js` starts `scanword-engine/worker.js` when Web Workers are available; it has a bounded timeout and a main-thread fallback.
2. The worker returns a generated `scanword`.
3. `app.js` imports `scanword-engine/src/legacy-adapter.js` and calls `toLegacyPuzzle(scanword, { sequence: seed })`.
4. The game stores the adapted puzzle in its existing in-memory `puzzle` state.
5. `puzzleSnapshot()` serializes the online payload as:
   - `puzzle`: `id`, `title`, `w`, `h`, `words`, `clueKeys`, `reservedKeys`;
   - `expected`: expected answer letters keyed by the existing game representation;
   - `letterBag`: the letter rack source.
6. `createOnlineMatch()` sends that object to the authenticated `create_qqcross_match(invited_user_ids, puzzle_data)` RPC.
7. The RPC stores the supplied JSON in `public.matches.puzzle_snapshot`. `start_qqcross_match` and `get_qqcross_match` return that snapshot to authorized match participants.

The existing online RPC currently checks authentication, payload object type and a 200,000-byte limit, invite count, duplicate/self invitations and friendship. It does **not** independently validate the puzzle structure, dimensions, answer directions, coordinates or letter consistency.

## 3. Existing legacy puzzle shape

The adapter currently emits:

- puzzle header: `id`, `title`, `w=8`, `h=12`;
- `words[]`: `id`, `answer`, `sourceAnswer`, `clue`, `clueShort`, `isEmoji`, `logic`, `imageKey`, `dir`, `dirIndex`, `cells[]`, `clueCell[]`, `special`;
- `used`, `clueKeys`, `reservedKeys` as in-memory Sets (the snapshot function converts clue/reserved keys to arrays; the game derives the remaining state through its existing logic).

The online snapshot wraps the puzzle and adds `expected` and `letterBag`. This is the compatibility shape currently consumed by the game. Do not silently rename or remove its fields during generator integration.

## 4. Required versioned envelope (proposed additive change)

Before the new generator is enabled for online play, add explicit version metadata while preserving the existing nested legacy fields:

```json
{
  "schemaVersion": 1,
  "generator": {
    "name": "qqcross-native",
    "version": "semver-or-commit",
    "dictionaryRevision": "immutable-revision",
    "validatorVersion": "semver-or-commit"
  },
  "puzzle": {
    "id": "stable-puzzle-id",
    "title": "Сканворд",
    "w": 8,
    "h": 12,
    "words": [],
    "clueKeys": [],
    "reservedKeys": []
  },
  "expected": {},
  "letterBag": []
}
```

The example is a contract sketch, not a production fixture. Exact generator/version fields must be agreed with the generator owner before implementation. Do not treat client-supplied validation flags or metadata as proof of validity.

Compatibility policy:
- During a controlled transition, accept only explicitly supported schema versions.
- Do not infer a new schema from missing fields.
- Keep the existing online game reader compatible until all clients and RPCs are migrated.
- Once the transition is complete, reject unversioned snapshots rather than guessing their meaning.

## 5. Validation gates

### Gate A — generator output (generator owner)

The generator must return a complete canonical 8×12 board and its word/question records. Its independent validator must report success. The generator owner owns algorithmic generation and its own unit/stress tests.

### Gate B — browser adapter (integration boundary)

Before conversion to the legacy game representation, reject unless all of the following hold:

- width=8, height=12, exactly 12 rows and 8 cells per row;
- (0,0) is the sole reserved corner;
- every other cell is a question or a single uppercase Russian letter;
- every word has a unique non-empty ID, normalized Russian answer and non-empty clue;
- direction is exactly `right` or `down`;
- coordinates match the direction from the clue cell, are contiguous and remain in bounds;
- every answer coordinate points to a letter cell with the corresponding answer character;
- clue coordinates point to question cells;
- every letter cell is owned by at least one answer, and no question/corner cell is used as an answer letter;
- no question cell is assigned to more than one answer, regardless of direction;
- top-row/left-column clue placement and other approved board rules pass the canonical validator.

The adapter must fail closed: throw a clear error and never return a partially adapted puzzle.

### Gate C — Supabase RPC (server trust boundary)

The server must not trust the browser adapter or a client-side `valid: true` flag. Before inserting a match, the RPC (or a private, non-exposed SQL validation function called by it) must independently check the serialized legacy snapshot:

- supported `schemaVersion` and required object/array types;
- 8×12 dimensions and exactly 96 cell-role positions reconstructed from the word/clue/cell records;
- only `right` / `down` direction values and their canonical direction indexes;
- bounded integer coordinates, coordinate count equals answer length, contiguous geometry;
- clue cell and answer-cell roles do not overlap incorrectly;
- Russian answer alphabet and length bounds;
- non-empty clue text and unique word IDs;
- reconstructed letters agree at all crossings;
- all playable letter cells are covered and there are no orphan cells;
- `expected` and `letterBag` are structurally consistent with the accepted puzzle;
- payload size remains bounded.

Validation must occur before inserting `public.matches`. On failure, raise a controlled exception and create no match/player rows. Keep privileged validation helpers in the private schema, use a fixed safe search path, revoke execution from `anon`/public, and expose only the authenticated RPC.

SQL validation can prove structural and geometric consistency. It cannot prove clue correctness or dictionary provenance unless the server has an immutable trusted dictionary/revision to check against; do not claim that it can.

### Gate D — match read path

Only authorized participants may receive the stored snapshot, as already enforced by the match RPC. A rejected or unsupported snapshot must not be passed to the game renderer.

## 6. Failure handling and mobile performance

- Keep generation in the Web Worker; retain the bounded timeout and controlled fallback.
- Do not run full generation or dictionary search inside a Supabase RPC.
- A generation failure must leave the player on the menu/practice entry point with a retry message; it must not start a match with stale or partial puzzle state.
- The RPC must reject quickly on malformed payloads and must not perform unbounded loops.
- Do not log answer keys, private user data or full match snapshots in production diagnostics.
- Keep the existing game modes and account systems unchanged.

## 7. Acceptance tests before enabling the new generator

1. Adapter accepts a known-good 8×12 fixture with only right/down answers.
2. Adapter rejects left/up, wrong dimensions, malformed rows, unknown cell types, missing clues, duplicate IDs, out-of-bounds coordinates, non-contiguous coordinates, letter mismatches and orphan cells.
3. SQL/RPC rejects the same malformed fixture classes before any match rows are created.
4. A valid versioned snapshot creates a match and can be read by accepted participants.
5. Unauthenticated users and non-participants cannot create/read protected match data.
6. Invite rules, turn progression, optimistic state versioning, rewards and existing party-game tests continue to pass.
7. Mobile and desktop browser tests confirm the board appears and is playable after generation.
8. A 10,000-seed generator stress run has no invalid boards and reports generation failure rates and latency; generation algorithm tuning remains the generator owner's responsibility.

## 8. Current blockers and ownership

- **Direction mismatch in main:** `legacy-adapter.js` currently maps all four directions and its unit test explicitly expects left/up. The current validator/config also still define all four directions. This violates the project's right/down-only requirement. Fix the adapter, validator/config and tests together in the generator-owned change; do not patch only the UI.
- **Server validation absent:** `create_qqcross_match` currently checks only that `puzzle_data` is an object within the size limit. Implement the structural validation in a reviewed Supabase migration after the versioned payload contract is agreed.
- **Shared clue cells still supported by the current game:** `renderGame()` in `app.js` groups words by `clueCell` into arrays and opens a direction-choice list when more than one answer starts at the same cell. The current `legacy-adapter.js` validates that each clue coordinate is a question cell, but does not reject duplicate `clueCell` assignments. This conflicts with the required rule that one question cell starts at most one answer total. The fix must be coordinated across the canonical generator validator, adapter tests and game popup; do not hide the conflict by merely changing popup text.
- **Supabase project unavailable for live verification:** the project lookup reports `INACTIVE`. No database migration or live RLS test has been run from this audit.
- **PR #120 is not ready to merge:** the last observed run set on commit `78f1f686718a2334c24d04a9af98f1756f744fd2` had failures in engine unit tests, scanword verification, stress tests and Playwright browser tests. Integrated party-game tests passed in that run set. These are historical CI results and must be refreshed after fixes.

## 9. Change-control rules

- Generator algorithm, canonical schema and generator-owned tests: chat/owner responsible for the generator.
- Game adapter, snapshot compatibility, RPC validation and game regression: infrastructure/integration owner, coordinated with the generator owner.
- Architecture and cross-chat contract approval: project architect.
- No direct push to `main`, no automatic merge of the existing PRs, no disabling RLS and no live migration while Supabase is inactive.
- Any schema change must include a migration, rollback/forward-recovery notes, fixtures and test evidence.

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
- The top border is dynamic: (0,1) is the required top anchor; any additional top-row question cell is allowed only when its single assigned RIGHT/DOWN answer forms a valid slot. Do not force dead clues or filler. The top-right cell (0,7) is not a question.
- The current hardening plan says to preserve the complete left border, but the current generator feasibility analyzer reports `minimumLeftBorderQuestionCells: 6`. Until the generator owner supplies a valid 11-cell left-border fixture and the architecture owner resolves this source mismatch, SQL/adapter gates must not hard-code all rows 1–11 as clue cells. Every actual left-border clue must still own one valid outgoing answer.
- The current topology feasibility analyzer reports `minimumCentralQuestionCells: 5`, but the generator master prompt describes central distribution without a coordinate-level definition. Keep five as a candidate target, not a row 1–10/column 1–6 SQL predicate, until the owner-approved generator contract and fixtures define the centre metric.
- The rightmost column (column 7) contains no question cells.
- Each question cell starts at most one answer total; it cannot carry separate right and down questions.
- The special 11-letter DOWN answer begins at (0,1), occupies (1,1)..(11,1), and appears once per 4–6 successfully generated scanwords; production sequence/cadence must be deterministic and tested.
- Picture clues are optional: each board contains 0–4; image keys must be unique, tied to distinct clue cells and drawn from a trusted local asset manifest.
- No invalid, incomplete or unvalidated puzzle may enter a playable game or an online match.
- Existing account, profile, inventory, store, friend, match, Team Word and QQ Draw behavior must remain intact.

The direction rule is stricter than the current main-branch adapter and must be enforced at the integration boundary even if an upstream generator branch temporarily emits other directions.

## 2. Current data path (verified in main)

1. `buildScanwordInWorker()` in `app.js` starts `scanword-engine/worker.js` when Web Workers are available. The main-thread path is used only when the `Worker` API is unavailable; a worker construction/runtime/generation error or timeout rejects that attempt and does not trigger a same-attempt main-thread fallback. The worker request has a 16-second timeout.
2. The worker returns a generated `scanword`.
3. `app.js` imports `scanword-engine/src/legacy-adapter.js` and calls `toLegacyPuzzle(scanword, { sequence: seed })`.
4. The game stores the adapted puzzle in its existing in-memory `puzzle` state.
5. `puzzleSnapshot()` serializes the online payload as:
   - `puzzle`: `id`, `title`, `w`, `h`, `words`, `clueKeys`, `reservedKeys`;
   - `expected`: expected answer letters keyed by the existing game representation;
   - `letterBag`: the letter rack source.
6. `createOnlineMatch()` sends that object to the authenticated `create_qqcross_match(invited_user_ids, puzzle_data)` RPC.
7. The current RPC stores the supplied JSON in `public.matches.puzzle_snapshot` and `start_qqcross_match` / `get_qqcross_match` return it to match participants. This is the verified legacy behavior, not the safe target: the row is participant-readable through direct SELECT and Realtime, so the current storage shape exposes the solution.

The current production caller also generates and passes a persisted 1-based `sequenceIndex`. In the current PR #120 generator branch, supplying that index selects the special 11-letter answer every fifth scanword; direct generator callers without an index use a seeded-probability fallback. Preserve the production sequence value through worker retries and verify cadence against completed successful boards.

The existing online RPC currently checks authentication, payload object type and a 200,000-byte limit, invite count, duplicate/self invitations and friendship. It does **not** independently validate the puzzle structure, dimensions, answer directions, coordinates or letter consistency.

## 3. Existing legacy puzzle shape

The adapter currently emits:

- puzzle header: `id`, `title`, `w=8`, `h=12`;
- `words[]`: `id`, `answer`, `sourceAnswer`, `clue`, `clueShort`, `isEmoji`, `logic`, `imageKey`, `dir`, `dirIndex`, `cells[]`, `clueCell[]`, `special`;
- `used`, `clueKeys`, `reservedKeys` as in-memory Sets (the snapshot function converts clue/reserved keys to arrays; the game derives the remaining state through its existing logic).

The current online snapshot wraps this puzzle and adds `expected` and `letterBag`. This legacy shape is consumed by the current game, but it is not safe to publish to other participants because it also contains answers. Preserve offline compatibility while transitioning online play to the public/private split in Section 4; do not silently change the current reader without a coordinated migration.

## 4. Versioned online create request and public/private storage split

Before enabling the new generator online, add explicit version metadata and split the full create request from what other participants can read. The current legacy object is the **untrusted input** to the authenticated RPC; it must not be stored unchanged in `public.matches`.

Example proposed version-2 create request (illustrative, not the final generator schema):

```json
{
  "schemaVersion": 2,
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
    "words": [
      {
        "id": "word-id",
        "clue": "Жилище",
        "clueShort": "Жилище",
        "dir": "right",
        "dirIndex": 0,
        "cells": [[1, 1], [1, 2], [1, 3]],
        "clueCell": [1, 0],
        "imageKey": null,
        "special": null
      }
    ],
    "clueKeys": ["1,0"],
    "reservedKeys": ["0,0"]
  },
  "solution": {
    "answersByWordId": {"word-id": "ДОМ"},
    "expected": {"1,1": "Д", "1,2": "О", "1,3": "М"},
    "letterBag": ["Д", "О", "М"]
  }
}
```

The example shows the trust boundary only. The exact coordinate serialization, schema version, and fields must be frozen with the generator owner and validated against real fixtures. Client-supplied generator metadata is descriptive, not proof of validity.

### Server storage after validation

After validating the entire request, the RPC should write separate records in one transaction:

- **Participant-readable `public.matches.puzzle_snapshot`:** puzzle ID/title/dimensions; clue IDs/text; clue and answer-cell coordinates; directions; approved image keys; reserved/clue coordinate sets. No answer strings.
- **Server-only solution record (proposed `private.match_secret_state`):** answers by word ID, derived coordinate→letter map, and other data required to verify moves. No direct SELECT for `PUBLIC`, `anon` or `authenticated`; no Realtime publication; no PostgREST exposure.
- **Participant-readable `public.matches.game_state`:** public board progress, turn, status and permitted scores only. Hidden full draw bag and other players' racks must remain server-side unless product rules explicitly say they are shared.
- **Viewer-specific RPC response:** only the fields that the requesting participant is permitted to see, such as their own rack if racks are private.

The current table-level SELECT grant and RLS policy expose all columns of `public.matches`; merely removing `expected` from `get_qqcross_match` is insufficient. The server must ensure every value in public columns and Realtime events is safe for every authorized participant.

The current client-generated puzzle means the host still has the full solution locally. This split protects other participants and prevents direct database disclosure, but cannot hide answers from the player whose browser generated the board. Full secrecy from the host requires trusted/server-side puzzle generation.

### Compatibility policy

- During a controlled transition, accept only explicitly supported request schema versions.
- Validate a full legacy request, split its secret/public fields, and store only the sanitized public view.
- Do not infer a new schema from missing fields.
- Keep offline game behavior compatible; migrate the online reader and RPC responses together.
- Once the transition is complete, reject unversioned requests rather than guessing their meaning.

## 5. Validation gates

### Gate A — generator output (generator owner)

The generator must return a complete canonical 8×12 board and its word/question records. Its independent validator must report success. The generator owner owns algorithmic generation and its own unit/stress tests.

### Gate B — browser adapter (integration boundary)

Before conversion to the legacy game representation, reject unless all of the following hold:

- width=8, height=12, exactly 12 rows and 8 cells per row;
- (0,0) is the sole reserved corner;
- every other cell is a question or a single uppercase Russian letter;
- every word has a unique non-empty ID, normalized Russian answer and non-empty clue;
- required top anchor (0,1) is present; any additional top-row clue has exactly one valid outgoing answer; (0,7) is not a clue;
- left-border count and central distribution must match the final owner-approved generator contract and passing reference fixtures; do not assume all eleven left cells or a fixed row/column interior band until that contract is resolved;
- column 7 contains no clue positions;
- direction is exactly `right` or `down`;
- coordinates match the direction from the clue cell, are contiguous and remain in bounds;
- every answer coordinate points to a letter cell with the corresponding answer character;
- clue coordinates point to question cells;
- there are no more than four `imageKey` values; each is a non-empty allow-listed local asset key, with no duplicate image key or image clue cell;
- every letter cell is owned by at least one answer, and no question/corner cell is used as an answer letter;
- no question cell is assigned to more than one answer, regardless of direction;
- top-row/left-column clue placement and other approved board rules pass the canonical validator.

The adapter must fail closed: throw a clear error and never return a partially adapted puzzle.

### Gate C — Supabase RPC (server trust boundary)

The server must not trust the browser adapter or a client-side `valid: true` flag. Before inserting a match, the RPC (or a private, non-exposed SQL validation function called by it) must independently validate the complete untrusted create request, including the answer-bearing solution input:

- supported `schemaVersion` and required object/array types;
- 8×12 dimensions and exactly 96 cell-role positions reconstructed from the word/clue/cell records;
- top anchor (0,1) exists; each additional top-row clue owns exactly one valid answer; column 7 contains no questions; left-border count and central-distribution checks follow the final owner-approved generator contract and real passing fixtures rather than a hard-coded row/column list;
- only `right` / `down` direction values and their canonical direction indexes;
- bounded integer coordinates, coordinate count equals answer length, contiguous geometry;
- clue cell and answer-cell roles do not overlap incorrectly;
- Russian answer alphabet and length bounds;
- non-empty clue text and unique word IDs;
- 0–4 unique `imageKey` entries whose keys are members of a trusted, versioned asset manifest; never treat an arbitrary client string as a local path or URL;
- reconstructed letters agree at all crossings;
- all playable letter cells are covered and there are no orphan cells;
- `expected` and `letterBag` are structurally consistent with the accepted puzzle;
- payload size remains bounded.

Validation must occur before inserting either public or private rows. On failure, raise a controlled exception and create no match/player/invitation rows. On success, insert the sanitized public view and private solution record atomically. Keep privileged functions in the private schema, use a fixed safe search path, ensure the private schema is not exposed through PostgREST, and expose only authenticated RPC wrappers.

SQL validation can prove structural and geometric consistency. It cannot prove clue correctness or dictionary provenance unless the server has an immutable trusted dictionary/revision to check against; do not claim that it can.

### Gate D — match read path

Only the sanitized participant-readable puzzle view may be returned to authorized participants. Never return `answer`, `sourceAnswer`, `expected`, a full hidden deck or another player's private rack. Direct SELECT on `public.matches` and Realtime UPDATE events must expose only safe public columns; RPC response filtering alone is not sufficient. A rejected or unsupported snapshot must not be passed to the game renderer.

## 6. Failure handling and mobile performance

- Keep generation in the Web Worker; retain the bounded timeout and controlled fallback.
- Do not run full generation or dictionary search inside a Supabase RPC.
- A generation failure must leave the player on the menu/practice entry point with a retry message; it must not start a match with stale or partial puzzle state.
- The RPC must reject quickly on malformed payloads and must not perform unbounded loops.
- Do not log answer keys, private user data or full match snapshots in production diagnostics.
- Keep the existing game modes and account systems unchanged.

## 7. Acceptance tests before enabling the new generator

1. Adapter accepts a known-good 8×12 fixture with only right/down answers.
2. Adapter rejects left/up, wrong dimensions, malformed rows, unknown cell types, a missing top anchor (0,1), any additional top-row clue without one valid outgoing answer, a question at (0,7) or anywhere in the rightmost column, border/centre layouts that violate the approved fixture-backed contract, invalid right-edge boundary words, duplicate IDs or clue cells, out-of-bounds coordinates, non-contiguous coordinates, letter mismatches, orphan cells, five or more image clues, duplicate image keys/cells and unknown asset keys.
3. SQL/RPC rejects the same malformed fixture classes before any match rows are created, including a missing top anchor, an additional top-row clue without a valid outgoing answer, invalid border/centre topology under the owner-approved fixtures, any rightmost-column question, invalid right-edge boundary words and unapproved/duplicate image keys.
4. A valid versioned create request stores a sanitized public puzzle view and server-only solution record atomically.
5. Accepted participants can read only the safe clue/puzzle view; direct SELECT on `public.matches`, RPC responses and Realtime events expose no `answer`, `sourceAnswer`, `expected`, hidden deck or private rack.
6. Unauthenticated users and non-participants cannot create/read protected match data.
7. Invite rules, turn progression, optimistic state versioning, rewards and existing party-game tests continue to pass.
8. Mobile and desktop browser tests confirm the board appears and is playable after generation.
9. Server-authoritative move processing rejects forged state, points, rack ownership, premature finish and illegal turn changes.
10. A 10,000-seed generator stress run has no invalid boards and reports generation failure rates and latency; generation algorithm tuning remains the generator owner's responsibility.

## 8. Geometry constraints that remain unresolved

### 8.1 Right-edge coverage requires a named ordinary boundary exception

Column 7 may not contain clues, every one of its cells must still be covered by an answer, and directions are restricted to RIGHT/DOWN. Therefore each cell in column 7 can only be covered by a RIGHT answer in the same row, beginning at a clue in columns 2–5 and reaching column 7. A complete 8×12 board consequently needs exactly one ordinary right-edge answer per row, including row 0. The current generator branch names this `RIGHT_EDGE_STANDARD_BOUNDARY`; its bounded proposed rule is: direction RIGHT, answer length 2–5, clue column `7 - length` (columns 2–5), answer coordinates from `clueCol + 1` through column 7 in the same row, terminal coordinate `(row,8)`, exactly one such selected answer in every row, and no other ordinary answer may terminate outside the board.

The current canonical hardening/master documents explicitly name the 11-letter DOWN boundary case but do not yet formally approve the ordinary right-edge exception. Do not silently accept it in the adapter or SQL validator as an already-approved rule. The owner-approved canonical contract must explicitly approve this additional named exception or change another hard rule before release. The current generator validator's `RIGHT_EDGE_STANDARD_BOUNDARY` implementation is evidence of branch behavior, not by itself architectural approval.

### 8.2 Left-border and centre-count requirements are not yet consistent across sources

The checked-in generator hardening plan on `main` asks to preserve the complete left border. However, the current generator branch's `analyzeRequiredBorderFeasibility()` reports `minimumLeftBorderQuestionCells: 6`, not 11. The branch also reports `minimumCentralQuestionCells: 5`, while the master prompt says only that centre questions must be distributed and varied. Before SQL or adapter code hard-codes an exact border count or interior coordinate band, the generator owner must provide real passing fixtures and the architecture owner must resolve the intended rule. In every case, each actual question cell must own one legal answer and every letter cell must be covered; no dead clues or filler are allowed.

### 8.3 Global connectedness conflicts with the top-row right-edge answer

The RIGHT answer that covers (0,7) starts from a question cell in row 0. Its letters cannot be crossed by any DOWN answer, because DOWN answers cannot start above row 0; horizontal slots only connect through other question endpoints in row 0. Thus the connected component containing this right-edge answer cannot connect to the lower grid. On special boards, (0,1) is additionally committed to the 11-letter DOWN answer and cannot act as the start of the row-0 RIGHT chain.

If the validator requires every question/answer node to belong to one connected component, the current combination of full coverage, no clues in column 7, RIGHT/DOWN only and one outgoing answer per clue is geometrically impossible. A minimal candidate for owner approval is to permit exactly one validated component containing the top-row RIGHT chain needed to cover `(0,7)`, while requiring all remaining clue/answer nodes to form one connected main component. This does not mean that every node in the top row must be part of the isolated component. This is a change to the connectivity invariant, not an implementation detail; do not make it without explicit approval. The conflict is tracked in [issue #128](https://github.com/mexicanohair2/QQcross/issues/128).

Until both boundary coverage and connectedness are resolved in the canonical specification, ordinary and special generation cannot be accepted by relaxing validators or increasing retry budgets.

## 8. Current blockers and ownership

- **Direction mismatch in main:** `legacy-adapter.js` currently maps all four directions and its unit test explicitly expects left/up. The current validator/config also still define all four directions. This violates the project's right/down-only requirement. Fix the adapter, validator/config and tests together in the generator-owned change; do not patch only the UI.
- **Server validation absent:** `create_qqcross_match` currently checks only that `puzzle_data` is an object within the size limit. Implement the structural validation in a reviewed Supabase migration after the versioned payload contract is agreed.
- **Answer and state fields exposed:** `public.matches` is table-readable by participants and included in Realtime. The current stored `puzzle_snapshot` contains `words[].answer`, `sourceAnswer`, `expected` and the full `letterBag`; accepted invitees can request it before start through `get_qqcross_match`, and can also read the row directly. `game_state` includes all `playerRacks` and the remaining bag. Server validation alone will not solve this; sanitize public columns and move private fields to server-only storage before claiming fair online play.
- **Host confidentiality limitation:** the host currently generates the puzzle in their own browser and necessarily has its answer-bearing input. Separating storage hides solution data from other participants, but full secrecy from the creating player requires trusted/server-side puzzle generation.
- **Active leave transition unsafe:** `delete_qqcross_match` lets a playing non-host set status to `declined` without moving the turn or preserving the seat array. Choose between forbidding active exits or implementing a server-side seat-preserving leave transition before launch.
- **Private schema exposure unknown:** the repository has no checked-in `supabase/config.toml`; verify in the live API settings that `private` is not included in PostgREST exposed schemas before relying on it as a hidden store.
- **Shared clue cells still supported by the current game:** `renderGame()` in `app.js` groups words by `clueCell` into arrays and opens a direction-choice list when more than one answer starts at the same cell. The current `legacy-adapter.js` validates that each clue coordinate is a question cell, but does not reject duplicate `clueCell` assignments. This conflicts with the required rule that one question cell starts at most one answer total. The fix must be coordinated across the canonical generator validator, adapter tests and game popup; do not hide the conflict by merely changing popup text.
- **Supabase project unavailable for live verification:** the project lookup reports `INACTIVE`. No database migration or live RLS test has been run from this audit.
- **PR #115 is not ready to merge:** current head `c51e88909b9dc43f3b3bb7cf08301f4bffa5dfca` is open and unmerged. Latest observed CI has failures in special 11-letter verification, 10k stress (it stops after the first failed generation), and desktop/mobile Playwright. Engine unit, integrated party-game and general repository validation pass; those green checks do not prove a playable scanword.
- **PR #120 is not ready to merge:** current head `282f7ad863f3354d3a1771248573235a6356cfa0` is open, draft and unmerged. Latest observed CI has failures in engine unit tests, special 11-letter verification, 10k stress and desktop/mobile Playwright. Integrated party-game and general repository validation pass. The stress run requested 10,000 but completed only its first failed generation (0 valid boards), so it is not a completed 10k sample.
- **PR #126 is not ready to merge:** current head `70b9a0915a024759e20c85424276eed1aa4be1cf` is open and Draft. Its 10 December engine unit and independent scanword verification jobs fail; verification reports `NO_COMPATIBLE_SPECIAL_ELEVEN_PLAN`. The stress job ends on its first failed generation (`completedRuns=1`, `successfulRuns=0`). Desktop and mobile Playwright each report 16 failed / 43 passed, with Practice unable to display `.game-screen` or `.scanword-board`.
- **Generator branch coordination:** PR #120 and PR #126 diverge from a common ancestor and their topology-builder/topology/test files differ. PR #126 uses current main as its base; PR #120 is behind main. Choose one canonical active generator branch and port fixes deliberately. Do not merge the two implementations together blindly.
- **Latest PR #120 code-level blockers:** `chooseSpecialElevenPlan()` sends `specialSplitRows` to `generateTopology()`, but the current builder reads `specialPattern` (or its fixed `SPECIAL_SCAFFOLD`) and does not use `specialSplitRows`. Therefore the split-row variants are not distinct geometries. Also, `inspectCandidate()` and `diagnoseRejectedScaffold()` use different `topRowDirections` settings (ordinary candidate path: `mixed`; diagnostic path: `right`), so failure diagnostics do not exactly reproduce production selection. The engine unit logs additionally show `NO_VALID_TOPOLOGY` for several fixed seeds, with clue-without-outgoing-slot, orphan-letter and disconnected-selection reasons. The verification log reports no production 11-letter scanword passing independent validation.
- **CI ownership:** these are generator-owned failures. Keep all open generator PRs unmerged until the owner repairs the geometry/selection and the exact proposed heads pass the complete unit, independent verification, genuinely completed 10k stress, desktop/mobile browser and integration suite. Do not weaken the independent validator or count a run that stops before its requested sample as a successful stress test.

## 9. Change-control rules

- Generator algorithm, canonical schema and generator-owned tests: chat/owner responsible for the generator.
- Game adapter, snapshot compatibility, RPC validation and game regression: infrastructure/integration owner, coordinated with the generator owner.
- Architecture and cross-chat contract approval: project architect.
- No direct push to `main`, no automatic merge of the existing PRs, no disabling RLS and no live migration while Supabase is inactive.
- Any schema change must include a migration, rollback/forward-recovery notes, fixtures and test evidence.

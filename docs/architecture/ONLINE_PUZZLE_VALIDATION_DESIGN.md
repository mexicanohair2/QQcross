# Online Puzzle Snapshot Validation — Design

Status: design only. No SQL migration has been applied.

## Purpose

Define the server-side structural validation required before `create_qqcross_match` accepts an untrusted client payload. The RPC must validate the full input, then split it into a participant-readable clue/puzzle view and server-only solution data. It must not store the original answer-bearing request directly in `public.matches.puzzle_snapshot`.

This document is an implementation design, not an assertion that the current database enforces these rules. Supabase was previously observed as inactive; no live database or RLS behavior is claimed here.

## Verified client payload

The current `app.js` function `puzzleSnapshot()` sends:

```json
{
  "puzzle": {
    "id": "...",
    "title": "Сканворд",
    "w": 8,
    "h": 12,
    "words": [
      {
        "id": "...",
        "answer": "...",
        "sourceAnswer": "...",
        "clue": "...",
        "clueShort": "...",
        "isEmoji": false,
        "logic": false,
        "imageKey": null,
        "dir": "right",
        "dirIndex": 0,
        "cells": [[0, 1]],
        "clueCell": [0, 0],
        "special": null
      }
    ],
    "clueKeys": ["0,1"],
    "reservedKeys": ["0,0"]
  },
  "expected": {"0,1": "А"},
  "letterBag": ["А"]
}
```

The example is the current unversioned legacy create request, illustrative and not a valid complete board. Actual `cells` length must equal answer length. The snapshot does not include the canonical `grid` array or a trusted dictionary revision. The local-only `puzzle.used` set is not serialized. Do not treat this legacy object as a safe public response; the target v2 create request and server storage split are defined below.

Source of truth inspected: `app.js` `puzzleSnapshot()`, `createOnlineMatch()`, and `startOnlineMatch()`; `scanword-engine/src/legacy-adapter.js`.

**Security note:** this is the current legacy request shape, not a safe response/storage shape. It contains answer strings in `puzzle.words[]`, `sourceAnswer`, the `expected` answer map and the complete `letterBag`. The current RPC stores this object directly in a participant-readable `matches` row. The split-storage design below is required before online fair-play claims can be made.

## Hard invariants for the current contract

Items 1–21 apply to the full incoming create request after version-specific normalization. In legacy input, answer strings and `expected`/`letterBag` are in their current top-level/word fields; in proposed v2, they are under `solution`. Item 22 and the public/private separation section govern what may be persisted or returned to participants.

1. `puzzle.w = 8` and `puzzle.h = 12`; exactly 96 board positions.
2. There is at least one answer and a bounded maximum answer count (implementation should set a conservative limit, e.g. 96).
3. Every answer has a non-empty unique ID, non-empty Russian answer, non-empty clue, valid direction and a clue coordinate.
4. Allowed directions are exactly `right` and `down`. Never accept `left` or `up`.
5. Ordinary answers contain 2–5 letters. A puzzle may contain at most one 11-letter special answer; no 6–10-letter intermediate lengths and no one-letter answers are permitted. If the special answer exists, it must be marked special, start from clue `(0,1)`, point DOWN, and occupy exactly `(1,1)` through `(11,1)`. A single snapshot cannot prove the global 1-in-4-to-1-in-6 cadence. The browser's local sequence counter is not trusted evidence; server-enforced cadence would require a server-assigned sequence or trusted generation service.
6. `cells` is an array of exactly `char_length(answer)` coordinate pairs.
7. Coordinates are integer pairs, in bounds, unique within the answer, and follow the direction step exactly from the clue cell:
   - right: row = clueRow, col = clueCol + index + 1
   - down: row = clueRow + index + 1, col = clueCol
8. Every answer's clue coordinate is in bounds and belongs to a question cell.
9. A question cell starts at most one answer total. Duplicate `clueCell` coordinates are rejected even if the answers have different directions.
10. Every answer cell is a letter cell, never a question or reserved cell.
11. Intersections are allowed only when all answers place the same letter at the shared coordinate.
12. `expected` is exactly the map of all distinct answer-cell coordinates to their resolved letters. No missing keys, extra keys, malformed keys or conflicting values.
13. The multiset of `letterBag` entries equals the multiset of values in `expected`. Order need not match because the client shuffles the bag.
14. `clueKeys` is exactly the unique set of all answer clue coordinates; it contains no duplicates and no extra positions.
15. `reservedKeys` contains exactly the reserved top-left corner `(0,0)`, unless the architecture owner explicitly approves another reserved-cell rule. It must not overlap any clue or answer cell.
16. The top border is dynamic: `(0,1)` is the required anchor, and any additional top-row question cell is permitted only when it owns exactly one valid outgoing RIGHT/DOWN answer slot. Do not require all columns 1–6 to be clues; reject dead top clues and filler. `(0,0)` is reserved and `(0,7)` is not a question. The hardening plan says to preserve the complete left border, but the current generator feasibility analyzer reports `minimumLeftBorderQuestionCells: 6`; until the owner resolves this source mismatch with passing fixtures, do not hard-code all rows 1–11 as SQL clue coordinates. Each actual left-border clue must still own one valid answer.
17. Central questions must be distributed irregularly and must each own a real answer slot. The generator feasibility analyzer currently reports `minimumCentralQuestionCells: 5`, but the master prompt does not define the exact centre coordinate metric. Confirm the count and centre definition against the owner-approved generator contract and passing fixtures; do not encode a fixed row/column band in SQL.
18. The rightmost column (column 7) contains no question cells. Full coverage therefore requires a RIGHT answer in each row to cover its column-7 letter; the named `RIGHT_EDGE_STANDARD_BOUNDARY` rule and its approval are tracked under Additional unresolved geometry constraints.
19. Every one of the 96 positions is accounted for exactly once as a question, letter, or reserved cell. No gaps and no role overlaps.
20. A puzzle may contain 0–4 picture clues. Non-null `imageKey` values must be unique, belong to distinct clue cells, and match a trusted versioned local asset manifest. Treat arbitrary keys as untrusted strings, not as file paths or URLs. SQL can check count/shape/uniqueness; proving manifest membership requires the trusted manifest to be available server-side.
21. Bound total JSON size, word count, answer length, clue length, and array sizes before expensive loops. Keep limits compatible with real generated boards; tune only from measured generator output.
22. The participant-readable representation must not include `words[].answer`, `words[].sourceAnswer`, `expected`, or other full solution fields. Keep validated answer material in server-only storage. If full racks or future draw letters are intended to be hidden, do not expose `playerRacks` or the complete `letterBag` in the participant-readable `game_state` either.

## Important unresolved contract conflict

The current adapter on `main` still maps four directions. The newer right/down-only PR is not merged and has had generation/validation failures. The server must reject forbidden directions, but this alone will not make the generator produce valid boards.

The current game UI also supports multiple answers from one clue cell by rendering a direction chooser. That behavior conflicts with invariant 8. The generator owner and game owner must update generator validation, adapter validation, fixtures and popup behavior together.

## Additional unresolved geometry constraints

Three constraints must be resolved before SQL is allowed to encode a hard-coded clue layout:

1. **Right-edge coverage:** column 7 is clue-free but fully covered, with only RIGHT/DOWN answers. Its letters can therefore only be covered by ordinary RIGHT answers that terminate at the right boundary. The proposed named exception is exactly one `RIGHT_EDGE_STANDARD_BOUNDARY` answer in every row (including row 0): direction RIGHT, length 2–5, clue column `7 - length` (2–5), answer cells in the same row through column 7, terminal coordinate column 8, and no other ordinary answer ending outside the board. The canonical hardening/master documents currently name only the special 11-letter DOWN boundary exception. Either approve this ordinary boundary rule or explicitly change another invariant. Do not accept an undocumented exception.
2. **Top-row component:** the RIGHT answer covering `(0,7)` belongs to a row-0 component that cannot cross into lower rows using DOWN-only vertical answers. If global connectedness is mandatory, this makes the geometry impossible together with full cell coverage, no column-7 clues and one outgoing answer per clue. A possible narrowly scoped exception is exactly one validated component containing the top-row RIGHT chain needed to cover `(0,7)`, with every other clue/answer node in one connected main component. This does not imply that every node in row 0 is isolated. The exception requires owner approval and matching tests; SQL must not silently weaken connectedness. This issue is tracked in [#128](https://github.com/mexicanohair2/QQcross/issues/128).

3. **Left border and centre count:** the hardening plan says to preserve the complete left border, while the current generator feasibility analyzer reports `minimumLeftBorderQuestionCells: 6`. The current analyzer reports `minimumCentralQuestionCells: 5`, while the master prompt only requires centre-distributed varied questions. The owner-approved exact count and centre metric must be decided from real valid generator fixtures; SQL must validate the final slot graph, not guess coordinates.

These are architectural requirement conflicts, not database implementation details. The server validator must encode only the final owner-approved contract.

## Recommended validation sequence

Perform validation inside a private helper such as `private.validate_qqcross_puzzle_snapshot(jsonb)` (exact schema/name to be checked against repository conventions before implementation). The helper should return normally only for a valid snapshot and raise a stable, user-safe exception for invalid data.

Suggested order:

1. **Envelope:** require an explicit supported request version and JSON object. The currently deployed client sends an unversioned legacy shape; choose an explicit migration path (one-time legacy discriminator/compatibility version, coordinated client update to v2, or rejection of old clients). Never infer schema from missing fields. For legacy input, require `puzzle`, top-level `expected` and `letterBag`; for v2, require `puzzle` and `solution` objects with `answersByWordId`, `expected` and `letterBag`. Reject unknown or mixed-version shapes.
2. **Resource limits:** enforce byte size and bounded counts/lengths before iterating.
3. **Dimensions:** require integer 8 × 12.
4. **Reserved and clue sets:** parse coordinate strings strictly as canonical `row,col`; reject duplicates and malformed/out-of-range values.
5. **Words and private answers:** validate word object shape, unique IDs, clue strings, allowed direction, clue coordinate, cell count and coordinate sequence. Derive answers from `words[].answer` in the legacy shape or from `solution.answersByWordId` in v2; for v2 require the solution map's ID set to exactly equal the public word ID set. Treat `sourceAnswer` as private answer material too.
6. **Question ownership:** reject any second answer assigned to an already claimed clue coordinate.
7. **Letter map:** construct expected coordinate→letter mapping from answers; permit equal-letter intersections only; reject conflicts.
8. **Role coverage:** ensure clue, reserved and letter coordinate sets are pairwise disjoint and their union contains all 96 positions. Every actual clue must own exactly one valid answer; all ordinary answers terminate on an in-board question cell except explicitly approved named boundary exceptions. Apply connectedness only after the owner has resolved the top-row right-edge component rule.
9. **Client map equality:** compare the submitted `expected` (top-level in legacy, under `solution` in v2) exactly with the server-derived map; do not trust it as the source of truth.
10. **Bag equality:** compare character frequencies of `letterBag` (top-level in legacy, under `solution` in v2) with the derived letter map's values.
11. Return valid; only then, in the same transaction, insert the sanitized public match view, the server-only solution/state record, and invitations. Never write the original answer-bearing input into the participant-readable `public.matches.puzzle_snapshot`.

## Required public/private data separation

The current database design exposes full rows of `public.matches` to participants through table-level SELECT and RLS; the table is also included in `supabase_realtime`. Therefore the security boundary cannot rely only on filtering the response of `get_qqcross_match`.

### Untrusted create request

The authenticated host may submit the existing full legacy object to `create_qqcross_match`. Treat every field as untrusted. Validate the answer records, coordinates, clue ownership, intersections, `expected`, bag frequencies, image keys and board role partition inside the RPC before persistence.

### Participant-readable public view

The public `matches` row may contain only fields that every match participant is allowed to read through direct SELECT and Realtime:
- puzzle ID, title, dimensions, clue coordinates and reserved coordinates;
- word IDs, clue text, clue-short text, direction, answer-cell coordinates and allowed presentation metadata;
- public board progress, current turn, public scores and match status.

Do **not** put these in public columns or Realtime payloads:
- `words[].answer` or `words[].sourceAnswer`;
- `expected` or another complete coordinate-to-letter solution map;
- hidden draw-deck order / full `letterBag`;
- private racks for other players, unless the game rules explicitly declare them public.

The clue-only public word record may retain a word's length as `cells.length`; it does not need the answer text to draw the board.

### Server-only secret state

Proposed storage boundary (names are illustrative and must be reconciled with the final schema):
- `private.match_secret_state` keyed by `match_id`, containing validated answers by word ID, the derived coordinate→letter map, and any hidden deck/rack state.
- Revoke table privileges from `PUBLIC`, `anon` and `authenticated`; do not add this table to Realtime or the PostgREST exposed schema.
- Access it only inside narrowly scoped `SECURITY DEFINER` match RPC implementations with `SET search_path = ''`, explicit `auth.uid()`/participant checks and fully qualified table names.
- Public `SECURITY INVOKER` wrappers may call those protected implementations under the existing privilege pattern, but must return only the approved public projection or the current viewer's permitted private fields.

The exact rack/deck visibility rule is a product decision. The current UI displays the active `state.letters` rack, while serialized state contains all `playerRacks` and `letterBag`. Until shared visibility is explicitly approved, treat other players' racks and future draw order as private.

### Turn processing

A valid snapshot is not sufficient for fair online play while clients can submit arbitrary complete `next_state` and `points_earned`. The target flow is:
1. Client sends a compact action (for example, placement coordinates and selected rack slot), plus the expected state version.
2. Server loads the private solution and private state; verifies caller/turn, rack ownership, cell and word constraints, and action legality.
3. Server derives the result, calculates score and next turn, updates private state and public projection atomically.
4. Server returns only public state and data the requesting player is permitted to see.

The current client-generated puzzle means the host's browser has the original answer-bearing payload. Separating storage protects other participants and direct database access, but cannot prevent the host from inspecting the puzzle it generated. Full answer secrecy from the creating player requires trusted/server-side puzzle generation or an equivalent trusted generation service.

### Required direct-access and Realtime checks

- Authenticated participants must not be able to select answer strings, `expected`, private rack/deck data or server-only rows through REST table access.
- Realtime UPDATE events on `public.matches` must contain only the safe public projection.
- `get_qqcross_match`, `start_qqcross_match` and other public RPCs must never return the server-only solution or another player's private rack.
- An accepted invitee must not obtain secret solution material before match start through either RPC or direct SELECT.

## SQL implementation notes

- Use `jsonb_typeof` before casting or calling array/object operations.
- Validate integer syntax and range before casting JSON text to integer; catch conversion errors and convert them to a single validation exception.
- Do not use client-provided `dirIndex` as authority. Derive direction from `dir`; if `dirIndex` is retained, require it to match the canonical mapping.
- Normalize answer letters only if the generator contract explicitly defines normalization. Do not silently uppercase arbitrary input or change `Ё` to `Е` unless the same normalization is guaranteed by generation and gameplay.
- Avoid relying on JSON object key order.
- Compare arrays as sets/multisets where order is not semantically meaningful.
- The repository already moves privileged implementations into the `private` schema, revokes broad access, and exposes authenticated public wrappers. Preserve that pattern. The migration grants `authenticated` schema usage on `private` and EXECUTE on its functions. The repository has no checked-in `supabase/config.toml`, so the live PostgREST exposed-schema allowlist cannot be verified from source; confirm it excludes `private` before relying on schema isolation. If validation is inlined into `private.create_qqcross_match`, no helper grant is needed. If a separate helper is introduced, decide its privilege model together with the wrapper: an existing `SECURITY INVOKER` public wrapper needs the caller to have helper EXECUTE; alternatively, use a narrowly scoped `SECURITY DEFINER` wrapper with an empty search path and keep helper execution restricted to its owner. Do not blindly revoke authenticated EXECUTE while retaining an invoker wrapper, and do not expose the `private` schema through PostgREST.
- Keep `create_qqcross_match` authorization and friend checks intact. Add validation before the `matches` insert. Do not weaken existing checks.
- The initial schema revokes direct INSERT/UPDATE/DELETE on `public.matches` from client roles, and the privileged-RPC migration relocates implementations to `private` behind public wrappers. Preserve these restrictions. `start_qqcross_match` and `get_qqcross_match` can return the stored snapshot after creation validation only while no client path can mutate `puzzle_snapshot`; verify all later migrations and live grants before relying on that assumption.
- Do not disable RLS or broaden table grants to make the helper work.

## What structural SQL validation cannot prove

Without a trusted server-side dictionary or signed generator artifact, SQL cannot establish that:
- a clue is factually correct or unambiguous;
- a word is an ordinary, accepted Russian word;
- the clue and answer semantically correspond;
- an image key exists and depicts the intended answer;
- the board was generated by the approved generator version.

Those require a versioned, immutable dictionary/asset manifest and/or a trusted generation service. A client-supplied `validatorPassed: true` flag is not evidence.

## Required tests before migration approval

Create SQL-level positive and negative fixtures and run them against a disposable Supabase database after the canonical payload is frozen.

Positive cases:
- valid 8×12 board with only right/down answers;
- the required top anchor `(0,1)` and any additional top-row clue only when it owns one valid outgoing answer; no dead clues;
- left-border and centre distribution matching the final owner-approved rule and passing real fixtures, without hard-coded coordinate assumptions;
- no question cells in column 7;
- if approved, exactly one `RIGHT_EDGE_STANDARD_BOUNDARY` answer per row with RIGHT, 2–5 letters, clue column `7 - length`, answer cells ending at column 7 and terminal column 8;
- if a special answer exists, exactly one 11-letter DOWN answer at clue `(0,1)` with cells `(1,1)` through `(11,1)`;
- multiple answers crossing at a shared letter coordinate with matching letters;
- exact clue/reserved/letter coverage;
- shuffled letter bag with correct frequencies;
- zero and four picture clues using unique allow-listed keys and distinct clue cells;
- a valid versioned v2 create request whose public row is sanitized while the private solution is stored atomically.

Negative cases:
- wrong dimensions, missing fields, wrong JSON types, oversized payload;
- empty/duplicate answer IDs;
- forbidden directions;
- clue outside board or not listed in clue keys;
- two answers starting at the same clue cell (including right+down);
- a missing top anchor `(0,1)`, any additional top-row clue without one valid outgoing answer, a dead clue or a filler slot;
- left-border/centre distributions that fail the owner-approved reference fixtures;
- a question at `(0,7)`/any cell in column 7;
- if the ordinary right-edge exception is approved, a missing/duplicate right-edge answer in any row, wrong direction/length/start column, incomplete coverage of column 7 or an ordinary answer ending outside the board without the named exception;
- five or more image clues, duplicate `imageKey` values, image clues sharing a clue cell, or keys absent from the trusted asset manifest;
- any ordinary answer longer than five letters, any one-letter answer, a 6–10-letter answer, or a malformed/misplaced/multiple 11-letter special answer;
- wrong coordinate sequence, non-contiguous cells, repeated cell, out-of-bounds cell;
- answer length/cell count mismatch;
- answer crossing a clue or reserved cell;
- conflicting intersection letters;
- missing, extra, malformed or wrong-valued `expected` entries;
- wrong `letterBag` frequencies;
- duplicate, overlapping or out-of-range role coordinates;
- any unassigned board cell;
- non-Russian or malformed answer according to the agreed alphabet policy;
- direct unauthorized attempt to mutate a stored snapshot;
- participant direct SELECT, RPC and Realtime responses do not contain answer strings, `sourceAnswer`, `expected`, another player's rack or hidden deck data;
- accepted invitee cannot obtain private solution data before match start;
- authenticated direct SELECT of `private.match_secret_state` is denied.

Also run authenticated integration tests: a non-member cannot read/start a match; an invited user cannot replace the snapshot; failed validation creates neither a match nor invitation rows; valid creation preserves current friendship and player-limit behavior; a successful create stores only sanitized public fields in `public.matches` and private fields in the server-only table; direct SELECT and Realtime do not disclose the private record.

## Gates before implementation

Do not write or apply the migration until all are true:

- Generator owner confirms the final word/puzzle schema and coordinate semantics.
- Architecture owner approves the single-question-cell invariant and 8×12 role partition.
- Main game and adapter agree on right/down-only and no shared clue cells.
- Representative real snapshots are supplied and pass a local/reference validator.
- Existing SQL schema, private helper schema and grants are rechecked.
- Supabase is active and the user explicitly authorizes any operation that could incur charges or alter the live project.

## Current status

Design only. No database changes, runtime code changes, RLS changes or merges were performed as part of this document.

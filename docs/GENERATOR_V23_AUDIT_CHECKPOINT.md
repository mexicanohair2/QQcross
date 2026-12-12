# QQCross generator v2.3 — implementation checkpoint

Date: 2026-12-12
Branch: feature/qqcross-generator-v23-integration
Base commit: e9470a75f088e1d72690cca2313a226bee039dd2
Status: audit checkpoint; no production readiness claimed.

## Authority

The binding requirements are `QQCross_SCANWORD_ETALON_v2.3.txt` and the user's Critical Error Prevention Protocol. Existing code, old topology notes, and historical CI results do not override them.

## Confirmed hard contract

- Matrix is exactly 12 rows × 8 columns (96 cells); only (0,0) is SPECIAL/corner.
- Every other cell in row 0 and column 0 is QUESTION.
- Each QUESTION owns exactly one clue, one direction (RIGHT or DOWN), and one answer.
- Answers proceed only right/down; no reverse orientation.
- Every LETTER belongs to at least one complete dictionary-backed answer.
- Every crossing agrees character-for-character at the same coordinate.
- The answer graph is connected by shared LETTER coordinates only.
- Answers are unique under the agreed Е/Ё canonicalization; normalized clue text is also unique, except separately identified distinct image objects where the content contract explicitly allows it.
- Answer lengths are 2–11. Two-letter entries must be genuine standalone words; function words, interjections, musical note names, and filler are forbidden.
- The geometry of the mandatory full top and left borders forces two vertical 11-letter answers starting at (0,1) and (0,2). This is not an optional per-puzzle feature.
- Image clues are optional, 0–4; target at least three genuine logic clues. The target of 34+ answers is subordinate to all hard constraints.

## Verified defects in the inspected implementation

1. `topology.js` explicitly permits a dynamic top row. That contradicts v2.3.
2. `topology-builder.js` normalizes the top row to `.#..##..` or `.##..#..`, so it does not produce the required full top question border.
3. The topology model recognizes only one 11-letter bottom-boundary slot, at (0,1); v2.3 requires two, at (0,1) and (0,2).
4. The builder invents ordinary right-edge terminal answers. These must be reconciled with the strict question-cell ownership and in-board answer geometry; no generic boundary exception may be assumed.
5. The existing connectivity implementation also connects adjacent QUESTION cells and shared clue endpoints. That is not proof of the required word graph. Final connectivity must be reconstructed from answer records and shared LETTER coordinates only.
6. Existing CI on base commit e9470a75f088e1d72690cca2313a226bee039dd2 failed: engine unit tests 81/87; scanword verification failed at `NO_SPECIAL_ELEVEN_PLAN`; browser tests failed. These are historical results for that exact commit, not results for this branch.

## Integration boundary

The topology module owns only immutable geometry, question coordinates, direction and slot coordinate paths. The lexicon module owns only dictionary normalization, entry validation, clue quality and candidate retrieval. The solver owns assignment/backtracking. The independent validator reconstructs geometry and the answer graph from the assembled board and dictionary records.

The lexicon workstream has described a `getCandidates(...)`-style API and a payload containing `wordId`, `answer`, `normalized`, `length`, `meaning`, `category`, `difficulty`, `clue`, and `validation`; the final exported module name and exact argument/result signature still require confirmation from that workstream. Do not silently substitute the old `findCandidates()` contract.

## Next implementation gates

1. Obtain and freeze the topology and lexicon workstream's actual exported interfaces.
2. Replace the current permissive topology with v2.3-compliant masks and exactly one outgoing slot per question.
3. Model both mandatory 11-letter paths explicitly and prove all other slot terminal rules.
4. Replace question-cell connectivity with independent word-graph connectivity via shared letter coordinates.
5. Connect the agreed lexicon candidate API to CSP; reject duplicate answers and normalized clue text.
6. Rebuild the assembler/validator contract; no result is playable before independent validation.
7. Run unit tests, real generation, seeded batches, and browser tests. Record exact counts and failure reasons.

## Safety of changes

This branch is isolated from `main` and GitHub Pages. Do not merge, publish, or change Supabase schema as part of this checkpoint. No generated board is certified by this document.


## Implementation checkpoint — 2026-12-12

Changes committed on this isolated branch:

- `scanword-engine/src/validator.js`
  - The validator now requires every top-row cell from column 1 through 7 to be a QUESTION cell.
  - The independent answer graph now creates edges only from shared LETTER coordinates. Shared clue cells, adjacent clue cells, and endpoint ownership no longer count as connectivity.
  - The validator now requires exactly two special 11-letter answers, one DOWN from (0,1) and one DOWN from (0,2).
- `scanword-engine/src/assembler.js`
  - The assembler accepts the two specified special 11-letter paths at columns 1 and 2.
- `scanword-engine/src/topology.js`
  - The topology feasibility description now records the fixed top clue border and both special paths.
  - Special path derivation now checks both (0,1) and (0,2).

**Verification status:** these edits have been committed but the test suite has not yet been run against this branch. They are not a playable-generator milestone and must not be treated as passing validation. The topology builder still emits the previous dynamic top-row masks and must be redesigned together with right-edge handling before end-to-end generation can work. In particular, its current per-row right-edge coverage rule is incompatible with a top row made entirely of clue cells. The next integration step must resolve that geometry at the topology level rather than weakening the independent validator.

No changes were made to `main`, Pages, Supabase, or the legacy generator.


## CI and cross-chat integration check — 2026-12-12

### Draft PR and CI

- Draft PR: https://github.com/mexicanohair2/QQcross/pull/129
- Head commit at initial CI run: `9f31680ff2ff6b25bb8b97f548a65cb90cbe0d7c`
- The PR was opened as draft only; it was not merged.
- `Scanword engine unit tests`: **failed**, 79 passed / 9 failed.
- `Scanword verification`: **failed** before topology sampling and generation gates could run.
- Other PR workflows were still running when this checkpoint was written.

The 9 unit-test failures are concentrated in tests that still encode the previous dynamic top-row / optional-eleven / clue-endpoint connectivity model. These tests need to be rewritten against v2.3; they must not be made green by weakening the new independent checks. The production verification log still reports `NO_SPECIAL_ELEVEN_PLAN` across 8 seeds on this branch snapshot.

### Lexicon engineer handoff inspected

The separate branch `feature/lexicon-clue-engine` contains `scanword-engine/src/lexicon.js` and documentation. Its actual API is:

- `normalizeLexeme(value)`
- `lexicalIdentity(value)`
- `scoreClue(text, answer)`
- `validateLexiconRecord(record, options)`
- `prepareLexicon(records, options)`
- `adaptProductionEntry(record)`
- `auditProductionLexicon(records)`
- `adaptCuratedEntry(record, batchNumber, index)`
- `auditCuratedBatches(batches)`
- `toGeneratorEntry(record)`
- `toGeneratorDictionary(audit)`

The lexicon branch CI run `49026397478` completed successfully, including tests and the production/curated audit steps. However, the production audit has 2,289 legacy records, 2,006 pending review, 283 rejected, and **0 approved for generation**; curated batches have 249 pending source verification and 2 rejected. Therefore the module is implemented and tested, but it does not yet provide a ready production-approved dictionary for end-to-end generation. Do not silently promote pending records.

### Geometry blocker requiring architecture reconciliation

The v2.3 etalon requires:
- all 7 cells in the top row after (0,0) to be question cells;
- all 11 cells in the left column after (0,0) to be question cells;
- every question to launch exactly one answer right or down;
- the two 11-letter downward paths from (0,1) and (0,2);
- no right-column clue cells per the prior explicit user constraint;
- answers to remain within the board and use valid word lengths.

These rules interact at the top-right and left-border rows. The current builder still has legacy masks and right-edge assumptions. Before further changing the scaffold or edge exceptions, the topology owner must provide a constructive 8×12 role mask and a slot list proving that every border clue has exactly one legal outgoing answer, no one-letter gap, no clue overlap, and complete letter coverage. Do not invent an extra boundary exception or silently permit right-column clues. The validator changes in this branch are intentionally stricter; the generator remains blocked until the geometry proof and builder agree.

No changes were made to `main`, Pages, Supabase, or the legacy generator.


## Follow-up correction — preflight feasibility

Commit `1b5a21ff03c74fa22062f6ccb46970826852545f` changes `analyzeRequiredBorderFeasibility()` from a false-positive `feasible: true` to an explicit infeasible result:

- `feasible: false`
- `reason: CONTRADICTORY_TOP_RIGHT_CLUE`
- conflict code: `TOP_RIGHT_CLUE_HAS_NO_LEGAL_OUTGOING_ANSWER`
- exact coordinate: `(0,7)`

The topology unit test was updated in commit `572f0011195a26a589a8cd8e7d6e62b21cbfa46b` to assert the contradiction and required border metadata. The updated files were fetched back from the feature branch and confirmed to contain the new implementation and assertion.

This is a fail-closed preflight correction, not a resolution of the geometry contract. The production generator/topology builder remains blocked; no claim of passing CI is made for these two commits because no workflow run was returned for the latest commit SHA at the time of this checkpoint update.



## Follow-up correction — production fail-fast and obsolete tests

Commits:
- `6547979c53902bf3b2152fb9d05ab6ae23bf2a72`: generator entry point checks geometry before dictionary preparation and CSP.
- `77f39b2b20f5469a2ff82e923c06401734c172c8`: generator unit test asserts the geometry failure is returned before dictionary statistics are produced.
- `cd57ded4505f8a31437c7a9090c5912cbb116524`: topology builder now performs the same preflight and returns `CONTRADICTORY_TOPOLOGY_REQUIREMENTS` with zero search attempts.
- `c096a9e3b856dba7533563963446636dc5f4251e` and `f10fdf299b8c530ea13f62e8b058518e0ac70018`: obsolete tests that expected dynamic top-row gaps, optional special geometry, or successful generation were rewritten to assert the v2.3 contract and fail-fast result.
- `863bceed6cb896dbc9853f3afe1db2bb13ffd3b1`: corrected the final stale assertion that still expected the old anchor-only rule.

The fail-fast guard prevents expensive topology/CSP loops from running against a mathematically contradictory geometry contract. It does **not** make a playable topology. The 8×12 geometry remains blocked at (0,7) until the requirements owner explicitly resolves the conflict.

At commit `f10fdf299b8c530ea13f62e8b058518e0ac70018`, CI reported:
- Scanword engine unit tests: 87 passed / 1 failed; the sole failure was a stale assertion expecting the former anchor-only rule. That assertion was corrected in `863bceed6cb896dbc9853f3afe1db2bb13ffd3b1`.
- Scanword verification: failed immediately with `CONTRADICTORY_TOPOLOGY_REQUIREMENTS`, as expected while the geometry conflict remains unresolved.
- Integrated party game tests: passed.
- Validate QQcross: passed.
- Playwright browser tests: still running at the time of this note.

CI for `863bceed6cb896dbc9853f3afe1db2bb13ffd3b1` is running; no result is claimed here.

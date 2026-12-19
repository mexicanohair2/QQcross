# Generator Core checkpoint

Timestamp: 2026-12-18T00:25:00+03:00
Area: Generator Core / Generator QA
Status: in_progress — center-five topology repair submitted for CI; full generator acceptance remains blocked.

## Restored source state
- Repository: mexicanohair2/QQCross
- Default branch: main
- Main SHA at restore: 5fd79120f19a57fbe9bcf28e2e740b8f3365c570
- Active mainline specification: docs/QQCROSS_SCANWORD_ENGINE_MASTER_PROMPT.md
- Generator implementation: scanword-engine/src/{topology-builder.js,topology.js,csp.js,generator.js,validator.js}
- Engine test command: `cd scanword-engine && npm test`
- Root scripts: `npm run test:scanword`; CI also runs dictionary audit, repository validation, party tests and Playwright where configured.
- No CHECKPOINT.md was present at repository root on main.

## Specification conflict
- Current mainline master prompt defines one optional 11-letter DOWN answer from (0,1), scheduled around 25% of successful boards.
- Historical ETALON v2.3 / older QA branch defines two mandatory 11-letter DOWN answers from (0,1) and (0,2) on every board.
- These profiles are incompatible. This repair does not alter special-answer policy; no historical profile was silently adopted. Owner-level reconciliation remains required before changing that contract.

## P0 evidence
- Issue #141 remains open: https://github.com/mexicanohair2/QQCross/issues/141
- PR #179 remains Draft, head 69ef3ebfd0a5a6ac585f9f4d46b18d2cd67a8c3d.
- PR #179 enforces one outgoing answer per clue cell in CSP and production validation, but current topology scaffolds can expose multiple geometric slots from one clue start.
- PR #189 reports that the candidate still has requireEveryClueStarts:false and the topology builder's center minimum is three.
- Independent mainline audit PR #188 reports the corrected 20-board gate at workflow 50146044343: production validator 20/20, independent validator 0/20, joint 0/20. Distinct boards 20/20; five special answers generated 5/5; median 301 ms, p95 425 ms. Independent failures include duplicate outgoing clue starts on 20/20, fewer than five center clues on 10/20, and actionable right-edge question cells on 10/20.
- Static independent validator tests on PR #188 passed 19/19, but this is not generated-board acceptance.

## Work performed in this checkpoint branch
- Branch: generator/p0-center-five-mainline-20261218
- Based on main SHA 5fd79120f19a57fbe9bcf28e2e740b8f3365c570
- Draft PR #191: https://github.com/mexicanohair2/QQCross/pull/191
- Code changes:
  - scanword-engine/src/topology-builder.js: accepted mutated topology now requires at least five center question cells (rows 3–8, columns 3–5); seed masks can begin at the existing lower count so the bounded mutator can add a valid center clue; special layouts mutate only when needed.
  - scanword-engine/tests/topology.test.js: seeded ordinary topologies now assert five center clues; special topology test starts from a four-center scaffold and asserts five after mutation.
- No production generator merge, deployment, Pages, Supabase, dictionary, UI or secret changes.

## Verification
- GitHub Actions for PR #191 head 942e0c7609e29d860c3a47353b3215056e31dc2c were triggered.
- At checkpoint creation, check runs were queued/in progress; no pass/fail results are claimed yet.
- No local tests were run in this environment.
- PR #179 earlier CI on head 69ef3ebfd0a5a6ac585f9f4d46b18d2cd67a8c3d: scanword unit PASS, repository validation PASS, party tests PASS, scanword verification FAIL, Playwright FAIL.
- PR #179's earlier scanword verification run 50136710395 is reported as failing special slot special-eleven:0,1>bottom-boundary with EMPTY_CANDIDATE_DOMAIN / NO_CSP_SOLUTION / BACKTRACK_EXHAUSTED.

## Risks and blockers
1. The five-center topology patch has not yet passed CI.
2. Five center clues alone do not repair duplicate outgoing ownership or right-edge clue starts.
3. CSP's one-outgoing ownership rule must remain strict; do not weaken it to recover feasibility.
4. The independent 20-board gate must pass 20/20 before acceptance.
5. The 11-letter profile conflict remains a specification decision, not an engineering guess.

## Next actions
1. Read all PR #191 checks; fix failures without weakening invariants.
2. Run the independent 20-board gate against the resulting generator candidate.
3. Redesign scaffold/slot geometry to eliminate duplicate clue starts and forbidden actionable right-edge cells while preserving connected letter crossings.
4. Review the requireEveryClueStarts:false behavior against the terminal-endpoint contract before changing it; do not blindly set it true.
5. After 20/20 independent acceptance, run 100 sequential boards, seeded reproducibility/diversity, then 10,000 seeded stress attempts.
6. Keep PRs #179, #188, #189, #190 and #191 Draft/unmerged pending independent review and complete acceptance.


## Verification update — first PR #191 CI cycle
- Initial tested head: `942e0c7609e29d860c3a47353b3215056e31dc2c`.
- Repository validation: PASS.
- Party-game tests: PASS.
- Scanword verification: FAIL before the 20-board gate. Seeded topology sampling generated only 7 distinct validated topologies where the existing gate requires at least 12; 20-board and 100-board stages were skipped.
- Scanword engine unit suite: 83/87 PASS, 4 FAIL:
  1. Topology diversity test: 6 distinct patterns, expected at least 12.
  2. Low-short special scaffold: 3 two-letter slots, expected exactly 2.
  3. A test-edit mistake placed a generated-topology metric assertion in a geometry-only `deriveWordSlots` test; corrected in a later unverified commit.
  4. A special topology fixture starting from a four-center scaffold could not produce a valid fifth center clue within its current constraints; changed the fixture back to the default known-feasible special scaffold.
- Refinement committed after this CI cycle:
  - Increase ordinary topology mutation target to improve geometric diversity.
  - Preserve the special topology's existing two-letter-slot count when adding a fifth center clue.
  - Correct the misplaced test assertion and assert the center minimum on the generated special topology instead.
- These refinements have not yet been executed by CI. Do not treat them as passing.
- Latest branch commits after refinement: `e26255c1a2bc51fc4749e845b38e9e2c353a1849`, `8965b30654c8e4313eb9c1b2d8f90e8cfe788002`.
- Checkpoint commit: `fb4f04ade4c36377ee370859d1fc73e35ff1c230`.

## Immediate next action
Create a fresh PR event for the refined head (or otherwise obtain a workflow run for the exact latest SHA), inspect the new unit and scanword verification results, and continue fixing the topology algorithm. The center-five patch is not accepted until both the unit suite and independent 20-board gate pass.


## Verification update — expanded scaffold candidate and right-edge semantics
- PR #194 head `012efaa0d7e52a6cf5720ea5d87e2250de652d40` added 13 scaffold masks from earlier center-five work (16 ordinary masks total).
- PR #194 engine suite: 86/87 passed. The sole failure was a seed-1 mask with a question cell at the right edge that could start a DOWN answer; the previous test also banned all right-edge question cells, including legitimate terminal endpoints.
- PR #195 branch `generator/p0-center-five-right-edge-guard-20261218`, head before this checkpoint update `57621e4aa3dcd2af5c0eae952660854b20b7690b`:
  - Production topology preflight now rejects a rightmost-column question cell that can start a DOWN answer.
  - The seeded test now checks the semantic rule: no actionable right-edge starts, while sparse terminal-only right-edge cells remain allowed; it also rejects a full right-edge question strip.
- PR #195 CI at observation:
  - Party tests: PASS.
  - Repository validation: in progress.
  - Scanword unit tests: queued.
  - Scanword verification: in progress; seeded topology and later gates not yet reported.
- No current-head engine or independent 20-board result is yet claimed.
- The previous mainline center-five candidate had 86/87 engine tests passing; topology diversity remains the key unresolved gate until PR #195 completes.


## Verification update — PR #196 / PR #197
- PR #196 head `f59de136943a6f86c616922347de34a86abfe31e`:
  - Party tests: PASS.
  - Repository validation: PASS.
  - Engine tests: 86/87 PASS. The single failure was ordinary topology seed 1 returning `NO_VALID_TOPOLOGY`.
  - Scanword verification had not completed when last inspected.
- Root cause of the seed-1 failure: the right-edge guard also rejected the required top-right anchor at (0,7), although the independent rule only forbids actionable right-column clues below row 0.
- PR #197 head `d6b11a2a329314674e2dec4c2bb57f4ef98b4d53` exempts row 0 in both the topology guard and the seeded regression. Its CI was queued at the last observation; no result is claimed.
- The special modulo-three compatibility repair remains in the PR #197 base.
- Acceptance remains blocked until PR #197 engine tests and scanword verification pass, then independent 20-board acceptance reaches 20/20.


## Recovery update — incremental center repair candidate
- Restored PR #197 head: `fcc6b66b5ba58f1fb2a46cced917c242d7ad0536`; new isolated branch: `generator/p0-center-repair-incremental-20261218`.
- Latest PR #197 CI evidence: engine tests 85/87, with failures in topology diversity (7 unique vs 12 required) and the legacy low-short special scaffold (rejected as NO_VALID_TOPOLOGY). Scanword verification failed at the 128-seed topology diversity gate (7 unique vs 12); the 20-board acceptance gate did not run.
- Root cause in center mutation: the mutation loop required every intermediate candidate to already have five center clues, so a four-center scaffold could never advance to five. Candidate patch adds a bounded, seeded center-repair phase that adds center question cells one at a time and requires a fully validated five-center topology before general mutations.
- The low-short special fixture has right-edge question cells that can start DOWN answers, which the independent validator explicitly forbids below row 0. The fixture test now asserts rejection rather than preserving an incompatible scaffold. The special planner already skips an invalid low-short candidate and can use conventional special plans.
- Files changed in candidate: `scanword-engine/src/topology-builder.js`, `scanword-engine/tests/topology-diversity.test.js`.
- No local execution is available here; CI is the execution authority. No pass result is claimed.
- Next: trigger CI on this branch, inspect unit and 128-seed topology verification; if diversity remains below 12, add or revise validated scaffold masks without relaxing the independent right-edge rule. Then pursue duplicate outgoing clue ownership and 20/20 independent acceptance.


## Topology diversity refinement — pending CI
- The first PR #199 CI run after incremental center repair removed the low-short test failure: engine suite now has only one failing test, the seeded diversity gate (7 distinct topologies vs 12). Scanword verification likewise reaches the 128-seed gate and reports 7 distinct topologies; it still does not reach 20-board acceptance.
- Source inspection found that scaffold variants 10–16 each placed right-edge question cells at rows 6, 7 and 11. The row-7 to row-11 gap created an actionable DOWN slot from the right edge, so the independent right-edge guard rejected all seven variants.
- Follow-up commit `73db7b127882397c0a4ab6ccf012dd35eb2ceff5` changes row 9 of each of those seven masks to `#......#`. This yields right-edge question markers at rows 6, 7, 9 and 11; successive gaps are 0, 1, and 1 letter cells, so no right-edge DOWN answer can start. The new row-9 question is also the terminal of a six-letter horizontal slot from the left border. This is designed to preserve the sparse four-marker right-edge contract without weakening the independent validator.
- This is a geometry-derived hypothesis pending CI; do not claim the seven masks pass until unit and seeded topology workflows confirm them.
- Next: inspect the CI triggered by commit `73db7b127882397c0a4ab6ccf012dd35eb2ceff5`; if the diversity threshold passes, proceed to the independent 20-board gate. If not, inspect exact rejected scaffold diagnostics and revise masks rather than lowering the threshold.


## Recovery checkpoint — PR #200 autonomous restore (2026-12-18)
- Project identity: QQCross / Generator Core; repository `mexicanohair2/QQcross`; no project switch.
- Main remains `5fd79120f19a57fbe9bcf28e2e740b8f3365c570`.
- Active branch: `generator/p0-unique-clue-ownership-20261218`.
- Draft PR #200: https://github.com/mexicanohair2/QQcross/pull/200
- Initial PR #200 head `b08151211251a635373020b225205f6d751e7d41` CI evidence:
  - scanword engine unit: 105/106 PASS; topology diversity failed at 7 distinct masks vs 12 required.
  - scanword verification: FAIL; `diagnose-special-candidates.cjs` could not produce any 11-letter board accepted by production validation.
  - independent validator unit tests: 19/19 PASS; its generated 20-board smoke job was cancelled before a report was written.
  - desktop/mobile Playwright: both FAIL; mobile log shows 50 passed / 17 failed, including multiple scanword and unrelated cloud-companion tests.
  - repository validation, party tests and dictionary build: PASS.
- Log-level root cause: current special-plan topology has an ordinary horizontal slot from top clue (0,1) to the next top-row clue, while the special 11-letter answer also starts at (0,1). The planner's slot-domain pass filters to RIGHT/DOWN, but the topology preflight ownership matcher previously considered LEFT/UP options; this can falsely assign the horizontal slot to its right endpoint even though LEFT is forbidden in production. CSP correctly enforces one outgoing answer and rejects the conflict.
- Follow-up correction committed:
  - `scanword-engine/src/topology-builder.js`: ownership feasibility now considers only RIGHT/DOWN options.
  - `scanword-engine/tests/topology-diversity.test.js`: generated topology test independently checks a one-to-one assignment of all slots to distinct legal clue owners.
  - Current branch head: `089be9e34441c4baa3ebc23e711b66d507120ca6`.
  - Fresh PR checks were queued at restore; results not yet available.
- Important contract conflict requiring owner-level resolution: the active passport requires top-row question cells (at least three anchors in the current production test), a single outgoing answer per clue, RIGHT/DOWN only, and an optional 11-letter DOWN answer from (0,1). If another top-row question exists to the right of (0,1), the intervening horizontal slot is forced RIGHT from (0,1); the special DOWN answer already consumes that clue's one outgoing answer. No LEFT fallback is legal. Therefore the special 11-letter board cannot satisfy all four constraints simultaneously under the current top-row anchor geometry. Do not weaken the one-outgoing rule, add LEFT, change the special start/direction/frequency, or silently remove top anchors. Preserve the blocker pending an explicit owner decision on which geometry invariant is intended to yield.
- No merge, production deployment, Pages, Supabase, dictionary, UI or secrets changed.

## Next actions
1. Inspect CI for head `089be9e34441c4baa3ebc23e711b66d507120ca6`.
2. If ordinary topology diversity still fails, inspect scaffold selection and mutation acceptance per seed; do not lower the 12/64 or 12/128 threshold.
3. Keep the special 11-letter contract blocked pending owner decision on the proven geometric conflict.
4. Once a feasible contract is confirmed, run 20-board dual validation, then 100 boards, 400+ successful special-frequency sampling, and 10,000 seeded stress attempts.


## Verification update — legal-direction ownership preflight (2026-12-18)
- Current tested head: `1a93dbb735c3b13f8280a68df43496839c831ce4`.
- `hasUniqueClueOwnership` now considers only RIGHT/DOWN options; topology tests independently verify one-to-one assignment using legal directions.
- A runtime null-plan defect was also fixed: when no special plan exists, generation now returns `NO_VALID_SPECIAL_ELEVEN_PLAN` with diagnostics instead of throwing on `.find()`.
- CI for head `1a93dbb735c3b13f8280a68df43496839c831ce4`:
  - repository validation: PASS.
  - party-game tests: PASS.
  - Team Word / QQ Draw unit tests: PASS.
  - independent validator's own tests: 19/19 PASS.
  - independent generated-board gate: FAIL; 0/20 accepted. Ordinary seeds fail with `NO_VALID_TOPOLOGY` (16 topology attempts exhausted); scheduled special seeds fail with `NO_VALID_SPECIAL_ELEVEN_PLAN`.
  - scanword engine unit tests: 103/107 PASS; four topology-generation tests fail because no existing scaffold passes legal unique clue ownership.
  - scanword verification: FAIL before board batch acceptance because no feasible production topology / special plan is available.
  - dictionary build was still in progress at last observation; no result claimed.
- This is not a regression to hide: the previous preflight accepted invalid ownership by assigning some slots to LEFT/UP clue endpoints that production CSP forbids. Filtering those directions exposes that the current scaffold set is not feasible under the one-outgoing-answer contract.
- No thresholds were reduced and no direction/ownership invariant was weakened.
- Latest branch commits:
  - legal-direction preflight + topology ownership test: `089be9e34441c4baa3ebc23e711b66d507120ca6`
  - explicit no-special-plan failure + regression test: `8a46eefcab5c0f32a272cb2eb284adc527039e13`
  - diagnostics initialization correction: `1a93dbb735c3b13f8280a68df43496839c831ce4`
- Current branch head at checkpoint write: `1a93dbb735c3b13f8280a68df43496839c831ce4`.
- Draft PR #200 remains open and unmerged. Main remains unchanged.

## Next action / blocker
- Do not continue scaffold mutations blindly. The current contract contains a geometric contradiction around the optional special answer; the formal proof is appended to `docs/QQCROSS_TOPOLOGY_FEASIBILITY_BLOCKER.md`.
- Await an owner decision on the conflicting top-row / left-border / special-frequency rules. After the contract is resolved, redesign feasible topology masks and resume 20/20 independent acceptance.

## Verification update — strict legal ownership and geometry blocker (2026-12-18)
- Current inspected PR #200 head: `989b2b435a1ecc3fa8cf7bc848fa7d2d712b0e2a`.
- Main remains `5fd79120f19a57fbe9bcf28e2e740b8f3365c570`; PR #200 remains Draft/open/unmerged.
- The topology ownership preflight now matches production directions RIGHT/DOWN only. This correctly rejects the previous false-positive masks that relied on LEFT/UP.
- The special-plan pool now handles null safely and returns `NO_VALID_SPECIAL_ELEVEN_PLAN` rather than throwing or silently falling back to an ordinary board.
- CI for this head:
  - Repository validation: PASS.
  - Party-game tests: PASS.
  - Independent validator unit tests: 19/19 PASS.
  - Scanword engine unit tests: 103/107 PASS; four topology-generation tests fail because current scaffolds do not admit a distinct RIGHT/DOWN-only clue owner for every slot.
  - Independent 20-board gate: 0/20 accepted; 20/20 failed. Fifteen ordinary requests ended with `NO_VALID_SCANWORD` after 16 `NO_VALID_TOPOLOGY` attempts; five scheduled special requests ended with `NO_VALID_SPECIAL_ELEVEN_PLAN`.
  - Scanword verification: FAIL before topology sampling / 20-board acceptance could proceed.
  - Playwright: in progress at the time of this checkpoint update; no result claimed.
- The formal geometry analysis is recorded in `docs/QQCROSS_TOPOLOGY_FEASIBILITY_BLOCKER.md`. It proves that interpreting “all top-row cells except (0,0) are question cells” literally forces the (0,1) DOWN answer to occupy all eleven cells below it on every board, conflicting with the optional ~25% mechanic.
- The active mainline master prompt instead describes top-row anchors selected according to a feasible topology. The current special scaffold still conflicts when a second non-adjacent top anchor creates a RIGHT slot from (0,1), because the same clue cell is also reserved for the special DOWN answer.
- No acceptance threshold was reduced. No UP/LEFT direction or second outgoing answer was enabled. No merge, production deployment, Pages, Supabase, dictionary, UI or secret changes were made.

## Owner decision required before the next topology implementation
Confirm whether the top-row rule means:
- **Dynamic anchors:** selected question cells in the top row according to a feasible topology (the current mainline master-prompt interpretation), or
- **Full question row:** all seven cells (0,1)..(0,7) must be question cells.

This decision is required because the full-question-row interpretation makes the special 11-letter DOWN answer mandatory on every board, not approximately 25%. Do not silently change either requirement.

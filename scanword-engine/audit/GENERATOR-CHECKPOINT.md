# Generator Core + Independent QA checkpoint

Timestamp: 2026-12-17T21:35:00+03:00
Area: Generator Core / Generator QA
Status: blocked on requirements and dictionary; independent QA maintenance in progress.

## Repository state
- Repository: mexicanohair2/QQCross
- Default branch: main
- Main base SHA observed on PR #177: 5fd79120f19a57fbe9bcf28e2e740b8f3365c570
- Generator PR: #177, branch generator/g1-v23-ci-final-20261216
- Generator head: 60490a7d158f1467606baa7629e1c9a415a76336
- Independent QA PR: #178, branch qa/independent-validator-v23-20261217
- QA code head tested in CI: a271735f971267978d6a9bf65c131915c1fe4bdb
- Checkpoint commit after the QA code: e6b927ddd6c7d6b45d277540e267711108f8de95
- QA PR base points to the generator branch, but the branches diverge: QA is 20 commits ahead and 28 commits behind the current generator head. Do not merge until reconciled.

## Completed in this stage
- Re-read live GitHub repository metadata, open PRs, open issues, branch list, package scripts, relevant PR metadata, patches and workflow runs.
- Confirmed PR #177 has a top-right structural 11-letter DOWN path at (0,7) in addition to the v2.3 mandatory paths at (0,1) and (0,2). Requirements owner decision is still required; no invariant was weakened.
- Confirmed mandatory-border dictionary preflight reports NO_COMPATIBLE_BORDER_DICTIONARY for current production dictionary/topology set.
- Confirmed PR #178 independent validator is dependency-free and its earlier workflow run 50096085726 passed on the earlier QA head.
- Updated independent validator central clue threshold from 6 to 5, matching open P0 issue #141.
- Added a regression test that verifies exactly five central clue cells do not produce INSUFFICIENT_CENTER_QUESTIONS.
- Files changed:
  - scanword-engine/audit/independent-validator.mjs
  - scanword-engine/audit/independent-validator.test.mjs

## Test evidence
- Earlier QA head fdf860bbff88e2dba2bed12259c1b09587e25333: workflow 50096085726 passed all workflow steps (independent-validator tests, smoke syntax check, no-production-import check).
- QA code head a271735f971267978d6a9bf65c131915c1fe4bdb: workflow 50128291196 passed; 18/18 independent-validator tests passed, including the five-center regression; smoke syntax and no-production-import checks passed.
- Checkpoint-only commit e6b927ddd6c7d6b45d277540e267711108f8de95 was created after the test run; a new push-triggered workflow is expected for the checkpoint commit.
- Generator head 60490a7d158f1467606baa7629e1c9a415a76336:
  - unit workflow 50096553628 failed;
  - scanword verification workflow 50096553634 failed at compatible 11-letter answer search; topology sampling, 20-board and 100-board gates were skipped;
  - Playwright workflow 50096553465 failed on desktop and mobile; browser logs include missing .game-screen and .scanword-board selectors;
  - Validate QQcross and integrated party tests passed.
- No 20/20, 50/50, 100/100, 10,000-seed or browser acceptance is claimed for current generator head.
- Container clone attempt was blocked by unavailable DNS/network; no local Node test run was possible.

## Blockers
1. Requirements conflict: ETALON v2.3 calls for mandatory 11-letter DOWN answers at (0,1) and (0,2), while later unified requirement allows at most one special 11-letter answer from (0,1). The full top row plus clue-free right edge structurally creates another 11-letter DOWN path at (0,7). Owner decision required.
2. Current dictionary/topology pair feasibility is zero; Dictionary Engineering must provide approved, verified material. Do not add filler or unverified entries.
3. PR #178 must be reconciled with current PR #177 branch (28 commits behind); do not change another worker's branch without coordination.
4. Generator PR #177 unit, verification and browser CI remain failing.

## Safety
- No main, Pages, production Supabase, production data, or deployment changes.
- No merge performed.
- No CI assertions weakened.

## Next action
1. Obtain owner decision on the 11-letter/top-right geometry conflict.
2. Coordinate QA branch reconciliation with the generator branch owner.
3. Run the new independent-validator suite on the reconciled QA head and confirm the five-center regression test passes.
4. Continue P0 duplicate-clue ownership and central-minimum checks without changing the validator to accept invalid geometry.
5. Once dictionary feasibility and topology are approved, rerun unit, topology, independent QA, 20-board, 50/100-board, seeded stress and browser gates.


## Fresh restore update — 2026-12-17 (after checkpoint commit 22a95e43)
- Rechecked repository default branch (main), open PRs, open issues, branch names, PR #177/#178/#179 metadata, PR #179 patch/comments, and current-head workflow runs.
- PR #179 is the active narrow P0 repair candidate:
  - branch: fix/generator-single-outgoing-clue-20261217
  - HEAD: d731f98c3f139be0424ddfab41ae40bf92dde96a
  - base: main at 5fd79120f19a57fbe9bcf28e2e740b8f3365c570
  - Draft, not merged.
  - Changes: CSP reserves a clue cell after its first outgoing direction; generator sets requireEveryClueStarts=true; production validator rejects cross-axis duplicate starts and question cells without outgoing answers; regression tests added.
- PR #179 CI evidence on that head:
  - Scanword engine unit tests: PASS (workflow 50060433322).
  - Validate QQcross: PASS (50060433395).
  - Integrated party game tests: PASS (50060433298).
  - Scanword verification: FAIL at compatible 11-letter answer/CSP generation before topology audit and 20-board gate (50060433394). Diagnostics include NO_VALID_SCANWORD, NO_CSP_SOLUTION, BACKTRACK_EXHAUSTED, EMPTY_CANDIDATE_DOMAIN and CLUE_WITHOUT_OUTGOING_SLOT.
  - Desktop and mobile Playwright: FAIL (50060433510); 16 failures in each browser project, many blocked on missing .game-screen/.scanword-board. This is not accepted as a generator-only defect; classify with UI/integration owner.
  - No 20/100 independent-board acceptance and no 10,000 seeded stress acceptance on this head.
- PR #177 remains Draft, generator/g1-v23-ci-final-20261216 at 60490a7d158f1467606baa7629e1c9a415a76336; its documented v2.3 top-right third 11-letter structural path conflicts with the two-special-answer requirement and remains blocked.
- PR #178 remains Draft; latest head 22a95e43f311a6c54879f5e6705b0b0ad4b3423e, base generator/g1-v23-ci-final-20261216. The validator code head a271735f... passed workflow 50128291196: 18/18 tests, smoke syntax and no-production-import checks. The later commit only updated this checkpoint. The PR branch remains divergent from current generator branch; no merge or rebase performed.
- Independent validator currently enforces the five-central-clue minimum and checks one outgoing answer per clue, including cross-direction duplicates. Its fixtures also explicitly encode the structural right-edge 11-letter slot; this is a topology-profile decision that must be reconciled with the owner-approved specification before acceptance. No attempt was made to resolve that conflict.
- No production/main/Pages/Supabase changes, merges, deployments, paid resources, or secret changes.

## Next actionable sequence
1. Keep PR #179 Draft; use its passing unit tests as targeted evidence only, not as full generator acceptance.
2. Coordinate with generator/topology owner on redesign for single outgoing ownership and zero orphan clue cells; do not make further blind retries.
3. Obtain owner decision on 11-letter count and top-right/right-edge contract; then align topology builder, production validator, independent validator, and fixtures to the same explicitly versioned profile.
4. Ask Dictionary Engineering for verified 11-letter candidates and complete crossing feasibility only after the topology profile is approved.
5. Re-run engine unit tests, scanword verification, topology preflight, independent 20-board gate, 100-board batch, seeded stress, and browser regression in that order.


## Live restore / QA verification — 2026-12-17 (run 50128831561)
- Rechecked repository metadata, open PRs/issues, PR #177/#178/#179 heads, current PR workflow runs, PR #178 review timeline, and branch comparison.
- Repository default branch remains `main`; no production branch or deployment was changed.
- PR #177 remains Draft, based on main SHA `5fd79120f19a57fbe9bcf28e2e740b8f3365c570`, head `60490a7d158f1467606baa7629e1c9a415a76336`.
  - Current-head workflows: engine unit tests FAIL (`50096553628`); scanword verification FAIL (`50096553634`); Playwright FAIL (`50096553465`); repository validation and integrated party tests PASS (`50096553738`, `50096553466`).
  - Verification does not reach topology sampling or the 20/100 board gates. No batch or seeded-stress acceptance is claimed.
- PR #178 remains Draft, head `6adee46af49e19f045c6546bd43ff5f99f41c733`, based on generator branch at `fe0073d280b0d2dd66c10260289607d094c378b8`.
  - Latest workflow `50128831561` completed SUCCESS. It checked smoke-script syntax, ran the independent validator suite (18/18 PASS), and verified no production imports.
  - The workflow's merge checkout was `05c6ae384b92ed20065f443d3c3c14f84bbccc91`, merging QA head `6adee46...` into generator head `60490a7...`. This is a QA fixture/static gate only; it does not prove generated-board validity.
  - Branch comparison: generator has 28 commits not in QA; QA has 23 commits not in generator. The branches are diverged. Do not rebase or merge without coordinating with the Generator Core owner.
- PR #178 independent fixtures currently require the structural 11-letter DOWN path at top-right clue (0,7), distinct from the thematic special answer. The Generator Core branch's topology test still asserts exactly two 11-letter structural slots and rejects a third. This is a confirmed cross-branch contract conflict; neither side was weakened.
- PR #179 remains Draft, head `d731f98c3f139be0424ddfab41ae40bf92dde96a`. Its unit, repository validation and integrated party tests pass; scanword verification and desktop/mobile Playwright fail. It is not a full acceptance candidate.
- Issue #141 remains open P0: one outgoing answer per clue and at least five central question cells. QA validator has explicit cross-direction duplicate ownership rejection and the five-center regression test.
- The latest PR #178 workflow validates the five-center test: PASS. It also confirms the independent validator remains dependency-free.
- No changes were made to generator code, dictionary, production/main, Pages, Supabase, secrets, or deployments in this restore stage. No PR was merged.
- Next action: keep PR #178 as the strict QA reference; coordinate the topology contract conflict with G1 before branch synchronization. After an approved topology profile and dictionary feasibility are available, run production generation and independent 20-board validation, then 100-board and seeded stress gates.

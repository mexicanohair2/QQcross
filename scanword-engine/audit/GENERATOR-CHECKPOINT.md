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

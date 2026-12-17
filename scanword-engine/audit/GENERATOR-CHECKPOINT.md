# Generator Core + Independent QA checkpoint

Timestamp: 2026-12-17T22:56:00+03:00
Area: Generator Core / Independent QA
Status: needs_review — independent static contract suite created; final hardening CI pending; generator P0 remains blocked.

## Source of truth
- Repository: mexicanohair2/QQcross
- Default branch: main
- Main base SHA: 5fd79120f19a57fbe9bcf28e2e740b8f3365c570
- Active master prompt: docs/QQCROSS_SCANWORD_ENGINE_MASTER_PROMPT.md
- Active special-answer profile: optional single 11-letter DOWN answer from (0,1), approximately 25% of successful boards; dynamic feasible top-row anchors. Historical ETALON v2.3 two-mandatory-answer profile is not the current mainline contract.

## Generator P0
- Issue #141 remains open.
- PR #179 remains Draft, head 69ef3ebfd0a5a6ac585f9f4d46b18d2cd67a8c3d.
- PR #179 unit tests, repository validation and integrated party tests pass; scanword verification and desktop/mobile Playwright fail. The CSP ownership rule must not be weakened.
- Root issue remains topology: current masks expose duplicate outgoing slots; strict ownership then makes some topologies unsatisfiable. Five-central-clue minimum also needs to be enforced during topology construction.
- PR #133 reports a previous independent run of 0/20 accepted boards, with duplicate clue starts on 20/20 and fewer than five center clues on 10/20.

## Independent QA work completed in this checkpoint
- Created separate branch qa/independent-mainline-contract-20261217 from main SHA 5fd79120f19a57fbe9bcf28e2e740b8f3365c570.
- Created Draft PR #188: https://github.com/mexicanohair2/QQcross/pull/188
- Files:
  - scanword-engine/audit/independent-validator.mjs
  - scanword-engine/tests/independent-validator.test.js
  - .github/workflows/scanword-independent-qa-mainline.yml
- Validator is dependency-free and copied from the earlier mainline audit implementation, not imported from production code.
- Enforces 8×12 geometry, RIGHT/DOWN, clue ownership, dynamic top anchors, minimum five center clues (rows 3–8, cols 3–5), optional single special 11-letter boundary answer, dictionary agreement, complete cell ownership and reconstructed geometric slots.
- Right-edge hardening: below row 0, a rightmost-column question cell is allowed only as a registered terminal endpoint with zero outgoing answers. A terminal cell that also starts an answer is rejected.
- No production generator, dictionary, UI, main, Pages, Supabase, schema, secrets or deployments changed.

## Test evidence
- Initial PR #188 CI run 50144344705 on code before the final terminal-only hardening: PASS.
  - Node syntax check: PASS.
  - Independent validator tests: 18/18 PASS.
  - No-production-import check: PASS.
- After that passing run, the validator was hardened to reject a registered right-edge terminal that also starts an answer, and a dedicated regression test was added.
- Latest branch head before this checkpoint: 12b1ae62eea9d52612b4fef2c4d93d5d258d70f3.
- CI for that latest hardening commit was not yet visible at checkpoint time. Do not claim the new test passed until a fresh workflow run confirms it.
- No independent production 20-board acceptance is claimed. The 20-board gate remains intentionally out of this static-only workflow while generator P0 is unresolved.

## Orchestrator coordination (outside this area)
- PR #185 task-queue contract: current PR CI reports queue contract, unit, repository validation, party tests and scanword verification passing; browser tests failing. The workflow run's scanword 20/100 production-validator results do not certify independent clue ownership.
- PR #187 GitHub Actions worker adapter: CI fails 2/33 tests. Test inputs use protected ref "main" in cases intended to exercise input-size and HTTP-error handling, so ref validation blocks those assertions before the tested branch. Dispatch token remains unconfigured; no always-on scheduler is operational.
- No changes were made to orchestrator PRs or infrastructure.

## Next actions
1. Fetch CI for latest PR #188 head and fix any failures without relaxing assertions.
2. Keep PR #188 Draft until its strict independent suite is green.
3. Coordinate with Generator Core owner on a topology redesign that yields one outgoing answer per clue and at least five central question cells.
4. Once generator repair is ready, run independent 20-board gate, then 100-board and seeded stress checks.
5. Keep PR #178 and #133 isolated as earlier QA profiles until they are explicitly reconciled; do not merge stale right-edge/two-special fixtures.


## Verification update — PR #188 final hardening CI
- Latest PR head before this checkpoint: `08f241955ee61afed1f021062e9a12d5926af095`.
- Independent workflow run `50144589724`: SUCCESS.
  - Validator syntax: PASS.
  - Independent validator tests: **19/19 PASS**, including the new regression that a registered right-edge terminal cannot also start an answer.
  - No-production-import check: PASS.
- Same PR head general CI at observation:
  - Scanword engine unit tests: PASS (`50144589802`).
  - Repository validation: PASS (`50144589990`).
  - Integrated party tests: PASS (`50144589737`).
  - Scanword verification: queued (`50144589626`); not yet claimed.
  - Desktop/mobile Playwright: in progress (`50144589806`); not yet claimed.
- PR #188 is mergeable according to GitHub metadata but remains Draft. Static QA is green; generated-board acceptance remains unproven.


## Latest test-only refinement — verified
- Refined the existing right-edge regression in `scanword-engine/tests/independent-validator.test.js`: a registered right-edge terminal with no outgoing answer is permitted, but the same cell is rejected if reused as an answer start.
- Test refinement commit: `86e66acc17cb810b59bc4a4b129e1d8571489d36`.
- Latest checkpoint head: `34beebc2692d4e4399950cb4f157631352bf1d0c`.
- Independent workflow run `50144997382`: SUCCESS on the latest branch content.
  - Validator syntax: PASS.
  - Independent validator tests: **19/19 PASS**.
  - No-production-import check: PASS.
- The general scanword verification and desktop/mobile browser workflows on the previous PR head were cancelled before their 100-board/browser phases completed. They provide no additional acceptance evidence.
- Next action: await Generator Core's topology/CSP repair before running independent 20-board production acceptance.


## Expanded terminal ownership QA — verified
- Added a general invariant: a registered terminal question cell anywhere on the board cannot simultaneously start another answer.
- Added regression coverage for an interior terminal/clue collision.
- Latest code commit: `bda68b08b539d73783bc96d89f06f917aeda8279`.
- Independent workflow run `50145182151`: SUCCESS.
  - Syntax check: PASS.
  - Independent validator tests: **20/20 PASS**.
  - No-production-import check: PASS.
- This remains static validator verification, not a 20-board generated-output acceptance run.


## Independent production-output gate — executed
- Added `scripts/verify-scanword-smoke.cjs` to run 20 seeded production generations through both the production validator and the independent serialized-board validator.
- The report records production acceptance, independent acceptance, joint acceptance and independent error-code counts separately.
- Updated `.github/workflows/scanword-independent-qa-mainline.yml` to run this gate and upload `artifacts/scanword-20-report.json`.
- The strict gate was executed and failed as expected while Issue #141 remains unresolved; it was not weakened.
- Code commit: `e7fbee11fd86ae0aa487b844cc29e1393e88be0b`; workflow commit: `4789e5d163c57cdd334279a52d0622e6208d9498`.
- Authoritative corrected result: workflow `50146044343`, 20/20 production accepted, 0/20 independently accepted, 0/20 jointly accepted. See the corrected result section below.


## Fresh 20-board production audit — confirmed P0 failure
- Workflow run `50145631669` on current-mainline base + this QA branch executed 20 seeded production generations and saved artifact `independent-scanword-20-board-report` (artifact ID `17158654166`).
- The generation/production validator accepted **20/20** boards.
- The independent validator accepted **0/20** boards. Joint acceptance: **0/20**.
- All 20 generated boards were distinct; all five scheduled special answers were requested and generated (5/5).
- Median generation time: 297 ms; p95: 381 ms.
- Independent error counts across the batch:
  - `MULTIPLE_WORDS_FROM_CLUE_CELL`: 20 occurrences (present on all 20 boards).
  - `INSUFFICIENT_CENTER_QUESTIONS`: 10 occurrences (10/20 boards).
  - `RIGHT_COLUMN_ACTIONABLE_CLUE_FORBIDDEN`: 10 occurrences (10/20 boards).
  - `QUESTION_CELL_MUST_HAVE_ONE_ANSWER`: 20 occurrences.
  - `TERMINAL_CELL_ALSO_ACTIONABLE`: 126 cell-level occurrences.
- The audit step failed by design at the 20/20 joint-acceptance assertion; the artifact upload step succeeded. The failure is retained, not suppressed.
- This independently reproduces Issue #141 against the current mainline base. Production validation alone remains insufficient to certify clue ownership and topology.
- Artifact link: `https://github.com/mexicanohair2/QQcross/actions/runs/50145631669`.
- Next action: Generator Core must correct topology/CSP/assembler ownership and center-five enforcement; then rerun the same seeded independent gate.


## Validator semantics correction — terminal endpoints
- Review of the first 20-board report showed that the added generic `TERMINAL_CELL_ALSO_ACTIONABLE` rule was too strict: an actionable clue may also be the endpoint of a crossing answer, provided it still owns exactly one outgoing answer. The current mainline contract forbids multiple outgoing answers, not a cell from being both an incoming endpoint and an outgoing clue.
- Removed that generic rule and its regression test. The right-edge-specific rule remains: below row 0, right-column question cells must be registered terminal-only endpoints with zero outgoing answers.
- This corrects the false-positive count of 126 terminal/actionable collisions in workflow `50145631669`; do not treat that count as a real generator defect.
- Updated validator commit: `9418e009ebe2da40c346f7a803666277393faa8d`.
- Updated test commit: `57723f48d693aab52abd869ae07e5ad9dd3f48e1`.
- Fresh static and 20-board CI rerun is pending. Previous 20-board findings still confirm duplicate starts on 20/20, center minimum failures on 10/20, and right-edge actionable cells on 10/20; these must be reconfirmed after rerun.


## Corrected independent 20-board rerun — authoritative result
- Workflow run `50146044343` supersedes the first report `50145631669`; it ran after removing the overstrict generic terminal rule.
- Production validator: **20/20 accepted**.
- Independent validator: **0/20 accepted**.
- Joint acceptance: **0/20**.
- All 20 boards distinct; special 11-letter requested/generated **5/5**.
- Median generation: **301 ms**; p95: **425 ms**.
- Corrected independent error counts:
  - `MULTIPLE_WORDS_FROM_CLUE_CELL`: 20 (one or more duplicate clue starts on every board).
  - `QUESTION_CELL_MUST_HAVE_ONE_ANSWER`: 20.
  - `INSUFFICIENT_CENTER_QUESTIONS`: 10 (10/20 boards).
  - `RIGHT_COLUMN_ACTIONABLE_CLUE_FORBIDDEN`: 10 (10/20 boards).
- The corrected report contains no generic terminal/actionable collision finding. The earlier 126 count is superseded and must not be reported as a defect.
- The independent gate failed at the strict 20/20 assertion; artifact upload succeeded (artifact ID `17157564549`).
- Root P0 remains confirmed: duplicate outgoing starts on every board, center-five failure on half, and right-edge actionable cells on half.


## Latest corrected CI counts
- Workflow `50146044343` also ran the updated static validator suite: **19/19 PASS** (one overstrict regression test was removed with the generic rule).
- Syntax check and no-production-import check: PASS.
- Generated-output gate: FAIL as expected, with corrected 0/20 independent acceptance described above.


## Corrected report coordinate breakdown
- Duplicate clue starts occur at `(0,4)` on 15/20 boards and `(0,1)` on 5/20 boards.
- All five `(0,1)` duplicate-start cases coincide with the five scheduled special 11-letter boards. The special DOWN answer and another outgoing answer are both assigned to the same clue cell.
- The 10 right-edge actionable cells are exactly `(4,7)` and `(8,7)` on each of the five special boards; both have a registered terminal marker but also start an outgoing answer, which is forbidden by the right-edge contract.
- The 10 center failures each have exactly four central question cells (minimum is five).


## Candidate branch QA — PR #179
- Created isolated QA branch `qa/independent-pr179-20261217` from PR #179 head `69ef3ebfd0a5a6ac585f9f4d46b18d2cd67a8c3d`.
- Opened Draft child PR #189 targeting only PR #179's branch (not main): https://github.com/mexicanohair2/QQcross/pull/189
- It copies the corrected independent validator, 19-test suite and strict 20-seed production audit harness; no PR #179 files were edited.
- Candidate audit workflow run `50146721313` is running; final result pending.
- Static review of PR #179 candidate:
  - `scanword-engine/src/generator.js:509` still passes `requireEveryClueStarts: false`, disabling CSP's all-clue completeness guard.
  - `scanword-engine/src/topology-builder.js:119` still enforces only three central question cells, not the five required by Issue #141.
  - Existing PR #179 scanword verification run `50136710395` fails before topology/20-board gates on the special 11-letter slot `special-eleven:0,1>bottom-boundary`, with `EMPTY_CANDIDATE_DOMAIN`, `NO_CSP_SOLUTION` and `BACKTRACK_EXHAUSTED`.
- These findings were handed off in PR #179 conversation comment `7819110161`.


## Autonomous infrastructure inventory refresh
- GitHub integration is connected and used for repository/CI operations. Supabase, Cloudflare, TinyFish, Replit, Railway, Vercel, Firecrawl, Exa, Context7, Figma, Canva, Notion, Dropbox, Box, PostHog, Lovable and Automations tools are also available; none were needed for this generator QA task.
- PR #185 task-queue contract head `3aaac33bc4a32afaf1f7ed87c202238257b2c01e`: queue/schema/unit/repository validation/party tests/scanword verification PASS; Playwright browser tests FAIL. It remains Draft and does not by itself provide persistent scheduling or workers.
- PR #187 GitHub Actions worker adapter head `c8b677487b3c1146f58db498e5a0ae91ebf2961a`: 32/33 adapter contract tests PASS; one test `returns HTTP status without exposing the token` fails because the thrown error exposes no `status` value (expected 403, received undefined). Adapter remains unprovisioned because `GITHUB_ACTIONS_DISPATCH_TOKEN` is not configured.
- ChatGPT/Claude API workers are unavailable in this environment; ordinary chats are not callable worker adapters.
- No always-on scheduler, persistent worker loop or level-3 autonomous operation is verified. Current work is session-driven plus GitHub Actions CI only.

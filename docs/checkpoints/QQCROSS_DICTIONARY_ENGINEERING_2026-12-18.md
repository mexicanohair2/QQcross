# QQCross Dictionary Engineering — Checkpoint

- Date: 2026-12-18
- Scope: Dictionary Engineering only
- Repository: `mexicanohair2/QQcross`
- Default branch: `main`
- Current main HEAD: `5fd79120f19a57fbe9bcf28e2e740b8f3365c570`
- Main commit date: 2026-12-13T21:57:32Z
- Production dictionary: `data/scanword-dictionary.json`
- Production changes in this session: none
- Checkpoint branch: `dictionary/openrussian-current-db-link-20261217`
- This checkpoint is branch-scoped and is not on main.

## Project passport

- PROJECT_NAME: QQCross — Dictionary Engineering
- PROJECT_OWNER: dictionary data, Russian lexicon, clues/definitions, normalization, provenance, licensing, editorial QA and certification.
- Out of scope: generator algorithms/CSP/topology/placement/scoring and product UI.
- Stack observed in repository: JSON, JSON Schema, Python, Node.js, GitHub Actions.
- Production safety: no main writes, no dictionary edits, no deployment, no production migration.

## Current PR state (checked 2026-12-18)

All six PRs remain open and Draft; none is merged.

| Work item | PR | Base -> head | Head SHA | Current CI observation |
|---|---:|---|---|---|
| DIC-001 Dictionary v2 infrastructure | #171 | main -> dictionary-v2-infrastructure | `c18fe8880f2ab974f0ef160472ec5c8653cdb7f6` | 5 workflows passed; Playwright failed |
| DIC-002 Traceable evidence gate | #174 | #171 branch -> nexus/dic-001-evidence-gate | `4b430b79f83fec17b401895cf82278620b10bead` | Dictionary v2 QA passed (run 50060934993) |
| DIC-003 Integer-only answer length | #183 | #174 branch -> qa/dictionary-v2-integer-length-guard-20261217 | `dec596aa5f25019d671d1e077e8708d0c74d7bff` | Dictionary v2 QA passed (run 50106808791) |
| DIC-004 OpenRussian locator | #184 | #171 branch -> dictionary/openrussian-current-db-link-20261217 | `17746185206e5c77b0f733b0ef76c0e462a4908b` before this checkpoint commit | No workflow run returned; source/docs-only changes |
| Curated batch 003 | #166 | main -> nexus/dictionary-curated-batch-003 | `e6e2767c2defc02e5f45458edc296d3b4424f47a` | 4 workflows passed; Playwright failed |
| Production baseline audit | #155 | main -> dictionary-audit-2026-12-13 | `2656837b2525a0932ceff8c346c715a590c6bf13` | 4 workflows passed; Playwright failed |

### Branch divergence

Previously checked GitHub Compare results:
- #171: 51 ahead / 2 behind main.
- #174: 26 ahead / 0 behind its #171 parent.
- #183: 2 ahead / 0 behind its #174 parent.
- #184: live compare at the start of checkpoint reconciliation: 7 ahead / 0 behind its #171 parent (`dictionary-v2-infrastructure`).
- #166: 82 ahead / 2 behind main.
- #155: 23 ahead / 2 behind main.

The checkpoint commit adds one documentation-only commit to PR #184. Do not compare the #184 branch directly to main to infer its PR base divergence: its actual PR base is `dictionary-v2-infrastructure`. Do not merge or rebase stacked PRs without first reconciling their dependency graph and reviewing conflicts.

## Latest CI evidence

- #171 head `c18fe8880f2ab974f0ef160472ec5c8653cdb7f6`: Scanword verification PASS; integrated party tests PASS; repository validation PASS; Dictionary v2 QA PASS (run 49671311995); engine unit tests PASS; Playwright browser tests FAIL (run 49671311927).
- #174 head `4b430b79f83fec17b401895cf82278620b10bead`: Dictionary v2 QA PASS (run 50060934993).
- #183 head `dec596aa5f25019d671d1e077e8708d0c74d7bff`: Dictionary v2 QA PASS (run 50106808791); previously recorded exact result Python 38/38 and Node 89/89.
- #184 head `17746185206e5c77b0f733b0ef76c0e462a4908b`: no workflow run returned for this head.
- #166 head `e6e2767c2defc02e5f45458edc296d3b4424f47a`: repository validation PASS; engine unit tests PASS; integrated party tests PASS; scanword verification PASS; Playwright FAIL (run 50061291233).
- #155 head `2656837b2525a0932ceff8c346c715a590c6bf13`: repository validation PASS; integrated party tests PASS; engine unit tests PASS; scanword verification PASS; Playwright FAIL (run 49136286000).
- Direct workflow-run lookup for current main SHA returned no runs; this is not evidence that main CI is green or red.

## Production dictionary baseline

Previously recorded inventory for the unchanged production file:
- Raw records: 2,289
- Raw unique normalized answers: 2,103
- Engine-accepted playable unique entries: 2,027
- Rejected records: 78
- Raw duplicate-answer groups: 163
- Extra duplicate records: 186
- Unique answers length 2–5: 670
- Unique answers length 11: 79

These are inventory and structural audit counts, not counts of semantically verified clues. Do not describe all 2,289 records as editorially certified. Exact number of independently certified production clues remains unestablished.

## OpenRussian source review — current blocker

- Current official OpenRussian data locator recorded by PR #184: `https://app.togetherdb.com/db/fwoedz5fvtwvq03v/openrussian_public`.
- Public TogetherDB pages for tables such as `words`, `adjectives`, and `sentences` are discoverable/indexed. This establishes that public tables are browsable, not that a complete export has been acquired.
- The current export has NOT been downloaded.
- No export files, export timestamp, SHA-256, full row counts, or imported candidate batch are available.
- Search-index excerpts or partial table views must not be represented as a complete source export.
- OpenRussian is conditionally usable for lexical/morphological cross-checking under CC BY-SA 4.0, with attribution and ShareAlike obligations.
- English/German translations are not Russian definitions or QQCross clues.
- Unknown-license sources remain quarantined.
- Metered TinyFish browser automation was not used; no paid browser action or wallet spend was initiated.

## Certification policy

Statuses: candidate, reviewed, verified, rejected, quarantined.

A record may become `verified` only after all 15 mandatory gates, traceable provenance, known license, part of speech, difficulty, game compatibility, dated review, and separate independent editorial review are evidenced. Automated validation confirms structure/evidence presence, not semantic correctness. No self-certification.

## Tool and environment assessment

- GitHub connector: available; repository read and branch-scoped file updates available.
- Public web search/index: available for source and documentation review.
- TinyFish browser automation: available but metered; not used without explicit paid-action authorization.
- Local repository shell/runtime: not established; no Python or Node project tests were executed locally.
- No other connected service was required for this dictionary checkpoint.

## Actions in this session

- Reconfirmed repository identity and default branch.
- Reconfirmed current main SHA.
- Rechecked PR state and exact head SHAs for #171, #174, #183, #184, #166 and #155.
- Rechecked workflow runs for all six PR heads.
- Rechecked the checkpoint file from the PR #184 branch; the same path does not exist on main.
- Reviewed publicly indexed TogetherDB table pages. No complete export obtained.
- Preserved the original 2026-12-17 checkpoint as a separate historical file.
- No source import, dictionary edit, production change, merge, or deployment performed.

## Next actions

1. Obtain a genuine, dated export from the current public TogetherDB database through a non-metered, authorized route.
2. Before importing, preserve original files, source/table names, export timestamp, schema, SHA-256 and exact row counts.
3. Validate license and provenance for every imported field; retain source attribution and ShareAlike obligations.
4. Run the existing quarantine intake adapter; cross-deduplicate against production and candidate pools.
5. Prepare a 100–250-record candidate batch only from the actual export; write original Russian definitions/clues in a separate editorial pass.
6. Keep imported records quarantined/candidate until all required gates and independent review are complete.
7. Separately schedule integration review of #171's 2-commit divergence and stacked PR dependency chain. Do not merge in this task.


## Export mechanics and intake compatibility review — 2026-12-18

- TogetherDB's official roadmap documents export of individual tables and SQL query results as CSV.
- The TogetherDB OpenRussian case study states that the public database allows anyone with the link to download each table as CSV.
- This confirms a documented non-authenticated public export capability in principle; it does not mean QQCross has acquired or verified an export file.
- The current web-indexed `words` table exposes fields including `id`, `bare`, `accented`, and `type`; observed examples show POS values such as `noun`, `verb`, and `adjective`.
- The current web-indexed `adjectives` table exposes `word_id` and `incomparable`, rather than a `bare` headword column.
- Existing `scripts/import_openrussian_candidates.py` expects three TSV files (`nouns`, `verbs`, `adjectives`) and requires a `bare` column in each. It uses a tab delimiter.
- Therefore, do not feed a direct export of the normalized `adjectives` table into the existing adapter: its required `bare` column is not present in the indexed table schema. The same compatibility question must be checked for `nouns` and `verbs`.
- Likely safe preparation path, subject to schema confirmation: export a SQL query result from `words` filtered to the needed POS values, or join POS-specific tables to `words` so each output row contains the original `bare` headword and an explicit POS field. The adapter may need a reviewed update to accept the actual CSV/TSV format and relational schema.
- No SQL query was executed and no export was downloaded. Do not treat this proposed path as tested.

Evidence:
- TogetherDB roadmap: https://togetherdb.com/roadmap
- TogetherDB public database documentation: https://togetherdb.com/docs/collaboration/public
- TogetherDB OpenRussian case study: https://togetherdb.com/docs/case-studies/openrussian
- Current public words table: https://app.togetherdb.com/db/fwoedz5fvtwvq03v/openrussian_public/words
- Current public adjectives table: https://app.togetherdb.com/db/fwoedz5fvtwvq03v/openrussian_public/adjectives


## Live reconciliation after checkpoint review — 2026-12-18

- PR #184 remains open and Draft; this was rechecked through GitHub issue/PR metadata.
- Its actual base is still `dictionary-v2-infrastructure`, whose observed head is `c18fe8880f2ab974f0ef160472ec5c8653cdb7f6`.
- Immediately before this checkpoint refresh, PR #184 head was `b69194f391a7ed34a37ea9d24560df41cfa1322b`.
- A fresh GitHub compare reports 7 commits ahead / 0 behind the actual PR base. This supersedes the earlier 3-ahead observation recorded before additional checkpoint commits.
- Workflow lookup for the `b69194f391a7ed34a37ea9d24560df41cfa1322b` head with event `pull_request` returned no runs. This means no matching run was returned; it is not a CI pass.
- No source export was acquired, no importer was changed, and no dictionary records were added.


## Session restore verification — 2026-12-18 (latest)

- Repository identity reconfirmed: `mexicanohair2/QQcross`; dictionary-only scope.
- #184 remains open / Draft. Its actual base remains `dictionary-v2-infrastructure`.
- Latest known #184 branch commit before this checkpoint refresh: `364c7283aaaa8a2fcdd038bc2047770875546990`.
- Fresh compare of #184 against its actual base `c18fe8880f2ab974f0ef160472ec5c8653cdb7f6`: 8 ahead / 0 behind.
- Workflow lookup for #184 latest known head returned no matching `pull_request` runs; no CI success is inferred.
- #171 remains open / Draft. Fresh compare against `main` confirms 51 ahead / 2 behind; merge base is `725acee567af80f0b9966ed6d1dc9a1bf146ed60`. Main HEAD remains `5fd79120f19a57fbe9bcf28e2e740b8f3365c570`.
- Exact-head workflow lookup for #171 (`c18fe8880f2ab974f0ef160472ec5c8653cdb7f6`) confirms five successful workflows and one failed Playwright workflow (run `49671311927`). Dictionary v2 QA run `49671311995` succeeded. The overall browser gate is not green.
- Current public TogetherDB table page still renders only a JS shell through the available non-metered web reader; no downloadable export bytes, full schema, or complete row counts were obtained.
- Metered TinyFish browser automation was not invoked because the prior project checkpoint explicitly requires owner authorization before paid browser usage.
- No importer changes, source imports, candidate records, production edits, merges, or deployments were performed.
- Next action remains DIC-005: acquire an actual dated export via a non-metered route or user-provided files; then verify schema and hashes before changing the importer.

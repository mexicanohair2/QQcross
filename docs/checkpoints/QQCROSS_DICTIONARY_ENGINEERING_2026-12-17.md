# QQCross Dictionary Engineering — Checkpoint

- Date: 2026-12-17
- Scope: Dictionary Engineering only
- Production baseline: `main` HEAD `5fd79120f19a57fbe9bcf28e2e740b8f3365c570`
- Production dictionary blob: `d675534f649190012fcdcd8ecf114242251073d5`
- Production changes in this session: none

## Current work items

| Task | Branch / PR | Status | Evidence |
|---|---|---|---|
| DIC-001 — Dictionary v2 infrastructure | `dictionary-v2-infrastructure`, PR #171 | Draft / needs integration review | Exact-head Dictionary QA, scanword verification, engine tests, repository validation and party tests passed; Playwright failed on desktop/mobile. Branch is 51 commits ahead and 2 behind main. |
| DIC-002 — Per-gate verification evidence | `nexus/dic-001-evidence-gate`, PR #174 | Draft / needs independent human review | Workflow run 50060934993 succeeded; schema, Python regression, Node tests and production audit steps passed. |
| DIC-003 — Integer-only answer length | `qa/dictionary-v2-integer-length-guard-20261217`, PR #183 | Draft / CI passed; review pending | Commit `dec596aa5f25019d671d1e077e8708d0c74d7bff`; workflow run 50106808791 succeeded; 38 Python tests and 89 Node tests passed. |
| DIC-004 — Current OpenRussian database locator | `dictionary/openrussian-current-db-link-20261217`, PR #184 | Draft / JSON parsed; CI not triggered | Updated stale TogetherDB locator after checking official OpenRussian data page. No export downloaded. |

## Confirmed production dictionary inventory

From the dated reconciliation of the unchanged production file:

- Raw records: 2,289
- Raw unique normalized answers: 2,103
- Engine-accepted playable unique entries: 2,027
- Rejected records: 78
- Raw duplicate-answer groups: 163
- Extra duplicate records: 186

These are inventory and engine-audit counts, not Dictionary v2 semantic certifications. No newly created records are certified as `verified` in this session.

## Source and licensing state

- OpenRussian is approved with conditions for lexical and morphology cross-checking under CC BY-SA 4.0, subject to attribution and ShareAlike obligations.
- Its English/German translations are not Russian definitions or QQCross clues.
- The current official data page points to `https://app.togetherdb.com/db/fwoedz5fvtwvq03v/openrussian_public`.
- The current TogetherDB export has **not** been downloaded. No export timestamp, table checksum, candidate count, or imported batch is claimed.
- The source registry and assessment were updated in PR #184.
- A01 source datasets with unknown licensing remain quarantined.

## Test and QA status

- PR #183: Dictionary v2 QA PASS (workflow 50106808791); Python 38/38; Node 89/89; production audit step PASS.
- PR #174: Dictionary v2 QA PASS (workflow 50060934993).
- PR #171: prior exact-head QA run 49671311995 passed; repository validation, scanword verification, engine tests and party tests passed; Playwright failed on desktop and mobile. Do not describe the whole PR as fully green.
- PR #184: no workflow run is expected from the current workflow path filters because only source registry and documentation paths changed. JSON registry parsed during edit; external official source page was checked.

## Safety and integration

- No changes to `main`, production dictionary, Supabase, Pages, or deployment.
- No PR merged.
- No production schema migration.
- No paid or metered browser automation used.
- PR #183 is stacked on PR #174; PR #174 is stacked on PR #171.
- PR #184 is independently stacked on PR #171.

## Next actions

1. Reconcile PR #171's two-commit divergence from current main before any integration.
2. Obtain a dated export from the current public TogetherDB database using an authorized, non-metered route; if unavailable, leave ingestion blocked rather than use stale repository CSV backups.
3. Record source table, export date, filename, SHA-256, row counts and schema before import.
4. Run the existing quarantined intake adapter and cross-deduplicate against production and candidate pools.
5. Produce a 100–250-record candidate batch only after real source data is available; add original Russian definitions and clues in a separate editorial pass.
6. Keep every candidate non-verified until all lexical, licensing, editorial and independent-review gates are evidenced.

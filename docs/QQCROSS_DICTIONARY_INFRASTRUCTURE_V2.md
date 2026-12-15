# QQCross Dictionary Infrastructure v2 — isolated implementation

Branch: `dictionary-v2-infrastructure`

## Why this exists
The previous editorial schema/validator could accept a record marked `verified` after checking only basic shape. Dictionary v2 introduces an explicit 15-gate evidence checklist, independent reviewer state, license registry and source-level locators.

## Files
- `schemas/dictionary-entry-v2.schema.json`: JSON Schema Draft 2020-12 structure, including conditional requirements for `verified`.
- `scripts/validate_dictionary_v2.py`: dependency-free Python validator for JSON and JSONL batches.
- `tests/test_validate_dictionary_v2.py`: 14 positive and negative certification-gate regression tests.
- `.github/workflows/dictionary-v2-qa.yml`: GitHub Actions validation.

## Run
```sh
python3 scripts/validate_dictionary_v2.py path/to/batch.json
python3 -m unittest discover -s tests -p 'test_validate_dictionary_v2.py' -v
```

## Verified gate
A record can pass as `verified` only when all 15 named checks are explicitly `true`, reviewer_status is `independent_approved`, license_status and every source license are known, POS and difficulty are assigned, and generator compatibility has been reviewed. The JSON Schema encodes the same verified-state conditions; the Python validator additionally checks source locators, source URL scheme, duplicate IDs/answers and clue/definition consistency.

## Important limit
A validator PASS confirms structure and declared evidence only. It does not independently establish a word's meaning, frequency, licensing interpretation, or clue quality. Those require actual sources and editorial review. The schema's `format: uri` and `format: date-time` are annotations unless a consumer enables a format checker.

## Compatibility and migration
This branch does not modify production `data/scanword-dictionary.json`, the existing 100k lexical word list, or the live game loader. The v2 format is an editorial master format. A separate, reviewed export adapter is required before any approved entries can be projected into the production scanword JSON format.

## Verification record
- Local Python regression suite: 14/14 passed.
- Local JSON Schema behavior: candidate accepted; fully certified record accepted; verified record with failed meaning check rejected.
- GitHub Actions run #2: passed (schema syntax and regression tests).
- No production data was migrated or modified.


## Follow-up audit artifacts
- [Production and candidate reconciliation](QQCROSS_DICTIONARY_RECONCILIATION_2026-12-13.md)
- [Candidate batch 001 editorial triage (14 net-new answers)](QQCANDIDATE_BATCH_001_EDITORIAL_TRIAGE_2026-12-13.md)
- [Upstream source licensing audit](QQCROSS_SOURCE_LICENSING_AUDIT_001_2026-12-13.md)

The editorial triage is not independent linguistic approval. The source licensing audit found no GitHub-detected license and no root LICENSE file for either upstream repository recorded in A01; those sources remain `unknown` and blocked from redistribution until permission is established.

- [A01 cross-pool reconciliation](QQCROSS_A01_RECONCILIATION_2026-12-13.md)


## Approved-with-conditions source registry
- [OpenRussian source assessment and import policy](QQCROSS_OPENRUSSIAN_SOURCE_ASSESSMENT_2026-12-13.md)
- [Machine-readable source registry](../data/dictionary-source-registry-v2.json)

OpenRussian is conditionally admissible for lexical/morphological metadata under CC BY-SA 4.0, with attribution and ShareAlike obligations. It is not a Russian clue-definition source. Do not treat its English/German translations as Russian definitions, and do not ingest the stale repository CSV snapshots as a current production batch.

- OpenRussian intake adapter: `scripts/import_openrussian_candidates.py` (quarantined JSONL + SHA-256 manifest; tested in CI).

## Latest verified QA run — 2026-12-15

GitHub Actions run **49670436038** completed with conclusion **success**.

- JSON Schema syntax check: passed.
- Python regression suite: **21 passed** (19 Dictionary v2 gate tests and 2 OpenRussian intake tests).
- Node scanword-engine suite: **89 passed, 0 failed**.
- Production dictionary audit: passed.

Audit snapshot from the unchanged production source (`data/scanword-dictionary.json`):

- 2,289 raw records.
- 2,211 valid variants.
- 2,027 unique playable entries after current engine validation and deduplication.
- 78 rejected records. The rejection-code total is 79 because at least one record has more than one rejection reason.
- 163 raw duplicate-answer groups and 186 extra duplicate records.
- One repeated generic image prompt group, classified as safe because each answer has its own image asset; zero suspicious duplicate-question groups.
- 266 clues shorter than 15 characters and 13 clues longer than 110 characters.
- 46 image records; 709 raw records marked as logic.
- Zero empty answers, zero empty clues, and zero invalid answer characters.

The 2,103 unique normalized-answer inventory count in the reconciliation report is a raw lexical count, not the playable count. The current engine accepts 2,027 unique entries; 76 raw unique answer keys have no accepted playable entry in this audit snapshot. Historical audit counts remain dated snapshots and must not be mixed with this run.
## Post-run follow-up — 2026-12-16

After QA run 49670436038, a further validator change added whole-token answer-leakage checks to definitions as well as clues. The matching regression test was added to the Python suite.

Local targeted verification of the exact updated validator logic: Python bytecode compilation passed and 7/7 targeted checks passed (definition/clue whole-token leakage, inflected-form false-positive avoidance, malformed JSON type rejection, schema-required gate fields, and optional nested provenance field types).

GitHub Actions was subsequently rerun successfully as **49671084257** on code commit `2a75a9b6c89c521135f99724bf10d708edf2df18**. The latest run passed schema syntax validation, **23 Python tests**, **89 Node tests**, and the production dictionary audit. The workflow logs explicitly show the definition-leakage and nested-provenance regression tests passing.
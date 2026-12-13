# QQCross Dictionary Infrastructure v2 — isolated implementation

Branch: `dictionary-v2-infrastructure`

## Why this exists
The legacy schema/validator can accept a record marked `verified` after checking only basic shape. Dictionary v2 introduces an explicit 15-gate evidence checklist, independent reviewer state, license registry and source-level locators.

## Files
- `schemas/dictionary-entry-v2.schema.json`: JSON Schema Draft 2020-12 structure.
- `scripts/validate_dictionary_v2.py`: dependency-free Python validator for JSON and JSONL batches.
- `tests/test_validate_dictionary_v2.py`: negative and positive certification-gate tests.

## Run
```sh
python3 scripts/validate_dictionary_v2.py path/to/batch.json
python3 -m unittest discover -s tests -p 'test_validate_dictionary_v2.py' -v
```

## Verified gate
A record can pass as `verified` only when all 15 named checks are explicitly `true`, reviewer_status is `independent_approved`, license_status is known, POS and difficulty are assigned, and generator compatibility has been reviewed.

## Important limit
A validator PASS confirms structure and declared evidence only. It does not independently establish a word's meaning, frequency, licensing interpretation, or clue quality. Those require actual sources and editorial review.

## Compatibility and migration
This branch does not modify production `data/scanword-dictionary.json`, the existing 100k lexical word list, or the live game loader. The v2 format is an editorial master format. A separate, reviewed export adapter is required before any approved entries can be projected into the production scanword JSON format.

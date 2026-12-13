# QQCross — A01 cross-pool reconciliation 001

- Date: 2026-12-13
- Production source: `main:data/scanword-dictionary.json`, blob SHA `d675534f649190012fcdcd8ecf114242251073d5`
- A01 source: `QQCross_dictionary_candidates_A01.json` (200 records)
- Existing candidate pool: seed v0.2 (668), core_001 (36), core_002 (51), plus the 14 reconciled net-new records from candidate batch 001.
- Matching: lowercase; Ё→Е; retain Russian letters only.
- Production was not modified.

## Verified counts

| Set | Records / unique normalized answers |
|---|---:|
| Production raw rows | 2,289 |
| Production unique answers | 2,103 |
| Existing candidate pool (before A01) | 723 |
| A01 source batch | 200 |
| A01 unique answers | 200 |
| Combined candidate universe after A01 deduplication | 834 |

## A01 intersection matrix

The 200 A01 answers partition as follows:

| Relationship | Count |
|---|---:|
| Present in production and existing candidate pool | 67 |
| Present in production only | 62 |
| Present in existing candidate pool only | 22 |
| Present in neither production nor existing candidate pool | 49 |
| **Total A01 answers** | **200** |

Therefore:
- A01 overlaps production in 129 answers.
- A01 overlaps the 723-answer candidate pool in 89 answers.
- A01 contributes **49 additional unique answers** beyond both production and the previous candidate pool.
- The combined candidate universe is 723 + 200 − 89 = **834 unique answers**.
- Across this combined universe, 427 answers are already in production and 407 are not: 358 from the prior reconciled pool plus 49 from A01.

## Editorial and licensing disposition

This reconciliation is answer-level only. It does not certify spelling, lemma, meaning, part of speech, clue quality, generator fit, or licensing.

A01 records remain `candidate`, with unassigned category/difficulty/part of speech and empty clue arrays in the raw candidate source. The R1/R2/R3 editorial review covers a 53-record subset only; all 53 remain `needs_review`, and the R3 CSV mechanical lint is not semantic certification.

The A01 source provenance points to two repositories whose GitHub API `license` fields are `null`, whose inspected root listings have no LICENSE file, and whose README files do not state redistribution terms. The upstream origin/license of `odict.csv` and the underlying corpora behind RussianWordlist are unresolved. Consequently:
- Do not promote the 49 additional A01 answers into the approved master from this source alone.
- Do not count the 200 A01 records as verified content.
- Preserve the source audit trail, but quarantine A01-derived records from redistribution until compatible rights are established or each retained answer is independently re-sourced through an admissible source.

## Audit implementation

The comparison was computed from the actual A01 JSON, seed v0.2 JSON, core_001 JSON, core_002 JSON, candidate_batch_001_reconciled JSON, and the current production dictionary fetched from the repository main branch. All sets were normalized using the stated rule before comparison. The raw A01 source and production file were not changed.

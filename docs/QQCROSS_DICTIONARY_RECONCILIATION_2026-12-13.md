# QQCross production dictionary reconciliation — 2026-12-13

## Snapshot and method

- Source: `data/scanword-dictionary.json` on `main`.
- Blob SHA: `d675534f649190012fcdcd8ecf114242251073d5`.
- The source file was read without modification.
- Answer normalization for this mechanical inventory: lowercase, Ё→Е, retain Russian letters only.
- This is a structural inventory, not semantic certification of every answer or clue.

## Reconciled counts

| Metric | Actual |
|---|---:|
| Raw source records | 2,289 |
| Unique normalized answers | 2,103 |
| Duplicate answer groups | 163 |
| Extra records beyond one per answer | 186 |
| Records with a usable clue field | 2,289 |
| Records with no usable clue | 0 |
| Picture/emoji records | 46 |
| Unique exact clue texts repeated | 1 |
| Repeated generic image prompt occurrences | 46 |

All 163 repeated-answer groups have distinct clue text variants in this snapshot. No duplicate variant was removed. The only repeated exact prompt is the generic image prompt used by the 46 image records; the existing audit says those records have distinct image keys.

## Unique answer length distribution

| Letters | Unique answers |
|---:|---:|
| 1 | 32 |
| 2 | 18 |
| 3 | 71 |
| 4 | 203 |
| 5 | 378 |
| 6 | 391 |
| 7 | 345 |
| 8 | 274 |
| 9 | 179 |
| 10 | 96 |
| 11 | 79 |
| 12 | 37 |
| **Total** | **2,103** |

## QQCross target-pool implications

- Ordinary 2–5 letter pool: **670 unique answers**.
- Dedicated 11-letter pool: **79 unique answers**.
- One-letter answers: 32; outside the intended scanword answer pool.
- 6–10 and 12-letter answers remain part of the lexical/legacy source inventory but are not part of the current ordinary 2–5 / special 11-letter scanword target pools.

These counts describe availability only. They do not prove that each clue is accurate, unambiguous, well-written, or suitable for a particular topology.

## Documentation drift found

The previous `data/README.md` stated 2,287 records in two places. That count is stale relative to the inspected `main` blob. The current snapshot is 2,289 records and 2,103 unique normalized answers.

The historical `docs/QQCROSS_DICTIONARY_AUDIT.md` should remain preserved as a dated audit artifact; its older counts must not be treated as the current production baseline.

## Safety of changes

No production dictionary records, clue variants, or game files were changed during this reconciliation. This report is committed only on the isolated `dictionary-v2-infrastructure` branch.

# G1 ↔ G2 contract: mandatory 11-letter border feasibility

Date: 2026-12-16  
Scope: generator topology / dictionary compatibility  
Status: **BLOCKING INPUT REQUIREMENT — do not weaken the etalon**

## Why generation is blocked

The v2.3 geometry requires two distinct 11-letter DOWN answers starting at `(0,1)` and `(0,2)`. Each of the eleven left-border clue cells also owns one RIGHT answer. For a selected topology, the two mandatory 11-letter answers fix the first two letters of each of those eleven horizontal answers.

A topology is lexically feasible only if, for every row:

1. The dictionary contains at least one answer of the exact horizontal slot length beginning with the two letters fixed by the mandatory vertical answers.
2. If the horizontal slot length is two, the answer is one of the approved standalone words: `ЁЖ`, `ЯД`, `УМ`, `ЮГ`, `УС`, `АС`.
3. The two mandatory 11-letter answers are distinct.
4. No pronoun, preposition, conjunction, interjection, musical-note name, arbitrary abbreviation, or other filler is introduced to satisfy a crossing.

## Verified current state

The current `main` dictionary contains 79 unique normalized 11-letter answers. The G1 branch contains four vetted topology masks. Their left-border answer lengths, in row order 1–11, are:

| Topology | Left-border answer lengths |
|---|---|
| 0 | 7, 7, 7, 4, 2, 3, 2, 3, 2, 7, 2 |
| 1 | 7, 7, 2, 4, 2, 3, 2, 3, 2, 7, 2 |
| 2 | 7, 7, 4, 4, 2, 3, 2, 3, 2, 7, 2 |
| 3 | 7, 7, 2, 5, 3, 3, 7, 4, 5, 3, 2 |

A topology-specific exhaustive prefix check over all ordered pairs of distinct 11-letter dictionary answers found **zero compatible pairs for each of the four masks**. The earlier first-three-row preflight returned candidates, but that was only a necessary partial check and produced false positives; G1 now checks all eleven left-border slots for every vetted topology.

## Required G2 output

Provide a curated dictionary update that makes at least one vetted topology pass the exact eleven-row prefix condition. This may require additional approved 11-letter answers and/or additional high-quality standalone two-letter entries, together with the required exact-length prefix coverage for all eleven rows.

Every added entry must have:
- a real Russian answer;
- a precise, independently checkable clue;
- a clear lexical category and provenance;
- no filler or invented form;
- a stable unique ID;
- duplicate and `Ё/Е` normalization checks.

Do not add function words, pronouns, musical notes, or abbreviations merely to force a pair. Do not change grid geometry, answer directions, ownership rules, or the etalon to make the check pass.

## Acceptance gate

The G1 function `analyzeMandatoryBorderCompatibility` must report at least one topology with `compatibleMandatoryPairs > 0`. Then the full generator must still pass:
- special-plan domain construction and crossing arc consistency;
- independent validation;
- 20-board and 100-board batches;
- zero ownership/orphan/direction/quality errors;
- regression and performance checks.

A positive prefix count is necessary, not sufficient. It does not certify a complete generated board.

## Change boundary

This document records a G1/G2 interface contract only. G1 has not modified `data/scanword-dictionary.json`, and no dictionary entry is being proposed as verified until G2 supplies and checks it.
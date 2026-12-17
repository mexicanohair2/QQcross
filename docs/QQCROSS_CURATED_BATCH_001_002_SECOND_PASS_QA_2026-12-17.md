# QQCross curated batches 001–002 — second-pass lexical QA

Date: 2026-12-17  
Reviewed branch: `nexus/dictionary-curated-batch-003`  
Source head before this report: `41afb4781c27d666dba9206c73aa4ff9987e52ee`  
Scope: 251 records — 78 in batch 001 and 173 in batch 002.

## Purpose and status boundary

This is a second-pass screening for obvious spelling, lexical validity, morphology and clue-to-answer fit. It is not independent human certification or proof of provenance/licensing for every entry.

All records remain `editorial_reviewed`. This report does not promote records to V2 `verified`. One clue was corrected in the non-production curated branch; one record is held for lexical review. No production dictionary was changed.

## Findings

### Batch 001 — 78 records

- 78/78 records inspected in the screening.
- No additional clear spelling or clue-to-answer error identified in this pass.
- `СОЛНЦЕЗАЩИТА` is attested as a noun in Gramota's Metaslovar. It is a valid lexical item, but its 12-letter length is a separate generator-compatibility issue, not a spelling defect.
- The batch still has no per-record external source/licence fields; no entry is eligible for V2 verified promotion on this screening alone.

### Batch 002 — 173 records

- 173/173 records inspected in the screening.
- `ШВЕЙКА`: the previous clue “Разговорное название швейной мастерской” was incorrect. Gramota defines `швейка` as a colloquial name for a seamstress (`швея`). The clue was corrected in the curated branch to: “Разговорное название швеи — женщины, которая занимается шитьём.” The record remains `editorial_reviewed`, not `verified`. Its source note now points to the exact Gramota entry.
- `НАСТОЛЬЕ`: the clue “Накладная верхняя плоскость стола” describes a tabletop/tabletop board, but targeted dictionary research did not find a modern lexicographic attestation for the exact answer `настолье` with that meaning. Gramota's related word `подстолье` means the table base (legs/frame), while Dahl's dictionary distinguishes the tabletop (`столешница`) from the underframe (`подстолье`). This appears to be a word/meaning conflation. Keep the record on hold for authoritative lexical review; do not silently replace it with a different answer because that changes its length and crossword content.
- Other records had no obvious spelling or clue mismatch in this screening. This does not certify their sources, licences, frequency, or full semantic range.

## Screening summary

- Records screened: 251/251.
- No obvious defect in this screening: 249.
- Corrected in the non-production curated branch: 1 (`ШВЕЙКА` clue).
- Held for lexical review: 1 (`НАСТОЛЬЕ`).
- Status promotion: none.
- Production changes: none.

## Evidence consulted

- Gramota.ru, `швейка`: https://gramota.ru/meta/shveyka — labels the noun colloquial and defines it as “швея”.
- Gramota.ru, `солнцезащита`: https://gramota.ru/meta/solntsezashchita — confirms the noun is registered.
- Gramota.ru, `подстолье`: https://gramota.ru/meta/podstole — defines the table base/frame.
- V. I. Dahl, entry `стол`: https://azbyka.ru/otechnik/Spravochniki/tolkovyj-slovar-zhivogo-velikorusskogo-jazyka-v-i-dalja-bukva-s/2265 — distinguishes the tabletop (`столешница`) and `подстолье`.

The absence of a modern dictionary result for `настолье` is not proof that no historical or specialist use exists. It is sufficient to block promotion until the intended word and meaning are established.

## Decision

Keep all records at `editorial_reviewed`. The corrected `ШВЕЙКА` clue has an explicit dictionary reference. Keep `НАСТОЛЬЕ` on hold pending an authoritative entry or a decision to replace it with a different, length-compatible answer. Do not treat this screening as blanket V2 verification.


## Lexical follow-up — НАСТОЛЬЕ (2026-12-17)

A targeted search found a historical linguistic attestation in a 1947 scholarly text on Komi syntax: the Russian gloss “настолье” is used to explain a Komi expression meaning approximately “on the table / table surface” (https://www.booksite.ru/fulltext/uzcon/text.pdf#page=128). This is not a modern Russian explanatory-dictionary entry and does not substantiate the curated clue's specific sense “накладная верхняя плоскость стола”. The attestation therefore does not clear the record.

Decision: keep НАСТОЛЬЕ on hold. Do not silently replace it with СТОЛЕШНИЦА, because that would change the answer and requires a separately approved data decision. No record status changed.


## НАСТОЛЬЕ — targeted lexical source check

The record remains on hold. The located academic usage of `настолье` occurs as an explanatory gloss for a Komi expression meaning roughly “on the table / table surface”; it does not establish a standalone, common Russian noun with the curated clue's proposed meaning. The other located use, `Настолье`, is a board-game proper name and is not evidence for the common-noun entry.

References:
- https://www.booksite.ru/fulltext/uzcon/text.pdf#page=128
- https://www.mosigra.ru/dektopia/rules

No answer or clue was changed, and the legacy batch status remains `editorial_reviewed`. The evidence ledger records this as `lexical_hold`; it must not be promoted to V2 `verified` without an independent Russian lexicographic source.

# QQCross Lexicon & Clue Engine

This module is a strict content-quality gate layered beside the existing scanword dictionary adapter. It does not own grid geometry, slot selection, placement, crossing resolution, or board validation.

## Entry contract

Required for production eligibility:
- Russian uppercase answer, 2–11 letters.
- Two-letter answers require explicit approval; the initial allowlist is АД, ЁЖ, УМ, УС, ЯД.
- A non-empty clue that does not contain the answer as a whole token after Е/Ё folding.
- A named lexical source marked `source.verified: true`.
- Explicit editorial approval (`editorialApproved: true`).

Optional metadata: `meaning`, `partOfSpeech`, `category`, `difficulty` (1–5). Missing metadata remains visible as a review warning; it is not fabricated.

## API

- `normalizeLexeme(value)`: display normalization; preserves Ё.
- `lexicalIdentity(value)`: duplicate key; folds Ё to Е.
- `scoreClue(text, answer)`: clue quality heuristics and answer-leakage check.
- `validateLexiconRecord(record)`: record-level validation and production eligibility.
- `prepareLexicon(records)`: separates accepted, pending-review and rejected records.
- `adaptProductionEntry(record)`: maps the current QQCross `{ answer, clue/question, ... }` shape without fabricating source verification or editorial approval.
- `auditProductionLexicon(records)`: audits legacy production data through the strict review gate.
- `adaptCuratedEntry(record, batchNumber, index)`: maps a reviewed batch entry without claiming an independently verified dictionary source.
- `auditCuratedBatches(batches)`: audits multiple curated batches together, including cross-batch duplicates.

## Important limits

This is a deterministic quality gate, not a full Russian morphology engine or an authoritative dictionary. A source flag must be set only after a human or trusted ingestion process actually verifies the word. Heuristic clue scores cannot prove semantic uniqueness; editorial review remains mandatory. Existing legacy records are not automatically promoted by this module.

## Production audit

Run `npm run audit:lexicon` from `scanword-engine/` to produce accepted/pending/rejected counts and review-warning totals for the existing dictionary. Legacy records without explicit verified source metadata and editorial approval remain pending; this is intentional and prevents an unsafe automatic promotion.

## Curated batch audit

Run `npm run audit:curated` from `scanword-engine/`. The current two candidate batches contain 251 records: 249 remain pending source verification and two are rejected because their answers exceed the 11-letter limit (`СОЛНЦЕЗАЩИТА`, `ОГНЕТУШИТЕЛЬ`). No candidate is automatically admitted to generation. The audit also preserves missing lexical meanings as review warnings rather than inventing definitions.

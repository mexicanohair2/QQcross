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

## Important limits

This is a deterministic quality gate, not a full Russian morphology engine or an authoritative dictionary. A source flag must be set only after a human or trusted ingestion process actually verifies the word. Heuristic clue scores cannot prove semantic uniqueness; editorial review remains mandatory. Existing legacy records are not automatically promoted by this module.

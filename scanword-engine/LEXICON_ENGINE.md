# QQCross Lexicon & Clue Engine

This module is a strict content-quality gate layered beside the existing scanword dictionary adapter. It does not own grid geometry, slot selection, placement, crossing resolution, or board validation.

## Entry contract

Required for production eligibility:
- Russian uppercase answer, 2–11 letters.
- Two-letter answers require explicit approval; the initial allowlist is АД, ЁЖ, УМ, УС, ЯД.
- A non-empty clue that does not disclose the answer as a whole token or a conservatively recognized inflected form after Е/Ё folding. Mechanical letter-position clues are rejected, and the heuristic clue score must be at least 80/100.
- A supplied short clue is validated separately for answer leakage, mechanical filler and Russian-script requirements. An empty short clue falls back to the full clue.
- Every entry also requires an explicit content-safety status (`pending`, `approved` or `rejected`) before generation eligibility; only `approved` passes. The legacy boolean `contentSafetyApproved: true` maps to `approved` when no status is supplied. Source verification and editorial approval do not substitute for this review.
- Clue text must contain Cyrillic letters. Clues dominated by Latin-script text are flagged for editorial review; isolated Latin abbreviations may remain.
- Verified, traceable lexical evidence for both spelling and meaning. Each item must have a source name, HTTPS URL to a non-root article/search path without embedded credentials, entry-specific reference, `verified: true`, reviewer identity (`verifiedBy`), an exact ISO-8601 verification timestamp (`verifiedAt`), and a `supports` array containing `spelling` or `meaning`. A single source may support both scopes only when its article actually establishes both.
- Explicit editorial approval (`editorialApproved: true`).

Review metadata: `meaning`, `partOfSpeech`, `category`, `difficulty` (1–5). Meaning and a valid difficulty are mandatory for generation eligibility; missing values keep an otherwise valid record pending. Other missing metadata remains visible as a review warning and is not fabricated. When difficulty is supplied, it must be an integer from 1 through 5; invalid values are rejected rather than silently clamped.

## API

- `normalizeLexeme(value)`: display normalization; preserves Ё.
- `lexicalIdentity(value)`: duplicate key; folds Ё to Е.
- `scoreClue(text, answer)`: clue quality heuristics and answer-leakage check, including conservative inflected forms for approved short words and common answer-derived adjective endings.
- `validateLexiconRecord(record)`: record-level validation and production eligibility.
- `LEXICAL_SOURCE_POLICY.md`: authoritative source hierarchy and evidence-scope requirements.
- `CONTENT_REVIEW_WORKFLOW.md`: human approval checklist and safety-state lifecycle.
- `prepareLexicon(records)`: separates accepted, pending-review and rejected records.
- `adaptProductionEntry(record)`: maps the current QQCross `{ answer, clue/question, ... }` shape without fabricating source verification or editorial approval.
- `auditProductionLexicon(records)`: audits legacy production data through the strict review gate.
- `adaptCuratedEntry(record, batchNumber, index)`: maps a reviewed batch entry without claiming an independently verified dictionary source.
- `auditCuratedBatches(batches)`: audits multiple curated batches together, including cross-batch duplicates, Russian-language metadata, mandatory positive batch numbers, non-empty record arrays, exact declared record counts, unique batch numbers, and declared answer lengths. Batch metadata issues fail the CI audit rather than being printed as non-blocking warnings. CI output reports aggregate counts and issue codes only; it does not print individual answer strings.
- `toGeneratorEntry(record)`: revalidates the full record at the final conversion boundary; a forged `eligibleForGeneration` flag cannot bypass the gate.



Source traceability is deliberately stricter than a boolean flag: production eligibility requires a source name, HTTPS URL and a specific entry reference. This does not itself prove that the cited source is authoritative; the reviewer must verify the cited entry before setting `verified: true`.


Curated batch metadata is checked separately from individual lexical records. A batch with a non-Russian language tag, incorrect `record_count`, or duplicate batch number is reported in `batchIssues`. Each record's optional declared `length` is also checked against the actual normalized answer length; a mismatch rejects that record.


The source gate requires two independently meaningful evidence scopes: spelling and meaning. Every verified citation also records who checked it and when, so a bare boolean cannot silently certify a source. `sources` is the preferred array shape; the legacy singular `source` field is accepted as a one-item compatibility form, but it must still include `supports`. A source marked verified without the required scopes remains pending. See `LEXICAL_SOURCE_POLICY.md` for source selection and evidence boundaries.

## Important limits

This is a deterministic quality gate, not a full Russian morphology engine or an authoritative dictionary. A source flag must be set only after a human or trusted ingestion process actually verifies the word. Heuristic clue scores cannot prove semantic uniqueness; editorial review remains mandatory. Existing legacy records are not automatically promoted by this module.

## Production audit

Run `npm run audit:lexicon` from `scanword-engine/` to produce accepted/pending/rejected counts and review-warning totals for the existing dictionary. Legacy records without explicit verified source metadata and editorial approval remain pending; this is intentional and prevents an unsafe automatic promotion.

## Curated batch audit

Run `npm run audit:curated` from `scanword-engine/`. The current two candidate batches contain 251 records: 249 remain pending source verification and two are rejected because their answers exceed the 11-letter limit (`СОЛНЦЕЗАЩИТА`, `ОГНЕТУШИТЕЛЬ`). No candidate is automatically admitted to generation. The audit also preserves missing lexical meanings as review warnings rather than inventing definitions.

## Frequency-corpus evidence

The two curated batches are cross-checked against the pinned DetCorpus 50,000-lemma frequency list (CC0-1.0; source blob `d5f2859aeadb6d8fb2db3846bb78b7bfd3e4aef4`). Exact lemma matching after Е/Ё folding found 236 of 251 candidates; 15 are absent from this top-50,000 list. Of the 249 length-valid candidates, 235 are found and 14 are not found. The two overlength records have different corpus outcomes: `ОГНЕТУШИТЕЛЬ` is present, while `СОЛНЦЕЗАЩИТА` is absent. Each candidate now carries `frequency_evidence` with the corpus lemma and frequency metrics, or an explicit `not_found_in_top_50000` status.

This is corpus-attestation evidence only: presence in a frequency corpus does not independently prove dictionary normativity, spelling, meaning, or clue correctness. Absence does not prove a word is invalid. The lexical-source gate remains separate, so the 249 candidates stay pending and none is promoted automatically.

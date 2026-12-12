# Lexicon-to-generator integration contract

## Ownership boundary

The Lexicon & Clue Engine owns lexical correctness, clue quality, source traceability, editorial approval and review status. It does not own grid geometry, word placement, crossing resolution, topology, difficulty layout or board validation.

The existing production dictionary parser remains the downstream compatibility boundary.

## Conversion flow

1. Raw or curated records enter `auditProductionLexicon`, `auditCuratedBatches` or `prepareLexicon`.
2. `prepareLexicon` separates records into:
   - `accepted`: all production gates passed;
   - `pending`: structurally valid but missing one or more review/eligibility requirements;
   - `rejected`: structurally invalid or duplicate.
3. `toGeneratorDictionary(audit)` accepts only an audit result with an `accepted` array.
4. `toGeneratorEntry(record)` re-runs the complete lexicon validator. It does not trust a caller-supplied `eligibleForGeneration` flag.
5. The converted entries are passed to the existing `prepareDictionary` parser. The integration test asserts that a fully approved record survives this parser without errors.

## Field mapping

| Lexicon record | Production dictionary field |
|---|---|
| `answer` | `answer` |
| `clue` / `question` | `question` |
| `clueShort` | `clueShort` |
| `difficulty` | `difficulty` |
| `partOfSpeech` | `partOfSpeech` |
| `tags` | `tags` |
| `logic` | `logic` |
| `type` | `type` |
| `imageKey` | `imageKey` |
| `image` | `image` |

Source citations, reviewer audit metadata, meaning text and editorial workflow fields remain in the lexicon/review layer. They are intentionally not copied into the runtime generator entry.

## Fail-closed rules

- Pending and rejected records never enter the generator dictionary.
- Only records with content-safety status `approved` can be converted; `pending`, `rejected` and invalid states fail closed.
- A fabricated eligibility boolean cannot bypass validation.
- Missing meaning or difficulty prevents production eligibility.
- Source evidence must independently cover spelling and meaning and include a traceable article reference, reviewer and timestamp.
- The production parser remains responsible for its own final schema validation.
- No generator geometry or board constraints are changed by this adapter.

## Verification

Run `npm test` from `scanword-engine/`. The integration test constructs an approved lexicon record, converts it, then passes the converted entry through `prepareDictionary` and asserts zero parser errors.

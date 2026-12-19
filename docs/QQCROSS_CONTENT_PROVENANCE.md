# QQCross scanword content provenance

## Current production content

The production file `data/scanword-dictionary.json` contains 2,536 source records after this change:
- 2,289 pre-existing records, retained without rewriting their wording or deleting rejected legacy data;
- 247 additions from the two QQCross curated batches.

The 247 additions are **editorially reviewed**, not independently certified by a lexicographic authority. Their original `validation` objects are retained on each record. The engine exposes `validationStatus`, `provenance`, `sourceNote`, `category`, `tags`, and `difficultySource` to downstream consumers.

## Added datasets

| Dataset | Original records | Integrated | Held / excluded |
|---|---:|---:|---:|
| `qqcross_scanword_curated_001` | 78 | 77 | 1 |
| `qqcross_scanword_curated_002` | 173 | 170 | 3 |
| **Total** | **251** | **247** | **4** |

The source batches are retained unchanged at:
- `data/scanword-curated-batch-001.json`
- `data/scanword-curated-batch-002.json`

Their source-basis metadata cites the QQCross legacy bank as a deduplication baseline and the Digital Pushkin Lab Russian frequency list (CC0-1.0) as a frequency reference. The candidate wording itself was manually curated; the frequency list is not copied into the answer bank.

## Exclusions

- `СОЛНЦЕЗАЩИТА` and `ОГНЕТУШИТЕЛЬ` have 12 letters and remain outside production because the current engine contract permits 2–11 letters.
- `УКЛЮЧИНА` is a rare specialist term and remains held because the batch's own note calls for a separate dictionary check.
- `ШВЕЙКА` is a colloquial/possibly regional label for a sewing workshop and remains held until its lexical status and clue precision are checked.

These four records remain in their original source batches and were not deleted.

## Automated checks performed before integration

- 251 source records were inspected.
- 249 met the 2–11 letter answer constraint; 2 exceeded it.
- 251 had complete editorial check metadata and non-empty category/difficulty fields.
- No normalized answer duplicated the existing production bank or another curated record (Е/Ё folded for lexical identity).
- No normalized clue duplicated the existing production bank or another curated clue.
- No candidate clue was shorter than 18 characters or longer than 100 characters.
- Two rare/uncertain candidates were held back despite passing the batch's own editorial flags.

These are structural and consistency checks. They do not prove that every clue is semantically perfect or constitute a human lexicographic certification. The legacy bank still has an editorial backlog: the current audit flags 487 source clues shorter than 18 characters (484 runtime review warnings after image/logic exemptions) and 13 clues longer than 110 characters. These remain review warnings rather than automatic deletions. The remaining production dictionary is still subject to ongoing semantic review.

## Current production audit snapshot

The CI audit of the integrated production dictionary reports:
- 2,536 raw source records;
- 2,458 valid answer/clue variants;
- 2,274 playable unique answers;
- 78 rejected records (71 length violations, 6 function-word clues and 2 answer-leakage codes; reason totals overlap);
- 161 repeated-answer groups representing 184 additional answer variants;
- zero suspicious repeated clue groups (one shared generic image prompt group is allowed because image assets differ);
- 487 raw clues shorter than 18 characters, of which 484 trigger runtime review warnings after image/logic exemptions;
- 13 clues longer than 110 characters.

The 2,274 playable unique answers are the current engine-accepted count, not a count of independently verified entries and not 10,000. The 247 new entries are editorially reviewed, while the 2,289 legacy records remain explicitly `legacy_unverified`. The target of 10,000 verified entries is not yet met.

## Difficulty and category mapping

Curated labels are mapped without changing the displayed answer:
- `лёгкая` → 2
- `средняя` → 3
- `сложная` → 4

Each addition receives its category as a `tags` entry so the existing CSP/scoring path can use topic diversity. The engine marks supplied values as `difficultySource: "editorial"`; missing legacy difficulty values remain heuristic and are marked `heuristic`.

## License and reuse

The curated batch metadata references the Digital Pushkin Lab frequency list under CC0-1.0 for frequency guidance only. The batch entries are manually written QQCross content. The separate `data/russian-words-100000.json` and `data/russian-words-common-25000.json` files are candidate lexicons, not approved scanword clues, and must not be bulk-imported into production without separate linguistic, semantic, deduplication and license review.

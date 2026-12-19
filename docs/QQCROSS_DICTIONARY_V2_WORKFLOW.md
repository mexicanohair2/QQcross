# QQCross Dictionary v2 workflow

## Purpose

This is an editorial master and quarantined candidate-intake path. It does not replace the live production array at `data/scanword-dictionary.json` and does not change the game loader.

## 15-gate verification model

`schemas/dictionary-entry-v2.schema.json` and `scripts/validate_dictionary_v2.py` require explicit evidence for:
1. word existence;
2. orthography;
3. lemma;
4. part of speech;
5. meaning;
6. length;
7. category;
8. difficulty;
9. definition;
10. clue quality;
11. ambiguity;
12. duplicates;
13. license and provenance;
14. generator compatibility;
15. independent editorial review.

A record may be marked `verified` only with all 15 checks true, independent reviewer approval, known licensing, assigned difficulty and part of speech, and reviewed generator compatibility. A structural validator PASS checks declared evidence and consistency; it does not itself prove meaning, clue quality, or license interpretation.

## OpenRussian source

The source registry and assessment record OpenRussian as CC BY-SA 4.0 with attribution and ShareAlike obligations. It is approved only for lexical/headword discovery and morphology/spelling/part-of-speech cross-checking. It does not supply QQCross-ready Russian definitions or clues.

The official data page linked to a current TogetherDB public database on 2026-12-17. No current export is included in this repository. Do not claim a candidate count or freshness until an actual dated export is downloaded and checksummed. Do not use the older checked-in CSV backups as a current snapshot.

## Quarantined intake adapter

`scripts/import_openrussian_candidates.py`:
- accepts noun, verb and adjective TSV exports with a `bare` headword column;
- records export date, SHA-256, source table, filename and row locator;
- preserves duplicate headword rows with stable IDs;
- filters malformed/non-Cyrillic, one-letter and overlength records;
- deliberately does not copy English/German translations;
- creates no Russian definitions or clues;
- writes only a `quarantined_candidate_intake` JSONL and manifest;
- explicitly marks `production_imported=false` and `semantic_certification=false`.

A current source export is still required before the adapter can produce any real candidate count. Every imported row remains a candidate until it receives independent lexical, semantic, clue, license and generator review.

## Running checks

```sh
python -m json.tool schemas/dictionary-entry-v2.schema.json > /dev/null
python -m unittest discover -s tests -p 'test_*.py' -v
```

GitHub Actions runs these checks on relevant pull requests. Production data is not changed by the v2 intake or validator.

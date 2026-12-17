# QQCross — OpenRussian source assessment

- Date: 2026-12-13
- Decision: **approved with conditions for lexical and morphological cross-checking only**
- Production impact: none; no dictionary rows imported.

## 1. Rights evidence

The repository `Badestrand/russian-dictionary` is published with an explicit CC BY-SA 4.0 license:
- GitHub repository metadata reports SPDX `CC-BY-SA-4.0`.
- The repository contains a `LICENSE` file with the Creative Commons Attribution-ShareAlike 4.0 International legal text.
- The README explicitly says the data may be used under that license.

This is materially stronger than A01's two source repositories, for which no license was established.

The license is not unrestricted public-domain data. Reuse requires appropriate attribution, a link to the license, disclosure of modifications, and ShareAlike treatment for adapted material. Review the legal code before distribution: https://creativecommons.org/licenses/by-sa/4.0/legalcode

## 2. Dataset lineage and freshness

The OpenRussian README says the data comes from various sources, including Wiktionary, plus corrections and additions by the OpenRussian team and users. It directs developers to a TogetherDB database export and explicitly describes the CSV files committed to GitHub as outdated backups.

Therefore:
- The repository license evidence is accepted for the dataset as published by its maintainers.
- The old repository CSVs are not approved as the current ingestion snapshot.
- Any future import must record export timestamp, table, file checksum, and version.
- Keep upstream attribution and do not claim QQCross independently audited all upstream contributor rights.
- Do not use sentence or audio fields from this assessment; their provenance and terms require separate checks.

## 3. What the inspected data can and cannot provide

The checked CSV headers expose:
- nouns: bare headword, accent form, English/German translations, gender and declension forms;
- verbs: headword, aspect, partner, imperative, past and present/future forms;
- adjectives: headword, translations, comparative/superlative and inflection forms;
- others: headword and translations.

The samples confirm that these tables are useful for candidate discovery, spelling/morphology checks and part-of-speech cross-checks. They do **not** provide Russian definitions or ready-made QQCross clues. English/German translations must not be copied into Russian clue fields or treated as Russian semantic verification.

The sample also demonstrates why mechanical filtering is required: tables contain function words and entries unsuitable for scanword answers. Inclusion in OpenRussian is not equivalent to suitability for QQCross.

## 4. QQCross import policy

Permitted next step:
1. Obtain a dated current export from the TogetherDB source.
2. Store the original export in a quarantined source snapshot, not in production.
3. Preserve original headword, table, row locator, export timestamp and checksum.
4. Normalize for comparison only; never discard the original spelling or source row.
5. Filter out one-letter/function-word entries and entries that fail the QQCross lexical rules.
6. Cross-check lemma and part of speech; do not infer a clue from translations.
7. Obtain Russian meanings from separately documented admissible references or write an original clue after a reliable semantic review.
8. Apply the source attribution and CC BY-SA 4.0 requirements to redistributed adapted dictionary data.
9. Keep source-derived data and independently authored QQCross clues in distinct fields with separate provenance.

Blocked until a current export is actually retrieved:
- importing a bulk candidate batch;
- reporting any candidate counts from the live OpenRussian database;
- claiming current completeness or update freshness;
- promoting entries to `verified`.

## 5. Attribution record

Suggested attribution line:

> OpenRussian Dictionary Data, https://github.com/Badestrand/russian-dictionary, licensed under CC BY-SA 4.0. QQCross modifications, if any, are identified separately.

License: https://creativecommons.org/licenses/by-sa/4.0/

This is an operational source assessment, not legal advice. Before distributing a substantial adapted database, verify the precise ShareAlike scope and attribution presentation for QQCross's distribution model.


## 6. Quarantined intake adapter

Implemented:
- `scripts/import_openrussian_candidates.py`
- `tests/test_import_openrussian_candidates.py`

The adapter accepts dated noun, verb and adjective TSV exports; computes SHA-256 for each input file; records table and row locators; preserves repeated headword rows rather than silently deduplicating them; filters non-Cyrillic, one-letter and overlength records; and writes a candidate-only JSONL plus a manifest.

It intentionally does not copy English/German translations, create Russian definitions, generate clues, certify meanings, or write to production. All output is explicitly marked `quarantined_candidate_intake`.

CI run #9 passed after the duplicate-row preservation correction. The test suite contains 16 tests in total. No real OpenRussian export was imported in this stage, so no dataset size or candidate count is claimed.


## 7. Current public database link recheck — 2026-12-17

The official [OpenRussian dictionary-data page](https://en.openrussian.org/dictionary-data) was rechecked on 2026-12-17. Its current TogetherDB link resolves to the public `openrussian_public` database at:

- https://app.togetherdb.com/db/fwoedz5fvtwvq03v/openrussian_public

The previous registry URL used a different database identifier and is now stale. The machine-readable source registry has been updated to the currently linked public database. The official page states that dumps are freshly produced nightly and confirms the CC BY-SA terms. The public database page exposes tables including `words`, `nouns`, `verbs`, `adjectives`, and `words_forms`.

**Important:** this is a source-location recheck only. No table export was downloaded, no export date or checksum is claimed, and no OpenRussian records have been imported. The existing ingestion gate remains: obtain the actual CSV export, record its date, table, filename and SHA-256, then run the quarantined intake adapter. Definitions, QQCross clues, semantic certification and generator suitability remain separate review tasks.

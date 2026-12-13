# OpenRussian source evaluation — 2026-12-13

## Decision

**Do not bulk-import OpenRussian into QQCross at this stage.** It is a useful research and lexical cross-check source, but the currently inspected evidence does not establish a safe, reproducible, row-attributed dataset for QQCross production.

## Evidence verified

### Official live data page

URL: https://en.openrussian.org/dictionary-data

The current official page states:

- The database contains words, translations and declensions.
- The live dump is freshly produced every night.
- The database combines publicly available data and user contributions.
- The page states CC BY-SA and expressly allows commercial use with attribution and same-license publication of modifications.
- It lists Tatoeba, Wiktionary, Dicipedia, Starling and Shtooka as source families.
- Audio samples are not included as open data; only links are present.

The official page does not specify the CC BY-SA version in the displayed grant. It also does not provide a complete row-level rights map for all upstream source families.

### Maintained GitHub backup

Repository: https://github.com/Badestrand/russian-dictionary

Inspected files:
- `LICENSE`: Creative Commons Attribution-ShareAlike 4.0 International.
- `README.md`: says the data originates from various sources including Wiktionary, plus team and user contributions; says sentences are from Tatoeba and the sentences table contains Tatoeba IDs and contributor usernames.
- The README explicitly warns that the CSV files are outdated and retained only as a public backup.

The latest commit returned by the repository's commit history was:
- Commit: `50e210c4803237779cb562bc1abcea529066031c`
- Date: 2021-08-09
- Message: `Update README.md`

The backup's CSV files therefore must not be treated as a current nightly dump. GitHub's object SHAs are not substituted for SHA-256 checksums of downloaded data.

## Rights and provenance gaps

1. **Live dump license version:** official page says CC BY-SA but does not show the version; the old backup's CC BY-SA 4.0 LICENSE does not by itself prove the current live dump has the identical grant.
2. **Upstream permissions:** OpenRussian lists multiple upstream source families. The displayed aggregate license is useful evidence but does not by itself document every upstream permission and exception.
3. **Record-level provenance:** Tatoeba sentence rows are described as having IDs and contributor names. Equivalent complete provenance for every lexical field/row has not been demonstrated.
4. **ShareAlike compatibility:** CC BY-SA allows commercial reuse, but adaptations and database-rights obligations may require redistributing the adapted material under compatible ShareAlike terms. QQCross must not silently fold such material into a closed production dictionary.
5. **Data quality:** OpenRussian itself notes user contributions and evolving data. Its own README warns that the static CSV backup may contain artifacts and is outdated.

## QQCross handling

- Keep OpenRussian in `REVIEW_REQUIRED` status.
- Use only for manual lexical fact-checking where the exact entry can be traced and no protected definition or clue text is copied.
- Do not use the stale GitHub CSV backup as a candidate corpus.
- Do not import sentences, audio links, media or third-party examples into QQCross.
- Do not mark any OpenRussian-derived record as production-approved until the current live export's exact license/version, immutable snapshot checksum, source-row provenance, attribution notice and ShareAlike distribution design are documented and reviewed.
- Keep any future candidate shard physically separate from `data/scanword-dictionary.json`.

## Next evidence required

A current live export must be captured with:
- retrieval timestamp and immutable source snapshot/version;
- SHA-256 checksum for every exported table;
- table/column inventory;
- per-row source identifiers and attribution fields;
- current license notice/version covering the live export;
- an explicit compatibility decision for distributing a separate ShareAlike-derived shard alongside QQCross.

No live export was downloaded in this audit, no candidate words were created from OpenRussian, and no production data was changed.

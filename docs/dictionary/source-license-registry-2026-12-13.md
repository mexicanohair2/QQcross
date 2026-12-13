# QQCross dictionary source-license registry — 2026-12-13

This registry separates sources suitable for research from sources cleared for production ingestion. A public download or a stated open license does not remove attribution, share-alike, third-party-content, database-rights, or provenance obligations. This document is a technical rights inventory, not legal advice.

## Source decisions

| Source | Published rights statement | Intended use | Current decision | Unresolved conditions |
|---|---|---|---|---|
| OpenRussian dictionary data | The provider states that its full database is CC BY-SA, permits commercial use, and requires source attribution and publication of modifications under the same license. Audio samples are excluded and only links are present. | Candidate lexical discovery, translations/declensions as corroborating lexical evidence; do not copy clue text. | `REVIEW_REQUIRED` before production. | Exact CC BY-SA version and database-level scope must be recorded from the downloaded dump/version. The dump aggregates several upstream sources and user contributions; preserve per-record source attribution where available. Assess whether a ShareAlike-derived dictionary shard can be distributed separately from the main QQCross content. Exclude audio/media. |
| RuWordNet | The same official page says the thesaurus is distributed for non-commercial use and separately says CC BY-SA 4.0. | Sense relations and semantic cross-checking only. | `QUARANTINE_CONFLICTING_TERMS`. | Do not download, derive, or ship data until the maintainer resolves the apparent conflict between the non-commercial statement and CC BY-SA 4.0. Obtain a written clarification of the controlling grant and permitted commercial use. |
| Russian Wiktionary | Wiktionary copyright policy states entry text is dual-licensed CC BY-SA 4.0 and GFDL; external third-party materials may carry different terms. | Sense discovery and lexical corroboration; independently author QQCross clues. | `REVIEW_REQUIRED_PER_PAGE`. | Retain article revision URL/history and contributor attribution where required. Exclude media, quotations, and externally sourced material unless its separate rights are cleared. If adapting entry text or a database selection, comply with the applicable ShareAlike/GFDL conditions; do not merge blindly into a closed database. |
| `quadripartite/RussianWordlist` | No repository license metadata or root LICENSE was found in the inspected repository snapshot. | None for production ingestion. | `QUARANTINE_UNKNOWN`. | Obtain explicit permission or a valid license grant. |
| `kseniaherself/russian-dictionary` | No repository license metadata or root LICENSE was found in the inspected repository snapshot. | None for production ingestion. | `QUARANTINE_UNKNOWN`. | Obtain explicit permission or a valid license grant. |

## Verified public statements and links

1. OpenRussian dictionary data: https://en.openrussian.org/dictionary-data
   - Current official page says the dump is refreshed nightly and combines publicly available data with user contributions.
   - States CC BY-SA, commercial use, attribution, and same-license publication of modifications, but does not state the version on that page.
   - Lists upstream data sources including Tatoeba, Wiktionary, Dicipedia, Starling, and Shtooka.
   - Explicitly excludes audio samples from the open database.
2. OpenRussian maintained GitHub backup: https://github.com/Badestrand/russian-dictionary
   - Repository LICENSE is CC BY-SA 4.0.
   - README says its CSV files are outdated and only retained as a public backup.
   - The latest commit in the inspected repository history is 50e210c4803237779cb562bc1abcea529066031c (2021-08-09); therefore this backup is not a suitable current bulk-import snapshot.
2. RuWordNet: https://www.ruwordnet.ru/en
   - Describes its thesaurus and size.
   - Contains both a non-commercial distribution statement and a CC BY-SA 4.0 statement; this inconsistency is deliberately unresolved.
3. Wiktionary copyright policy: https://en.wiktionary.org/wiki/Wiktionary:Copyrights
   - States dual licensing of original entry text under CC BY-SA and GFDL.
   - Warns that embedded external material may carry separate terms.
4. CC BY-SA 4.0 deed: https://creativecommons.org/licenses/by-sa/4.0/
   - Commercial sharing/adaptation is allowed subject to attribution and ShareAlike conditions.

## Production ingestion gate

A source may move to `APPROVED_FOR_INGESTION` only when all of the following are recorded:

- Exact source URL, dump/version/date, checksum, and retrieval timestamp.
- Exact license identifier/version and applicable database rights statement.
- Per-record provenance sufficient to identify the upstream source.
- Attribution text and required license link.
- Whether modifications/adaptations must be distributed under ShareAlike and the intended QQCross distribution is compatible.
- Third-party materials and excluded assets are filtered.
- A reviewer signs off on commercial-use compatibility.

Until then, lexical candidates from that source remain separate and cannot receive production-export status. A word's factual existence may be checked against a source without copying that source's protected definition or clue text; QQCross clue wording must be independently authored and separately reviewed.

## Immediate implementation decision

- Do not use the two unlicensed A01 source repositories for production ingestion.
- Do not treat RuWordNet as commercially cleared while its own page contains conflicting terms.
- OpenRussian is the strongest next research source found, but not cleared for bulk import. Its old GitHub CSV backup is stale; the current live dump has a generic CC BY-SA statement while the maintained backup specifies 4.0. Current-dump version, row-level upstream provenance, upstream permissions, and ShareAlike compatibility must be established first.
- Keep candidate shards and production dictionary physically/logically separate until the licensing gate is satisfied.

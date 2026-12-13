# QQCross — source licensing audit 001

- Date: 2026-12-13
- Scope: two upstream repositories recorded in candidate batch A01 provenance.
- Purpose: determine whether the candidate pipeline can mark these sources as licensed for redistribution.
- Result: **blocked / unknown** for both repositories. No legal clearance is inferred from public visibility.

## Repository evidence

| Source | GitHub API `license` field | Root contents | README disclosure | Disposition |
|---|---|---|---|---|
| https://github.com/quadripartite/RussianWordlist | `null` | `.gitignore`, two word-list files, `README.md`; no `LICENSE` file present in the returned root listing | Describes an approximately 100,000-wordform frequency list derived from corpus data; no license terms or underlying corpus inventory stated | `unknown`; do not redistribute copied list data |
| https://github.com/kseniaherself/russian-dictionary | `null` | `README.md`, grammar tags, lexeme/wordform TSVs, `odict.csv`, processing script; no `LICENSE` file present in the returned root listing | Says generated files are derived from `odict.csv`; no license terms or origin/license of `odict.csv` stated | `unknown`; do not redistribute copied lexeme/wordform data |

Evidence was read through GitHub repository metadata and root contents endpoints on 2026-12-13. The API's `license: null` means GitHub did not identify a repository license. The root listings do not show a LICENSE file. The README files do not state a license. This is not a legal determination that no separate permission exists; it is a failure to establish permission from the inspected materials.

## Consequences for QQCross

1. A01's automatic-intersection provenance currently points to these two repositories and records their blob SHAs. The candidate records must remain non-production.
2. Do not change `license_status` from `unknown` to an open-source license based on the repositories being public or forkable.
3. Do not copy their lists, lexeme tables, wordform tables, or derived records into an approved QQCross dataset unless the rightsholder supplies explicit compatible terms or a qualified review establishes a valid basis.
4. Candidate words may be independently re-sourced through clearly licensed dictionaries and authoritative lexical references, recording the exact edition/article and relevant license/terms. The word itself and a newly written clue should be kept separate from copied dictionary text.
5. The A01 R1/R2/R3 editorial work does not resolve source licensing. R1's frequency lookup and R2/R3 clue review cannot grant redistribution rights.

## Pipeline rule

- Preserve the original source URL, exact blob SHA, file name, and record locator for auditability.
- Store `license: "unknown"` and `license_status: "unknown"` while terms are not evidenced.
- The v2 schema already allows `unknown` for candidates and blocks `verified` entries from using `license_status: "unknown"`.
- Keep `license_and_provenance` false until the specific data source and the right to use the relevant material are established.
- Never treat GitHub's ability to display or fork a public repository as a content license.

## Next admissible actions

- Replace the two unlicensed list sources in future batches with sources that publish clear, compatible terms.
- Re-source any A01 word retained for QQCross, one lemma at a time, without copying definitions or clue text.
- Ask source maintainers for written permission if retaining derived data from these repositories is important.
- Keep existing A01 candidate files and their provenance intact; quarantine rather than silently deleting or relabelling them.

## Limitations

This is a repository-metadata and README audit, not legal advice. A repository-level license field can fail to capture file-specific or upstream data rights. The `odict.csv` origin and the underlying corpora used by RussianWordlist remain unresolved.

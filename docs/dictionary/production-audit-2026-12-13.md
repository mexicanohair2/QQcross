# QQCross Dictionary Production Audit — 2026-12-13

## Scope and reproducibility

- Repository: `mexicanohair2/QQcross`
- Branch: `dictionary-audit-2026-12-13`
- Source file: `data/scanword-dictionary.json`
- Source blob SHA: `d675534f649190012fcdcd8ecf114242251073d5`
- Method: parse the exact production JSON; normalize answers with uppercase Cyrillic and Ё→Е; count records, unique normalized answers, lengths, duplicate groups, and selected structural flags.
- This is a structural audit, not a linguistic certification. No answer or clue was upgraded to `verified`.

## Measured baseline

| Metric | Result |
|---|---:|
| Production records | 2,289 |
| Unique normalized answers (Ё→Е) | 2,103 |
| Duplicate normalized answer groups | 163 |
| Excess rows within duplicate groups | 186 |
| One-letter answers | 32 |
| Rows marked `logic: true` | 709 |
| Generic image prompt clues (`Что изображено…`) with imageKey | 46 |
| Rows with identical `clue` and `clueShort` | 2,238 |
| Rows missing answer/clue/clueShort | 0 |

### Answer length distribution

| Length | Rows |
|---:|---:|
| 1 | 32 |
| 2 | 19 |
| 3 | 87 |
| 4 | 227 |
| 5 | 404 |
| 6 | 425 |
| 7 | 382 |
| 8 | 299 |
| 9 | 192 |
| 10 | 100 |
| 11 | 83 |
| 12 | 39 |

## Findings and interpretation

1. **Duplicate answers must not be blindly deleted.** The 163 normalized duplicate groups contain 186 excess rows. Many are useful alternate clue/image variants. Reconciliation must preserve distinct clue content and source metadata, while distinguishing exact duplicate rows from valid answer variants.
2. **32 one-letter entries are present.** They are currently represented as letter-logic clues. They are unsuitable for ordinary answer slots under the current QQCross content rules and should be isolated from the ordinary crossword candidate pool, not silently deleted from the source.
3. **The `logic` flag needs a consumer audit.** It appears on 709 rows, not just the 32 one-letter entries. Its exact runtime semantics must be established before changing or filtering it.
4. **46 image entries use generic clue text.** The image asset may disambiguate the answer at runtime, but this audit does not verify asset resolution or image-to-answer correctness.
5. **The short-clue field is often duplicated.** 2,238 rows have `clue === clueShort`. This is not automatically wrong, but it means the short variant is not providing a distinct compact clue for most rows.
6. **The intended scanword filters must remain separate from the lexicon.** Keep long words in the general dictionary; apply ordinary 2–5-letter and special 11-letter pools only in generator compatibility filtering. The 39 twelve-letter rows are not to be deleted on length alone.
7. **No linguistic claims are certified by this report.** Spelling, lemma, POS, definition accuracy, clue uniqueness, source provenance, and license status require their own evidence.

## Inherited candidate checkpoint (not re-counted from raw candidate files in this audit)

The latest saved progress record reports:
- Candidate inventory: 723 unique normalized answers.
- Net-new candidates vs production: 358.
- Latest small batch: 14 new unique candidates plus 9 clue-enrichment candidates.
- Lexically certified new words: 0.
- Editorially certified new entries: 0.
- Production changes: none.

A01-R1/R2/R3 reports also retain all 53 records in `needs_review`; R3 is a mechanical clue lint only, not semantic certification. The initial A01 source license remains unresolved according to the saved editorial reports.

## Immediate technical priorities

1. Inspect every consumer of `logic`, `imageKey`, `clue`, and `clueShort` before proposing schema changes.
2. Build a deterministic reconciliation utility that emits exact-duplicate rows, answer-variant groups, and retained clue variants separately.
3. Add a compatibility view/filter for normal 2–5-letter answers and the special 11-letter pool without deleting long lexemes from the general dictionary.
4. Quarantine one-letter logic entries from ordinary scanword slots.
5. Resolve source provenance and license metadata before any candidate is promoted or distributed.
6. Resume lexical/editorial review only after candidate source files are reconciled against this exact production blob.

## Safety boundary

This audit was committed only to the isolated branch `dictionary-audit-2026-12-13`. The `main` branch, production JSON, and live game data were not modified.


## Reconciliation with the earlier engine audit document

The older `docs/QQCROSS_DICTIONARY_AUDIT.md` describes an earlier source snapshot on `feature/qqcross-scanword-engine` and reports 2,287 raw records, 2,032 accepted unique answers, 2,214 valid variants, and 46 picture records. That snapshot is not the current `main` production blob audited above. The current `main` file is 2,289 rows at blob `d675534f649190012fcdcd8ecf114242251073d5`.

The earlier document's engine rules remain useful context: the normalizer retains variants separately from one representative per answer; the CSP restricts two-letter answers to a curated set; and the engine rejects one-letter and over-11-letter entries from playable slots. These rules do not certify lexical correctness. The earlier audit's figures must not be mixed with the current-main baseline or presented as a fresh run against the current blob.

The 2,238 identical `clue`/`clueShort` rows in this audit are field-level duplication, not proof of duplicate answer records. The 46 generic image prompts are expected to repeat when each has a distinct image asset key; actual image asset resolution still requires runtime verification.


## Source-license spot check for inherited A01 candidates

The A01 candidate CSV identifies two upstream repositories:
- `quadripartite/RussianWordlist` — GitHub repository metadata reports no declared license (`license: null`); the root listing contains no `LICENSE` file; its README describes the corpus but grants no reuse terms.
- `kseniaherself/russian-dictionary` — GitHub repository metadata reports no declared license (`license: null`); the root listing contains no `LICENSE` file; its README describes generated lexeme/wordform files but grants no reuse terms.

This does not prove that the authors prohibit reuse; it means no explicit license grant was located in the checked repository metadata, root files, or README. Therefore, the A01 records derived from these sources must retain `license_status=unknown` and remain quarantined from production export until permission or a valid license is established. Do not treat public GitHub visibility as a license. The check is limited to repository metadata, root directory listings, and README files; nested files or external author statements were not exhaustively audited.


## Independent dictionary-only CI execution — 2026-12-13 16:34 UTC

A dedicated GitHub Actions workflow was added at `.github/workflows/dictionary-audit.yml`. It runs the existing production audit script independently of the full scanword-engine unit suite and uploads a machine-readable artifact. This prevents unrelated topology/CSP failures from suppressing dictionary diagnostics.

- Workflow run: https://github.com/mexicanohair2/QQcross/actions/runs/49134882595
- Result: **success**
- Artifact: `qqcross-production-dictionary-audit` (1,872 bytes)
- Source: `data/scanword-dictionary.json` from the workflow checkout on branch `dictionary-audit-2026-12-13`.

### Runtime validator results

| Metric | Result |
|---|---:|
| Raw production records | 2,289 |
| Valid runtime variants | 2,211 |
| Playable unique answers | 2,027 |
| Rejected records | 78 |
| Duplicate answer groups among valid variants | 161 |
| Duplicate variant records | 184 |
| Duplicate question groups across different answers | 1 |
| Safe shared picture-prompt groups | 1 |
| Suspicious cross-answer duplicate question groups | 0 |
| Image records | 46 |
| Logic-tagged raw records | 709 |
| Short clues under 15 characters | 266 |
| Long clues over 110 characters | 13 |
| Empty answers / clues | 0 / 0 |
| Invalid answer characters | 0 |

Rejection breakdown:
- 71 entries outside the runtime 2–11-letter range (32 one-letter and 39 overlength).
- 6 function-word filler clues.
- 2 answer-leakage cases.

Runtime warning counts:
- 184 duplicate answer variants retained as warnings.
- 0 duplicate question warnings.
- 265 short-question review warnings.

### Important reconciliation of duplicate metrics

The earlier raw normalization-only count (2,103 distinct keys, 163 duplicate groups, 186 excess rows) includes every raw row before runtime validation. The CI validator count (2,027 playable unique answers, 161 duplicate groups, 184 duplicate variants) excludes invalid records and uses the actual production validator's rules. These are different measurement scopes, not conflicting runs. For playable content, use the CI runtime metrics above.

### What this proves — and does not prove

The dictionary-only workflow completed successfully and its report was uploaded. It proves that the production audit script executes independently and consistently against the branch checkout. It does **not** certify semantic correctness, normative spelling, source licensing, or editorial quality of the 2,027 runtime-accepted answers. No records were promoted to `verified`.


## A01-R3 source reconciliation against Library checkpoint

The full `QQCross_dictionary_A01_editorial_review_R3.csv` was located and read from the Library (53 data rows; 56 lines including header/metadata).

- All 53 entries remain `needs_review`.
- All 53 have `external_dictionary_check=not_completed`.
- All 53 have `semantic_status=not_verified`.
- 52 rows have `mechanical_lint=no_mechanical_flags`.
- 1 row (`чай`) has `answer_root_in_derived_form`; this is a lexical-root/clue wording flag, not proof the answer itself is invalid.
- No R3 row is eligible for `verified` or production integration based on this file.

The R3 sheet contains a proposed clue for each answer, but the proposals remain editorial drafts. The most material unresolved ambiguities include `дело`, `жизнь`, `день`, `лицо`, `мир`, `земля`, `машина`, `история`, `голос`, `путь`, and `язык`, where the answer has multiple dictionary senses and the proposed clue must select one sense unambiguously.

This is consistent with the earlier R2 internal review: R2 was not independent external dictionary verification. R3's clean mechanical lint on 52 rows must not be interpreted as semantic acceptance.

### Reconciliation outcome

The production audit branch now has:
1. A reproducible raw/ runtime audit of the production dictionary.
2. A dedicated dictionary-only CI workflow, successfully executed.
3. A preserved record of unresolved source-license status for A01.
4. An explicit reconciliation of all 53 R3 records and their non-verified statuses.

No production data was modified and no candidate status was upgraded.


## Source registry linkage

The source-license decision matrix is maintained separately in `docs/dictionary/source-license-registry-2026-12-13.md`. It distinguishes:
- OpenRussian: promising CC BY-SA source, but exact dump/version, upstream attribution and ShareAlike compatibility remain to be resolved.
- RuWordNet: quarantined because its official page contains both a non-commercial restriction and a CC BY-SA 4.0 statement.
- Russian Wiktionary: per-page/source review required because third-party material can have separate terms.
- Both A01 GitHub source repositories: quarantined due to no license grant found in the inspected repository snapshot.

This separation prevents the candidate acquisition process from accidentally treating all publicly reachable word lists as production-cleared.

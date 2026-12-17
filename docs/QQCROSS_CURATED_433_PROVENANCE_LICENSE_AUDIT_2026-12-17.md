# QQCross curated 433 — provenance and licensing inventory

Date: 2026-12-17  
Branch reviewed: `nexus/dictionary-curated-batch-003`  
Reviewed PR head: `453e8ef5e7c7d328e84e5d929ca95e8d3d6b7924`  
Scope: all 433 records in curated batches 001–015.

## Executive result

This is a structural metadata inventory, not a legal opinion and not an independent lexical certification.

- 433/433 records have status `editorial_reviewed`.
- 0/433 records have a dedicated record-level source URL/identifier field.
- 0/433 records have a record-level licence field.
- 0/433 records have a record-level provenance field.
- 433/433 records have `validation.source_note`, but most notes describe editorial handling rather than traceable source evidence.
- 6/433 notes contain external URLs. These support particular clue/word statements only; none establishes the licence for the curated record or its clue text.
- No record is eligible for promotion to V2 `verified` on this inventory.

## Batch metadata shape

| Batches | Records | Top-level `source_basis` | Assessment |
|---|---:|---|---|
| 001–002 | 251 | Present | Names the legacy dictionary as a deduplication baseline and Digital Pushkin Lab frequency list as a frequency reference. The latter declares CC0-1.0, but its stated use is frequency ranking, not proof that each curated record or clue was sourced from it. |
| 003–007 | 70 | Present | Lists legacy batches and manual editorial review. It explicitly says manual review is not external lexicographic certification. |
| 008–015 | 112 | Missing | No top-level source-basis declaration. Record-level notes are generic editorial-review statements. |

## Record-level source-note inventory

| Note class | Records | Meaning |
|---|---:|---|
| Batch 001 generic editorial selection | 78 | Says editor selected the record; no external source or licence. |
| Batch 002 generic editorial selection | 172 | Says rare/uncertain terms require separate dictionary checking; no evidence attached to these records. |
| Batch 002 targeted Gramota reference | 1 | `ШВЕЙКА`; supports the corrected meaning only, not licence. |
| Batches 003–015 generic manual editorial review | 179 | Explicitly disclaims independent academic/lexicographic certification. |
| Targeted clue references | 3 | `КАМЫШ`, `БОТИНКИ`, `ДИНОЗАВР`; references support the specific clue formulations, not record-level licensing. |
| Targeted morphology reference | 1 | `ГОЛЬФЫ`; supports the lemma `ГОЛЬФ` and plural form, not record-level licensing. |
| Lexical-hold references | 1 | `НАСТОЛЬЕ`; the found usages do not establish the proposed common-noun meaning. |

The six notes containing URLs are `ШВЕЙКА`, `КАМЫШ`, `БОТИНКИ`, `ДИНОЗАВР`, `ГОЛЬФЫ`, and `НАСТОЛЬЕ`. The `КАМЫШ` note contains two URLs. The `ГОЛЬФЫ` reference supports the lemma and inflection only. The two `НАСТОЛЬЕ` references document why the current candidate evidence does not establish the proposed Russian lexical meaning.

## Structural findings

1. The curated batch format is not uniform: batches 001–007 have `dataset_id`, `version`, `minimum_target`, `batch_number`, `status`, `normalization`, and `source_basis`; batches 008–015 use a smaller `batch_id` envelope and omit `source_basis`.
2. Each record currently exposes only `answer`, `clue`, `length`, `difficulty`, `category`, and `validation`. There are no dedicated record-level fields for source identity, source URL, licence, provenance, checked date, or reviewer identity.
3. A CC0 licence declared for a frequency-list reference does not automatically license the curated answer/clue pairs. The stated usage is frequency reference, and the batches say their content is manually curated.
4. A URL in `source_note` is unstructured evidence. It does not record which claim it supports, source edition/version, access date, quoted/paraphrased status, or applicable reuse terms.
5. The 433 editorial statuses must remain unchanged. This inventory does not provide evidence to upgrade any record to `verified`.

## Required next data-contract work

Do not backfill unknown values with guesses. For each record, the eventual evidence model should separately capture:

- source type and stable source identifier;
- source URL or bibliographic reference;
- exact claim supported (spelling, lemma, definition, clue fact, frequency, etc.);
- source edition/version and access/check date;
- licence identifier and licence URL, or explicit `unknown`;
- provenance of the answer and clue text separately;
- reviewer identity/role and review date;
- evidence status, with unknown licence/source routed to `quarantine` under the project rules.

The batch envelope should be normalised before any bulk import, preserving each existing record and its current status. A schema migration or status promotion requires review of the Dictionary v2 contract and must not be inferred from this report.

## Verification method

- Fetched all 15 JSON batch files from the reviewed branch.
- Parsed each JSON document and enumerated all 433 records.
- Counted statuses, record keys, dedicated source/licence/provenance fields, source-note classes and URLs, and batch-level `source_basis` presence.
- No source records were rewritten during this inventory.

## Decision

**Provenance/licensing gate: NOT PASSED.**  
**Lexical/editorial statuses: unchanged.**  
**Production dictionary: unchanged.**  
**V2 verified promotion: none.**


## Alignment with the current Dictionary v2 contract

Cross-checked against `schemas/dictionary-entry-v2.schema.json` and `scripts/validate_dictionary_v2.py` on branch `nexus/dic-001-evidence-gate` (schema blob `2a5bde4a7e2306a574be90368631065b8b77a65d`; validator blob `d5496c58906db390600a5302716db86713d5e89d`).

The V2 record contract requires, among other fields:

- `source_refs`: a non-empty array; each source requires `name`, absolute `url`, registered `license`, and `record_locator`. Optional `attribution` and `commercial_use` are typed.
- `license_status`: a registered licence identifier, including explicit `unknown`.
- `verification_status`: one of the controlled project statuses.
- `reviewer_status`, `verification_checks`, `generator_compatibility`, and `created_at`.
- For `verified` only: all 16 verification checks must be explicitly true; all 16 matching `verification_evidence` entries must contain `reviewer_id`, timezone-aware `reviewed_at`, and non-empty `evidence_refs`; a separate `certification` object is required; certifier must differ from creator; reviewer status must be `independent_approved`; licence status must match the single licence represented by the source refs; unknown licence is forbidden; generator compatibility must be reviewed.

The current curated batches do not yet provide the required V2 record structure. The existing `validation.source_note` cannot be mechanically mapped to a complete `source_refs` object: it lacks a stable per-entry record locator and explicit licence attribution. The V2 validator also treats `unknown` licence as incompatible with `verified`, and the project policy routes unknown licensing to `quarantine`.

This is a contract gap, not a reason to weaken the V2 schema or fabricate metadata. Preserve all 433 records at `editorial_reviewed` until evidence is collected and reviewed.


## Machine-readable tracking ledger

Added `data/scanword-curated-evidence-ledger.json` as an audit-only companion to the curated batches. It contains one deterministic locator per curated row (`curated-BBB-NNNN`), preserves the exact answer, clue and existing source note, and explicitly records evidence gaps without guessing.

Verified ledger counts at creation:

- 433 unique record locators; 433/433 retain `editorial_reviewed`.
- 427 records have no obvious lexical issue in the second-pass screen.
- 4 records have documented lexical follow-up (`КАМЫШ`, `БОТИНКИ`, `ДИНОЗАВР`, `ГОЛЬФЫ`).
- 1 record is on lexical hold (`НАСТОЛЬЕ`).
- 1 record has a corrected, referenced clue (`ШВЕЙКА`).
- 6 records contain at least one URL in the unstructured source note (10 URL occurrences across those records after the НАСТОЛЬЕ follow-up).
- 433/433 explicitly retain `license_status: unknown`, `provenance_status: missing_record_level_provenance`, and `v2_verification_status: not_verified`.

The ledger declares `AUDIT_ONLY_NOT_CONSUMED_BY_GENERATOR_OR_PRODUCTION`. It is not a production dictionary, does not certify any record, and does not change the curated batch schema or record statuses. The deterministic locator is a tracking key, not a claim that the source has a stable external identifier.


## Targeted source-reference recheck — 2026-12-17

Rechecked the six URL-bearing records against the current PR #166 head
`b62fa9229b12602ffe925dfa3a662bc30ba4bf20`. All 433 ledger rows were compared
with their corresponding records in batches 001–015: answer, clue and editorial
status matched for **433/433** rows (0 mismatches). The ledger contains six
URL-bearing records, matching its `sourceUrls: 6` count; the earlier five-record
statement above was a documentation error and is corrected here.

| Answer | Evidence result in this recheck | Limit |
|---|---|---|
| ШВЕЙКА | Gramota MetaDictionary identifies the noun as colloquial and points to «швея»; supports the corrected clue meaning. | Does not establish reuse rights for the curated clue text. |
| КАМЫШ | MSU botanical key explicitly maps *Scirpus* to «камыш» and describes shoreline/shallow-water habitats. | Supports the plant-name and habitat context, but does not independently establish every taxonomic detail in the clue. The linked Moscow page was not independently retrievable in this pass. |
| БОТИНКИ | Anikin's etymological dictionary entry explicitly records «ботинки» as plural of «ботинок» and defines the footwear as covering the foot to the ankle. | Supports the core definition and morphology; it does not license the curated wording. |
| ДИНОЗАВР | Natural History Museum states that birds are the only surviving lineage of dinosaurs. | Supports the scientific correction in the clue, not the licence or provenance of the answer/clue pair. |
| ГОЛЬФЫ | The source note points to the Gramota MetaDictionary for the plural form and lemma. | The linked page could not be independently retrieved in this pass; treat this as an unconfirmed reference until rechecked. |
| НАСТОЛЬЕ | The two recorded usages remain insufficient to establish the proposed common-noun meaning. | Keep on lexical hold; neither use establishes the proposed ordinary Russian definition. |

This pass independently retrieved the Gramota entry for ШВЕЙКА, the MSU botanical
key, the Anikin PDF entry for БОТИНКИ, and the Natural History Museum explanation
for ДИНОЗАВР. It did **not** establish licensing terms for any of the six records.
The remaining linked pages were not all independently retrievable, so their
claims are not upgraded by this pass.

**Updated gate result:** 6/433 records have URL-bearing notes; 433/433 still have
unknown licence status and missing record-level provenance. All 433 remain
`editorial_reviewed`; no record is promoted to `verified`, and none is eligible
for production integration on the evidence currently recorded.


## Additional lexical-hold review: НАСТОЛЬЕ — 2026-12-17

Two additional search results were inspected and added to the record note and
evidence ledger:

- A dissertation on the concept «застолье» contains «настолье» in one respondent's
  playful associative reaction (item 292), not as a dictionary definition and
  not with the curated clue meaning. It is not lexical evidence for
  «накладная верхняя плоскость стола»:
  https://www.dissercat.com/content/zastolnyi-ritual-i-kontsept-zastole-v-kitaiskoi-i-russkoi-lingvokulturakh
- A 2002 crossword page lists «настолье» as one option in a wordplay-style
  multiple-choice clue. It does not define the word or establish a common-noun
  meaning:
  https://www.nzdr.ru/data/media/biblio/j/krokodil/2002/%D0%9D.%D0%9A%D1%80%D0%BE%D0%BA%D0%BE%D0%B4%2C%202002%20%2C%20%E2%84%96%2006.pdf#page=14

**Disposition unchanged:** keep record `curated-002-0073` at
`editorial_reviewed` with `lexical_hold`. These references document unusual
or playful usage only. They do not prove the target definition, provenance,
or licence. Do not promote the record to `verified`.


### Ledger source-note fidelity — 2026-12-17

The follow-up analysis for `НАСТОЛЬЕ` is stored in the ledger's separate
`lexical_followup_note` field. The ledger's `source_note` remains an exact
copy of the corresponding batch record's `validation.source_note`. A fresh
comparison of all 433 rows across batches 001–015 found **0 mismatches** for
answer, clue, editorial status, or source note. The ledger remains audit-only;
all 433 records retain unknown licence status and missing record-level
provenance.

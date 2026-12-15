# QQCross candidate dictionary pipeline

This pipeline is deliberately separate from `data/scanword-dictionary.json`. It validates source traceability and editorial gates; it does not import candidate records into production or certify their meaning automatically.

## Files

- `scanword-engine/schemas/dictionary-candidate.schema.json` — machine-readable record contract.
- `scanword-engine/scripts/validate-dictionary-candidates.mjs` — dependency-free runtime validator.
- `scanword-engine/tests/dictionary-candidates.test.js` — regression tests for provenance, review, and promotion gates.
- `docs/dictionary/source-license-registry-2026-12-13.md` — current source-level rights decisions.

## Candidate record requirements

Each record must have:

- Stable unique `id`.
- Uppercase Russian answer of 2–11 letters; Ё is preserved for display.
- Independently authored clue text (`clueOrigin: "independently_authored"`); do not copy dictionary definitions or third-party clue wording.
- Source ID, URL, exact version, retrieval timestamp, SHA-256 checksum, license identifier/status, and source-specific provenance reference.
- Separate lexical and clue-review states.
- Explicit `productionEligibility`, defaulting to `blocked`.

The validator warns about Е/Ё-normalized duplicate answers but preserves every record. It rejects duplicate IDs, malformed provenance, unknown fields, and attempts to mark a record production-approved before all license and editorial gates pass.

## Validate a candidate file

From the repository root:

```sh
node scanword-engine/scripts/validate-dictionary-candidates.mjs path/to/candidate-records.json
```

Exit codes:
- `0` — structurally valid; warnings may still be present.
- `1` — one or more candidate records failed validation.
- `2` — missing file argument, unreadable file, or invalid JSON.

Run regression tests from `scanword-engine`:

```sh
npm test
```

## Promotion rule

A record can use `productionEligibility: "approved"` only when:

1. Its source is `APPROVED_FOR_INGESTION` in the license registry.
2. Lexical review is `verified`.
3. Clue review is `approved`.
4. Reviewer identity and timestamp are present.
5. The record status is `lexically_verified`.

Even then, promotion into the production dictionary is a separate reviewed change. The validator never edits or writes `data/scanword-dictionary.json`.

## Current limitation

No candidate dump has been imported. OpenRussian remains under license/provenance review; RuWordNet and sources without a declared license remain quarantined. This prevents a large but legally ambiguous word dump from being treated as verified QQCross content.

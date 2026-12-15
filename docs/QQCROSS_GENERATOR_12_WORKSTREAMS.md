# QQCross generator — 12 parallel workstreams

Status: workstream ownership and acceptance contracts defined. These are execution lanes, not claims that twelve independent agents have been launched. The current connected GitHub runtime exposes repository and CI operations, but no sub-agent spawning control. The lead engineer coordinates integration and may execute independent lanes sequentially or through separate CI jobs.

## Shared contract

- Fixed board: 8 columns × 12 rows = 96 cells.
- Answers: RIGHT/DOWN only; preserve the exact approved top/left border and special 11-letter exception.
- No filler, random letters, unassigned cells, dead clues, duplicate answer starts, or validator bypasses.
- A candidate is never `verified` from syntax or structural checks alone.
- Generator, topology validator, serialized-board validator, and dictionary audit remain separate.
- Each lane owns its listed files. Cross-lane changes require an interface note and lead approval.
- All runs record commit SHA, seed set, input dictionary hash, result counts, rejection reasons, and timing.

## Workstream assignments

| # | Role | Primary ownership | Measurable deliverable | Acceptance |
|---:|---|---|---|---|
| 1 | Source provenance and licensing | `data/sources/`, source registry | Source URL, author, license, retrieval date, permitted-use evidence for every imported batch | No unknown-license record enters the verified pool |
| 2 | Russian morphology and normalization | `scripts/lexicon/morphology*` | Normalized lemma batches with Ё/Е policy, part of speech, inflection grouping | Deterministic output; no normalization collisions silently merged |
| 3 | Deduplication and lexical identity | `scripts/lexicon/dedup*` | Duplicate clusters and canonical answer IDs | Zero duplicate canonical answers in a generated board |
| 4 | Clue-to-answer semantics | `scripts/lexicon/semantic-audit*` | Batch review queue with evidence and human-review flag | No automatic semantic verification; uncertain pairs remain candidates/quarantine |
| 5 | Clue writing and difficulty | `scripts/lexicon/clue-quality*` | Clue clarity, ambiguity, length, difficulty and style metrics | No answer leakage; ambiguous or weak clues routed to revision |
| 6 | Topology library | `scanword-engine/src/topology-builder.js` | Deterministic, prevalidated topology bank with diversity report | Every mask independently passes geometry, connectivity, slot and border tests |
| 7 | CSP solver | `scanword-engine/src/csp.js` | Solver diagnostics and reproducible node/time benchmarks | All crossings agree; single clue ownership enforced; no quality cap relaxed |
| 8 | Assembly and cell ownership | `scanword-engine/src/assembler.js` | Serialized board with exact word/question/cell references | Every active clue owns one answer start; every letter has valid coverage |
| 9 | Independent validation | `scanword-engine/src/validator.js` | Independent error catalogue and adversarial fixtures | Reconstructs geometry and references without trusting generator flags |
| 10 | Eleven-letter special mode | `scanword-engine/src/generator.js`, special-plan tests | Compatible answer/topology plan inventory and independent special-board samples | Exact 11-letter boundary exception only; ordinary boards remain ordinary |
| 11 | Mass generation and performance | `scripts/benchmarks/` | Seeded 20/100/1,000/10,000 batches; median/P95/max and failure taxonomy | Same commit, dictionary hash and seed corpus for before/after comparison |
| 12 | CI, artifacts and error aggregation | `.github/workflows/`, `artifacts/` | Unified machine-readable report with P0–P6 grouping and regression comparison | Required gates block on any critical error; artifacts retained for each run |

## Integration rules

1. Each workstream submits an isolated branch/PR and names its owned files.
2. Shared files are edited by one owner at a time; other lanes submit patches or review findings.
3. The lead integrates only after tests pass against the same base SHA.
4. Any change to topology, CSP or dictionary contracts reruns unit tests, the independent 20-board gate, the 100-board stress suite, special 11-letter tests and performance comparison.
5. The dictionary pipeline emits `verified`, `candidate`, `needs_revision`, `quarantine` and `rejected` counts. `verified` requires documented lexical, semantic and licensing review; automation alone cannot award it.

## Current lead-owned blocker

The current active generator PR is fixing topology diversity and invalid scaffold retries. Do not start overlapping edits in the topology-builder lane until the current static scaffold bank and full generation gates are accepted. Dictionary provenance and semantic review can proceed independently.

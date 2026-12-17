# PR #179 independent QA candidate checkpoint

- Candidate base: PR #179 head `69ef3ebfd0a5a6ac585f9f4d46b18d2cd67a8c3d`.
- QA harness: copied from `qa/independent-mainline-contract-20261217` after the corrected terminal semantics.
- Tests: independent validator unit tests plus 20 seeded production generations passed through both the production validator and independent validator.
- Scope: isolated QA branch only; PR #179 and main are unchanged.
- Expected output: `artifacts/scanword-20-report.json`.
- Acceptance: 20/20 joint valid boards. Any generation failure or independent rejection is a failed gate and must be preserved.

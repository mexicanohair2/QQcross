# QQCross topology rebuild — engineering note

Status: active investigation. This document records the verified blocker; it does not change production behavior or relax validation.

## Non-negotiable contract

- 8 columns × 12 rows, exactly 96 logical cells.
- (0,0) is the only reserved corner.
- Answers are rightward or downward only.
- Ordinary answers are 2–5 letters.
- The optional special answer is exactly 11 letters, starts at clue (0,1), and runs down column 1.
- The special answer is sampled at approximately one board in four to six.
- No question cell may occur in column 7.
- At least five irregularly distributed question cells must lie in the central area.
- One clue cell owns one question and one outgoing direction.
- Every letter must be covered by at least one selected answer; crossings must agree.
- A topology is rejected when these rules cannot all be met. Validation must not be bypassed.

## Verified baseline

Working branch examined: `feature/qqcross-scanword-engine-v3`, head `78f1f686718a2334c24d04a9af98f1756f744fd2` (2026-12-04).

GitHub Actions run 1364:
- 95 unit tests total.
- 93 passed, 2 failed.
- Both failures are topology-generation tests.
- For seed 1, all 512 attempts were rejected.
- The rejected candidate had 96 roles and complete letter coverage (69/69), but only 2 of 26 question cells were connected; it also had 8–9 two-letter slots, above the configured cap.
- The sampled topology exposed 24 horizontal slots, 3 vertical slots and 12 right-edge runs.
- The special 11-letter path and the rightmost-column prohibition passed their focused unit tests.

This means the immediate defect is not the basic 8×12 mask shape. It is the interaction between direction assignment, crossing connectivity, edge runs and the short-answer distribution.

## Required redesign

The next implementation must search over a complete *directed topology*, not merely mutate a binary question/letter mask:

1. Generate candidate clue coordinates and candidate right/down paths.
2. Enforce one outgoing direction per clue cell before accepting a topology.
3. Enforce ordinary path length 2–5 and the exact optional 11-letter path.
4. Build the letter-coverage map from selected paths, not from all possible paths.
5. Reject any orphan letter, unused clue, right-edge question, invalid crossing or disconnected answer component.
6. Only then pass the fixed slots to CSP for dictionary assignment.
7. Keep topology scoring separate from hard validity.

A candidate mask must not be declared valid merely because every letter is covered by some *possible* slot: those slots may be mutually incompatible when each clue is allowed only one direction.

## Regression tests to add

- Every selected direction is in {right, down}.
- Every clue cell has exactly one selected outgoing answer.
- Every ordinary selected answer has length 2–5.
- The optional special answer is exactly (0,1) down through (11,1), and occurs at the configured batch rate.
- Column 7 contains zero question cells.
- At least five center questions, distributed over at least three rows and two columns.
- All 96 cells have exactly one role; every letter is covered by a selected path.
- All crossings agree after CSP assignment.
- Independent validator reconstructs paths without trusting generator metadata.
- 50-, 100- and 10,000-board batch tests report accepted count, rejection reasons, duplicate rate and special-answer rate.

## Safety against false progress

Do not change `requireConnected`, lower the central-question minimum, raise the ordinary word limit, reintroduce left/up, or add right-column clues to make a test green. Do not count a topology-only pass as a completed scanword. Full acceptance requires dictionary assignment and the independent final validator.


## Results after the first directed-selection implementation (2026-12-07)

The first code iteration was pushed to the existing draft PR #120 branch, not to main.

- Directed selector unit tests: both new focused tests pass.
- Full engine unit suite on the latest tested revision: 91 passed, 6 failed.
- 10,000-run workflow: stopped at the first requested board; 0/10,000 valid boards. This is an early failure, not a completed stress run.
- Main blocker after adding one-outgoing-per-clue selection: the current scaffold masks still do not provide a connected selected-slot graph for the special board. A coverage-complete selection was found, but it remained disconnected.
- A separate special-board topology issue was exposed: the horizontal clue chain in the top row can become a disconnected component from the mandatory (0,1)-down 11-letter answer when each clue is restricted to one outgoing answer.

The attempted vertical-spine mask changes are exploratory and have not passed the full test suite. Do not treat them as accepted topology. The next step is to redesign the special top-row topology constructively, with every top-row cell assigned a role and every top clue's single outgoing direction specified before mask generation. Then run the focused topology tests before changing ordinary scaffolds again.

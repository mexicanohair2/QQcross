# QQCross 8×12 border constraints — strict seven-clue top row

Status: the strict top-row rule is a hard geometry contract, not an optional layout preference. The previous document incorrectly described only one forced long answer. Under the complete left question border and minimum answer length of two, two vertical boundary answers are forced.

## Fixed board rules

- Exactly 8 columns × 12 rows (96 cells).
- (0,0) is the reserved blank corner.
- Every cell (0,1) through (0,7) is a question cell: exactly seven mandatory top-row questions.
- Every cell (1,0) through (11,0) is a question cell.
- Answers run only RIGHT or DOWN.
- Every ordinary answer has at least two letters and terminates at an in-board question cell.
- The only permitted boundary-ending answers are explicitly registered exceptions.
- Every question has exactly one associated clue; every letter belongs to at least one answer.
- The rightmost column is not a question-column stripe.

## Correct geometric proof

Let rows be 0..11 and columns 0..7.

### 1. Two mandatory vertical answers

For each left-border question (r,0), where r=1..11, the answer must run RIGHT: DOWN would enter the next left-border question (or leave the board at row 11), while LEFT and UP are prohibited.

A normal answer must contain at least two letters. Therefore cells (r,1) and (r,2) must be letters for every r=1..11.

The top-row cells (0,1) and (0,2) are both questions. Their answers cannot run RIGHT because the next cell is another question. They must run DOWN. Since every cell below them in columns 1 and 2 is forced to be a letter, neither answer can terminate at an interior question. Both reach the bottom boundary:

- (0,1) DOWN: exactly 11 letters at (1,1)..(11,1).
- (0,2) DOWN: exactly 11 letters at (1,2)..(11,2).

Thus two, not one, 11-letter boundary answers are mandatory on every board.

### 2. Two mandatory left-border horizontal boundary answers

For every top question (0,c), c=3..7, its answer must run DOWN because the next top cell is also a question. Each such answer needs at least two letters, so (1,c) and (2,c) must be letters.

Combining this with the forced letters in columns 1 and 2 means every cell (1,1)..(1,7) and (2,1)..(2,7) is a letter.

The left-border questions (1,0) and (2,0) therefore cannot terminate at an in-board question: there is no question in columns 1..7 in either row. Their only possible RIGHT answers contain all seven cells through column 7 and terminate at the right boundary:

- (1,0) RIGHT: exactly 7 letters at (1,1)..(1,7).
- (2,0) RIGHT: exactly 7 letters at (2,1)..(2,7).

These are two mandatory LEFT_BORDER_RIGHT_BOUNDARY exceptions.

### 3. Remaining top questions

The questions (0,3)..(0,7) must each start a DOWN answer. Their answer paths must contain at least two letters and terminate at a valid in-board question, unless a separately approved boundary exception is explicitly defined. They do not make the entire rightmost column a question stripe.

## Exact frequency-rule correction

The former rule that an 11-letter special answer appears only once every 4–6 boards (or at a configured probability such as 25%) is incompatible with the strict seven-question top row and full left question border.

Replace it with:

- Two structural 11-letter boundary answers are mandatory on every board, at (0,1) and (0,2).
- The old 4–6-board cadence may apply only to an additional thematic 11-letter answer, if a valid slot exists and dictionary/CSP constraints permit it.
- Do not count the two mandatory structural answers as the optional thematic feature.

## Required implementation changes

1. topology.js: recognize both mandatory vertical boundary slots, at columns 1 and 2; reject interruption in either path.
2. topology-builder.js: make all seven top cells questions; keep columns 1 and 2 letter-only below the top; force rows 1 and 2 to be letters in columns 1..7; enable both left-border horizontal boundary exceptions for rows 1 and 2.
3. assembler.js: accept two separately identified vertical boundary answers and two horizontal left-border boundary answers; retain exact coordinate checks; reject every other edge exception.
4. validator.js: independently require exactly those two vertical and two horizontal boundary exceptions, verify all coordinates, lengths, directions and clue ownership, and reject missing/duplicate/extra exceptions.
5. config.js and all direction consumers: expose only RIGHT and DOWN to generation/assembly. Do not silently allow LEFT/UP through slot orientation options.
6. csp.js: require dictionary entries for all four structural boundary answers and solve their crossing letters as hard constraints.
7. Replace the old optional-one-special invariant with the structural-two invariant. Keep the optional thematic cadence separate.
8. Raise the central question-cell minimum to at least five; do not lower other coverage or connectivity checks to make the new geometry pass.

## Acceptance tests

- Top row question count is exactly 7 and coordinates are exactly (0,1)..(0,7).
- Left border question count is exactly 11 and coordinates are exactly (1,0)..(11,0).
- Exactly two 11-letter vertical structural answers: (0,1) DOWN and (0,2) DOWN, with coordinates (1..11,1) and (1..11,2).
- Exactly two 7-letter horizontal structural answers: (1,0) RIGHT and (2,0) RIGHT, with coordinates (1,1..7) and (2,1..7).
- Only RIGHT/DOWN answers are emitted.
- At least five central question cells.
- All 96 cells assigned; no orphan letters or inactive questions.
- All four structural words have real dictionary entries, matching questions and consistent crossings.
- Independent validator rejects a board missing any of the four structural answers.
- Seeded batch testing reports actual generation success/failure and dictionary exhaustion; no inferred success from configuration.

## Scope and limitation

This document proves necessary border geometry. It does not prove that the current dictionary contains four compatible words, that all remaining interior slots can be completed, or that a full board is constructible. Those require CSP execution and independent validation. The current production scaffolds do not satisfy the strict top-row rule and must not be reported as compliant.

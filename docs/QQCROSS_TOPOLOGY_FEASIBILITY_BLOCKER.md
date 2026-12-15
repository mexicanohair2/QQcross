# QQCross 8×12 border constraints and the optional eleven-letter answer

Status: **three requested geometry rules cannot all be satisfied at the same time.** The production topology keeps the full left question border, right/down-only answers, and an optional 11-letter boundary answer. To preserve those three rules, it uses selected question anchors rather than making every cell in the top row a question.

## Fixed board rules

- Exactly 8 columns × 12 rows (96 cells).
- (0,0) is the reserved blank corner.
- (0,1) is a question cell.
- The left border in rows 1–11 consists of question cells.
- Every answer uses real dictionary entries and runs right or down.
- Every letter cell belongs to one or more registered words, and every question cell is active.
- A special 11-letter answer may run down from (0,1) to the bottom boundary.

## The geometric conflict

Assume every top-row cell from (0,1) through (0,7) is a question cell, every cell in the left border from (1,0) through (11,0) is a question cell, ordinary answers must have at least two letters, and answers may only run right or down.

The question at (0,1) cannot run right because (0,2) is another question cell. It therefore must start downward. It cannot terminate at an interior question cell (r,1): that would leave the left-border question (r,0) unable to start a two-letter answer, because its right neighbour would be a question and its next downward neighbour in column 0 would also be a question. Therefore the answer from (0,1) must continue to the bottom boundary and contains all eleven cells (1,1) through (11,1).

Consequently, under the exact full-top-row rule, the 11-letter answer is mandatory on every board. That conflicts with the separate requirement that it appear in only about one quarter of boards.

This is a geometric constraint, not a search-budget or dictionary issue.

## Current production compromise

The current generator preserves:
- the 8×12 board and all 96 cell roles;
- the blank upper-left corner;
- the complete left question border;
- the (0,1) top-left question anchor;
- right/down answer directions only;
- real dictionary answers, independent validation, and an optional 11-letter answer targeted at roughly 25%.

To make the long answer optional, additional top-row cells are allowed to be letters where they belong to a valid horizontal answer. The top row therefore contains multiple question anchors, not seven question cells in every board.

This is a deliberate, documented deviation from the strict full-top-row requirement. It must not be described as satisfying that rule.

## Additional blocker found by the single-outgoing-clue regression

The CSP and production validator now enforce the existing one-question-cell/one-direction rule across RIGHT and DOWN, not merely duplicate use in the same direction.

The special-board diagnostic then fails for a concrete reason: the selected special topology contains both:
- the required 11-letter slot `special-eleven:0,1>bottom-boundary` (DOWN);
- the ordinary top-row slot `h:0,1>0,4` (RIGHT).

Both start at `(0,1)`. The 11-letter plan therefore asks one question cell to own two outgoing answers. The strict CSP correctly rejects it; relaxing this check would violate the approved one-question/one-direction rule.

This is not a dictionary shortage or a search-budget issue. The special topology must be redesigned so the 11-letter start has exactly one outgoing slot, while all 95 non-corner cells remain assigned and the full border requirements remain satisfied. The existing full-top-row/full-left-border proof above also means the 11-letter path becomes mandatory on every board under those rules, conflicting with the approximately 1-in-4 frequency requirement. Until that specification conflict is resolved, do not merge a change that silently disables the special answer or weakens clue ownership.

## Specification conflict confirmed against the current v2.3 etalon

The current library copy of `QQCross_SCANWORD_ETALON_v2.3.txt` states that the entire top row and entire left column are question cells, every question cell must launch exactly one answer, every letter must belong to a real word, and answers must be at least two letters long. It explicitly derives that the first two top-row clues, `(0,1)` and `(0,2)`, necessarily launch two separate 11-letter DOWN answers in every board.

The current Unified Generator prompt supplied in chat instead requires exactly one 11-letter answer at `(0,1)`, no more than one such answer per board, with an approximately 25% frequency. These two requirements cannot both hold while retaining the v2.3 full-top-row/full-left-column contract.

A concrete rejected scaffold demonstrates the contradiction:
- Keeping `(0,1)` as the 11-letter DOWN clue forces columns 1 and 2 below the top row to remain letters so every left-border clue can launch a RIGHT answer of at least two letters.
- A candidate pattern can make `(0,2)` launch RIGHT without reusing `(0,1)`, but the resulting top-row answer has no letter intersections with any other answer: the only letters in that run are in the top row, and no vertical answer can cross them without a question cell in that same row. The independent connectivity validator therefore rejects the topology as `DISCONNECTED_TOPOLOGY`.
- Adding a top-row question inside that run either splits it into a one-letter slot, leaves a passive question, or requires a column/question placement that breaks a left-border answer of at least two letters.
- If `(0,2)` is changed to a letter, it is covered horizontally by the left-border words but the full-top-row clue requirement is broken.
- The previous pattern `.#...###` created a horizontal slot from `(0,1)` as well as the special DOWN slot, violating one-outgoing ownership.

Therefore no code-side workaround is acceptable. The implementation must follow one canonical specification: either preserve v2.3 (two mandatory 11-letter vertical answers on every board, with the 25% concept represented only as a separate thematic/bonus marker), or formally supersede the full top-row/full left-column requirements to support the newer one-special-answer/25% rule. Until that is resolved, keep the special topology unmerged and do not weaken ownership, slot-length, coverage, or independent-validation rules.

## Connected-word audit of the existing standard scaffolds

The v2.3 word-graph rule is now applied at both topology and final-board validation: two answers connect only when they share one or more letter coordinates. Merely touching the same question cell does not connect two words.

This stricter check exposes another pre-existing geometry defect: all current standard scaffolds use multiple top-row question anchors with horizontal top-row answer runs. Those top-row runs have no vertical letter crossings, so they are isolated answer components. After switching the topology connectivity check to shared-letter edges, the existing standard scaffold diversity test rejects seed 1 with `NO_VALID_TOPOLOGY`; the deterministic special-topology test is affected for the same reason. This is expected rejection under the v2.3 connectivity rule, not a reason to restore question-cell-only connectivity.

The correct G1 repair is to redesign the topology so every answer intersects another answer through letters while preserving the complete top-row and left-column clue borders. The current standard scaffolds do not meet that contract and must not be accepted as production topologies.

## Validation requirements

- Derive answer slots from the actual question/letter role grid.
- Reject question cells without a valid clue/answer relationship.
- Reject any letter not covered by a valid word.
- Reconstruct every ordinary horizontal and vertical slot independently.
- Verify direction, answer spelling, crossings, duplicate answers, question links, image and logic constraints.
- Validate the complete board before it enters gameplay.
- Measure actual 11-letter frequency across deterministic seed batches; do not infer it from the configured random probability.

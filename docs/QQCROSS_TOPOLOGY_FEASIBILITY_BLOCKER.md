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

## Validation requirements

- Derive answer slots from the actual question/letter role grid.
- Reject question cells without a valid clue/answer relationship.
- Reject any letter not covered by a valid word.
- Reconstruct every ordinary horizontal and vertical slot independently.
- Verify direction, answer spelling, crossings, duplicate answers, question links, image and logic constraints.
- Validate the complete board before it enters gameplay.
- Measure actual 11-letter frequency across deterministic seed batches; do not infer it from the configured random probability.


## Additional P0: one-outgoing clue ownership conflicts with the optional eleven-letter top anchor
The current ordinary topology fixtures expose three top-row clue anchors, including (0,1) and another clue to its right. The cells between those two questions form a horizontal answer slot. With RIGHT/DOWN-only answers, that slot can only start at (0,1); starting it from the right endpoint would require LEFT. The optional special answer also starts DOWN at (0,1). A clue cell cannot own both answers under the one-outgoing-answer contract.

A feasibility matcher that includes LEFT/UP as possible owners is unsound for production because the CSP explicitly excludes those directions. Such a matcher can report a perfect assignment that the production solver cannot realize. The topology preflight must consider only RIGHT/DOWN.

This is an actual geometry/contract conflict, not a dictionary shortage or a search-budget issue. Do not repair it by enabling LEFT/UP, allowing two outgoing answers, moving the special answer, changing its frequency, or silently deleting top anchors. The project owner must decide which of the conflicting geometry requirements is authoritative before special-board acceptance can be restored.


## Formal geometry proof: the optional 25% special answer conflicts with the full border rule
If every cell in the top row except (0,0) is a question, and every cell in the left column below (0,0) is a question:

1. Each left-border question at (r,0), for r=1..11, cannot start DOWN because the next cell below it in column 0 is another question (or the board boundary). It must start RIGHT.
2. Therefore (r,1) must be a letter for every r=1..11; otherwise the left-border clue has no valid first answer cell.
3. The top question at (0,1) cannot start RIGHT because (0,2) is also a question. Its only legal answer is DOWN.
4. Since every cell (1,1)..(11,1) is forced to be a letter, that answer necessarily spans all eleven cells and ends at the lower boundary.

Thus the 11-letter answer from (0,1) is mandatory on every board, not optional on approximately 25% of successful boards.

The current mainline compromise uses only selected top-row anchors instead of a fully questioned top row. That avoids the mandatory-special proof for ordinary boards, but a special board with another top-row anchor to the right of (0,1) creates a horizontal slot from (0,1) to that next anchor. RIGHT/DOWN-only plus one outgoing answer per clue makes that horizontal slot and the special DOWN answer compete for the same clue cell. The current scaffold geometry therefore still cannot produce the requested optional special board.

No implementation can satisfy all of these conditions simultaneously. A product-owner decision is required before changing topology or acceptance criteria.

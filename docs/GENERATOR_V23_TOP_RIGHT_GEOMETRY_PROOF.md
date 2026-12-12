# QQCross v2.3 — top-right clue impossibility proof

Status: verified blocker on `feature/qqcross-generator-v23-integration`.
Scope: geometry only. No production rule is changed by this note.

## Constraints used

1. The board is 8 columns by 12 rows.
2. Every cell in row 0, columns 1–7, is a QUESTION.
3. A QUESTION must own exactly one outgoing answer.
4. Answers may go RIGHT or DOWN only.
5. The rightmost column (column 7) contains no QUESTION cells below the top row.
6. Ordinary answers must terminate at an in-board QUESTION. The only modeled out-of-board answer exceptions are:
   - the two 11-letter DOWN answers from (0,1) and (0,2);
   - the 2–5-letter RIGHT answers that terminate beyond the right edge.

These are the current code/spec constraints, not proposed new rules.

## Proof

Consider the required QUESTION at coordinate (0,7).

- It cannot launch RIGHT: the next cell is outside the 8-column board, and there is no rightward boundary exception for a clue at column 7 (the existing right-edge exception starts strictly left of the edge and runs RIGHT for 2–5 letters).
- It cannot launch DOWN and terminate at an in-board QUESTION: by constraint 5, there are no QUESTION cells at (1,7) through (11,7). An ordinary answer therefore has no legal terminal clue.
- It cannot use either existing 11-letter exception: those exceptions are explicitly restricted to starts (0,1) and (0,2), not (0,7).

Therefore (0,7) has zero legal outgoing answers, contradicting the requirement that every QUESTION owns exactly one answer.

This is independent of dictionary quality, crossing letters, search budget, or random seed. No backtracking algorithm can solve an unsatisfiable role contract.

## Consequence for the implementation

A topology builder cannot produce a valid board while all six constraints above remain active. The current `analyzeRequiredBorderFeasibility()` must not report the combined contract as feasible, and a generated mask must not be certified by bypassing the top-right clue.

## Minimal rule changes that would restore a possible search space

At least one of the following must be explicitly approved by the requirements owner:

A. Permit a QUESTION somewhere below (0,7) in the rightmost column, so the top-right clue can point DOWN to it. This relaxes the rightmost-column prohibition.

B. Define a third, explicit downward boundary-answer exception from (0,7), with its own length and validation rules. This changes the "exactly two special 11-letter answers" contract unless the third exception has a different clearly specified type.

C. Exempt (0,7) from being a QUESTION / from requiring an outgoing answer. This changes the full top-row clue-border contract or the one-question/one-answer invariant.

No option is selected here. The implementation must remain blocked rather than silently choose one.

## Reproduced CI evidence

On PR #129 head commit `3495c093707b2f3baeba95be4d21147adb77d598`:

- Scanword verification run `49026540529` failed at the special-answer candidate gate; later topology and 20-board gates were skipped.
- Engine unit run `49026540453` completed with 79 passing and 9 failing tests. One topology failure explicitly reported missing outgoing clue `0,5` under the old top-row scaffold. The current stricter top-row requirement makes the top-right issue even more direct.
- This is not a successful playable-generator milestone.

No changes to `main`, GitHub Pages, Supabase, or production data are authorized or performed by this note.

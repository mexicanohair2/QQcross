# QQCross scanword topology model — strict seven-clue top row

## Fixed coordinate contract

- Width: 8 columns; column indices 0 through 7.
- Height: 12 rows; row indices 0 through 11.
- Total: 96 cells.
- Grid access: grid[row][col].
- (0,0) is the only reserved blank corner.
- Exactly seven top-row question cells: (0,1)..(0,7).
- Exactly eleven left-border question cells: (1,0)..(11,0).
- Every cell has exactly one role: corner, question or letter.
- Answer directions are RIGHT and DOWN only.

## Forced structural boundary answers

The complete left question border forces (r,1) and (r,2) to be letters for every r=1..11, because each left-border clue must start a RIGHT answer of at least two letters.

Since (0,1) and (0,2) are both top questions and cannot start RIGHT answers, they must start DOWN answers. Their full columns below are forced letters, so both answers reach the bottom boundary and contain exactly 11 letters:

- (0,1) DOWN through (1,1)..(11,1).
- (0,2) DOWN through (1,2)..(11,2).

The other five top questions (0,3)..(0,7) also start DOWN answers. Each must have at least two letters before a valid terminal question.

Because all five top-down answers require letters in rows 1 and 2, the left-border questions at (1,0) and (2,0) cannot terminate inside the board. They each require a seven-letter RIGHT answer to the right boundary:

- (1,0) RIGHT through (1,1)..(1,7).
- (2,0) RIGHT through (2,1)..(2,7).

These four edge-ending answers are structural requirements on every board, not optional special features.

## Ordinary geometric slots

A normal answer is a continuous run of at least two letter cells between valid question endpoints on one row or column. Its clue endpoint must be the start of the answer in the permitted direction; reverse orientations are not legal.

The topology stage records candidate geometry. CSP must assign a real dictionary entry and matching question to every required answer slot. A geometric slot is not a solved word.

One-letter gaps are never promoted to answers. Every letter must belong to at least one registered word, and every question must own exactly one clue.

## Edge exception contract

Only these four boundary-ending structures are allowed:

| Clue | Direction | Length | Letter coordinates |
|---|---|---:|---|
| (0,1) | DOWN | 11 | (1,1)..(11,1) |
| (0,2) | DOWN | 11 | (1,2)..(11,2) |
| (1,0) | RIGHT | 7 | (1,1)..(1,7) |
| (2,0) | RIGHT | 7 | (2,1)..(2,7) |

No other answer may terminate outside the board unless a later, separately approved geometry amendment explicitly adds that exception.

## Validation requirements

- Verify exact top and left question coordinates.
- Verify exactly two structural 11-letter DOWN boundary answers and two structural 7-letter RIGHT boundary answers.
- Verify all four exact coordinate sequences and no duplicate/extra edge exceptions.
- Reject LEFT and UP in topology, CSP, assembler and validator.
- Verify the remaining five top questions each own a valid DOWN answer.
- Verify at least five central question cells.
- Reconstruct answer slots independently.
- Verify spelling, dictionary provenance, clue uniqueness, crossings, connectedness and complete 96-cell ownership.
- Do not weaken orphan, coverage or connectivity checks to make the geometry pass.

## Stage boundary

This is a geometry contract, not proof of a solved puzzle. It does not prove dictionary availability, CSP satisfiability, or complete 96-cell fill. Those require executable tests and independent validation.

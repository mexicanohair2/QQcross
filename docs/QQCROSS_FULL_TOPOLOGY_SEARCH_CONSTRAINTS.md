# Full Topology Search — Source Audit and Constraint Contract

**Status:** architecture analysis; no complete 8×12 role mask or production grid has been proven by this note.  
**Branch:** `architecture/seven-top-clues-contract`  
**Scope:** reconcile the seven-top-clue geometry with the current topology builder, slot derivation, CSP, assembler, and independent validator before changing production code.

## 1. Fixed geometry

Coordinates are zero-based; rows 0–11, columns 0–7.

- `(0,0)` is the only corner cell.
- `(0,1)..(0,7)` are seven mandatory question cells.
- `(1,0)..(11,0)` are eleven mandatory question cells.
- `(1,1)..(2,7)` are forced letters.
- Only `RIGHT` and `DOWN` are legal answer directions.
- Ordinary answers contain at least two letters and terminate at an in-board question cell.
- Four and only four structural boundary answers are mandatory:
  - `(0,1) DOWN`, length 11, letters `(1,1)..(11,1)`;
  - `(0,2) DOWN`, length 11, letters `(1,2)..(11,2)`;
  - `(1,0) RIGHT`, length 7, letters `(1,1)..(1,7)`;
  - `(2,0) RIGHT`, length 7, letters `(2,1)..(2,7)`.
- The lower-right corner cannot be a question because it has no legal outgoing direction.
- At least five question cells must lie in the defined central region; the production definition of that region must be shared by builder and validators.

The first two rows' seven letter cells are not optional: they are forced by the minimum length of all seven vertical answers from the top border. The two left-border answers in rows 1 and 2 consequently terminate at the right boundary.

## 2. Important slot semantics

The current `deriveWordSlots` implementation discovers ordinary slots between consecutive question cells in a row or column. It then offers both orientations:
- horizontal: RIGHT and LEFT;
- vertical: DOWN and UP.

For the new contract, a geometric run has exactly one legal orientation: from its top/left question endpoint, RIGHT or DOWN. A run must not become a second word by reversing it. The CSP may choose a word for the run, but it may not choose a prohibited direction.

The five top-border answers in columns 3–7 are ordinary vertical slots: each begins at its top question cell and ends at its first internal question cell below. They are not additional boundary exceptions. Their terminal question cells must themselves have a legal outgoing RIGHT or DOWN slot. This is the key constraint for topology search: terminal cells are not passive stops.

## 3. Verified source mismatches

The following were read directly from the current PR branch source:

| File | Current behavior | Required behavior |
|---|---|---|
| `src/topology.js` | Preflight requires only top anchor `(0,1)`; reports other top cells optional. | Require all seven top question cells. |
| `src/topology.js` | Only special 11-letter slot from `(0,1)`. | Two mandatory 11-letter slots from `(0,1)` and `(0,2)`. |
| `src/topology.js` | Left-edge 7-letter slots are opt-in and disabled by default. | Both row-1 and row-2 RIGHT boundary slots are mandatory. |
| `src/topology.js` | Ordinary slots expose reverse LEFT/UP options. | Only RIGHT/DOWN options. |
| `src/topology-builder.js` | Standard scaffold has a dynamic top row; accepts at least 3 top questions. | Exactly 7 top questions in every candidate. |
| `src/topology-builder.js` | Scaffold does not force all cells `(1,1)..(2,7)` to letters. | Force the complete two-row letter band. |
| `src/topology-builder.js` | Calls topology validation without enabling left-boundary exceptions. | Validate the four mandatory boundary slots as part of the standard contract. |
| `src/topology-builder.js` | Center threshold is 3; interior clue threshold is separately 6. | Shared central-region threshold of at least 5. |
| `src/csp.js` | Default image requirement is 5; logic clue minimum is 3. | Image clues 0–4; central logic clues at least 5. |
| `src/validator.js` | Independent validator defaults to 5 image clues and 3 logic clue cells. | Defaults must match the new content contract and independently reject violations. |
| `src/assembler.js` | Accepts RIGHT/LEFT/DOWN/UP. | Reject LEFT and UP unconditionally. |
| `src/config.js` | Direction table includes LEFT and UP. | Either remove them from production direction constants or explicitly distinguish geometric axes from legal answer directions. |
| `tests/topology.test.js` | Tests explicitly preserve dynamic top-row omissions and four directions. | Replace those assertions with the seven-top-clue and RIGHT/DOWN contract. |

This table describes code state, not completed implementation.

## 4. Search constraints for a full role mask

A candidate role mask must satisfy all of the following before dictionary CSP is attempted:

1. Exact 12×8 dimensions and exactly one corner.
2. Seven top clues, eleven left-border clues, and the forced 14-letter band in rows 1–2.
3. The four registered boundary slots above, and no other edge-terminating answers.
4. Every question cell must own exactly one answer and start exactly one RIGHT or DOWN slot. A cell that starts both a horizontal and vertical answer violates the one-clue-cell/one-question rule.
5. Every ordinary answer must end at the next question cell on its row/column; no intervening question cell is allowed.
6. Every letter cell must be covered by at least one horizontal or vertical answer.
7. Every answer length must be 2–11.
8. The question-cell graph induced by answer slots must be connected.
9. At least five central question cells.
10. No right-edge question strip and no accidental question-only border.
11. Exactly one outgoing answer and one clue record per clue cell; each word has exactly one clue record. A terminal question cell must then start its own single answer.
12. The resulting slots must have at least one dictionary candidate before the full CSP is considered feasible.

A useful search state is the binary role mask, not answer text. Search should begin with the fixed top/left borders and the forced two-row band, then branch on internal question/letter roles. Reject partial states as soon as they make a clue unable to start RIGHT/DOWN, leave an uncovered letter run, create a forbidden edge terminal, or disconnect a required clue component.

## 5. Correct sequencing

1. Produce and independently validate a complete role mask using the constraints in §4.
2. Derive only legal RIGHT/DOWN slots from that mask.
3. Check every slot has a non-empty candidate set using the production dictionary normalizer.
4. Run CSP with the exact image/logic clue limits and no repeated answer or clue.
5. Assemble the board.
6. Run the independent serialized-board validator; it must reconstruct all slots and ownership from the output, not trust builder/CSP flags.
7. Only then add the role mask as a fixture and change production generation.

## 6. Current conclusion

The prior lexical witness establishes that the forced first two rows can be supplied with dictionary words. It does **not** establish a complete role mask. The source audit confirms that the current production topology path still encodes the previous dynamic-top-row/four-direction model, so running its existing generator cannot certify the new contract.

No production source file was changed and no runtime test was run during this audit. The next implementation unit is a deterministic role-mask search/fixture plus tests for the four mandatory boundary slots, seven top clues, exactly-one RIGHT/DOWN ownership, full letter coverage, and connectedness. Production changes should wait until that fixture exists.

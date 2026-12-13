# QQCross border lexical feasibility — preliminary result

Status: **the four mandatory border answers are lexically compatible in the current dictionary**. This is a local crossing check only; it does not prove that a complete 8×12 topology can be filled.

## Source and method

- Source: `data/scanword-dictionary.json` on `main`.
- Source blob at inspection: `d675534f649190012fcdcd8ecf114242251073d5`.
- Raw records inspected: 2,289.
- Answers normalized to uppercase Russian letters (non-letter characters removed), grouped by unique answer, and restricted to lengths 2–11: 2,036 unique answers.
- For this preliminary check, a usable clue means a non-empty clue containing at least one Russian letter. This is not a replacement for the production dictionary normalizer or human clue review.
- Unique 11-letter answers with such a clue: 63.
- Unique 7-letter answers with such a clue: 275.

## Crossing constraints

The mandatory border slots are:

- DOWN from (0,1), 11 letters: cells (1,1)..(11,1).
- DOWN from (0,2), 11 letters: cells (1,2)..(11,2).
- RIGHT from (1,0), 7 letters: cells (1,1)..(1,7).
- RIGHT from (2,0), 7 letters: cells (2,1)..(2,7).

The four intersections impose only these first-two-letter constraints:

- horizontal row 1 starts with the first letter of vertical word 1, then the first letter of vertical word 2;
- horizontal row 2 starts with the second letter of vertical word 1, then the second letter of vertical word 2.

A deterministic exhaustive pass over the unique normalized answers found:

- 400 ordered pairs of distinct 11-letter answers for which both required 7-letter prefixes exist;
- 6,279 compatible ordered four-answer combinations (two vertical + two horizontal) in the checked dictionary snapshot.

## Concrete witness

| Slot | Answer | Dictionary clue |
|---|---|---|
| DOWN (0,1), 11 | ТРЕУГОЛЬНИК | Фигура с тремя сторонами и углами |
| DOWN (0,2), 11 | РАЗВЛЕЧЕНИЕ | Занятие для отдыха и удовольствия. |
| RIGHT (1,0), 7 | ТРИБУНА | Возвышение для оратора. |
| RIGHT (2,0), 7 | РАССВЕТ | Начало утра |

The crossings agree:

- Row 1 begins ТР: ТРИБУНА.
- Row 2 begins РА: РАССВЕТ.

All four answers are distinct and have dictionary clue records. This is a concrete witness for the four-way lexical crossing constraint.

## What this proves — and what it does not

**Proven:** the new mandatory four-answer border does not fail immediately because of the dictionary's first two crossing letters. The earlier concern that no compatible four-word set might exist is disproven.

**Not proven:** a complete grid with all 96 cells assigned, seven top clues, full left clue border, only RIGHT/DOWN, at least five central clue cells, connected word graph, valid internal slot lengths, clue ownership, and all crossing constraints. The five remaining top-row questions also need downward slots, and all remaining letters must be covered without creating illegal boundary endings.

The next feasibility stage must search complete role masks and solve every slot jointly. It must use the production normalization/indexing rules and the independent validator, not rely on this small prefix-only witness.

## Reproduction outline

For each ordered pair of distinct unique 11-letter answers A and B:
1. Find unique 7-letter answers C with prefix A[0]+B[0].
2. Find unique 7-letter answers D with prefix A[1]+B[1].
3. Every pair (C,D) gives a four-answer crossing-compatible combination.

All counts above refer only to the dictionary snapshot and normalization rules stated in this document. No production code was changed and no runtime test suite was run for this check.


## Stronger check: all seven top clues and both first answer rows

The four-answer check above is necessary but not sufficient. The five remaining top questions at (0,3)..(0,7) also have to start DOWN answers. Because rows 1 and 2, columns 1..7 are forced letters, the two horizontal 7-letter boundary answers jointly determine the first two letters of all seven vertical answers.

A second exhaustive prefix check was run over the same normalized dictionary snapshot:

- Horizontal candidates: 275 unique 7-letter answers with Russian-text clues.
- Vertical candidates for columns 1–2: 63 unique 11-letter answers with Russian-text clues.
- Vertical candidates for columns 3–7: 1,497 unique 3–10-letter answers with Russian-text clues.
- Compatible ordered pairs of distinct horizontal 7-letter answers for which all seven column-prefix pairs have at least one valid vertical candidate: **49**.

This proves that the stronger seven-column/two-row lexical strip is also satisfiable in the dictionary snapshot.

### Concrete seven-column witness

| Column | Top clue | DOWN answer | Length | Terminal |
|---:|---|---|---:|---|
| 1 | (0,1) | ПРИКЛЮЧЕНИЕ | 11 | bottom boundary |
| 2 | (0,2) | РАЗВЛЕЧЕНИЕ | 11 | bottom boundary |
| 3 | (0,3) | ОДЕЯЛО | 6 | (7,3) |
| 4 | (0,4) | ПУХ | 3 | (4,4) |
| 5 | (0,5) | УЖИН | 4 | (5,5) |
| 6 | (0,6) | СКЕЛЕТ | 6 | (7,6) |
| 7 | (0,7) | КАНАТ | 5 | (6,7) |

The two left-border horizontal answers are:

| Clue | RIGHT answer | First two letters |
|---|---|---|
| (1,0) | ПРОПУСК | ПР |
| (2,0) | РАДУЖКА | РА |

Every vertical answer starts with the corresponding two letters from ПРОПУСК and РАДУЖКА. All nine answer records have non-empty Russian-text clue records in the source dictionary. The two 11-letter words terminate at the bottom boundary; the other five terminate inside the board at the coordinates shown.

**Important boundary:** this witness proves the top seven DOWN starts and both mandatory horizontal border answers can be assigned consistently through rows 1 and 2. It still does not fill or validate the remaining lower-right area. The five internal terminal question cells must be integrated into a complete connected topology, and every remaining letter must receive valid word ownership.

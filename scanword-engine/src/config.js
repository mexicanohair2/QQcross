export const CONFIG = Object.freeze({
  WIDTH: 8,
  HEIGHT: 12,
  TOTAL_CELLS: 96,
  REQUIRED_TOP_QUESTION_COLUMNS: Object.freeze([1, 2, 3, 4, 5, 6, 7]),
  FORBIDDEN_RIGHT_QUESTION_ROWS: Object.freeze(Array.from({ length: 11 }, (_, index) => index + 1)),
  SPECIAL_ELEVEN_LETTER_CHANCE: 0.25,
  MAX_SEARCH_NODES: 120000,
  MAX_GENERATION_MS: 2500,
  MIN_WORD_LENGTH: 2,
  MAX_WORD_LENGTH: 11,
  HISTORY_LIMIT: 100
});
export const DIRECTIONS = Object.freeze({
  right: Object.freeze({ dr: 0, dc: 1 }),
  down: Object.freeze({ dr: 1, dc: 0 })
});
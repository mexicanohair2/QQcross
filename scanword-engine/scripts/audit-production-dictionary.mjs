import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { normalizeAnswer, normalizeQuestion, prepareDictionary } from '../src/dictionary.js';

const here = dirname(fileURLToPath(import.meta.url));
const dictionaryPath = resolve(here, '../../data/scanword-dictionary.json');
const raw = JSON.parse(readFileSync(dictionaryPath, 'utf8'));
if (!Array.isArray(raw)) throw new Error('Production dictionary must be a JSON array.');

const lengthCounts = {};
const answerGroups = new Map();
const questionGroups = new Map();
const rejectionCodes = {};
let emptyClues = 0;
let invalidCharacters = 0;
let oneLetterAnswers = 0;
let overlengthAnswers = 0;
let emptyAnswers = 0;
let imageRecords = 0;
let logicRecords = 0;
let shortCluesUnder15 = 0;
let shortCluesUnder18 = 0;
const shortClueReview = [];
const longClueReview = [];
let recordsWithCategory = 0;
let recordsWithEditorialDifficulty = 0;
let recordsWithProvenance = 0;
let recordsMarkedEditoriallyReviewed = 0;
let duplicateIds = 0;
const seenIds = new Set();
const categories = {};
const validationStatuses = {};
const difficultySources = {};
let longClues = 0;

for (const item of raw) {
  const answer = normalizeAnswer(item?.answer);
  const clue = String(item?.clue ?? item?.question ?? '').trim();
  const questionKey = normalizeQuestion(clue);

  lengthCounts[answer.length] = (lengthCounts[answer.length] ?? 0) + 1;
  if (!answer) emptyAnswers++;
  if (answer && !/^[А-ЯЁ]+$/u.test(answer)) invalidCharacters++;
  if (answer.length === 1) oneLetterAnswers++;
  if (answer.length > 11) overlengthAnswers++;
  if (!clue) emptyClues++;
  if (clue.length > 0 && clue.length < 15) shortCluesUnder15++;
  if (clue.length > 0 && clue.length < 18) {
    shortCluesUnder18++;
    shortClueReview.push({ answer, clue, length: clue.length });
  }
  if (clue.length > 110) {
    longClues++;
    longClueReview.push({ answer, clue, length: clue.length });
  }
  if (item?.imageKey) imageRecords++;
  if (item?.logic === true) logicRecords++;
  if (String(item?.category ?? '').trim()) {
    recordsWithCategory++;
    categories[String(item.category).trim()] = (categories[String(item.category).trim()] ?? 0) + 1;
  }
  if (item?.difficulty !== undefined && item?.difficulty !== null && item?.difficulty !== '') recordsWithEditorialDifficulty++;
  if (item?.provenance) recordsWithProvenance++;
  if (item?.validation?.status === 'editorial_reviewed') recordsMarkedEditoriallyReviewed++;
  const id = item?.id == null ? null : String(item.id);
  if (id && seenIds.has(id)) duplicateIds++;
  if (id) seenIds.add(id);
  const status = String(item?.validation?.status ?? item?.validationStatus ?? 'legacy_unverified');
  validationStatuses[status] = (validationStatuses[status] ?? 0) + 1;

  if (!answerGroups.has(answer)) answerGroups.set(answer, []);
  answerGroups.get(answer).push({ answer, clue, imageKey: item?.imageKey ?? null });

  if (questionKey) {
    if (!questionGroups.has(questionKey)) questionGroups.set(questionKey, []);
    questionGroups.get(questionKey).push({ answer, imageKey: item?.imageKey ?? null });
  }
}

const prepared = prepareDictionary(raw);
for (const error of prepared.errors) {
  for (const code of error.codes) rejectionCodes[code] = (rejectionCodes[code] ?? 0) + 1;
}

const duplicateAnswers = [...answerGroups.entries()]
  .filter(([answer, items]) => answer && items.length > 1)
  .map(([answer, items]) => ({ answer, count: items.length, clues: items.slice(0, 3).map(item => item.clue) }))
  .sort((a, b) => b.count - a.count);
const duplicateQuestions = [...questionGroups.entries()]
  .filter(([, items]) => new Set(items.map(item => normalizeAnswer(item.answer))).size > 1)
  .map(([question, items]) => ({
    question,
    answers: [...new Set(items.map(item => normalizeAnswer(item.answer)))],
    imageKeys: [...new Set(items.map(item => item.imageKey).filter(Boolean))]
  }));
const safeImagePromptGroups = duplicateQuestions.filter(group =>
  /изображено на картинке|показано на картинке/u.test(group.question)
  && group.imageKeys.length === group.answers.length
);
const suspiciousDuplicateQuestionGroups = duplicateQuestions.filter(group =>
  !safeImagePromptGroups.includes(group)
);

const report = {
  source: 'data/scanword-dictionary.json',
  rawRecords: raw.length,
  playableUniqueEntries: prepared.entries.length,
  validVariants: prepared.variants.length,
  rejectedRecords: prepared.errors.length,
  rejectionCodes,
  duplicateAnswerGroups: duplicateAnswers.length,
  duplicateAnswerRecords: raw.length - new Set(raw.map(item => normalizeAnswer(item?.answer))).size,
  duplicateQuestionGroupsAcrossAnswers: duplicateQuestions.length,
  safeSharedImagePromptGroups: safeImagePromptGroups.length,
  suspiciousDuplicateQuestionGroups: suspiciousDuplicateQuestionGroups.length,
  rawAnswerLengths: lengthCounts,
  entriesWithImages: imageRecords,
  entriesMarkedLogic: logicRecords,
  recordsWithCategory,
  categoryCount: Object.keys(categories).length,
  categories,
  recordsWithSuppliedDifficulty: recordsWithEditorialDifficulty,
  recordsWithProvenance,
  recordsMarkedEditoriallyReviewed,
  validationStatuses,
  duplicateIds,
  shortCluesUnder15Characters: shortCluesUnder15,
  shortCluesUnder18Characters: shortCluesUnder18,
  longCluesOver110Characters: longClues,
  clueReviewSamples: {
    short: shortClueReview.slice(0, 25),
    long: longClueReview.slice(0, 25)
  },
  oneLetterAnswers: oneLetterAnswers,
  answersOver11Letters: overlengthAnswers,
  emptyAnswers,
  emptyClues,
  invalidAnswerCharacters: invalidCharacters,
  topDuplicateAnswers: duplicateAnswers.slice(0, 12),
  warningCounts: {
    duplicateAnswers: prepared.stats.duplicateAnswerWarnings,
    duplicateQuestions: prepared.stats.duplicateQuestionWarnings,
    shortQuestionReview: prepared.stats.shortQuestionWarnings,
    longQuestionReview: prepared.stats.longQuestionWarnings
  }
};

console.log(JSON.stringify(report, null, 2));

if (prepared.entries.length < 1500) {
  throw new Error('Too few playable unique dictionary entries: ' + prepared.entries.length);
}
if (!prepared.entries.some(item => item.answer.length === 11)) {
  throw new Error('Production dictionary has no usable 11-letter answer.');
}
if (duplicateIds > 0) throw new Error('Production dictionary contains duplicate stable IDs.');
if (recordsWithCategory < 200) throw new Error('Curated category metadata unexpectedly missing.');
if (recordsWithProvenance < 200) throw new Error('Curated provenance metadata unexpectedly missing.');

import { ANSWER_DIRECTIONS, CONFIG, DIRECTIONS } from './config.js';
import { buildIndexes, canonicalAnswerKey, findCandidates, getDifficultyFitScore, getFamiliarityFitScore, normalizeQuestion, prepareDictionary } from './dictionary.js';
import { createRng, shuffle } from './rng.js';

function pointKey(point) {
  return point.row + ',' + point.col;
}

function crossingConstraints(orientation, letters) {
  const constraints = [];
  for (let position = 0; position < orientation.coordinates.length; position++) {
    const coordinate = orientation.coordinates[position];
    const letter = letters.get(pointKey(coordinate));
    if (letter !== undefined) constraints.push({ position, letter });
  }
  return constraints;
}

function validateSlotGeometry(slot) {
  if (
    !slot
    || !Array.isArray(slot.endpoints)
    || slot.endpoints.length !== 2
    || !Array.isArray(slot.coordinates)
    || slot.coordinates.length !== slot.length
  ) return false;
  const firstKey = pointKey(slot.endpoints[0]);
  const lastKey = pointKey(slot.endpoints[1]);

  if (slot.special === 'RIGHT_EDGE_STANDARD_BOUNDARY') {
    if (
      slot.axis !== 'horizontal'
      || slot.length < CONFIG.MIN_WORD_LENGTH
      || slot.length > CONFIG.MAX_STANDARD_ANSWER_LENGTH
      || slot.directionOptions.length !== 1
      || slot.endpoints[0]?.boundary
      || slot.endpoints[1]?.row !== slot.endpoints[0]?.row
      || slot.endpoints[1]?.col !== CONFIG.WIDTH
      || slot.endpoints[1]?.boundary !== true
    ) return false;
    const option = slot.directionOptions[0];
    if (
      option.direction !== 'right'
      || pointKey(option.clueCell) !== pointKey(slot.endpoints[0])
      || !option.terminalCell?.boundary
      || option.terminalCell.row !== slot.endpoints[0].row
      || option.terminalCell.col !== CONFIG.WIDTH
      || option.coordinates.length !== slot.length
    ) return false;
    const expectedStart = slot.endpoints[0].col + 1;
    return option.coordinates.every((coordinate, index) =>
      coordinate.row === slot.endpoints[0].row
      && coordinate.col === expectedStart + index
      && coordinate.col <= CONFIG.WIDTH - 1
      && slot.coordinates[index]?.row === coordinate.row
      && slot.coordinates[index]?.col === coordinate.col
    ) && slot.endpoints[0].col + slot.length === CONFIG.WIDTH - 1;
  }

  if (slot.special === 'ELEVEN_LETTER_BOTTOM_BOUNDARY') {
    if (
      slot.length !== 11
      || slot.directionOptions.length !== 1
      || pointKey(slot.endpoints[0]) !== '0,1'
      || slot.endpoints[1]?.row !== CONFIG.HEIGHT
      || slot.endpoints[1]?.col !== 1
      || slot.endpoints[1]?.boundary !== true
    ) return false;
    const option = slot.directionOptions[0];
    if (
      pointKey(option.clueCell) !== '0,1'
      || option.direction !== 'down'
      || !option.terminalCell?.boundary
      || option.terminalCell.row !== CONFIG.HEIGHT
      || option.terminalCell.col !== 1
      || option.coordinates.length !== 11
    ) return false;
    return option.coordinates.every((coordinate, index) =>
      coordinate.row === index + 1
      && coordinate.col === 1
      && slot.coordinates[index]?.row === coordinate.row
      && slot.coordinates[index]?.col === coordinate.col
    );
  }

  if (
    slot.endpoints.some(endpoint =>
      endpoint.boundary
      || !Number.isInteger(endpoint.row)
      || !Number.isInteger(endpoint.col)
      || endpoint.row < 0 || endpoint.row >= CONFIG.HEIGHT
      || endpoint.col < 0 || endpoint.col >= CONFIG.WIDTH
    )
    || slot.directionOptions.length !== 1
  ) return false;

  const [start, end] = slot.endpoints;
  const horizontal = start.row === end.row;
  const vertical = start.col === end.col;
  if (horizontal === vertical) return false;
  const distance = Math.abs(end.row - start.row) + Math.abs(end.col - start.col);
  if (distance !== slot.length + 1) return false;

  const rowStep = Math.sign(end.row - start.row);
  const colStep = Math.sign(end.col - start.col);
  for (let index = 0; index < slot.length; index++) {
    const expected = {
      row: start.row + rowStep * (index + 1),
      col: start.col + colStep * (index + 1)
    };
    if (
      slot.coordinates[index]?.row !== expected.row
      || slot.coordinates[index]?.col !== expected.col
    ) return false;
  }

  const expectedDirection = horizontal ? 'right' : 'down';
  if (slot.directionOptions[0]?.direction !== expectedDirection) return false;

  for (const option of slot.directionOptions ?? []) {
    const vector = DIRECTIONS[option.direction];
    if (!ANSWER_DIRECTIONS.includes(option.direction) || !vector || !option.clueCell || !option.terminalCell) return false;

    const clueKey = pointKey(option.clueCell);
    const terminalKey = pointKey(option.terminalCell);
    if (!(
      (clueKey === firstKey && terminalKey === lastKey)
      || (clueKey === lastKey && terminalKey === firstKey)
    )) return false;

    if (!Array.isArray(option.coordinates) || option.coordinates.length !== slot.length) return false;
    const baseCoordinates = new Set(slot.coordinates.map(pointKey));
    if (option.coordinates.some(coordinate => !baseCoordinates.has(pointKey(coordinate)))) return false;
    for (let index = 0; index < option.coordinates.length; index++) {
      const expectedRow = option.clueCell.row + vector.dr * (index + 1);
      const expectedCol = option.clueCell.col + vector.dc * (index + 1);
      if (
        option.coordinates[index].row !== expectedRow
        || option.coordinates[index].col !== expectedCol
        || expectedRow < 0
        || expectedCol < 0
        || expectedRow >= CONFIG.HEIGHT
        || expectedCol >= CONFIG.WIDTH
      ) return false;
    }
    const last = option.coordinates[option.coordinates.length - 1];
    const terminalRow = last.row + vector.dr;
    const terminalCol = last.col + vector.dc;
    if (terminalRow !== option.terminalCell.row || terminalCol !== option.terminalCell.col) return false;
  }

  return slot.directionOptions.length > 0;
}

function calculateSlotDegrees(slots) {
  const cellSets = slots.map(slot => new Set(slot.coordinates.map(pointKey)));
  return slots.map((slot, index) => {
    let degree = 0;
    for (let other = 0; other < slots.length; other++) {
      if (other === index) continue;
      if (slots[other].coordinates.some(point => cellSets[index].has(pointKey(point)))) degree++;
    }
    return degree;
  });
}

function hasUnassignedOutgoingOption(questionKeys, unassignedSlots, directionUse) {
  for (const clueKey of questionKeys) {
    if ((directionUse.get(clueKey)?.size ?? 0) > 0) continue;

    const possible = unassignedSlots.some(slot =>
      slot.directionOptions.some(option =>
        pointKey(option.clueCell) === clueKey
        && !directionUse.get(clueKey)?.has(option.direction)
      )
    );
    if (!possible) return false;
  }
  return true;
}

function hasEnoughContentCapacity(unassignedCount, usedImages, usedLogicClues, requiredImageCount, minimumLogicClueCells) {
  if (requiredImageCount - usedImages.size > unassignedCount) return false;
  if (minimumLogicClueCells - usedLogicClues.size > unassignedCount) return false;
  return true;
}

function prioritizeSpecialElevenCandidates(candidates, specialSlot, allSlots, indexes, allowedDirections = null, preferredAnswer = null) {
  const specialKeys = new Set(specialSlot.coordinates.map(pointKey));
  const crossingSlots = allSlots.filter(slot =>
    slot.id !== specialSlot.id
    && slot.coordinates.some(point => specialKeys.has(pointKey(point)))
  );

  return candidates.map(candidate => {
    const imposedLetters = new Map(candidate.coordinates.map((point, index) => [
      pointKey(point),
      candidate.entry.answer[index]
    ]));
    let unsupported = 0;
    let supportVariants = 0;
    let supportAnswers = 0;

    for (const slot of crossingSlots) {
      let bestVariants = 0;
      let bestAnswers = 0;
      for (const orientation of slot.directionOptions) {
        if (slot.requiredDirection && orientation.direction !== slot.requiredDirection) continue;
        if (allowedDirections instanceof Set && !allowedDirections.has(orientation.direction)) continue;
        const constraints = crossingConstraints(orientation, imposedLetters);
        if (!constraints.length) continue;
        const matches = findCandidates(indexes, slot.length, constraints)
          .filter(entry => entry.answer !== candidate.entry.answer);
        const distinctAnswers = new Set(matches.map(entry => entry.answer)).size;
        if (distinctAnswers > bestAnswers) {
          bestAnswers = distinctAnswers;
          bestVariants = matches.length;
        }
      }
      if (bestAnswers === 0) unsupported++;
      supportAnswers += bestAnswers;
      supportVariants += bestVariants;
    }

    return {
      ...candidate,
      specialSupport: {
        unsupported,
        supportedSlots: crossingSlots.length - unsupported,
        answers: supportAnswers,
        variants: supportVariants
      }
    };
  }).sort((a, b) =>
    Number(b.entry.answer === preferredAnswer) - Number(a.entry.answer === preferredAnswer)
    || a.specialSupport.unsupported - b.specialSupport.unsupported
    || b.specialSupport.supportedSlots - a.specialSupport.supportedSlots
    || b.specialSupport.answers - a.specialSupport.answers
    || b.priority - a.priority
    || a.tie - b.tie
  );
}

function makePlacementCandidates(slot, state, indexes, options, random) {
  const result = [];
  // Only a curated set of real, familiar Russian two-letter words is allowed.
  // Pronouns and other filler entries are intentionally excluded.
  const allowedShortAnswers = new Set((options.allowedShortAnswers ?? [
    'ЁЖ', 'ЯД', 'УМ', 'ЮГ', 'УС'
  ]).map(canonicalAnswerKey));
  if (slot.special !== 'ELEVEN_LETTER_BOTTOM_BOUNDARY' && slot.length > CONFIG.MAX_STANDARD_ANSWER_LENGTH) return result;
  for (const orientation of slot.directionOptions ?? []) {
    // The production contract is enforced here, not only by the generator caller.
    if (slot.requiredDirection && orientation.direction !== slot.requiredDirection) continue;
    if (options.allowedDirections instanceof Set && !options.allowedDirections.has(orientation.direction)) continue;
    const clueKey = pointKey(orientation.clueCell);
    const usedDirections = state.directionUse.get(clueKey);
    // One clue cell owns exactly one question/answer, regardless of axis.
    // A direction-only lock still allowed one horizontal AND one vertical
    // answer to start from the same cell, producing duplicate clue records.
    if (usedDirections?.size) continue;

    const constraints = crossingConstraints(orientation, state.letters);
    const candidates = findCandidates(indexes, slot.length, constraints);

    for (const entry of candidates) {
      const plannedDomain = options.allowedEntryIdsBySlot?.get(slot.id);
      if (plannedDomain && !plannedDomain.has(entry.id)) continue;
      if (slot.length === 2 && !allowedShortAnswers.has(canonicalAnswerKey(entry.answer))) continue;
      if (state.usedAnswers.has(canonicalAnswerKey(entry.answer))) continue;
      const normalizedQuestion = normalizeQuestion(entry.question);
      const previousQuestionUses = state.usedQuestions.get(normalizedQuestion) ?? [];
      if (previousQuestionUses.length) {
        const reusablePicturePrompt = Boolean(
          entry.imageKey
          && /изображено на картинке|показано на картинке/u.test(normalizedQuestion)
          && previousQuestionUses.every(use => use.imageKey && use.imageKey !== entry.imageKey)
        );
        if (!reusablePicturePrompt) continue;
      }

      if (entry.imageKey) {
        if (state.usedImages.has(entry.imageKey)) continue;
        if (state.usedImageClueCells.has(clueKey)) continue;
        if (state.usedImages.size >= options.requiredImageCount) continue;
      }

      const isNewLogicClue = entry.logic && !state.usedLogicClues.has(clueKey);
      const priority =
        (entry.imageKey && state.usedImages.size < options.requiredImageCount ? 1000 : 0)
        + (isNewLogicClue && state.usedLogicClues.size < options.minimumLogicClueCells ? 100 : 0)
        + getDifficultyFitScore(entry.difficulty)
        + getFamiliarityFitScore(entry.familiarity)
        - (options.history?.usageCount?.(entry.id) ?? 0) * (options.repeatWordPenalty ?? 18)
        - (options.history?.questionUsageCount?.(entry.question, entry.imageKey) ?? 0) * (options.repeatQuestionPenalty ?? 12)
        + ((state.usedCategories.get(entry.category ?? 'other') ?? 0) === 0 ? (options.newCategoryBonus ?? 45) : 0);

      result.push({
        slotId: slot.id,
        entry,
        clueCell: { ...orientation.clueCell },
        terminalCell: { ...orientation.terminalCell },
        direction: orientation.direction,
        coordinates: orientation.coordinates.map(point => ({ ...point })),
        priority,
        tie: random()
      });
    }
  }

  result.sort((a, b) => b.priority - a.priority || a.tie - b.tie);
  return result;
}

/**
 * Bounded CSP/Backtracking solver for a fixed set of geometric answer slots.
 *
 * Each slot must receive exactly one real dictionary entry and one endpoint
 * orientation. The solver uses positional-letter indexes, MRV slot ordering,
 * crossing propagation, duplicate-answer exclusion, per-clue direction locks,
 * and reversible state changes.
 *
 * This is a solver kernel, not a complete board-mask generator. A separate
 * topology builder must supply the slots and validate the 96-cell role grid.
 */
export function solveSlotsCsp(inputSlots, inputDictionary, options = {}) {
  const started = Date.now();
  const seed = options.seed ?? 1;
  const random = createRng(seed);
  const prepared = options.preparedDictionary ?? prepareDictionary(inputDictionary, { foldYo: options.foldYo === true });
  const maxNodes = options.maxNodes ?? CONFIG.MAX_SEARCH_NODES;
  const maxTimeMs = options.maxTimeMs ?? CONFIG.MAX_GENERATION_MS;
  const requiredImageCount = options.requiredImageCount ?? 0;
  const minimumLogicClueCells = options.minimumLogicClueCells ?? 3;
  const requireEveryClueStarts = options.requireEveryClueStarts !== false;
  const allowedDirections = new Set(ANSWER_DIRECTIONS.filter(direction =>
    !Array.isArray(options.allowedDirections) || options.allowedDirections.includes(direction)
  ));

  if (!Array.isArray(inputSlots) || inputSlots.length === 0) {
    return {
      ok: false,
      reason: 'NO_SLOTS',
      message: 'Для CSP не переданы слоты ответов.',
      seed,
      nodes: 0,
      elapsedMs: Date.now() - started,
      dictionaryStats: prepared.stats
    };
  }

  if (prepared.entries.length === 0) {
    return {
      ok: false,
      reason: 'EMPTY_DICTIONARY',
      message: 'После проверки в словаре не осталось допустимых ответов.',
      seed,
      nodes: 0,
      elapsedMs: Date.now() - started,
      dictionaryStats: prepared.stats
    };
  }

  const seenSlotIds = new Set();
  for (const slot of inputSlots) {
    if (!slot?.id || seenSlotIds.has(slot.id) || !Number.isInteger(slot.length) || slot.length < 2
      || !Array.isArray(slot.coordinates) || slot.coordinates.length !== slot.length
      || !Array.isArray(slot.directionOptions) || slot.directionOptions.length === 0
      || !validateSlotGeometry(slot)) {
      return {
        ok: false,
        reason: 'INVALID_SLOT',
        message: 'Слот имеет некорректный ID, длину, координаты или варианты направления.',
        slotId: slot?.id ?? null,
        seed,
        nodes: 0,
        elapsedMs: Date.now() - started,
        dictionaryStats: prepared.stats
      };
    }
    seenSlotIds.add(slot.id);
  }

  const indexes = options.indexes ?? buildIndexes(prepared.variants, { foldYo: options.foldYo === true });
  const slots = inputSlots.map(slot => ({
    ...slot,
    coordinates: slot.coordinates.map(point => ({ ...point })),
    directionOptions: slot.directionOptions.map(option => ({
      ...option,
      clueCell: { ...option.clueCell },
      terminalCell: { ...option.terminalCell },
      coordinates: option.coordinates.map(point => ({ ...point }))
    }))
  }));

  const questionKeys = [...new Set(slots
    .filter(slot => slot.special === 'ELEVEN_LETTER_BOTTOM_BOUNDARY' || slot.length <= CONFIG.MAX_STANDARD_ANSWER_LENGTH)
    .flatMap(slot => slot.directionOptions.map(option => pointKey(option.clueCell)))
  )];
  const requiredLetterKeys = new Set((options.requiredLetterCells ?? []).map(pointKey));
  const requiredQuestionKeys = new Set((options.requiredQuestionCells ?? []).map(pointKey));

  const state = {
    letters: new Map(),
    directionUse: new Map(),
    usedAnswers: new Set(),
    usedQuestions: new Map(),
    usedEntryIds: new Set(),
    usedImages: new Set(),
    usedImageClueCells: new Set(),
    usedLogicClues: new Set(),
    usedCategories: new Map(),
    assignments: new Map()
  };

  const degrees = calculateSlotDegrees(slots);
  let nodes = 0;
  let deepest = 0;
  let budgetExceeded = false;
  let cancelled = false;
  let lastDeadEnd = null;
  let deepestDeadEnd = null;
  let deepestDeadEndAt = -1;
  const searchTrace = [];

  function recordDeadEnd(info) {
    const depth = state.assignments.size;
    lastDeadEnd = info;
    if (depth >= deepestDeadEndAt) {
      deepestDeadEndAt = depth;
      deepestDeadEnd = { ...info, depth, assignedSlots: depth, remainingSlots: slots.length - depth };
    }
  }

  function recordSearchChoice(slot, candidates) {
    if (!options.captureTrace || searchTrace.length >= 120) return;
    searchTrace.push({
      depth: state.assignments.size,
      slotId: slot.id,
      length: slot.length,
      candidateCount: candidates.length,
      firstAnswers: candidates.slice(0, 5).map(candidate => candidate.entry.answer)
    });
  }

  function addPlacement(placement) {
    const entry = placement.entry;
    const clueKey = pointKey(placement.clueCell);
    if (!state.directionUse.has(clueKey)) state.directionUse.set(clueKey, new Set());
    state.directionUse.get(clueKey).add(placement.direction);

    const addedLetters = [];
    for (let index = 0; index < placement.coordinates.length; index++) {
      const key = pointKey(placement.coordinates[index]);
      if (!state.letters.has(key)) {
        state.letters.set(key, entry.answer[index]);
        addedLetters.push(key);
      }
    }

    state.usedAnswers.add(canonicalAnswerKey(entry.answer));
    const normalizedQuestion = normalizeQuestion(entry.question);
    if (!state.usedQuestions.has(normalizedQuestion)) state.usedQuestions.set(normalizedQuestion, []);
    state.usedQuestions.get(normalizedQuestion).push({ entryId: entry.id, imageKey: entry.imageKey ?? null });
    state.usedEntryIds.add(entry.id);
    if (entry.imageKey) {
      state.usedImages.add(entry.imageKey);
      state.usedImageClueCells.add(clueKey);
    }
    if (entry.logic) state.usedLogicClues.add(clueKey);
    const category = entry.category ?? 'other';
    state.usedCategories.set(category, (state.usedCategories.get(category) ?? 0) + 1);
    state.assignments.set(placement.slotId, {
      ...placement,
      addedLetters,
      clueKey
    });

    return addedLetters;
  }

  function undoPlacement(placement) {
    const saved = state.assignments.get(placement.slotId);
    if (!saved) return;

    for (const key of saved.addedLetters) state.letters.delete(key);

    const directions = state.directionUse.get(saved.clueKey);
    directions?.delete(saved.direction);
    if (directions?.size === 0) state.directionUse.delete(saved.clueKey);

    state.usedAnswers.delete(canonicalAnswerKey(saved.entry.answer));
    const normalizedQuestion = normalizeQuestion(saved.entry.question);
    const questionUses = state.usedQuestions.get(normalizedQuestion) ?? [];
    const remainingQuestionUses = questionUses.filter(use => use.entryId !== saved.entry.id);
    if (remainingQuestionUses.length) state.usedQuestions.set(normalizedQuestion, remainingQuestionUses);
    else state.usedQuestions.delete(normalizedQuestion);
    state.usedEntryIds.delete(saved.entry.id);
    if (saved.entry.imageKey) {
      state.usedImages.delete(saved.entry.imageKey);
      state.usedImageClueCells.delete(saved.clueKey);
    }
    const category = saved.entry.category ?? 'other';
    const categoryCount = state.usedCategories.get(category) ?? 0;
    if (categoryCount <= 1) state.usedCategories.delete(category);
    else state.usedCategories.set(category, categoryCount - 1);
    if (saved.entry.logic) {
      const stillUsedAtClue = [...state.assignments.values()].some(item =>
        item.slotId !== placement.slotId
        && item.clueKey === saved.clueKey
        && item.entry.logic
      );
      if (!stillUsedAtClue) state.usedLogicClues.delete(saved.clueKey);
    }
    state.assignments.delete(placement.slotId);
  }

  function completeSpecialShortSlots(remainingShortSlots) {
    if (options.signal?.aborted) {
      cancelled = true;
      return false;
    }
    if (nodes >= maxNodes || Date.now() - started > maxTimeMs) {
      budgetExceeded = true;
      return false;
    }
    nodes++;
    deepest = Math.max(deepest, state.assignments.size);

    if (remainingShortSlots.length === 0) return search();

    let chosenSlot = null;
    let chosenCandidates = null;
    let chosenDegree = -1;

    // The special 11-letter answer intersects six short slots. Assign those
    // constrained two-letter words as one matching phase before the longer
    // fill words, instead of leaving their combinatorial permutations to the
    // tail of ordinary MRV backtracking.
    for (const slot of remainingShortSlots) {
      const candidates = makePlacementCandidates(slot, state, indexes, {
        requiredImageCount,
        minimumLogicClueCells,
        history: options.history,
        allowedDirections,
        repeatWordPenalty: options.repeatWordPenalty,
        repeatQuestionPenalty: options.repeatQuestionPenalty,
        allowedEntryIdsBySlot: options.allowedEntryIdsBySlot
      }, random);

      if (candidates.length === 0) {
        recordDeadEnd({
          reason: 'SPECIAL_SHORT_SLOT_EMPTY_DOMAIN',
          slotId: slot.id,
          slotLength: slot.length
        });
        return false;
      }

      const slotDegree = degrees[slots.findIndex(item => item.id === slot.id)] ?? 0;
      if (
        chosenCandidates === null
        || candidates.length < chosenCandidates.length
        || (candidates.length === chosenCandidates.length && slotDegree > chosenDegree)
      ) {
        chosenSlot = slot;
        chosenCandidates = candidates;
        chosenDegree = slotDegree;
      }
    }

    recordSearchChoice(chosenSlot, chosenCandidates);
    const nextShortSlots = remainingShortSlots.filter(slot => slot.id !== chosenSlot.id);
    for (const candidate of chosenCandidates) {
      addPlacement(candidate);
      if (completeSpecialShortSlots(nextShortSlots)) return true;
      undoPlacement(candidate);
      if (cancelled || budgetExceeded) return false;
    }

    recordDeadEnd({
      reason: 'SPECIAL_SHORT_SLOT_MATCHING_EXHAUSTED',
      slotId: chosenSlot?.id ?? null,
      slotLength: chosenSlot?.length ?? null,
      candidateCount: chosenCandidates?.length ?? 0
    });
    return false;
  }

  function search() {
    if (options.signal?.aborted) {
      cancelled = true;
      return false;
    }
    if (nodes >= maxNodes || Date.now() - started > maxTimeMs) {
      budgetExceeded = true;
      return false;
    }

    nodes++;
    deepest = Math.max(deepest, state.assignments.size);

    const remainingClues = questionKeys.filter(key => (state.directionUse.get(key)?.size ?? 0) === 0);
    if (remainingClues.length === 0) {
      const coveredQuestionKeys = new Set(state.directionUse.keys());
      for (const assignment of state.assignments.values()) {
        if (assignment.terminalCell && !assignment.terminalCell.boundary) {
          coveredQuestionKeys.add(pointKey(assignment.terminalCell));
        }
      }
      const lettersCovered = [...requiredLetterKeys].every(key => state.letters.has(key));
      const questionsCovered = [...requiredQuestionKeys].every(key => coveredQuestionKeys.has(key));
      const contentValid = lettersCovered
        && questionsCovered
        && state.usedImages.size === requiredImageCount
        && state.usedImageClueCells.size === requiredImageCount
        && state.usedLogicClues.size >= minimumLogicClueCells;

      if (!contentValid) {
        recordDeadEnd({
          reason: !lettersCovered ? 'UNCOVERED_LETTER_CELLS'
            : !questionsCovered ? 'UNCOVERED_QUESTION_CELLS'
              : 'CONTENT_REQUIREMENTS_UNMET',
          uncoveredLetters: [...requiredLetterKeys].filter(key => !state.letters.has(key)).slice(0, 12),
          uncoveredQuestions: [...requiredQuestionKeys].filter(key => !coveredQuestionKeys.has(key)).slice(0, 12),
          usedImages: state.usedImages.size,
          requiredImages: requiredImageCount,
          usedLogicClues: state.usedLogicClues.size,
          minimumLogicClueCells
        });
        return false;
      }

      const completedStructure = [...state.assignments.values()].map(assignment => ({
        entryId: assignment.entry.id,
        clueCell: assignment.clueCell,
        direction: assignment.direction,
        coordinates: assignment.coordinates
      }));
      if (options.history?.hasStructure?.(completedStructure)) {
        recordDeadEnd({ reason: 'RECENT_STRUCTURE_REPEAT' });
        return false;
      }
      return true;
    }

    if (!hasEnoughContentCapacity(
      remainingClues.length,
      state.usedImages,
      state.usedLogicClues,
      requiredImageCount,
      minimumLogicClueCells
    )) {
      recordDeadEnd({
        reason: 'CONTENT_REQUIREMENTS_UNREACHABLE',
        openClues: remainingClues.length,
        usedImages: state.usedImages.size,
        usedLogicClues: state.usedLogicClues.size
      });
      return false;
    }

    const unassigned = slots.filter(slot => !state.assignments.has(slot.id));

    // The optional eleven-letter answer is pinned first so the remaining
    // domains are built against the exact special answer selected by its plan.
    const specialElevenSlot = unassigned.find(slot =>
      slot.special === 'ELEVEN_LETTER_BOTTOM_BOUNDARY'
    );
    if (specialElevenSlot) {
      const candidates = makePlacementCandidates(specialElevenSlot, state, indexes, {
        requiredImageCount,
        minimumLogicClueCells,
        history: options.history,
        allowedDirections,
        repeatWordPenalty: options.repeatWordPenalty,
        repeatQuestionPenalty: options.repeatQuestionPenalty,
        allowedEntryIdsBySlot: options.allowedEntryIdsBySlot
      }, random);
      if (candidates.length === 0) {
        recordDeadEnd({
          reason: 'EMPTY_CANDIDATE_DOMAIN',
          slotId: specialElevenSlot.id,
          slotLength: specialElevenSlot.length
        });
        return false;
      }
      const ranked = prioritizeSpecialElevenCandidates(
        candidates,
        specialElevenSlot,
        slots,
        indexes,
        allowedDirections,
        options.preferredSpecialAnswer
      );
      const preferredKey = options.preferredSpecialAnswer
        ? canonicalAnswerKey(options.preferredSpecialAnswer, { foldYo: options.foldYo === true })
        : null;
      const selected = preferredKey
        ? ranked.filter(candidate =>
            canonicalAnswerKey(candidate.entry.answer, { foldYo: options.foldYo === true }) === preferredKey
          )
        : ranked;
      const supported = selected.filter(candidate => candidate.specialSupport.unsupported === 0);
      recordSearchChoice(specialElevenSlot, supported);
      if (supported.length === 0) {
        recordDeadEnd({
          reason: preferredKey ? 'PREFERRED_SPECIAL_ANSWER_UNAVAILABLE' : 'SPECIAL_CANDIDATES_UNSUPPORTED_AT_CROSSINGS',
          slotId: specialElevenSlot.id,
          preferredAnswer: options.preferredSpecialAnswer ?? null
        });
        return false;
      }
      for (const candidate of supported) {
        let conflict = false;
        for (let index = 0; index < candidate.coordinates.length; index++) {
          const key = pointKey(candidate.coordinates[index]);
          const existing = state.letters.get(key);
          if (existing !== undefined && existing !== candidate.entry.answer[index]) {
            conflict = true;
            break;
          }
        }
        if (conflict) continue;
        addPlacement(candidate);
        if (search()) return true;
        undoPlacement(candidate);
        if (cancelled || budgetExceeded) return false;
      }
      recordDeadEnd({
        reason: 'SPECIAL_ANSWER_BACKTRACK_EXHAUSTED',
        slotId: specialElevenSlot.id,
        candidateCount: supported.length
      });
      return false;
    }

    const clueGroups = new Map(remainingClues.map(key => [key, []]));
    const groupDegrees = new Map(remainingClues.map(key => [key, 0]));

    // A topology can expose both a horizontal and a vertical candidate from
    // one clue cell. These are alternatives, not mandatory separate words.
    // Group their domains by clue cell; CSP commits to exactly one direction.
    for (const slot of unassigned) {
      if (slot.special !== 'ELEVEN_LETTER_BOTTOM_BOUNDARY'
        && slot.length > CONFIG.MAX_STANDARD_ANSWER_LENGTH) continue;

      const candidates = makePlacementCandidates(slot, state, indexes, {
        requiredImageCount,
        minimumLogicClueCells,
        history: options.history,
        allowedDirections,
        repeatWordPenalty: options.repeatWordPenalty,
        repeatQuestionPenalty: options.repeatQuestionPenalty,
        allowedEntryIdsBySlot: options.allowedEntryIdsBySlot
      }, random);

      const degree = degrees[slots.findIndex(item => item.id === slot.id)] ?? 0;
      for (const candidate of candidates) {
        const clueKey = pointKey(candidate.clueCell);
        const group = clueGroups.get(clueKey);
        if (!group) continue;
        group.push(candidate);
        groupDegrees.set(clueKey, Math.max(groupDegrees.get(clueKey) ?? 0, degree));
      }
    }

    const unresolvedGroups = [...clueGroups.entries()].map(([clueKey, candidates]) => ({
      clueKey,
      candidates,
      degree: groupDegrees.get(clueKey) ?? 0
    }));
    const emptyGroup = unresolvedGroups.find(group => group.candidates.length === 0);
    if (emptyGroup) {
      recordDeadEnd({
        reason: 'EMPTY_CANDIDATE_DOMAIN',
        clueCell: emptyGroup.clueKey,
        candidateCount: 0,
        remainingClues: remainingClues.length
      });
      return false;
    }

    unresolvedGroups.sort((a, b) =>
      a.candidates.length - b.candidates.length
      || b.degree - a.degree
      || a.clueKey.localeCompare(b.clueKey)
    );
    const chosenGroup = unresolvedGroups[0];
    const chosenCandidates = chosenGroup.candidates;
    const representativeSlot = unassigned.find(slot =>
      chosenCandidates.some(candidate => candidate.slotId === slot.id)
    ) ?? null;
    recordSearchChoice(representativeSlot ?? { id: chosenGroup.clueKey, length: 0 }, chosenCandidates);

    for (const candidate of chosenCandidates) {
      if (options.signal?.aborted) {
        cancelled = true;
        return false;
      }

      let conflict = false;
      for (let index = 0; index < candidate.coordinates.length; index++) {
        const key = pointKey(candidate.coordinates[index]);
        const existing = state.letters.get(key);
        if (existing !== undefined && existing !== candidate.entry.answer[index]) {
          conflict = true;
          break;
        }
      }
      if (conflict) continue;

      addPlacement(candidate);
      if (search()) return true;
      undoPlacement(candidate);

      if (cancelled || budgetExceeded) return false;
    }

    recordDeadEnd({
      reason: 'BACKTRACK_EXHAUSTED',
      clueCell: chosenGroup.clueKey,
      slotId: representativeSlot?.id ?? null,
      slotLength: representativeSlot?.length ?? null,
      candidateCount: chosenCandidates.length
    });
    return false;
  }
  const solved = search();
  const elapsedMs = Date.now() - started;

  if (!solved) {
    return {
      ok: false,
      reason: cancelled ? 'CANCELLED' : budgetExceeded ? 'SEARCH_BUDGET_EXCEEDED' : 'NO_CSP_SOLUTION',
      message: cancelled
        ? 'Поиск отменён.'
        : budgetExceeded
          ? 'Поиск остановлен по лимиту времени или узлов.'
          : 'Не найдено согласованное назначение слов для всех слотов.',
      seed,
      nodes,
      deepest,
      elapsedMs,
      lastDeadEnd,
      deepestDeadEnd,
      ...(options.captureTrace ? { searchTrace } : {}),
      dictionaryStats: prepared.stats
    };
  }

  const assignedSlots = slots.filter(slot => state.assignments.has(slot.id));
  const words = assignedSlots.map((slot, index) => {
    const assignment = state.assignments.get(slot.id);
    return {
      id: 'w' + (index + 1),
      entryId: assignment.entry.id,
      answer: assignment.entry.answer,
      question: assignment.entry.question,
      clue: { ...assignment.clueCell },
      direction: assignment.direction,
      length: assignment.entry.answer.length,
      coordinates: assignment.coordinates.map(point => ({ ...point })),
      clueShort: assignment.entry.clueShort ?? assignment.entry.question,
      imageKey: assignment.entry.imageKey ?? null,
      logic: assignment.entry.logic === true,
      type: assignment.entry.type ?? 'text',
      difficulty: assignment.entry.difficulty ?? 1,
      tags: Array.isArray(assignment.entry.tags) ? [...assignment.entry.tags] : [],
      category: assignment.entry.category ?? 'other',
      familiarity: assignment.entry.familiarity ?? 'familiar',
      special: slot.special ?? null
    };
  });

  const questions = words.map(word => ({
    id: 'q_' + word.id,
    wordId: word.id,
    text: word.question,
    clue: { ...word.clue },
    direction: word.direction,
    length: word.length,
    imageKey: word.imageKey
  }));

  return {
    ok: true,
    words,
    questions,
    letters: new Map(state.letters),
    clueDirections: new Map([...state.directionUse].map(([key, values]) => [key, new Set(values)])),
    metrics: {
      slots: slots.length,
      assignedWords: words.length,
      uniqueAnswers: state.usedAnswers.size,
      crossings: [...state.letters.keys()].filter(key => {
        const count = words.filter(word => word.coordinates.some(point => pointKey(point) === key)).length;
        return count > 1;
      }).length,
      distinctImages: state.usedImages.size,
      distinctImageClueCells: state.usedImageClueCells.size,
      logicClueCells: state.usedLogicClues.size
    },
    seed,
    nodes,
    deepest,
    elapsedMs,
    dictionaryStats: prepared.stats
  };
}

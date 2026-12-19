import { CONFIG, DIRECTIONS } from './config.js';
import { buildIndexes, canonicalAnswerKey, findCandidates, getDifficultyFitScore, normalizeQuestion, prepareDictionary } from './dictionary.js';
import { createRng, shuffle } from './rng.js';
import { enforceArcConsistency } from './arc-consistency.js';

function pointKey(point) {
  return point.row + ',' + point.col;
}

function placementKey(candidate) {
  return candidate.entry.id + '\u0000' + pointKey(candidate.clueCell) + '\u0000' + candidate.direction;
}

function placementSignature(candidate, sharedCoordinates) {
  if (!sharedCoordinates.length) return '';
  const positions = new Map(candidate.coordinates.map((point, index) => [pointKey(point), index]));
  return sharedCoordinates.map(key => {
    const index = positions.get(key);
    return index === undefined ? '?' : candidate.entry.answer[index];
  }).join('');
}

function buildPlacementArcNeighbors(slots) {
  const neighbors = new Map(slots.map(slot => [slot.id, []]));
  const arcs = [];
  for (let firstIndex = 0; firstIndex < slots.length; firstIndex++) {
    const first = slots[firstIndex];
    const firstCoordinates = new Set(first.coordinates.map(pointKey));
    const firstClues = new Set(first.directionOptions.map(option => pointKey(option.clueCell)));
    for (let secondIndex = firstIndex + 1; secondIndex < slots.length; secondIndex++) {
      const second = slots[secondIndex];
      const sharedCoordinates = second.coordinates.map(pointKey).filter(key => firstCoordinates.has(key));
      const secondClues = new Set(second.directionOptions.map(option => pointKey(option.clueCell)));
      const sharedClues = [...firstClues].some(key => secondClues.has(key));
      if (!sharedCoordinates.length && !sharedClues) continue;
      const forward = { leftId: first.id, rightId: second.id, sharedCoordinates };
      const reverse = { leftId: second.id, rightId: first.id, sharedCoordinates };
      arcs.push(forward, reverse);
      neighbors.get(first.id).push(reverse);
      neighbors.get(second.id).push(forward);
    }
  }
  return { arcs, neighbors };
}

function buildPlacementSupportIndex(domain, arc) {
  const index = new Map();
  for (const candidate of domain) {
    const signature = placementSignature(candidate, arc.sharedCoordinates);
    if (!index.has(signature)) index.set(signature, new Set());
    index.get(signature).add(pointKey(candidate.clueCell));
  }
  return index;
}

function hasPlacementSupport(candidate, supportIndex, arc) {
  const clueKeys = supportIndex.get(placementSignature(candidate, arc.sharedCoordinates));
  if (!clueKeys?.size) return false;
  const clueKey = pointKey(candidate.clueCell);
  return clueKeys.size > 1 || !clueKeys.has(clueKey);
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

  if (slot.special === 'LEFT_BORDER_RIGHT_BOUNDARY') {
    if (
      slot.length !== CONFIG.WIDTH - 1
      || slot.directionOptions.length !== 1
      || ![1, 2].includes(slot.endpoints[0]?.row)
      || pointKey(slot.endpoints[0]) !== slot.endpoints[0].row + ',0'
      || slot.endpoints[1]?.row !== slot.endpoints[0].row
      || slot.endpoints[1]?.col !== CONFIG.WIDTH
      || slot.endpoints[1]?.boundary !== true
    ) return false;
    const option = slot.directionOptions[0];
    if (
      pointKey(option.clueCell) !== slot.endpoints[0].row + ',0'
      || option.direction !== 'right'
      || !option.terminalCell?.boundary
      || option.terminalCell.row !== slot.endpoints[0].row
      || option.terminalCell.col !== CONFIG.WIDTH
      || option.coordinates.length !== CONFIG.WIDTH - 1
    ) return false;
    return option.coordinates.every((coordinate, index) =>
      coordinate.row === slot.endpoints[0].row
      && coordinate.col === index + 1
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
    || slot.directionOptions.length !== 2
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

  const expectedDirections = horizontal ? new Set(['right', 'left']) : new Set(['down', 'up']);
  if (
    slot.directionOptions.length !== expectedDirections.size
    || slot.directionOptions.some(option => !expectedDirections.has(option.direction))
  ) return false;

  for (const option of slot.directionOptions ?? []) {
    const vector = DIRECTIONS[option.direction];
    if (!vector || !option.clueCell || !option.terminalCell) return false;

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
  for (const orientation of slot.directionOptions ?? []) {
    // Production may restrict directions; generic CSP tests can retain all valid orientations.
    if (slot.requiredDirection && orientation.direction !== slot.requiredDirection) continue;
    if (options.allowedDirections instanceof Set && !options.allowedDirections.has(orientation.direction)) continue;
    const clueKey = pointKey(orientation.clueCell);
    const usedDirections = state.directionUse.get(clueKey);
    // A clue cell may own one outgoing answer total, not one per direction.
    if (usedDirections?.size > 0) continue;

    const constraints = crossingConstraints(orientation, state.letters);
    const candidates = findCandidates(indexes, slot.length, constraints);

    for (const entry of candidates) {
      const allowedPlacements = options.allowedPlacementKeysBySlot?.get(slot.id);
      if (allowedPlacements && !allowedPlacements.has(entry.id + '\u0000' + clueKey + '\u0000' + orientation.direction)) continue;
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
        - (options.history?.usageCount?.(entry.id) ?? 0) * (options.repeatWordPenalty ?? 18)
        - (options.history?.questionUsageCount?.(entry.question) ?? 0) * (options.repeatQuestionPenalty ?? 12);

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
  const requiredImageCount = options.requiredImageCount ?? 4;
  const minimumLogicClueCells = options.minimumLogicClueCells ?? 3;
  const requireEveryClueStarts = options.requireEveryClueStarts !== false;
  const allowedDirections = Array.isArray(options.allowedDirections)
    ? new Set(options.allowedDirections)
    : null;

  if (!Number.isInteger(requiredImageCount) || requiredImageCount < 0 || requiredImageCount > 4) {
    return {
      ok: false,
      reason: 'INVALID_IMAGE_COUNT',
      message: 'Количество изображений должно быть целым числом от нуля до четырёх.',
      seed,
      nodes: 0,
      elapsedMs: Date.now() - started,
      dictionaryStats: prepared.stats
    };
  }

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

  const questionKeys = [...new Set(slots.flatMap(slot =>
    slot.endpoints.filter(point => !point.boundary).map(pointKey)
  ))];

  const state = {
    letters: new Map(),
    directionUse: new Map(),
    usedAnswers: new Set(),
    usedQuestions: new Map(),
    usedEntryIds: new Set(),
    usedImages: new Set(),
    usedImageClueCells: new Set(),
    usedLogicClues: new Set(),
    assignments: new Map()
  };

  let allowedPlacementKeysBySlot = null;
  let arcConsistency = {
    enabled: false,
    complete: true,
    skippedReason: slots.some(slot => slot.special) ? 'SPECIALIZED_SLOT_PRESENT' : 'NOT_RUN',
    revisions: 0,
    removedValues: 0,
    initialDomainValues: 0,
    remainingDomainValues: 0
  };

  if (options.arcConsistency !== false && !slots.some(slot => slot.special)) {
    const initialDomains = new Map();
    const emptyState = {
      letters: new Map(),
      directionUse: new Map(),
      usedAnswers: new Set(),
      usedQuestions: new Map(),
      usedImages: new Set(),
      usedImageClueCells: new Set(),
      usedLogicClues: new Set()
    };
    let totalDomainValues = 0;
    const maxArcDomainValues = options.maxArcDomainValues ?? 40000;

    for (const slot of slots) {
      const domain = makePlacementCandidates(slot, emptyState, indexes, {
        requiredImageCount,
        minimumLogicClueCells,
        history: options.history,
        allowedDirections,
        repeatWordPenalty: options.repeatWordPenalty,
        repeatQuestionPenalty: options.repeatQuestionPenalty,
        allowedEntryIdsBySlot: options.allowedEntryIdsBySlot,
        allowedPlacementKeysBySlot
      }, random);
      initialDomains.set(slot.id, domain);
      totalDomainValues += domain.length;
      if (totalDomainValues > maxArcDomainValues) break;
    }

    if (totalDomainValues <= maxArcDomainValues) {
      const model = buildPlacementArcNeighbors(slots);
      const arcSamples = model.arcs.slice(0, 8).map(arc => ({
        leftId: arc.leftId,
        rightId: arc.rightId,
        sharedCoordinates: arc.sharedCoordinates,
        leftSignatures: (initialDomains.get(arc.leftId) ?? []).slice(0, 4)
          .map(candidate => placementSignature(candidate, arc.sharedCoordinates)),
        rightSignatures: (initialDomains.get(arc.rightId) ?? []).slice(0, 4)
          .map(candidate => placementSignature(candidate, arc.sharedCoordinates))
      }));
      const propagated = enforceArcConsistency({
        domains: initialDomains,
        arcs: model.arcs,
        buildSupportIndex: buildPlacementSupportIndex,
        hasSupport: hasPlacementSupport,
        maxRevisions: options.maxArcRevisions ?? 10000,
        maxOperations: options.maxArcOperations ?? 2000000,
        maxTimeMs: options.maxArcTimeMs ?? 150
      });
      allowedPlacementKeysBySlot = new Map();
      for (const [slotId, domain] of propagated.domains) {
        allowedPlacementKeysBySlot.set(slotId, new Set(domain.map(placementKey)));
      }
      arcConsistency = {
        enabled: true,
        complete: propagated.complete,
        budgetExceeded: propagated.budgetExceeded,
        revisions: propagated.revisions,
        operations: propagated.operations,
        removedValues: propagated.removedValues,
        arcCount: model.arcs.length,
        initialDomainSizes: Object.fromEntries([...initialDomains].map(([slotId, domain]) => [slotId, domain.length])),
        arcSamples,
        initialDomainValues: totalDomainValues,
        remainingDomainValues: [...propagated.domains.values()].reduce((sum, domain) => sum + domain.length, 0),
        elapsedMs: propagated.elapsedMs,
        contradiction: !propagated.consistent,
        emptiedSlotId: propagated.emptiedVariable
      };

      if (!propagated.consistent) {
        const elapsedMs = Date.now() - started;
        return {
          ok: false,
          reason: 'NO_CSP_SOLUTION',
          message: 'AC-3 обнаружил пустую область допустимых размещений до начала поиска.',
          seed,
          nodes: 0,
          deepest: 0,
          elapsedMs,
          lastDeadEnd: { reason: 'AC3_EMPTY_DOMAIN', slotId: propagated.emptiedVariable },
          deepestDeadEnd: { reason: 'AC3_EMPTY_DOMAIN', slotId: propagated.emptiedVariable, depth: 0, assignedSlots: 0, remainingSlots: slots.length },
          arcConsistency,
          dictionaryStats: prepared.stats
        };
      }
    } else {
      arcConsistency = {
        ...arcConsistency,
        skippedReason: 'DOMAIN_VALUE_LIMIT',
        initialDomainValues: totalDomainValues,
        remainingDomainValues: totalDomainValues
      };
    }
  }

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
        allowedEntryIdsBySlot: options.allowedEntryIdsBySlot,
        allowedPlacementKeysBySlot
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

    if (state.assignments.size === slots.length) {
      const contentValid = (!requireEveryClueStarts || questionKeys.every(key => (state.directionUse.get(key)?.size ?? 0) > 0))
        && state.usedImages.size === requiredImageCount
        && state.usedImageClueCells.size === requiredImageCount
        && state.usedLogicClues.size >= minimumLogicClueCells;
      if (!contentValid) return false;

      const completedStructure = slots.map(slot => {
        const assignment = state.assignments.get(slot.id);
        return {
          entryId: assignment.entry.id,
          clueCell: assignment.clueCell,
          direction: assignment.direction,
          coordinates: assignment.coordinates
        };
      });
      if (options.history?.hasStructure?.(completedStructure)) {
        recordDeadEnd({ reason: 'RECENT_STRUCTURE_REPEAT' });
        return false;
      }
      return true;
    }

    const unassigned = slots.filter(slot => !state.assignments.has(slot.id));
    if (!hasEnoughContentCapacity(
      unassigned.length,
      state.usedImages,
      state.usedLogicClues,
      requiredImageCount,
      minimumLogicClueCells
    )) {
      recordDeadEnd({ reason: 'CONTENT_REQUIREMENTS_UNREACHABLE', openSlots: unassigned.length, usedImages: state.usedImages.size, usedLogicClues: state.usedLogicClues.size });
      return false;
    }

    if (requireEveryClueStarts && !hasUnassignedOutgoingOption(questionKeys, unassigned, state.directionUse)) {
      recordDeadEnd({ reason: 'CLUE_WITHOUT_OUTGOING_SLOT' });
      return false;
    }

    const specialAlreadyAssigned = slots.some(slot =>
      slot.special === 'ELEVEN_LETTER_BOTTOM_BOUNDARY' && state.assignments.has(slot.id)
    );
    if (specialAlreadyAssigned) {
      const remainingShortSlots = unassigned.filter(slot => slot.length === 2);
      if (remainingShortSlots.length) return completeSpecialShortSlots(remainingShortSlots);
    }

    let chosenSlot = null;
    let chosenCandidates = null;
    let chosenDegree = -1;

    // The optional eleven-letter edge answer intersects every horizontal
    // word in the left column. Assign it first and rank candidates by how
    // many real dictionary answers remain available at those crossings.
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
        allowedEntryIdsBySlot: options.allowedEntryIdsBySlot,
        allowedPlacementKeysBySlot
      }, random);
      if (candidates.length === 0) {
        recordDeadEnd({ reason: 'EMPTY_CANDIDATE_DOMAIN', slotId: specialElevenSlot.id, slotLength: specialElevenSlot.length });
        return false;
      }
      chosenSlot = specialElevenSlot;
      const rankedSpecialCandidates = prioritizeSpecialElevenCandidates(
        candidates, specialElevenSlot, slots, indexes, allowedDirections, options.preferredSpecialAnswer
      );
      const preferredKey = options.preferredSpecialAnswer
        ? canonicalAnswerKey(options.preferredSpecialAnswer, { foldYo: options.foldYo === true })
        : null;
      const selectedPlanCandidates = preferredKey
        ? rankedSpecialCandidates.filter(candidate =>
            canonicalAnswerKey(candidate.entry.answer, { foldYo: options.foldYo === true }) === preferredKey
          )
        : rankedSpecialCandidates;
      if (preferredKey && selectedPlanCandidates.length === 0) {
        recordDeadEnd({
          reason: 'PREFERRED_SPECIAL_ANSWER_UNAVAILABLE',
          slotId: specialElevenSlot.id,
          preferredAnswer: options.preferredSpecialAnswer
        });
        return false;
      }
      // A candidate with an empty domain at any mandatory crossing can never
      // be completed. Use the exact selected plan answer and prune all crossing
      // candidates that the planner's arc-consistency pass already removed.
      chosenCandidates = selectedPlanCandidates.filter(candidate =>
        candidate.specialSupport.unsupported === 0
      );
      recordSearchChoice(chosenSlot, chosenCandidates);
      if (chosenCandidates.length === 0) {
        recordDeadEnd({
          reason: 'SPECIAL_CANDIDATES_UNSUPPORTED_AT_CROSSINGS',
          slotId: specialElevenSlot.id,
          candidates: candidates.length
        });
        return false;
      }
    } else {
      const selectionOrder = shuffle(unassigned, random);
      for (const slot of selectionOrder) {
        const candidates = makePlacementCandidates(slot, state, indexes, {
          requiredImageCount,
          minimumLogicClueCells,
          history: options.history,
          allowedDirections,
          repeatWordPenalty: options.repeatWordPenalty,
          repeatQuestionPenalty: options.repeatQuestionPenalty,
          allowedEntryIdsBySlot: options.allowedEntryIdsBySlot,
          allowedPlacementKeysBySlot
        }, random);

        if (candidates.length === 0) {
          recordDeadEnd({ reason: 'EMPTY_CANDIDATE_DOMAIN', slotId: slot.id, slotLength: slot.length });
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
    }

    for (const candidate of chosenCandidates) {
      if (options.signal?.aborted) {
        cancelled = true;
        return false;
      }

      const additions = [];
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

    recordDeadEnd({ reason: 'BACKTRACK_EXHAUSTED', slotId: chosenSlot?.id ?? null, slotLength: chosenSlot?.length ?? null, candidateCount: chosenCandidates?.length ?? 0 });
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
      arcConsistency,
      dictionaryStats: prepared.stats
    };
  }

  const words = slots.map((slot, index) => {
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
    arcConsistency,
    dictionaryStats: prepared.stats
  };
}

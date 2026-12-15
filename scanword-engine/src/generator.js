import { CONFIG } from './config.js';
import { buildIndexes, canonicalAnswerKey, findCandidates, prepareDictionary } from './dictionary.js';
import { solveSlotsCsp } from './csp.js';
import { assembleScanword } from './assembler.js';
import { validateScanword } from './validator.js';
import { generateTopology, getTopologyScaffolds } from './topology-builder.js';
import { scoreScanword } from './scoring.js';
import { createRng } from './rng.js';

function now() {
  return globalThis.performance?.now ? globalThis.performance.now() : Date.now();
}

const ALLOWED_SPECIAL_SHORT_ANSWERS = new Set([
  'ЁЖ', 'ЯД', 'УМ', 'ЮГ', 'УС'
].map(answer => canonicalAnswerKey(answer)));

function canAssignDistinctShortAnswers(domains) {
  const ordered = domains
    .map(domain => [...domain].sort())
    .sort((a, b) => a.length - b.length);
  const used = new Set();

  function assign(index) {
    if (index === ordered.length) return true;
    for (const answer of ordered[index]) {
      if (used.has(answer)) continue;
      used.add(answer);
      if (assign(index + 1)) return true;
      used.delete(answer);
    }
    return false;
  }

  return assign(0);
}

export function enforceCrossingArcConsistency(domains, foldYo = false, diagnostics = null) {
  const positions = domains.map(domain => new Map(
    domain.slot.coordinates.map((point, index) => [point.row + ',' + point.col, index])
  ));
  const neighbors = domains.map(() => []);

  for (let left = 0; left < domains.length; left++) {
    for (let right = left + 1; right < domains.length; right++) {
      const shared = [];
      for (const [key, leftPosition] of positions[left]) {
        const rightPosition = positions[right].get(key);
        if (rightPosition !== undefined) shared.push([leftPosition, rightPosition]);
      }
      if (!shared.length) continue;
      neighbors[left].push({ other: right, pairs: shared });
      neighbors[right].push({
        other: left,
        pairs: shared.map(([leftPosition, rightPosition]) => [rightPosition, leftPosition])
      });
    }
  }

  const queue = [];
  for (let self = 0; self < neighbors.length; self++) {
    for (const relation of neighbors[self]) {
      queue.push({ self, other: relation.other, pairs: relation.pairs });
    }
  }

  const letterKey = value => foldYo && value === 'Ё' ? 'Е' : value;
  while (queue.length) {
    const arc = queue.shift();
    const ownDomain = domains[arc.self];
    const otherDomain = domains[arc.other];
    const supportedSignatures = new Set(otherDomain.options.map(option =>
      arc.pairs.map(([, otherPosition]) => letterKey(option.entry.answer[otherPosition])).join('')
    ));

    const revised = ownDomain.options.filter(option =>
      supportedSignatures.has(
        arc.pairs.map(([ownPosition]) => letterKey(option.entry.answer[ownPosition])).join('')
      )
    );
    if (revised.length === ownDomain.options.length) continue;

    const removedCount = ownDomain.options.length - revised.length;
    if (diagnostics) diagnostics.removedOptions = (diagnostics.removedOptions ?? 0) + removedCount;
    ownDomain.options = revised;
    if (!revised.length) {
      if (diagnostics) {
        diagnostics.failure = {
          slotId: ownDomain.slot.id,
          againstSlotId: otherDomain.slot.id,
          sharedPositions: arc.pairs.map(([ownPosition, otherPosition]) => ({ ownPosition, otherPosition })),
          survivingSupportSignatures: [...supportedSignatures].slice(0, 12)
        };
      }
      return false;
    }

    for (const relation of neighbors[arc.self]) {
      if (relation.other === arc.other) continue;
      queue.push({
        self: relation.other,
        other: arc.self,
        // Reversing arc direction also reverses each shared-cell index pair.
        pairs: relation.pairs.map(([selfPosition, otherPosition]) => [otherPosition, selfPosition])
      });
    }
  }

  return domains.every(domain => domain.options.length > 0);
}

function chooseSpecialElevenPlan(entries, random, foldYo = false, indexes, requirements = {}) {
  if (!indexes) return null;
  const normalizeInitial = letter => foldYo && letter === 'Ё' ? 'Е' : letter;
  const requiredImageCount = requirements.requiredImageCount ?? 4;
  const minimumLogicClueCells = requirements.minimumLogicClueCells ?? 3;
  // Start with the independently audited special scaffold, then explore a
  // small deterministic family of interior clue/letter exchanges. The
  // eleven-letter vertical chain (columns 1-3), top anchors and left border
  // are never touched. Every candidate must pass the same strict topology
  // validator before dictionary-domain planning begins.
  const centerFiveSpecialPattern = getTopologyScaffolds()[3];
  const specialTopologies = [];
  const seenSpecialPatterns = new Set();
  let specialTopologyCandidateAttempts = 0;
  let specialTopologyCandidateRejected = 0;
  const specialTopologyRejectionSamples = [];
  const addSpecialTopology = pattern => {
    const key = pattern.join('/');
    if (seenSpecialPatterns.has(key)) return;
    specialTopologyCandidateAttempts++;
    const result = generateTopology({
      seed: 1,
      includeSpecialEleven: true,
      specialPattern: pattern,
      maxAttempts: 1,
      // Special-only fallback: allow one additional two-letter slot
      // when the strict five-slot topology family has no dictionary-feasible
      // candidate. The ordinary production limit remains unchanged.
      maxTwoLetterSlots: Math.min(6, Math.max(5, requirements.maxTwoLetterSlots ?? 5))
    });
    if (!result.ok) {
      specialTopologyCandidateRejected++;
      if (specialTopologyRejectionSamples.length < 8) {
        specialTopologyRejectionSamples.push({
          pattern: key,
          diagnostics: result.diagnostics ?? [],
          reason: result.reason ?? null
        });
      }
      return;
    }
    seenSpecialPatterns.add(key);
    specialTopologies.push({ pattern, result });
  };
  addSpecialTopology(centerFiveSpecialPattern);

  // Target known dictionary-domain bottlenecks in the special scaffold:
  // a three-letter left-border slot beginning with Г and a five-letter
  // crossing row can eliminate otherwise valid eleven-letter answers.
  // Shift one central stop by one cell while compensating in another central
  // row; keep the eleven-letter column and all border anchors unchanged.
  const targetedSpecialEdits = [
    [
      { row: 4, col: 4, value: '.' },
      { row: 4, col: 5, value: '#' },
      { row: 5, col: 4, value: '#' }
    ],
    [
      { row: 4, col: 4, value: '.' },
      { row: 5, col: 5, value: '#' }
    ],
    [
      { row: 6, col: 4, value: '#' }
    ],
    [
      { row: 6, col: 5, value: '#' }
    ],
    [
      { row: 4, col: 4, value: '.' },
      { row: 5, col: 4, value: '#' },
      { row: 6, col: 4, value: '#' }
    ],
    [
      { row: 4, col: 4, value: '.' },
      { row: 5, col: 4, value: '#' },
      { row: 6, col: 5, value: '#' }
    ]
  ];
  for (const edits of targetedSpecialEdits) {
    const rows = centerFiveSpecialPattern.map(row => row.split(''));
    for (const edit of edits) rows[edit.row][edit.col] = edit.value;
    addSpecialTopology(rows.map(row => row.join('')));
  }

  // Explore a bounded, seeded sample of clue/letter exchanges. The long
  // answer's crossing chain (columns 1-3), top anchors and left border remain
  // fixed. Cache each validated topology so it is never rebuilt twice.
  const exchangeCells = [];
  for (let row = 1; row < centerFiveSpecialPattern.length; row++) {
    for (let col = 4; col < 7; col++) exchangeCells.push({ row, col });
  }
  const exchangePairs = [];
  for (let left = 0; left < exchangeCells.length; left++) {
    for (let right = left + 1; right < exchangeCells.length; right++) {
      const a = exchangeCells[left];
      const b = exchangeCells[right];
      if (centerFiveSpecialPattern[a.row][a.col] !== centerFiveSpecialPattern[b.row][b.col]) {
        exchangePairs.push([a, b]);
      }
    }
  }
  for (let index = exchangePairs.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [exchangePairs[index], exchangePairs[other]] = [exchangePairs[other], exchangePairs[index]];
  }
  const exchangeBudget = Math.min(64, exchangePairs.length);
  for (let index = 0; index < exchangeBudget && specialTopologies.length < 6; index++) {
    const [a, b] = exchangePairs[index];
    const rows = centerFiveSpecialPattern.map(row => row.split(''));
    [rows[a.row][a.col], rows[b.row][b.col]] = [rows[b.row][b.col], rows[a.row][a.col]];
    addSpecialTopology(rows.map(row => row.join('')));
  }

  // Single-cell exchanges are often rejected because they temporarily create
  // a dead-end slot. Coordinated segment exchanges between central rows keep
  // the total center-clue count constant and can move a whole valid crossing
  // pattern without touching the eleven-letter chain or right boundary.
  const segmentExchanges = [];
  for (let firstRow = 3; firstRow <= 8; firstRow++) {
    for (let secondRow = firstRow + 1; secondRow <= 8; secondRow++) {
      for (let startCol = 4; startCol <= 6; startCol++) {
        for (let length = 1; length <= 7 - startCol; length++) {
          segmentExchanges.push({ firstRow, secondRow, startCol, length });
        }
      }
    }
  }
  for (let index = segmentExchanges.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [segmentExchanges[index], segmentExchanges[other]] = [segmentExchanges[other], segmentExchanges[index]];
  }
  const segmentBudget = Math.min(72, segmentExchanges.length);
  for (let index = 0; index < segmentBudget && specialTopologies.length < 6; index++) {
    const { firstRow, secondRow, startCol, length } = segmentExchanges[index];
    const rows = centerFiveSpecialPattern.map(row => row.split(''));
    const first = rows[firstRow].slice(startCol, startCol + length);
    const second = rows[secondRow].slice(startCol, startCol + length);
    rows[firstRow].splice(startCol, length, ...second);
    rows[secondRow].splice(startCol, length, ...first);
    addSpecialTopology(rows.map(row => row.join('')));
  }

  const topologies = specialTopologies.map(({ pattern, result }, index) => ({
    rows: [3, 7, 11],
    patternKey: 'center-five-special',
    specialPattern: pattern,
    variantIndex: index,
    result
  }));

  const plans = [];
  const uniqueAnswers = new Set();
  const planDiagnostics = {
    elevenLetterAnswers: 0,
    topologiesConsidered: topologies.length,
    specialTopologyCandidateAttempts,
    specialTopologyCandidateRejected,
    specialTopologyCandidateAccepted: specialTopologies.length,
    specialTopologyRejectionSamples,
    missingSlotDomains: 0,
    arcConsistencyRejected: 0,
    shortAnswerMatchingRejected: 0,
    answerMatchingRejected: 0,
    contentRequirementsRejected: 0,
    viablePlans: 0
  };

  for (const entry of entries) {
    if (entry.answer.length !== 11) continue;
    planDiagnostics.elevenLetterAnswers++;
    const answerKey = canonicalAnswerKey(entry.answer, { foldYo });
    if (uniqueAnswers.has(answerKey)) continue;
    uniqueAnswers.add(answerKey);

    const letters = [...entry.answer].map(normalizeInitial);
    const imposedLetters = new Map(letters.map((letter, index) => [
      (index + 1) + ',1',
      letter
    ]));

    for (const topology of topologies) {
      const domains = [];
      let valid = true;

      for (const slot of topology.result.topology.slots) {
        if (slot.special === 'ELEVEN_LETTER_BOTTOM_BOUNDARY') continue;

        const candidatesById = new Map();
        for (const orientation of slot.directionOptions) {
          if (slot.requiredDirection && orientation.direction !== slot.requiredDirection) continue;
          if (!['right', 'down'].includes(orientation.direction)) continue;
          const constraints = [];
          orientation.coordinates.forEach((point, position) => {
            const imposed = imposedLetters.get(point.row + ',' + point.col);
            if (imposed !== undefined) constraints.push({ position, letter: imposed });
          });

          const candidates = findCandidates(indexes, slot.length, constraints);
          for (const candidate of candidates) {
            if (slot.length === 2
              && !ALLOWED_SPECIAL_SHORT_ANSWERS.has(canonicalAnswerKey(candidate.answer, { foldYo }))) {
              continue;
            }
            candidatesById.set(candidate.id + '|' + orientation.direction, {
              entry: candidate,
              coordinates: orientation.coordinates
            });
          }
        }

        const candidates = [...candidatesById.values()];
        if (!candidates.length) {
          if (!planDiagnostics.firstMissingSlotDomain) {
            planDiagnostics.firstMissingSlotDomain = {
              answer: entry.answer,
              slotId: slot.id,
              slotLength: slot.length,
              requiredDirection: slot.requiredDirection ?? null,
              candidateOrientationCount: candidatesById.size
            };
          }
          valid = false;
          break;
        }
        domains.push({ slot, options: candidates });
      }

      // Independent word domains can all look valid while their crossing
      // letters are mutually impossible. Enforce arc consistency across the
      // complete slot graph before ranking a special 11-letter plan.
      if (!valid) {
        planDiagnostics.missingSlotDomains++;
        continue;
      }
      const arcDiagnostics = {};
      if (!enforceCrossingArcConsistency(domains, foldYo, arcDiagnostics)) {
        planDiagnostics.arcConsistencyRejected++;
        if (!planDiagnostics.firstArcFailure) {
          planDiagnostics.firstArcFailure = {
            answer: entry.answer,
            rows: topology.rows,
            ...arcDiagnostics
          };
        }
        continue;
      }

      const allAnswerDomains = domains.map(domain => new Set(domain.options.map(option =>
        canonicalAnswerKey(option.entry.answer, { foldYo })
      )));
      if (!canAssignDistinctShortAnswers(allAnswerDomains)) {
        planDiagnostics.answerMatchingRejected++;
        if (!planDiagnostics.firstAnswerMatchingFailure) {
          planDiagnostics.firstAnswerMatchingFailure = {
            answer: entry.answer,
            rows: topology.rows,
            domains: domains.map(domain => ({
              slotId: domain.slot.id,
              length: domain.slot.length,
              candidateCount: domain.options.length,
              firstAnswers: domain.options.slice(0, 8).map(option => option.entry.answer)
            }))
          };
        }
        continue;
      }

      const shortDomains = domains
        .filter(domain => domain.slot.length === 2)
        .map(domain => new Set(domain.options.map(option =>
          canonicalAnswerKey(option.entry.answer, { foldYo })
        )));
      if (!canAssignDistinctShortAnswers(shortDomains)) {
        planDiagnostics.shortAnswerMatchingRejected++;
        continue;
      }

      const imageKeys = new Set();
      let logicSlots = 0;
      let minimumDomain = Infinity;
      let totalDomain = 0;
      for (const domain of domains) {
        const answerCount = new Set(domain.options.map(option =>
          canonicalAnswerKey(option.entry.answer, { foldYo })
        )).size;
        minimumDomain = Math.min(minimumDomain, answerCount);
        totalDomain += Math.min(answerCount, 40);
        if (domain.options.some(option => option.entry.imageKey)) {
          for (const option of domain.options) {
            if (option.entry.imageKey) imageKeys.add(option.entry.imageKey);
          }
        }
        if (domain.options.some(option => option.entry.logic === true)) logicSlots++;
      }

      if (imageKeys.size < requiredImageCount || logicSlots < minimumLogicClueCells) {
        planDiagnostics.contentRequirementsRejected++;
        if (!planDiagnostics.firstContentFailure) {
          planDiagnostics.firstContentFailure = {
            answer: entry.answer,
            rows: topology.rows,
            availableImageKeys: imageKeys.size,
            requiredImageCount,
            logicSlots,
            minimumLogicClueCells,
            domains: domains.map(domain => ({
              slotId: domain.slot.id,
              length: domain.slot.length,
              candidateCount: domain.options.length,
              imageKeys: [...new Set(domain.options.map(option => option.entry.imageKey).filter(Boolean))],
              logicCandidateCount: domain.options.filter(option => option.entry.logic === true).length
            }))
          };
        }
        continue;
      }

      plans.push({
        answer: entry.answer,
        rows: topology.rows,
        patternKey: topology.patternKey ?? ('split-' + topology.rows.join('-')),
        specialPattern: topology.specialPattern,
        maxTwoLetterSlots: topology.result.topology.metrics.twoLetterSlots,
        // Preserve the AC-3-pruned dictionary domains so the production CSP
        // does not reopen candidates already proven incompatible at crossings.
        allowedEntryIdsBySlot: new Map(domains.map(domain => [
          domain.slot.id,
          new Set(domain.options.map(option => option.entry.id))
        ])),
        score: minimumDomain * 100000 + totalDomain * 100 + imageKeys.size * 10 + logicSlots,
        tie: random()
      });
    }
  }

  planDiagnostics.viablePlans = plans.length;
  if (requirements.planDiagnostics) Object.assign(requirements.planDiagnostics, planDiagnostics);
  if (!plans.length) return null;
  plans.sort((a, b) => b.score - a.score || a.tie - b.tie);
  const rankedPlans = plans.map(plan => ({
    answer: plan.answer,
    rows: plan.rows,
    patternKey: plan.patternKey,
    specialPattern: plan.specialPattern,
    allowedEntryIdsBySlot: plan.allowedEntryIdsBySlot,
    score: plan.score,
    planKey: canonicalAnswerKey(plan.answer, { foldYo }) + '|' + plan.rows.join(',') + '|' + plan.patternKey
  }));
  if (requirements.returnAllPlans === true) return rankedPlans;
  return rankedPlans[0] ?? null;
}

function countFailure(target, reason) {
  target[reason] = (target[reason] ?? 0) + 1;
}

function fail(reason, seed, started, attempts, rejectedReasons, extra = {}) {
  return {
    ok: false,
    reason,
    seed,
    attempts,
    rejectedReasons,
    elapsedMs: Math.round(now() - started),
    message: reason === 'INSUFFICIENT_DICTIONARY'
      ? 'В словаре недостаточно качественных ответов, картинок или логических вопросов.'
      : 'Не удалось собрать полностью проверенный сканворд в заданных пределах поиска.',
    ...extra
  };
}

/**
 * Production entry point. Geometry is generated first, answer slots are
 * derived from the actual role grid, then the bounded CSP assigns dictionary
 * entries. An independent validator reconstructs the complete 8x12 board
 * before the result can be returned to QQCross.
 */
export function generateScanword(inputDictionary, options = {}) {
  const started = now();
  const seed = Number.isFinite(Number(options.seed)) ? Number(options.seed) >>> 0 : Date.now() >>> 0;
  const random = createRng(seed);
  const maxTopologies = Math.max(1, Math.min(64, options.maxTopologyAttempts ?? 16));
  const maxNodes = Math.max(500, options.maxNodes ?? 120000);
  const maxCspTimeMs = Math.max(25, options.maxCspTimeMs ?? 450);
  // Special 11-letter puzzles need a little more CSP time: the full word
  // constrains every left-to-right crossing. Keep ordinary puzzles on the
  // normal interactive budget; cap special retries so the worker stays bounded.
  const specialMaxCspTimeMs = Math.max(
    maxCspTimeMs,
    Number.isFinite(options.specialMaxCspTimeMs) ? options.specialMaxCspTimeMs : 1500
  );
  const requiredImageCount = options.requiredImageCount ?? 4;
  const minimumLogicClueCells = options.minimumLogicClueCells ?? 3;
  const rejectedReasons = Object.create(null);
  const attempts = [];

  if (!Number.isInteger(requiredImageCount) || requiredImageCount < 0 || requiredImageCount > 4) {
    return fail('INVALID_IMAGE_COUNT', seed, started, attempts, rejectedReasons, {
      requiredImageCount,
      allowedRange: { minimum: 0, maximum: 4 }
    });
  }

  if (!Array.isArray(inputDictionary) || inputDictionary.length === 0) {
    return fail('EMPTY_DICTIONARY', seed, started, attempts, rejectedReasons);
  }

  const prepared = prepareDictionary(inputDictionary, { foldYo: options.foldYo === true });
  if (prepared.stats.withImages < requiredImageCount || prepared.stats.logicEntries < minimumLogicClueCells) {
    return fail('INSUFFICIENT_DICTIONARY', seed, started, attempts, rejectedReasons, {
      dictionaryStats: prepared.stats,
      dictionaryErrors: prepared.errors.slice(0, 20)
    });
  }

  // Dictionary validation and positional indexes are invariant across topology attempts.
  // Build them once, not again inside every CSP retry.
  const indexes = buildIndexes(prepared.variants, { foldYo: options.foldYo === true });

  const hasElevenLetterAnswers = prepared.entries.some(entry => entry.answer.length === 11);
  const sequenceIndex = Number.isSafeInteger(options.sequenceIndex) && options.sequenceIndex > 0
    ? options.sequenceIndex
    : null;
  // Production supplies a 1-based generation sequence: every fourth new
  // scanword must contain the eleven-letter boundary answer. Direct callers
  // without a sequence index keep the seeded-probability fallback.
  const wantsEleven = hasElevenLetterAnswers && (
    sequenceIndex !== null
      ? sequenceIndex % 4 === 0
      : random() < (options.specialElevenLetterChance ?? CONFIG.SPECIAL_ELEVEN_LETTER_CHANCE)
  );
  // Successful ordinary boards already benchmark below 500 ms. Bound the
  // entire generation attempt (not each topology retry) so hard seeds cannot
  // multiply a 1.2 s CSP limit by sixteen and stall the game worker.
  const maxGenerationTimeMs = Math.max(
    100,
    Number.isFinite(options.maxGenerationTimeMs)
      ? options.maxGenerationTimeMs
      : wantsEleven ? 1800 : 500
  );
  // Build and rank the compatible special plan pool once per puzzle. Re-running
  // the full dictionary/topology arc-consistency pass for every retry was
  // unnecessary work and could consume most of the worker's 16-second limit.
  const specialPlanDiagnostics = {};
  const specialPlanPool = (wantsEleven
    ? chooseSpecialElevenPlan(prepared.entries, random, options.foldYo === true, indexes, {
        ...options,
        returnAllPlans: true,
        planDiagnostics: options.capturePlanDiagnostics ? specialPlanDiagnostics : null
      })
    : []) ?? [];

  // Prefer exactly one center-five special topology attempt when it has a compatible
  // dictionary/CSP domain, then retain the best conventional topology as the
  // bounded fallback. Do not spend both retries on near-identical templates.
  const firstLowShortPlan = specialPlanPool.find(plan => plan.patternKey === 'center-five-special');
  const specialPlanSequence = firstLowShortPlan
    ? [firstLowShortPlan, ...specialPlanPool.filter(plan => plan !== firstLowShortPlan)]
    : specialPlanPool;
  if (options.capturePlanDiagnostics) {
    specialPlanDiagnostics.lowShortViablePlans = specialPlanPool.filter(plan => plan.patternKey === 'center-five-special').length;
  }

  // In the 100-seed production batch, four retries still left 11/33
  // requested special puzzles unsolved and pushed p95 generation beyond 6s.
  // The first ranked plan is the useful attempt; failed later plans only
  // multiplied the wait before the already-working standard fallback.
  const specialPlanOffset = Math.max(0, Math.min(
    specialPlanSequence.length,
    Number.isInteger(options.specialPlanOffset) ? options.specialPlanOffset : 0
  ));
  const specialAttempts = wantsEleven
    ? Math.min(maxTopologies, options.specialTopologyAttempts ?? 2, specialPlanSequence.length - specialPlanOffset)
    : 0;
  let bestDiagnostic = null;
  const specialElevenPlanDiagnostics = [];

  let generationBudgetExceeded = false;
  for (let attempt = 0; attempt < maxTopologies; attempt++) {
    const elapsedBeforeAttempt = now() - started;
    const remainingBudgetMs = maxGenerationTimeMs - elapsedBeforeAttempt;
    if (remainingBudgetMs <= 0) {
      generationBudgetExceeded = true;
      countFailure(rejectedReasons, 'GENERATION_TIME_BUDGET_EXCEEDED');
      attempts.push({
        attempt: attempt + 1,
        reason: 'GENERATION_TIME_BUDGET_EXCEEDED',
        elapsedMs: Math.round(elapsedBeforeAttempt),
        budgetMs: maxGenerationTimeMs
      });
      break;
    }
    const useSpecial = wantsEleven && attempt < specialAttempts;
    const attemptTimeBudgetMs = Math.max(1, Math.min(
      useSpecial ? specialMaxCspTimeMs : maxCspTimeMs,
      remainingBudgetMs
    ));
    const specialPlan = useSpecial ? specialPlanSequence[specialPlanOffset + attempt] ?? null : null;
    if (useSpecial && options.capturePlanDiagnostics) {
      specialElevenPlanDiagnostics.push({
        attempt: attempt + 1,
        selected: Boolean(specialPlan),
        selectedAnswer: specialPlan?.answer ?? null,
        selectedRows: specialPlan?.rows ?? null,
        selectedPlanKey: specialPlan?.planKey ?? null,
        selectedPlanIndex: specialPlanOffset + attempt,
        excludedPlanCount: specialPlanOffset + attempt + 1,
        viablePlans: specialPlanPool.length,
        lowShortViablePlans: specialPlanDiagnostics.lowShortViablePlans ?? null,
        ...(attempt === 0 ? specialPlanDiagnostics : {})
      });
    }
    const useSpecialTopology = Boolean(specialPlan);
    const topologySeed = (seed + Math.imul(attempt + 1, 7919)) >>> 0;
    const topologyResult = generateTopology({
      seed: topologySeed,
      includeSpecialEleven: useSpecialTopology,
      specialSplitRows: specialPlan?.rows,
      specialPattern: specialPlan?.specialPattern,
      maxAttempts: options.topologyMutationAttempts ?? 96,
      maxTwoLetterSlots: useSpecialTopology
        ? (specialPlan?.maxTwoLetterSlots ?? (specialPlan?.patternKey === 'center-five-special' ? 5 : options.specialMaxTwoLetterSlots ?? 5))
        : (options.maxTwoLetterSlots ?? 5)
    });

    if (!topologyResult.ok) {
      countFailure(rejectedReasons, topologyResult.reason);
      attempts.push({
        attempt: attempt + 1,
        seed: topologySeed,
        reason: topologyResult.reason,
        topologyAttempts: topologyResult.attempts,
        topologyDiagnostics: topologyResult.diagnostics ?? []
      });
      bestDiagnostic = topologyResult;
      continue;
    }

    const topology = topologyResult.topology;
    const topologyValidation = topology.validation;
    if (!topologyValidation.valid || topology.slots.length < 18) {
      countFailure(rejectedReasons, 'TOPOLOGY_VALIDATION_FAILED');
      attempts.push({
        attempt: attempt + 1,
        seed: topologySeed,
        reason: 'TOPOLOGY_VALIDATION_FAILED',
        errors: topologyValidation.errors.slice(0, 8)
      });
      continue;
    }

    const cspSeed = (seed ^ Math.imul(attempt + 1, 104729)) >>> 0;
    const solved = solveSlotsCsp(topology.slots, inputDictionary, {
      seed: cspSeed,
      foldYo: options.foldYo === true,
      preparedDictionary: prepared,
      indexes,
      maxNodes,
      maxTimeMs: attemptTimeBudgetMs,
      requiredImageCount,
      minimumLogicClueCells,
      requireEveryClueStarts: false,
      allowedDirections: ['right', 'down'],
      history: options.history,
      signal: options.signal,
      repeatWordPenalty: options.repeatWordPenalty,
      repeatQuestionPenalty: options.repeatQuestionPenalty,
      preferredSpecialAnswer: specialPlan?.answer,
      allowedEntryIdsBySlot: specialPlan?.allowedEntryIdsBySlot,
      captureTrace: options.captureTrace === true
    });

    if (!solved.ok) {
      if (now() - started >= maxGenerationTimeMs) generationBudgetExceeded = true;
      countFailure(rejectedReasons, solved.reason);
      attempts.push({
        attempt: attempt + 1,
        seed: topologySeed,
        reason: solved.reason,
        specialAnswer: specialPlan?.answer ?? null,
        specialSplitRows: specialPlan?.rows ?? null,
        nodes: solved.nodes,
        deepest: solved.deepest,
        elapsedMs: solved.elapsedMs,
        lastDeadEnd: solved.lastDeadEnd,
        deepestDeadEnd: solved.deepestDeadEnd,
        ...(options.captureTrace && solved.searchTrace ? { searchTrace: solved.searchTrace } : {})
      });
      bestDiagnostic = solved;
      continue;
    }

    const assembled = assembleScanword({
      seed,
      words: solved.words,
      questions: solved.questions
    }, {
      foldYo: options.foldYo === true
    });

    if (!assembled.ok) {
      countFailure(rejectedReasons, 'ASSEMBLY_FAILED');
      attempts.push({
        attempt: attempt + 1,
        seed: topologySeed,
        reason: 'ASSEMBLY_FAILED',
        errors: assembled.errors.slice(0, 12)
      });
      bestDiagnostic = assembled;
      continue;
    }

    if (now() - started > maxGenerationTimeMs) {
      generationBudgetExceeded = true;
      countFailure(rejectedReasons, 'GENERATION_TIME_BUDGET_EXCEEDED');
      attempts.push({
        attempt: attempt + 1,
        seed: topologySeed,
        reason: 'GENERATION_TIME_BUDGET_EXCEEDED',
        elapsedMs: Math.round(now() - started),
        budgetMs: maxGenerationTimeMs
      });
      break;
    }

    const scanword = assembled.scanword;
    scanword.metadata = {
      ...scanword.metadata,
      seed,
      sequenceIndex,
      topologySeed,
      topologyScaffold: topologyResult.scaffoldIndex,
      topologyAttempts: topologyResult.attempts,
      cspNodes: solved.nodes,
      cspElapsedMs: solved.elapsedMs,
      specialElevenLetterQuestion: scanword.words.some(
        word => word.special === 'ELEVEN_LETTER_BOTTOM_BOUNDARY'
      ),
      valid: false,
      score: 0
    };

    const validation = validateScanword(scanword, inputDictionary, {
      foldYo: options.foldYo === true,
      requiredImageCount,
      minimumLogicClueCells,
      requireLeftBorderClues: true,
      requireTopAnchor: true,
      requireConnected: true
    });

    if (!validation.valid) {
      countFailure(rejectedReasons, 'INDEPENDENT_VALIDATION_FAILED');
      attempts.push({
        attempt: attempt + 1,
        seed: topologySeed,
        reason: 'INDEPENDENT_VALIDATION_FAILED',
        nodes: solved.nodes,
        errors: validation.errors.slice(0, 16)
      });
      bestDiagnostic = validation;
      continue;
    }

    const score = scoreScanword(scanword, validation);
    scanword.metadata.valid = true;
    scanword.metadata.score = score;
    scanword.metadata.generationTimeMs = Math.round(now() - started);

    const specialElevenAttemptDiagnostics = attempts
      .filter(item => item.attempt <= specialAttempts)
      .map(item => ({
        attempt: item.attempt,
        reason: item.reason,
        nodes: item.nodes ?? null,
        elapsedMs: item.elapsedMs ?? null,
        lastDeadEnd: item.lastDeadEnd ?? null
      }));
    scanword.metadata.specialElevenRequested = wantsEleven;
    return {
      ok: true,
      scanword,
      validation,
      topology: {
        ...topology.metrics,
        scaffoldIndex: topologyResult.scaffoldIndex,
        attempts: topologyResult.attempts,
        seed: topologySeed
      },
      stats: {
        seed,
        sequenceIndex,
        attempts: attempt + 1,
        topologyAttempts: topologyResult.attempts,
        nodes: solved.nodes,
        deepest: solved.deepest,
        elapsedMs: Math.round(now() - started),
        generationBudgetMs: maxGenerationTimeMs,
        cspElapsedMs: solved.elapsedMs,
        score,
        specialElevenLetterQuestion: scanword.metadata.specialElevenLetterQuestion,
        specialElevenRequested: wantsEleven,
        specialElevenMissed: wantsEleven && !scanword.metadata.specialElevenLetterQuestion,
        specialElevenAttempted: specialAttempts,
        specialElevenFailureDiagnostics: specialElevenAttemptDiagnostics,
        ...(options.capturePlanDiagnostics ? {
          specialElevenPlanDiagnostics,
          specialPlanSearchDiagnostics: {
            ...specialPlanDiagnostics,
            candidatePlanCount: specialPlanPool.length,
            topologyVariantCount: specialPlanDiagnostics.topologiesConsidered ?? 0
          }
        } : {}),
        dictionary: prepared.stats,
        rejectedReasons: { ...rejectedReasons }
      }
    };
  }

  return fail(
    generationBudgetExceeded ? 'GENERATION_TIME_BUDGET_EXCEEDED' : 'NO_VALID_SCANWORD',
    seed,
    started,
    attempts,
    rejectedReasons,
    {
      dictionaryStats: prepared.stats,
      lastDiagnostic: bestDiagnostic,
      requestedSpecialEleven: wantsEleven,
      generationBudgetMs: maxGenerationTimeMs
    }
  );
}

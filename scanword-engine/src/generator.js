import { CONFIG } from './config.js';
import { buildIndexes, canonicalAnswerKey, findCandidates, normalizeAnswer, prepareDictionary } from './dictionary.js';
import { solveSlotsCsp } from './csp.js';
import { assembleScanword } from './assembler.js';
import { validateScanword } from './validator.js';
import { generateTopology, getTopologyScaffolds } from './topology-builder.js';
import { scoreScanword } from './scoring.js';
import { createRng } from './rng.js';

function now() {
  return globalThis.performance?.now ? globalThis.performance.now() : Date.now();
}

const ALLOWED_SPECIAL_SHORT_ANSWERS = Object.freeze([
  'ЁЖ', 'ЯД', 'УМ', 'ЮГ', 'УС', 'АС'
]);

/**
 * Necessary lexical preflight for the two mandatory 11-letter DOWN answers.
 *
 * The first two left-border answers must span all seven letter columns. The
 * preflight checks the first-three-row/top-anchor constraints and then checks
 * every left-border answer length against each vetted topology mask. A mask is
 * feasible only when both mandatory 11-letter answers can supply a dictionary
 * prefix for all eleven horizontal border answers, including approved 2-letter
 * entries. This is a necessary lexical condition before CSP search.
 */
export function analyzeMandatoryBorderCompatibility(inputEntries, options = {}) {
  const foldYo = options.foldYo === true;
  const allowedShortAnswers = new Set(
    (options.allowedShortAnswers ?? ALLOWED_SPECIAL_SHORT_ANSWERS)
      .map(answer => normalizeAnswer(answer, { foldYo }))
  );
  const answers = [...new Set((Array.isArray(inputEntries) ? inputEntries : [])
    .map(entry => normalizeAnswer(entry?.answer, { foldYo }))
    .filter(answer => /^[А-ЯЁ]+$/u.test(answer) && answer.length >= 2 && answer.length <= 11))];
  const elevenAnswers = answers.filter(answer => answer.length === 11);
  const sevenAnswers = answers.filter(answer => answer.length === 7);
  const hasPrefix = (prefix, maxLength = 11) => answers.some(answer =>
    answer.length >= prefix.length && answer.length <= maxLength && answer.startsWith(prefix)
  );
  const candidatePairs = [];
  let topRowCombinations = 0;
  let rowThreeCandidates = 0;
  let firstPrefixFailure = null;
  let firstRowThreeBlocker = null;

  for (const first of elevenAnswers) {
    for (const second of elevenAnswers) {
      if (first === second) continue;

      const rowOneWords = sevenAnswers.filter(answer => answer.startsWith(first[0] + second[0]));
      const rowTwoWords = sevenAnswers.filter(answer => answer.startsWith(first[1] + second[1]));
      if (!rowOneWords.length || !rowTwoWords.length) continue;

      const leftPrefixes = Array.from({ length: 11 }, (_, index) => first[index] + second[index]);
      const failedPrefixIndex = leftPrefixes.findIndex(prefix => !hasPrefix(prefix, 7));
      if (failedPrefixIndex !== -1) {
        if (!firstPrefixFailure) {
          const prefix = leftPrefixes[failedPrefixIndex];
          firstPrefixFailure = {
            firstMandatoryDown: first,
            secondMandatoryDown: second,
            leftBorderRow: failedPrefixIndex + 1,
            requiredPrefix: prefix,
            availableAnswers: answers.filter(answer =>
              answer.startsWith(prefix) && answer.length >= 2 && answer.length <= 7
            ).slice(0, 20)
          };
        }
        continue;
      }

      const rowThreePrefix = leftPrefixes[2];
      const rowThreeWords = answers.filter(answer =>
        answer.length >= 2 && answer.length <= 7 && answer.startsWith(rowThreePrefix)
      );
      if (!rowThreeWords.length) continue;

      for (const rowOne of rowOneWords) {
        for (const rowTwo of rowTwoWords) {
          const topPrefixes = Array.from({ length: 5 }, (_, index) =>
            rowOne[index + 2] + rowTwo[index + 2]
          );
          if (topPrefixes.some(prefix => !hasPrefix(prefix))) continue;
          topRowCombinations++;

          for (const rowThree of rowThreeWords) {
            rowThreeCandidates++;
            const length = rowThree.length;
            let compatible = true;
            let blocker = null;

            for (let index = 0; index < 5; index++) {
              const topPrefix = topPrefixes[index];
              const topColumn = index + 3;

              if (topColumn <= length) {
                const requiredThirdLetter = rowThree[topColumn - 1];
                const hasSupport = answers.some(answer =>
                  answer.length >= 3
                  && answer.startsWith(topPrefix)
                  && answer[2] === requiredThirdLetter
                );
                if (!hasSupport) {
                  compatible = false;
                  blocker = {
                    reason: 'NO_THIRD_LETTER_SUPPORT',
                    topColumn,
                    topPrefix,
                    requiredThirdLetter
                  };
                  break;
                }
              } else if (topColumn === length + 1
                && !allowedShortAnswers.has(topPrefix)) {
                compatible = false;
                blocker = {
                  reason: 'TERMINATION_PREFIX_NOT_APPROVED_SHORT',
                  topColumn,
                  topPrefix,
                  allowedShortAnswers: [...allowedShortAnswers]
                };
                break;
              }
            }

            if (compatible) {
              candidatePairs.push({
                firstMandatoryDown: first,
                secondMandatoryDown: second,
                rowOne,
                rowTwo,
                rowThree,
                topPrefixes
              });
            } else if (!firstRowThreeBlocker) {
              firstRowThreeBlocker = {
                firstMandatoryDown: first,
                secondMandatoryDown: second,
                rowOne,
                rowTwo,
                rowThree,
                topPrefixes,
                blocker
              };
            }
          }
        }
      }
    }
  }

  const prefixAvailability = new Set(
    answers.map(answer => answer.length + ':' + answer.slice(0, 2))
  );
  const topologyLeftBorderCompatibility = getTopologyScaffolds().map((rows, topologyIndex) => {
    const leftBorderAnswerLengths = rows.slice(1).map(row => {
      const firstQuestion = row.indexOf('#', 1);
      return firstQuestion === -1 ? 7 : firstQuestion - 1;
    });
    let compatibleMandatoryPairs = 0;
    let firstCompatiblePair = null;

    for (const first of elevenAnswers) {
      for (const second of elevenAnswers) {
        if (first === second) continue;
        const compatible = leftBorderAnswerLengths.every((length, rowIndex) => {
          const prefix = first[rowIndex] + second[rowIndex];
          if (length === 2 && !allowedShortAnswers.has(prefix)) return false;
          return prefixAvailability.has(length + ':' + prefix);
        });
        if (compatible) {
          compatibleMandatoryPairs++;
          if (!firstCompatiblePair) firstCompatiblePair = { first, second };
        }
      }
    }

    return {
      topologyIndex,
      leftBorderAnswerLengths,
      compatibleMandatoryPairs,
      firstCompatiblePair
    };
  });
  const topologyCompatibleMandatoryPairs = topologyLeftBorderCompatibility
    .reduce((total, item) => total + item.compatibleMandatoryPairs, 0);

  return {
    necessaryStartFeasible: candidatePairs.length > 0 && topologyCompatibleMandatoryPairs > 0,
    uniqueAnswers: answers.length,
    uniqueElevenLetterAnswers: elevenAnswers.length,
    orderedPairsWithViableLeftPrefixes: candidatePairs.length,
    topologyCompatibleMandatoryPairs,
    topologyLeftBorderCompatibility,
    topRowCombinations,
    rowThreeCandidates,
    firstPrefixFailure,
    firstRowThreeBlocker,
    allowedShortAnswers: [...allowedShortAnswers],
    firstCompatibleCandidate: candidatePairs[0] ?? null
  };
}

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
  const requiredImageCount = requirements.requiredImageCount ?? 0;
  const minimumLogicClueCells = requirements.minimumLogicClueCells ?? 3;
  const allowedShortAnswerKeys = new Set(ALLOWED_SPECIAL_SHORT_ANSWERS.map(answer =>
    canonicalAnswerKey(answer, { foldYo })
  ));
  const topologies = getTopologyScaffolds().map((specialPattern, index) => ({
    rows: [4, 8, index],
    patternKey: 'v23-directed-' + index,
    specialPattern,
    result: generateTopology({
      seed: index + 1,
      includeSpecialEleven: true,
      specialPattern,
      maxAttempts: 1,
      maxTwoLetterSlots: requirements.maxTwoLetterSlots ?? 6
    })
  })).filter(item => item.result.ok);

  const plans = [];
  const uniqueAnswers = new Set();
  const planDiagnostics = {
    elevenLetterAnswers: 0,
    topologiesConsidered: topologies.length,
    missingSlotDomains: 0,
    arcConsistencyRejected: 0,
    shortAnswerMatchingRejected: 0,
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
        const orientationDiagnostics = [];
        for (const orientation of slot.directionOptions) {
          if (slot.requiredDirection && orientation.direction !== slot.requiredDirection) continue;
          if (!['right', 'down'].includes(orientation.direction)) continue;
          const constraints = [];
          orientation.coordinates.forEach((point, position) => {
            const imposed = imposedLetters.get(point.row + ',' + point.col);
            if (imposed !== undefined) constraints.push({ position, letter: imposed });
          });

          const candidates = findCandidates(indexes, slot.length, constraints);
          let acceptedCount = 0;
          for (const candidate of candidates) {
            if (slot.length === 2
              && !allowedShortAnswerKeys.has(canonicalAnswerKey(candidate.answer, { foldYo }))) {
              continue;
            }
            acceptedCount++;
            candidatesById.set(candidate.id + '|' + orientation.direction, {
              entry: candidate,
              coordinates: orientation.coordinates
            });
          }
          orientationDiagnostics.push({
            direction: orientation.direction,
            constraints,
            dictionaryCandidateCount: candidates.length,
            acceptedCandidateCount: acceptedCount
          });
        }

        const candidates = [...candidatesById.values()];
        if (!candidates.length) {
          valid = false;
          const firstConstraint = Array.from(imposedLetters.entries())[0] ?? null;
          if (planDiagnostics) {
            planDiagnostics.missingSlotDomainCounts ??= {};
            const failureKey = slot.id + '|' + (firstConstraint?.[1] ?? 'none');
            planDiagnostics.missingSlotDomainCounts[failureKey] =
              (planDiagnostics.missingSlotDomainCounts[failureKey] ?? 0) + 1;
          }
          if (!planDiagnostics.firstMissingSlotDomain) {
            planDiagnostics.firstMissingSlotDomain = {
              answer: entry.answer,
              topologyRows: topology.rows,
              slotId: slot.id,
              slotLength: slot.length,
              clueCell: slot.clueCell,
              terminalCell: slot.terminalCell,
              orientationDiagnostics
            };
          }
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
  const requestedImageCount = options.requiredImageCount;
  const minimumLogicClueCells = options.minimumLogicClueCells ?? 3;
  const rejectedReasons = Object.create(null);
  const attempts = [];

  if (requestedImageCount !== undefined
    && (!Number.isInteger(requestedImageCount) || requestedImageCount < 0 || requestedImageCount > 4)) {
    return fail('INVALID_IMAGE_COUNT', seed, started, attempts, rejectedReasons, {
      requiredImageCount: requestedImageCount,
      allowedRange: { minimum: 0, maximum: 4 }
    });
  }

  if (!Array.isArray(inputDictionary) || inputDictionary.length === 0) {
    return fail('EMPTY_DICTIONARY', seed, started, attempts, rejectedReasons);
  }

  const prepared = prepareDictionary(inputDictionary, { foldYo: options.foldYo === true });
  const availableImageKeys = new Set(prepared.entries.map(entry => entry.imageKey).filter(Boolean)).size;
  const requiredImageCount = requestedImageCount
    ?? Math.floor(random() * (Math.min(4, availableImageKeys) + 1));
  if (availableImageKeys < requiredImageCount || prepared.stats.logicEntries < minimumLogicClueCells) {
    return fail('INSUFFICIENT_DICTIONARY', seed, started, attempts, rejectedReasons, {
      dictionaryStats: prepared.stats,
      dictionaryErrors: prepared.errors.slice(0, 20)
    });
  }

  const borderCompatibility = analyzeMandatoryBorderCompatibility(prepared.entries, {
    foldYo: options.foldYo === true
  });
  if (!borderCompatibility.necessaryStartFeasible) {
    countFailure(rejectedReasons, 'NO_COMPATIBLE_BORDER_DICTIONARY');
    return fail('NO_COMPATIBLE_BORDER_DICTIONARY', seed, started, attempts, rejectedReasons, {
      borderCompatibility,
      dictionaryStats: prepared.stats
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
  // Build and rank the compatible special plan pool once per puzzle. Re-running
  // the full dictionary/topology arc-consistency pass for every retry was
  // unnecessary work and could consume most of the worker's 16-second limit.
  const specialPlanDiagnostics = {
    borderCompatibility: {
      orderedPairsWithViableLeftPrefixes: borderCompatibility.orderedPairsWithViableLeftPrefixes,
      topRowCombinations: borderCompatibility.topRowCombinations,
      rowThreeCandidates: borderCompatibility.rowThreeCandidates,
      firstCompatibleCandidate: borderCompatibility.firstCompatibleCandidate
    }
  };
  const specialPlanPool = wantsEleven
    ? (chooseSpecialElevenPlan(prepared.entries, random, options.foldYo === true, indexes, {
        ...options,
        requiredImageCount,
        returnAllPlans: true,
        planDiagnostics: options.capturePlanDiagnostics ? specialPlanDiagnostics : null
      }) ?? [])
    : [];

  // A requested thematic 11-letter puzzle must not silently degrade into an
  // ordinary puzzle when its crossing-compatible plan pool is empty. Report
  // the real constraint failure instead of dereferencing null or hiding it.
  if (wantsEleven && specialPlanPool.length === 0) {
    countFailure(rejectedReasons, 'NO_COMPATIBLE_SPECIAL_PLAN');
    return fail('NO_COMPATIBLE_SPECIAL_PLAN', seed, started, attempts, rejectedReasons, {
      specialPlanDiagnostics,
      dictionaryStats: prepared.stats
    });
  }

  // The special marker is applied to the first mandatory 11-letter answer;
  // the two structural 11-letter slots exist on every board.
  const specialPlanSequence = specialPlanPool;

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

  for (let attempt = 0; attempt < maxTopologies; attempt++) {
    const useSpecial = wantsEleven && attempt < specialAttempts;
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
        ? (options.specialMaxTwoLetterSlots ?? 6)
        : (options.maxTwoLetterSlots ?? 6)
    });

    if (!topologyResult.ok) {
      countFailure(rejectedReasons, topologyResult.reason);
      attempts.push({
        attempt: attempt + 1,
        seed: topologySeed,
        reason: topologyResult.reason,
        topologyAttempts: topologyResult.attempts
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
      maxTimeMs: useSpecialTopology ? specialMaxCspTimeMs : maxCspTimeMs,
      requiredImageCount,
      minimumLogicClueCells,
      requireEveryClueStarts: true,
      markThematicSpecial: Boolean(specialPlan),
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
        word => word.thematicSpecial === true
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
        cspElapsedMs: solved.elapsedMs,
        score,
        specialElevenLetterQuestion: scanword.metadata.specialElevenLetterQuestion,
        specialElevenRequested: wantsEleven,
        specialElevenMissed: wantsEleven && !scanword.metadata.specialElevenLetterQuestion,
        specialElevenAttempted: specialAttempts,
        specialElevenFailureDiagnostics: specialElevenAttemptDiagnostics,
        ...(options.capturePlanDiagnostics ? { specialElevenPlanDiagnostics } : {}),
        dictionary: prepared.stats,
        rejectedReasons: { ...rejectedReasons }
      }
    };
  }

  return fail('NO_VALID_SCANWORD', seed, started, attempts, rejectedReasons, {
    dictionaryStats: prepared.stats,
    lastDiagnostic: bestDiagnostic,
    requestedSpecialEleven: wantsEleven
  });
}

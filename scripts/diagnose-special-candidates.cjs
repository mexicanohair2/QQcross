const assert = require("node:assert/strict");
const fs = require("node:fs");

async function main() {
  const { generateScanword, analyzeMandatoryBorderCompatibility } =
    await import("../scanword-engine/src/generator.js");
  const { validateScanword } = await import("../scanword-engine/src/validator.js");
  const { prepareDictionary } = await import("../scanword-engine/src/dictionary.js");
  const dictionary = JSON.parse(fs.readFileSync("data/scanword-dictionary.json", "utf8"));
  const preparedDictionary = prepareDictionary(dictionary);
  const acceptedAnswers = new Set(preparedDictionary.entries.map(entry => entry.answer));

  // Necessary lexical preflight for the mandatory top-row pair and the first
  // two left-border runs. This does not change the dictionary or relax the
  // short-answer whitelist; it identifies whether any pair can even begin a
  // v2.3 board before the full CSP search is attempted.
  const allowedShortAnswers = new Set(["ЁЖ", "ЯД", "УМ", "ЮГ", "УС", "АС"]);
  const answers = [...new Set(dictionary
    .map(entry => String(entry.answer ?? "").toUpperCase())
    .filter(answer => /^[А-ЯЁ]+$/u.test(answer) && answer.length >= 2 && answer.length <= 11))];
  const elevenAnswers = answers.filter(answer => answer.length === 11);
  const sevenAnswers = answers.filter(answer => answer.length === 7);
  const hasPrefix = (prefix, maxLength = 11) => answers.some(answer =>
    answer.length >= prefix.length && answer.length <= maxLength && answer.startsWith(prefix)
  );
  const borderPairs = [];

  for (const first of elevenAnswers) {
    for (const second of elevenAnswers) {
      if (first === second) continue;
      const rowOneWords = sevenAnswers.filter(answer => answer.startsWith(first[0] + second[0]));
      const rowTwoWords = sevenAnswers.filter(answer => answer.startsWith(first[1] + second[1]));
      if (!rowOneWords.length || !rowTwoWords.length) continue;

      const leftPrefixes = Array.from({ length: 11 }, (_, index) => first[index] + second[index]);
      if (leftPrefixes.some(prefix => !hasPrefix(prefix, 7))) continue;

      const topRowCombinations = [];
      for (const rowOne of rowOneWords) {
        for (const rowTwo of rowTwoWords) {
          const topPrefixes = Array.from({ length: 5 }, (_, index) =>
            rowOne[index + 2] + rowTwo[index + 2]
          );
          if (topPrefixes.every(prefix => hasPrefix(prefix))) {
            topRowCombinations.push({ rowOne, rowTwo, topPrefixes });
          }
        }
      }
      if (!topRowCombinations.length) continue;

      const rowThreePrefix = leftPrefixes[2];
      const rowThreeAnswers = answers.filter(answer =>
        answer.length <= 7 && answer.startsWith(rowThreePrefix)
      );
      const rowThreeChecks = topRowCombinations.map(combination => ({
        rowOne: combination.rowOne,
        rowTwo: combination.rowTwo,
        topPrefixes: combination.topPrefixes,
        rowThreeOptions: rowThreeAnswers.map(answer => {
          const terminationPrefix = answer.length < 7
            ? combination.rowOne[answer.length] + combination.rowTwo[answer.length]
            : null;
          return {
            answer,
            length: answer.length,
            terminationPrefix,
            allowedBoundaryShortAnswer: answer.length === 7
              || allowedShortAnswers.has(terminationPrefix)
          };
        })
      }));
      borderPairs.push({
        firstMandatoryDown: first,
        secondMandatoryDown: second,
        leftBorderPrefixes: leftPrefixes,
        rowThreePrefix,
        rowThreeAnswers,
        topRowCombinationCount: topRowCombinations.length,
        rowThreeChecks
      });
    }
  }

  const acceptedPrefixAudit = borderPairs.map(pair => pair.leftBorderPrefixes.map((prefix, index) => {
    const matches = answers.filter(answer => answer.startsWith(prefix)
      && (index < 2 ? answer.length === 7 : answer.length >= 2 && answer.length <= 7));
    const acceptedMatches = matches.filter(answer => acceptedAnswers.has(answer));
    return {
      row: index + 1,
      prefix,
      rawMatches: matches,
      acceptedMatches,
      rejectedOrMissingMatches: matches.filter(answer => !acceptedAnswers.has(answer))
    };
  }));
  const generatorPreflight = analyzeMandatoryBorderCompatibility(preparedDictionary.entries);
  const borderCompatibility = {
    sourceDictionaryEntries: dictionary.length,
    acceptedUniqueAnswers: preparedDictionary.entries.length,
    rejectedRecords: preparedDictionary.errors.length,
    uniqueRussianAnswers: answers.length,
    uniqueElevenLetterAnswers: elevenAnswers.length,
    orderedMandatoryPairs: borderPairs.length,
    rawNecessaryStartFeasible: borderPairs.some(pair => pair.rowThreeChecks.some(check =>
      check.rowThreeOptions.some(option => option.allowedBoundaryShortAnswer)
    )),
    generatorPreflight,
    acceptedPrefixAudit,
    approvedShortAnswers: [...allowedShortAnswers],
    candidatePairs: borderPairs
  };
  console.log(JSON.stringify({ borderCompatibility }, null, 2));

  const trials = 8;
  let successful = null;
  const attempts = [];

  for (let trial = 0; trial < trials; trial++) {
    const seed = 17919 + trial * 104729;
    const options = {
      seed,
      specialElevenLetterChance: 1,
      maxTopologyAttempts: 16,
      specialTopologyAttempts: 8,
      maxNodes: 120000,
      maxCspTimeMs: 1200,
      topologyMutationAttempts: 96,
      requiredImageCount: 4,
      minimumLogicClueCells: 3,
      captureTrace: true,
      capturePlanDiagnostics: true
    };

    const result = generateScanword(dictionary, options);
    const special = result.ok
      ? result.scanword.words.filter(word =>
          word.thematicSpecial === true
          && word.clue?.row === 0
          && word.clue?.col === 1
          && word.direction === "down"
          && word.answer.length === 11
        )
      : [];
    const selectedPlanKeys = (result.specialElevenPlanDiagnostics ?? result.stats?.specialElevenPlanDiagnostics ?? [])
      .map(item => item.selectedPlanKey)
      .filter(Boolean);
    assert.equal(
      new Set(selectedPlanKeys).size,
      selectedPlanKeys.length,
      "The generator must not retry the same eleven-letter answer/topology pair."
    );
    const report = {
      seed,
      selectedPlanKeys,
      ok: result.ok,
      generatedSpecial: special.length === 1,
      elapsedMs: result.stats?.elapsedMs ?? result.elapsedMs,
      nodes: result.stats?.nodes ?? result.nodes,
      borderCompatibility,
      planDiagnostics: result.specialPlanDiagnostics ?? result.stats?.specialElevenPlanDiagnostics ?? null,
      attempts: result.stats?.specialElevenFailureDiagnostics ?? result.attempts,
      failure: result.ok ? null : {
        reason: result.reason,
        rejectedReasons: result.rejectedReasons,
        lastDiagnostic: result.lastDiagnostic ? {
          attempts: result.lastDiagnostic.attempts,
          lastDeadEnd: result.lastDiagnostic.lastDeadEnd,
          deepestDeadEnd: result.lastDiagnostic.deepestDeadEnd,
          searchTrace: result.lastDiagnostic.searchTrace?.slice(0, 30)
        } : null
      }
    };
    attempts.push(report);

    if (special.length === 1) {
      const independent = validateScanword(result.scanword, dictionary, {
        requiredImageCount: 4,
        minimumLogicClueCells: 3,
        requireLeftBorderClues: true,
        requireTopAnchor: true,
        requireConnected: true
      });
      if (independent.valid) {
        successful = { seed, result, independent, special: special[0] };
        break;
      }
      report.validationErrors = independent.errors;
    }
  }

  console.log(JSON.stringify({
    ok: Boolean(successful),
    dictionaryEntries: dictionary.length,
    elevenLetterEntries: dictionary.filter(entry => String(entry.answer ?? "").length === 11).length,
    trials,
    tested: attempts.length,
    attempts,
    success: successful ? {
      answer: successful.special.answer,
      clue: successful.special.question,
      seed: successful.seed,
      dimensions: "8x12",
      answers: successful.result.scanword.words.length,
      imageCount: successful.independent.metrics.imageCount,
      logicClueCells: successful.independent.metrics.logicClueCells,
      crossings: successful.independent.metrics.crossings,
      nodes: successful.result.stats.nodes,
      generationTimeMs: successful.result.stats.elapsedMs
    } : null
  }, null, 2));

  assert.ok(successful, "No production 11-letter scanword passed independent validation across the full dictionary.");
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

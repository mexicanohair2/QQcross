const assert = require("node:assert/strict");
const fs = require("node:fs");
const { performance } = require("node:perf_hooks");

async function main() {
  const { generateScanword } = await import("../scanword-engine/src/generator.js");
  const { validateScanword } = await import("../scanword-engine/src/validator.js");
  const dictionary = JSON.parse(fs.readFileSync("data/scanword-dictionary.json", "utf8"));
  const summaries = [];
  const failures = [];
  const timings = [];
  let specialElevenCount = 0;
  let historySnapshot = [];
  const directionCounts = { right: 0, down: 0, left: 0, up: 0, other: 0 };
  const imageCountDistribution = Array(5).fill(0);
  const generationOptions = {
    maxTopologyAttempts: 16,
    maxNodes: 100000,
    maxCspTimeMs: 1200,
    specialTopologyAttempts: 2,
    maxTwoLetterSlots: 5,
    topologyMutationAttempts: 96,
    minimumLogicClueCells: 3
  };

  function stablePuzzle(scanword) {
    return JSON.stringify({
      dimensions: [scanword.width, scanword.height],
      grid: scanword.grid.map(row => row.map(cell => [cell.type, cell.letter ?? null])),
      words: scanword.words.map(word => ({
        id: word.id,
        entryId: word.entryId,
        answer: word.answer,
        question: word.question,
        clue: word.clue,
        direction: word.direction,
        coordinates: word.coordinates,
        imageKey: word.imageKey ?? null,
        logic: word.logic === true,
        special: word.special ?? null
      }))
    });
  }

  for (let run = 1; run <= 100; run++) {
    const seed = 10000 + run * 7919;
    const requiredImageCount = (run - 1) % 5;
    const started = performance.now();
    const result = generateScanword(dictionary, {
      ...generationOptions,
      requiredImageCount,
      seed,
      sequenceIndex: run,
      historySnapshot,
      historyLimit: 100,
      historyCooldownBoards: 100
    });
    const elapsedMs = Math.round(performance.now() - started);
    timings.push(elapsedMs);

    if (!result.ok) {
      failures.push({
        run,
        seed,
        reason: result.reason,
        elapsedMs,
        attempts: result.attempts,
        rejectedReasons: result.rejectedReasons,
        lastDiagnostic: result.lastDiagnostic?.errors?.slice?.(0, 5) ?? null
      });
      summaries.push({ run, seed, ok: false, reason: result.reason, elapsedMs });
      continue;
    }

    const scanword = result.scanword;
    const previousHistorySnapshot = historySnapshot;
    const validation = validateScanword(scanword, dictionary, {
        minimumLogicClueCells: 3,
      requireLeftBorderClues: true,
      requireTopAnchor: true,
      requireConnected: true
    });
    assert.equal(validation.valid, true, "Independent validator rejected seed " + seed + ": " + JSON.stringify(validation.errors.slice(0, 8)));
    assert.equal(scanword.width, 8);
    assert.equal(scanword.height, 12);
    assert.equal(scanword.grid.length, 12);
    assert.ok(scanword.grid.every(row => row.length === 8));
    assert.equal(scanword.grid.flat().length, 96);
    assert.ok(scanword.grid.flat().every(cell => ["corner", "question", "letter"].includes(cell.type)));
    assert.equal(scanword.grid[0][0].type, "corner");
    assert.ok(scanword.words.length >= 18, "too few answers on seed " + seed);
    assert.ok(scanword.words.filter(word => word.length === 2).length <= 5, "too many short answers on seed " + seed);
    assert.ok(!scanword.words.some(word => ['ДО','РЕ','МИ','ФА','ЛЯ','СИ'].includes(word.answer)), "musical note used as a filler on seed " + seed);
    assert.equal(scanword.metadata.specialElevenLetterQuestion, run % 5 === 0, "every fifth puzzle must contain the eleven-letter answer: run=" + run);
    assert.equal(scanword.grid.every(row => row[7].type !== "question"), true, "rightmost column must not contain question cells");
    assert.ok(scanword.words.filter(word => word.special === "RIGHT_EDGE_STANDARD_BOUNDARY").length === 12, "each row must have one right-edge answer");
    assert.ok(scanword.words.every(word => word.special === "ELEVEN_LETTER_BOTTOM_BOUNDARY" || word.length <= 5), "ordinary answer exceeds five letters");
    assert.ok(scanword.grid.slice(1).filter(row => row[0].type === "question").length >= 6, "left clue zone is too sparse");
    assert.ok(scanword.grid.slice(3, 9).reduce((sum, row) => sum + row.slice(2, 6).filter(cell => cell.type === "question").length, 0) >= 5, "central clue zone is too sparse");
    assert.equal(new Set(scanword.words.map(word => word.answer)).size, scanword.words.length);
    for (const word of scanword.words) {
      if (Object.prototype.hasOwnProperty.call(directionCounts, word.direction)) directionCounts[word.direction]++;
      else directionCounts.other++;
    }
    const imageWords = scanword.words.filter(word => word.imageKey);
    assert.equal(imageWords.length, requiredImageCount);
    imageCountDistribution[imageWords.length]++;
    assert.equal(new Set(imageWords.map(word => word.imageKey)).size, requiredImageCount);
    assert.equal(new Set(imageWords.map(word => word.clue.row + ',' + word.clue.col)).size, requiredImageCount,
      'picture answers must occupy distinct visible clue cells on seed ' + seed);
    assert.ok(new Set(scanword.words.filter(word => word.logic).map(word => word.clue.row + "," + word.clue.col)).size >= 3);
    assert.ok(scanword.metadata.valid);
    assert.ok(scanword.metadata.score >= 0 && scanword.metadata.score <= 100);

    if (scanword.metadata.specialElevenLetterQuestion) specialElevenCount++;

    if (run <= 3) {
      const repeated = generateScanword(dictionary, {
        ...generationOptions,
        requiredImageCount,
        seed,
        sequenceIndex: run,
        historySnapshot: previousHistorySnapshot,
        historyLimit: 100,
        historyCooldownBoards: 100
      });
      assert.equal(repeated.ok, true, "same-seed replay failed for " + seed);
      assert.equal(stablePuzzle(repeated.scanword), stablePuzzle(scanword), "same seed must produce identical puzzle content: " + seed);
    }

    historySnapshot = result.historySnapshot ?? historySnapshot;
    summaries.push({
      run,
      seed,
      ok: true,
      answers: scanword.words.length,
      clueCells: validation.metrics.questionCells,
      letterCells: validation.metrics.letters,
      crossings: validation.metrics.crossings,
      pictures: validation.metrics.imageCount,
      logicCells: validation.metrics.logicClueCells,
      specialEleven: scanword.metadata.specialElevenLetterQuestion,
      score: scanword.metadata.score,
      nodes: result.stats.nodes,
      topologyAttempts: result.stats.topologyAttempts,
      elapsedMs,
      cspElapsedMs: result.stats.cspElapsedMs
    });
  }

  const sorted = [...timings].sort((a, b) => a - b);
  const report = {
    dictionaryEntries: dictionary.length,
    requestedRuns: 100,
    successfulRuns: summaries.filter(item => item.ok).length,
    failedRuns: failures.length,
    specialElevenRuns: specialElevenCount,
    directionCounts,
    imageCountDistribution,
    medianMs: sorted.length ? sorted[Math.floor(sorted.length / 2)] : null,
    p95Ms: sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : null,
    maxMs: sorted.length ? sorted[sorted.length - 1] : null,
    failures,
    runs: summaries
  };
  console.log(JSON.stringify(report, null, 2));

  if (failures.length) {
    throw new Error("Scanword generation did not reach 100/100: " + failures.length + " failures.");
  }
  assert.deepEqual(imageCountDistribution, Array(5).fill(20), '100 puzzles must cover every allowed picture count evenly');
  assert.equal(specialElevenCount, 20, "Exactly every fifth of 100 puzzles must contain the eleven-letter answer.");
  assert.ok(directionCounts.right > 0, 'production generation must use rightward answers');
  assert.ok(directionCounts.down > 0, 'production generation must use downward answers');
  assert.equal(directionCounts.left, 0, 'leftward answers are forbidden');
  assert.equal(directionCounts.up, 0, 'upward answers are forbidden');
  assert.equal(directionCounts.other, 0, 'unknown answer directions are forbidden');
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

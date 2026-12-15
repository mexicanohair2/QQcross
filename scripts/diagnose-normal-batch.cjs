const fs = require("node:fs");
const { performance } = require("node:perf_hooks");

async function main() {
  const { generateScanword } = await import("../scanword-engine/src/generator.js");
  const { validateScanword } = await import("../scanword-engine/src/validator.js");
  const { auditScanwordIndependent } = await import("../scanword-engine/tests/independent-audit.js");
  const dictionary = JSON.parse(fs.readFileSync("data/scanword-dictionary.json", "utf8"));
  const options = {
    maxTopologyAttempts: 16,
    maxNodes: 120000,
    // Match the real worker's bounded search budgets.
    maxCspTimeMs: 1200,
    specialMaxCspTimeMs: 1500,
    specialTopologyAttempts: 2,
    topologyMutationAttempts: 96,
    maxTwoLetterSlots: 5,
    requiredImageCount: 4,
    minimumLogicClueCells: 3,
  };
  const runs = [];
  let firstGeneratedScanword = null;
  let specialElevenCount = 0;
  const specialElevenIndices = [];
  let firstSpecialScanword = null;
  let specialElevenRequestedCount = 0;
  const specialElevenMisses = [];
  for (let index = 1; index <= 100; index++) {
    const seed = 180000 + index * 7919;
    const started = performance.now();
    const result = generateScanword(dictionary, { ...options, seed, sequenceIndex: index });
    const elapsedMs = Math.round(performance.now() - started);
    if (!result.ok) {
      runs.push({
        seed, ok: false, reason: result.reason, elapsedMs,
        attempts: result.attempts?.length ?? 0,
        rejectedReasons: result.rejectedReasons ?? {},
        lastAttempt: result.attempts?.at(-1) ?? null
      });
      continue;
    }
    const independentAudit = auditScanwordIndependent(result.scanword, dictionary);
    if (firstGeneratedScanword === null) firstGeneratedScanword = result.scanword;
    const validation = validateScanword(result.scanword, dictionary, {
      requiredImageCount: 4,
      minimumLogicClueCells: 3,
      requireLeftBorderClues: true,
      requireTopAnchor: true,
      requireConnected: true
    });
    const words = result.scanword.words;
    const imageWords = words.filter(word => word.imageKey);
    const distinctImageClueCells = new Set(imageWords.map(word => word.clue.row + ',' + word.clue.col)).size;
    if (distinctImageClueCells !== 4) {
      runs.push({ seed, ok: false, reason: 'IMAGE_CLUE_CELL_COLLISION', elapsedMs, distinctImageClueCells });
      continue;
    }
    if (result.stats.specialElevenRequested) specialElevenRequestedCount++;
    if (result.scanword.metadata.specialElevenLetterQuestion) {
      specialElevenCount++;
      specialElevenIndices.push(index);
      if (firstSpecialScanword === null) firstSpecialScanword = result.scanword;
    }
    else if (result.stats.specialElevenRequested) specialElevenMisses.push({
      seed,
      elapsedMs,
      attempts: result.stats.attempts,
      attemptedSpecialTopologies: result.stats.specialElevenAttempted,
      diagnostics: result.stats.specialElevenFailureDiagnostics,
      rejectedReasons: result.stats.rejectedReasons
    });
    runs.push({
      seed, ok: validation.valid && independentAudit.valid,
      productionValidatorValid: validation.valid,
      independentAuditValid: independentAudit.valid,
      independentAuditErrors: independentAudit.errors.slice(0, 12),
      independentAuditMetrics: independentAudit.metrics,
      independentAuditWarnings: independentAudit.warnings.slice(0, 12),
      elapsedMs,
      specialElevenRequested: result.stats.specialElevenRequested,
      specialElevenGenerated: result.scanword.metadata.specialElevenLetterQuestion,
      specialAttemptsUsed: result.stats.specialElevenAttempted,
      generationAttempts: result.stats.attempts,
      score: result.scanword.metadata.score,
      answers: words.length,
      questionCells: validation.metrics.questionCells,
      letters: validation.metrics.letters,
      twoLetterAnswers: words.filter(word => word.length === 2).map(word => word.answer),
      musicNoteAnswers: words.filter(word => ['ДО','РЕ','МИ','ФА','ЛЯ','СИ'].includes(word.answer)).map(word => word.answer),
      weakPronouns: words.filter(word => ["МЫ","ВЫ","ТЫ","ОН","ЕЕ","ЕЙ"].includes(word.answer)).map(word => word.answer),
      images: validation.metrics.imageCount,
      distinctImageClueCells,
      logicCells: validation.metrics.logicClueCells,
      crossings: validation.metrics.crossings,
      nodes: result.stats.nodes,
      topologyAttempts: result.stats.topologyAttempts,
      validationErrors: validation.errors.slice(0, 5)
    });
  }
  const successful = runs.filter(run => run.ok);
  const times = runs.map(run => run.elapsedMs).sort((a,b)=>a-b);
  const twoLetterCounts = successful.map(run => run.twoLetterAnswers.length).sort((a,b)=>a-b);
  const report = {
    requested: runs.length,
    successful: successful.length,
    failed: runs.length - successful.length,
    specialElevenRequestedCount,
    specialElevenCount,
    specialElevenIndices,
    specialElevenMissedCount: specialElevenMisses.length,
    specialElevenMisses,
    expectedSpecialElevenRange: [25, 25],
    medianMs: times[Math.floor(times.length/2)],
    p95Ms: times[Math.min(times.length-1,Math.floor(times.length*.95))],
    medianTwoLetterAnswers: twoLetterCounts[Math.floor(twoLetterCounts.length/2)],
    maximumTwoLetterAnswers: twoLetterCounts.at(-1),
    options,
    runs
  };
  console.log(JSON.stringify(report,null,2));
  fs.mkdirSync("artifacts", { recursive: true });
  fs.writeFileSync("artifacts/scanword-100-report.json", JSON.stringify(report, null, 2));
  if (firstGeneratedScanword) fs.writeFileSync("artifacts/scanword-100-sample.json", JSON.stringify(firstGeneratedScanword, null, 2));
  if (firstSpecialScanword) fs.writeFileSync("artifacts/scanword-100-special-sample.json", JSON.stringify(firstSpecialScanword, null, 2));
  if (successful.length !== runs.length) throw new Error("Scanword generation did not reach 100/100: " + (runs.length - successful.length) + " failures.");
  if (successful.some(run => run.musicNoteAnswers.length > 0)) {
    throw new Error('A scanword still uses a musical note as a two-letter filler answer.');
  }
  if (specialElevenCount < 17 || specialElevenCount > 25 || specialElevenRequestedCount !== specialElevenCount) {
    throw new Error('The 100-puzzle series must contain 17–25 special answers with no missed requests; requested=' + specialElevenRequestedCount + ', generated=' + specialElevenCount);
  }
  if (specialElevenIndices.length && specialElevenIndices[0] > 6) {
    throw new Error('The first special answer must appear within the first six puzzles.');
  }
  if (!specialElevenIndices.every((value, index) => index === 0 || (value - specialElevenIndices[index - 1] >= 4 && value - specialElevenIndices[index - 1] <= 6))) {
    throw new Error('Special answers must be spaced 4–6 puzzles apart.');
  }
  if (specialElevenIndices.length && 100 - specialElevenIndices.at(-1) > 6) {
    throw new Error('The final special answer is more than six puzzles before the end of the series.');
  }
  if (report.maximumTwoLetterAnswers > 6) {
    throw new Error("A production scanword contains more than six two-letter answers.");
  }
  if (specialElevenMisses.length > 0) {
    throw new Error("A requested eleven-letter scanword fell back to a normal puzzle: " + specialElevenMisses.length + " misses.");
  }
  if (report.p95Ms > 4000) {
    throw new Error("Generation p95 exceeded the 4-second mobile safety budget: " + report.p95Ms + "ms.");
  }
  if (specialElevenMisses.some(item => item.attemptedSpecialTopologies > 1)) {
    throw new Error("A missed long-answer request repeated more than one special topology attempt.");
  }
}
main().catch(error=>{console.error(error);process.exitCode=1});

// This production batch is intentionally run by the existing pull-request verification workflow.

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
    requiredImageCount: 5,
    minimumLogicClueCells: 3,
  };
  const runs = [];
  let firstGeneratedScanword = null;
  let specialElevenCount = 0;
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
      requiredImageCount: 5,
      minimumLogicClueCells: 3,
      requireLeftBorderClues: true,
      requireTopAnchor: true,
      requireConnected: true
    });
    const words = result.scanword.words;
    const imageWords = words.filter(word => word.imageKey);
    const distinctImageClueCells = new Set(imageWords.map(word => word.clue.row + ',' + word.clue.col)).size;
    if (distinctImageClueCells !== 5) {
      runs.push({ seed, ok: false, reason: 'IMAGE_CLUE_CELL_COLLISION', elapsedMs, distinctImageClueCells });
      continue;
    }
    if (result.stats.specialElevenRequested) specialElevenRequestedCount++;
    if (result.scanword.metadata.specialElevenLetterQuestion) specialElevenCount++;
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
  if (successful.length !== runs.length) throw new Error("Scanword generation did not reach 100/100: " + (runs.length - successful.length) + " failures.");
  if (successful.some(run => run.musicNoteAnswers.length > 0)) {
    throw new Error('A scanword still uses a musical note as a two-letter filler answer.');
  }
  if (specialElevenRequestedCount !== 25 || specialElevenCount !== 25) {
    throw new Error('Exactly every fourth of 100 puzzles must contain the eleven-letter answer; requested=' + specialElevenRequestedCount + ', generated=' + specialElevenCount);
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

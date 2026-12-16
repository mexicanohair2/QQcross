const assert = require("node:assert/strict");
const fs = require("node:fs");
const { performance } = require("node:perf_hooks");

async function main() {
  const { generateScanword } = await import("../scanword-engine/src/generator.js");
  const { validateScanword } = await import("../scanword-engine/src/validator.js");
  const { validateSerializedScanword } = await import("../scanword-engine/audit/independent-validator.mjs");
  const dictionary = JSON.parse(fs.readFileSync("data/scanword-dictionary.json", "utf8"));
  const options = {
    maxTopologyAttempts: 16,
    maxNodes: 120000,
    maxCspTimeMs: 1200,
    specialMaxCspTimeMs: 1500,
    specialTopologyAttempts: 2,
    topologyMutationAttempts: 96,
    maxTwoLetterSlots: 5,
    requiredImageCount: 4,
    minimumLogicClueCells: 3,
  };
  const runs = [];
  const fingerprints = new Set();
  let specialRequested = 0;
  let specialGenerated = 0;

  for (let index = 1; index <= 20; index++) {
    const seed = 510000 + index * 7919;
    const started = performance.now();
    const generated = generateScanword(dictionary, { ...options, seed, sequenceIndex: index, capturePlanDiagnostics: index === 4, captureTrace: index === 4 });
    const elapsedMs = Math.round(performance.now() - started);

    if (!generated.ok) {
      runs.push({ index, seed, ok: false, elapsedMs, reason: generated.reason, rejectedReasons: generated.rejectedReasons });
      continue;
    }

    // Both validators receive the exact same serialized board. Their reports
    // are kept separate so the production validator cannot mask QA failures.
    const productionValidation = validateScanword(generated.scanword, dictionary, {
      requiredImageCount: 4,
      minimumLogicClueCells: 3,
      requireLeftBorderClues: true,
      requireTopAnchor: true,
      requireConnected: true
    });
    const independentValidation = validateSerializedScanword(generated.scanword);
    const words = generated.scanword.words;
    const images = words.filter(word => word.imageKey);
    const shortAnswers = words.filter(word => word.length === 2);
    const special = generated.scanword.metadata.specialElevenLetterQuestion === true;
    if (generated.stats.specialElevenRequested) specialRequested++;
    if (special) specialGenerated++;

    const fingerprint = JSON.stringify({
      roles: generated.scanword.grid.map(row => row.map(cell => cell.type)),
      answers: words.map(word => word.answer).sort()
    });
    fingerprints.add(fingerprint);

    runs.push({
      index,
      seed,
      ok: productionValidation.valid && independentValidation.valid,
      productionValidatorValid: productionValidation.valid,
      independentValidatorValid: independentValidation.valid,
      elapsedMs,
      answerCount: words.length,
      questionCells: independentValidation.metrics.questionCells,
      letterCells: independentValidation.metrics.letterCells,
      fillPercent: Math.round((independentValidation.metrics.questionCells + independentValidation.metrics.letterCells) / 95 * 10000) / 100,
      crossings: independentValidation.metrics.crossings,
      connectedWords: independentValidation.metrics.connectedWords,
      shortAnswers: shortAnswers.map(word => word.answer),
      imageCount: productionValidation.metrics.imageCount,
      distinctImageCells: new Set(images.map(word => word.clue.row + "," + word.clue.col)).size,
      logicCells: productionValidation.metrics.logicClueCells,
      specialRequested: generated.stats.specialElevenRequested,
      specialGenerated: special,
      musicNoteAnswers: words.filter(word => ["ДО", "РЕ", "МИ", "ФА", "ЛЯ", "СИ"].includes(word.answer)).map(word => word.answer),
      productionValidationErrors: productionValidation.errors.slice(0, 5),
      independentValidationErrors: independentValidation.errors.slice(0, 10),
      ...(index === 4 ? { specialPlanDiagnostics: generated.stats.specialElevenPlanDiagnostics ?? null, specialFailureDiagnostics: generated.stats.specialElevenFailureDiagnostics ?? null } : {})
    });
  }

  const successful = runs.filter(run => run.ok);
  const times = runs.map(run => run.elapsedMs).sort((a, b) => a - b);
  const validRuns = successful.length === 20;
  const report = {
    requested: 20,
    successful: successful.length,
    failed: 20 - successful.length,
    specialRequested,
    specialGenerated,
    specialMissed: successful.filter(run => run.specialRequested && !run.specialGenerated).length,
    medianMs: times[Math.floor(times.length / 2)],
    p95Ms: times[Math.min(times.length - 1, Math.floor(times.length * 0.95))],
    maxTwoLetterAnswers: Math.max(0, ...successful.map(run => run.shortAnswers.length)),
    distinctPuzzles: fingerprints.size,
    averageAnswers: successful.length ? Math.round(successful.reduce((sum, run) => sum + run.answerCount, 0) / successful.length * 100) / 100 : 0,
    averageQuestionCells: successful.length ? Math.round(successful.reduce((sum, run) => sum + run.questionCells, 0) / successful.length * 100) / 100 : 0,
    averageFillPercent: successful.length ? Math.round(successful.reduce((sum, run) => sum + run.fillPercent, 0) / successful.length * 100) / 100 : 0,
    options,
    runs
  };
  console.log(JSON.stringify(report, null, 2));
  fs.mkdirSync("artifacts", { recursive: true });
  fs.writeFileSync("artifacts/scanword-20-report.json", JSON.stringify(report, null, 2));

  assert.equal(validRuns, true, "The first gate must produce 20/20 boards accepted by both production and independent validators.");
  assert.equal(specialRequested, 5, "Exactly runs 4, 8, 12, 16 and 20 must request the eleven-letter answer.");
  assert.equal(specialGenerated, 5, "Every fourth puzzle must contain the eleven-letter answer.");
  assert.ok(successful.every(run => run.musicNoteAnswers.length === 0), "Musical note names must not be used as short-answer fillers.");
  assert.equal(report.specialMissed, 0, "Requested eleven-letter puzzles must not silently fall back.");
  assert.ok(report.maxTwoLetterAnswers <= 6, "Production puzzles must contain at most six two-letter answers.");
  assert.ok(report.p95Ms <= 4000, "20-puzzle p95 exceeds the 4-second performance budget.");
  assert.ok(report.distinctPuzzles >= 18, "The 20 seeds did not produce enough distinct puzzles.");
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

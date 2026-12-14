const assert = require("node:assert/strict");
const fs = require("node:fs");
const { performance } = require("node:perf_hooks");

async function main() {
  const { generateScanword } = await import("../scanword-engine/src/generator.js");
  const { validateScanword } = await import("../scanword-engine/src/validator.js");
  const { auditScanwordIndependently } = await import("../scanword-engine/audit/independent-validator.mjs");
  const dictionary = JSON.parse(fs.readFileSync("data/scanword-dictionary.json", "utf8"));
  const options = {
    maxTopologyAttempts: 16,
    // The smoke gate measures bounded production search, not the legacy 500 ms UI deadline.
    maxGenerationTimeMs: 1800,
    maxNodes: 120000,
    maxCspTimeMs: 1200,
    specialMaxCspTimeMs: 1500,
    specialTopologyAttempts: 2,
    topologyMutationAttempts: 96,
    maxTwoLetterSlots: 5,
    minimumLogicClueCells: 3,
  };
  const runs = [];
  const fingerprints = new Set();
  const topologyFingerprints = new Set();
  let specialRequested = 0;
  let specialGenerated = 0;

  for (let index = 1; index <= 20; index++) {
    const seed = 180000 + index * 7919; // Same reproducible control seed range as the 100-board independent batch.
    const started = performance.now();
    const result = generateScanword(dictionary, { ...options, seed, sequenceIndex: index, capturePlanDiagnostics: index === 4, captureTrace: index === 4 });
    const elapsedMs = Math.round(performance.now() - started);

    if (!result.ok) {
      runs.push({ index, seed, ok: false, elapsedMs, reason: result.reason, rejectedReasons: result.rejectedReasons, attempts: result.attempts ?? [] });
      continue;
    }

    const validation = validateScanword(result.scanword, dictionary, {
      minimumLogicClueCells: 3,
      requireLeftBorderClues: true,
      requireTopAnchor: true,
      requireConnected: true
    });
    const independentValidation = auditScanwordIndependently(result.scanword, dictionary);
    const words = result.scanword.words;
    const images = words.filter(word => word.imageKey);
    const shortAnswers = words.filter(word => word.length === 2);
    const special = result.scanword.metadata.specialElevenLetterQuestion === true;
    if (result.stats.specialElevenRequested) specialRequested++;
    if (special) specialGenerated++;

    const fingerprint = JSON.stringify({
      roles: result.scanword.grid.map(row => row.map(cell => cell.type)),
      answers: words.map(word => word.answer).sort()
    });
    fingerprints.add(fingerprint);
    const topologySignature = result.scanword.grid.map(row => row.map(cell => cell.type === 'question' ? '#' : cell.type === 'letter' ? '.' : 'C').join('')).join('/');
    topologyFingerprints.add(topologySignature);

    runs.push({
      index,
      seed,
      ok: validation.valid && independentValidation.valid,
      elapsedMs,
      answerCount: words.length,
      questionCells: validation.metrics.questionCells,
      letterCells: validation.metrics.letters,
      fillPercent: Math.round((validation.metrics.questionCells + validation.metrics.letters) / 95 * 10000) / 100,
      crossings: validation.metrics.crossings,
      shortAnswers: shortAnswers.map(word => word.answer),
      imageCount: validation.metrics.imageCount,
      distinctImageCells: new Set(images.map(word => word.clue.row + "," + word.clue.col)).size,
      logicCells: validation.metrics.logicClueCells,
      specialRequested: result.stats.specialElevenRequested,
      specialGenerated: special,
      musicNoteAnswers: words.filter(word => ['ДО','РЕ','МИ','ФА','ЛЯ','СИ'].includes(word.answer)).map(word => word.answer),
      validationErrors: validation.errors.slice(0, 5),
      independentValidationErrors: independentValidation.errors,
      independentMetrics: independentValidation.metrics,
      topologySignature,
      scanword: result.scanword,
      ...(index === 4 ? {
        specialPlanDiagnostics: result.stats.specialElevenPlanDiagnostics ?? null,
        specialPlanSearchDiagnostics: result.stats.specialPlanSearchDiagnostics ?? null,
        specialFailureDiagnostics: result.stats.specialElevenFailureDiagnostics ?? null
      } : {})
    });
  }

  const generated = runs.filter(run => Number.isInteger(run.answerCount) && run.scanword);
  const successful = runs.filter(run => run.ok);
  const productionValid = generated.filter(run => run.validationErrors.length === 0);
  const times = runs.map(run => run.elapsedMs).sort((a, b) => a - b);
  const validRuns = successful.length === 20;
  const average = (items, key) => items.length
    ? Math.round(items.reduce((sum, run) => sum + run[key], 0) / items.length * 100) / 100
    : 0;
  const report = {
    requested: 20,
    generated: generated.length,
    productionValid: productionValid.length,
    independentlyAccepted: successful.length,
    independentRejected: generated.length - successful.length,
    generationFailed: 20 - generated.length,
    successful: successful.length,
    failed: 20 - successful.length,
    acceptanceRatePercent: Math.round(successful.length / 20 * 10000) / 100,
    specialRequested,
    specialGenerated,
    specialMissed: generated.filter(run => run.specialRequested && !run.specialGenerated).length,
    medianMs: times[Math.floor(times.length / 2)],
    p95Ms: times[Math.min(times.length - 1, Math.floor(times.length * 0.95))],
    maxTwoLetterAnswers: Math.max(0, ...generated.map(run => run.shortAnswers.length)),
    distinctPuzzles: fingerprints.size,
    distinctTopologies: topologyFingerprints.size,
    averageAnswers: average(generated, 'answerCount'),
    averageQuestionCells: average(generated, 'questionCells'),
    averageFillPercent: average(generated, 'fillPercent'),
    options,
    runs
  };
  console.log(JSON.stringify(report, null, 2));
  fs.mkdirSync("artifacts", { recursive: true });
  fs.writeFileSync("artifacts/scanword-20-report.json", JSON.stringify(report, null, 2));

  assert.equal(validRuns, true, "The first gate must produce 20/20 independently validated puzzles.");
  assert.ok(specialRequested >= 4 && specialRequested <= 6, "The 20-board batch should request approximately 25% special answers, without requiring an exact small-batch quota.");
  assert.ok(specialGenerated >= 4 && specialGenerated <= 6, "The 20-board batch should generate approximately 25% special answers.");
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

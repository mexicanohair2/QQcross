const fs = require("node:fs");

async function main() {
  const { generateScanword } = await import("../scanword-engine/src/generator.js");
  const dictionary = JSON.parse(fs.readFileSync("data/scanword-dictionary.json", "utf8"));
  const seed = 187919;
  const result = generateScanword(dictionary, {
    seed,
    sequenceIndex: 1,
    maxTopologyAttempts: 16,
    maxNodes: 120000,
    maxCspTimeMs: 1200,
    maxGenerationTimeMs: 5000,
    topologyMutationAttempts: 96,
    maxTwoLetterSlots: 5,
    minimumLogicClueCells: 3,
    captureTrace: true
  });
  console.log(JSON.stringify({
    seed,
    ok: result.ok,
    reason: result.reason ?? null,
    elapsedMs: result.elapsedMs ?? result.stats?.elapsedMs,
    rejectedReasons: result.rejectedReasons ?? result.stats?.rejectedReasons,
    attempts: result.attempts ?? null,
    lastDiagnostic: result.lastDiagnostic ?? null
  }, null, 2));
  if (!result.ok) process.exitCode = 1;
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

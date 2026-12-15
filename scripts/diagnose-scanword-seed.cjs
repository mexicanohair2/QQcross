const fs = require("node:fs");

async function main() {
  const { generateScanword } = await import("../scanword-engine/src/generator.js");
  const dictionary = JSON.parse(fs.readFileSync("data/scanword-dictionary.json", "utf8"));
  const shared = {
    maxNodes: 120000,
    maxCspTimeMs: 1200,
    specialMaxCspTimeMs: 1500,
    specialTopologyAttempts: 2,
    topologyMutationAttempts: 96,
    maxTwoLetterSlots: 5,
    minimumLogicClueCells: 3,
    captureTrace: true,
    capturePlanDiagnostics: true
  };
  const cases = [
    { name: "ordinary", seed: 517919, sequenceIndex: 1, maxTopologyAttempts: 1 },
    { name: "special-eleven", seed: 541676, sequenceIndex: 4, maxTopologyAttempts: 2 }
  ];
  const reports = [];
  for (const item of cases) {
    const result = generateScanword(dictionary, { ...shared, ...item });
    reports.push({
      name: item.name,
      ok: result.ok,
      reason: result.reason ?? null,
      elapsedMs: result.elapsedMs ?? result.stats?.elapsedMs ?? null,
      rejectedReasons: result.rejectedReasons ?? result.stats?.rejectedReasons ?? null,
      attempts: (result.attempts ?? []).map(attempt => ({
        attempt: attempt.attempt,
        reason: attempt.reason,
        nodes: attempt.nodes ?? null,
        elapsedMs: attempt.elapsedMs ?? null,
        deepest: attempt.deepest ?? null,
        lastDeadEnd: attempt.lastDeadEnd ?? null,
        deepestDeadEnd: attempt.deepestDeadEnd ?? null,
        specialAnswer: attempt.specialAnswer ?? null,
        specialSplitRows: attempt.specialSplitRows ?? null,
        searchTrace: attempt.searchTrace ?? null
      })),
      lastDiagnostic: result.lastDiagnostic ?? null,
      specialElevenPlanDiagnostics: result.stats?.specialElevenPlanDiagnostics ?? null,
      dictionaryStats: result.dictionaryStats ?? result.stats?.dictionary ?? null
    });
  }
  console.log(JSON.stringify(reports, null, 2));
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

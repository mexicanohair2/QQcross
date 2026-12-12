import assert from "node:assert/strict";
import { CONFIG } from "../scanword-engine/src/config.js";
import { diagnoseTopologyCandidate, generateTopology, getTopologyScaffolds } from "../scanword-engine/src/topology-builder.js";
import { validateTopology } from "../scanword-engine/src/topology.js";

const scaffolds = getTopologyScaffolds();
console.log(JSON.stringify({
  candidateDiagnostics: scaffolds.map((rows, index) =>
    diagnoseTopologyCandidate(rows, index === 3, index === 3 ? 8 : 12))
}, null, 2));
assert.equal(scaffolds.length, 4, "Expected three standard masks and one special low-short mask.");
assert.equal(new Set(scaffolds.map(rows => rows.join("/"))).size, scaffolds.length,
  "Every prepared topology scaffold must be distinct.");

const patterns = new Set();
const summary = { requested: 48, normal: 0, special: 0, failures: [], slotLengths: {}, directionCounts: { right: 0, down: 0 } };

for (let index = 1; index <= 48; index++) {
  const special = index % 5 === 0;
  const seed = 620000 + index * 7919;
  const generated = generateTopology({
    seed,
    includeSpecialEleven: special,
    maxAttempts: 128,
    maxTwoLetterSlots: 5
  });
  assert.equal(generated.ok, true, "No valid topology for seed " + seed + ": " + JSON.stringify(generated));
  const topology = generated.topology;
  const independent = validateTopology(topology.grid, {
    requireConnected: true,
    requireRightEdgeCoverage: true,
    minimumLeftBorderQuestionCells: 6,
    allowSpecialElevenBoundary: special,
    selectedSlots: topology.slots
  });
  assert.equal(independent.valid, true,
    "Independent topology rejection for seed " + seed + ": " + JSON.stringify(independent.errors));
  assert.equal(independent.metrics.totalCells, CONFIG.TOTAL_CELLS);
  assert.equal(topology.pattern.length, CONFIG.HEIGHT);
  assert.ok(topology.pattern.every(row => row.length === CONFIG.WIDTH));
  assert.equal(topology.pattern[0][0], ".");
  assert.equal(topology.pattern[0][1], "#");
  assert.ok(topology.metrics.centerQuestionCells >= 5);
  assert.ok(topology.metrics.leftBorderQuestionCells >= 6);
  assert.equal(independent.metrics.rightEdgeSlots, CONFIG.HEIGHT);
  assert.equal(topology.slots.length, independent.metrics.questionCells);
  assert.ok(topology.slots.every(slot => slot.directionOptions.length === 1
    && ["right", "down"].includes(slot.directionOptions[0].direction)));
  for (const slot of topology.slots) {
    summary.slotLengths[slot.length] = (summary.slotLengths[slot.length] ?? 0) + 1;
    summary.directionCounts[slot.directionOptions[0].direction]++;
  }
  const specialSlots = topology.slots.filter(slot => slot.special === "ELEVEN_LETTER_BOTTOM_BOUNDARY");
  assert.equal(specialSlots.length, special ? 1 : 0);
  if (special) {
    assert.equal(specialSlots[0].length, 11);
    assert.deepEqual(specialSlots[0].coordinates[0], { row: 1, col: 1 });
    assert.deepEqual(specialSlots[0].coordinates[10], { row: 11, col: 1 });
    summary.special++;
  } else {
    summary.normal++;
  }
  assert.ok(topology.pattern.every(row => row[7] !== "#"), "rightmost column must remain letter-only");
  patterns.add(topology.pattern.join("/"));
}
assert.ok(patterns.size >= 3, "Expected topology diversity; only saw " + patterns.size + " masks.");
console.log(JSON.stringify({
  ok: true,
  dimensions: "8x12",
  totalCells: CONFIG.TOTAL_CELLS,
  scaffolds: scaffolds.length,
  distinctGeneratedTopologies: patterns.size,
  ...summary
}, null, 2));

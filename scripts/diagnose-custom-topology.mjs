import assert from "node:assert/strict";
import { CONFIG } from "../scanword-engine/src/config.js";
import { generateTopology, getTopologyScaffolds } from "../scanword-engine/src/topology-builder.js";
import { validateTopology } from "../scanword-engine/src/topology.js";

const specialPattern = getTopologyScaffolds()[3];
assert.ok(specialPattern, "Special low-short scaffold is missing.");
const result = generateTopology({
  seed: 20261210,
  includeSpecialEleven: true,
  specialPattern,
  maxAttempts: 16,
  maxTwoLetterSlots: 4
});
assert.equal(result.ok, true, "Low-short special topology did not validate: " + JSON.stringify(result));
const topology = result.topology;
const independent = validateTopology(topology.grid, {
  requireConnected: true,
  requireRightEdgeCoverage: true,
  minimumLeftBorderQuestionCells: 6,
  allowSpecialElevenBoundary: true,
  selectedSlots: topology.slots
});
assert.equal(independent.valid, true, JSON.stringify(independent.errors));
assert.equal(independent.metrics.totalCells, CONFIG.TOTAL_CELLS);
assert.equal(independent.metrics.rightEdgeSlots, CONFIG.HEIGHT);
assert.ok(independent.metrics.centerQuestionCells >= 5);
assert.ok(independent.metrics.leftBorderQuestionCells >= 6);
assert.ok(topology.slots.filter(slot => slot.length === 2).length <= 4);
assert.ok(topology.slots.every(slot => slot.directionOptions.length === 1
  && ["right", "down"].includes(slot.directionOptions[0].direction)));
const special = topology.slots.filter(slot => slot.special === "ELEVEN_LETTER_BOTTOM_BOUNDARY");
assert.equal(special.length, 1);
assert.equal(special[0].length, 11);
assert.deepEqual(special[0].coordinates[0], { row: 1, col: 1 });
assert.deepEqual(special[0].coordinates[10], { row: 11, col: 1 });
assert.ok(topology.pattern.every(row => row[7] !== "#"));
console.log(JSON.stringify({
  ok: true,
  pattern: topology.pattern,
  metrics: topology.metrics,
  slotLengths: topology.slots.map(slot => slot.length),
  selectedSlots: topology.slots.length,
  specialAnswerSlots: special.length
}, null, 2));

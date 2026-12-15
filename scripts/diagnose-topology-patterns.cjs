async function main() {
const { createEmptyGrid } = await import("../scanword-engine/src/grid.js");
const { deriveWordSlots, validateTopology } = await import("../scanword-engine/src/topology.js");
const { generateTopology, getStandardTopologyScaffolds } = await import("../scanword-engine/src/topology-builder.js");

function inspect(rows, special = false) {
  const grid = createEmptyGrid();
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 8; col++) {
      if (row === 0 && col === 0) continue;
      const cell = grid[row][col];
      cell.type = rows[row][col] === "#" ? "question" : "letter";
      cell.letter = cell.type === "letter" ? "А" : null;
    }
  }
  const topology = validateTopology(grid, {
    requireConnected: true,
    allowSpecialElevenBoundary: special,
    allowLeftBorderRightBoundary: !special,
    allowRightEdgeBoundary: true
  });
  const derived = deriveWordSlots(grid, {
    allowSpecialElevenBoundary: special,
    allowLeftBorderRightBoundary: !special,
    allowRightEdgeBoundary: true
  });
  const counts = new Map();
  for (const slot of derived.slots) {
    for (const key of new Set(slot.directionOptions.filter(o => o.direction === "right" || o.direction === "down").map(o => o.clueCell.row + "," + o.clueCell.col))) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return {
    topologyValid: topology.valid,
    topologyErrors: topology.errors,
    slots: derived.slots.length,
    slotErrors: derived.errors,
    twoLetterSlots: derived.slots.filter(s => s.length === 2).length,
    shortSlotEndpoints: derived.slots.filter(s => s.length === 2).map(slot => ({
      id: slot.id,
      starts: slot.directionOptions
        .filter(option => option.direction === 'right' || option.direction === 'down')
        .map(option => option.clueCell.row + ',' + option.clueCell.col)
    })),
    longSlots: derived.slots.filter(s => s.length >= 3).length,
    questionCells: topology.metrics.questionCells,
    centerQuestionCells: rows.slice(3, 9).reduce((n, r) => n + [...r.slice(3, 6)].filter(x => x === "#").length, 0),
    duplicateOutgoingStarts: [...counts].filter(([, count]) => count > 1),
    outgoingStartCounts: Object.fromEntries(counts)
  };
}

const standard = [
  ".#....##", "#...#...", "#....#..", "#....#..", "#....#..",
  "#....##.", "#.....#.", "#...#...", "#...#...", "#....#..",
  "#.....#.", "#......#"
];
const special = [
  ".##...##", "#....#..", "#...#...", "#...#...", "#...#...",
  "#.....#.", "#....#..", "#...#...", "#...#...", "#.....#.",
  "#....#..", "#......#"
];
const generatedSpecial = [
  ".##..###", "#.....#.", "#....#..", "#....#..", "#....#..",
  "#.....#.", "#.....#.", "#...#...", "#...#...", "#....#..",
  "#.....#.", "#......#"
];
const ordinaryFromLowShort = [
  ".#....##", "#....#..", "#...#...", "#...#...", "#....##.",
  "#....##.", "#...#...", "#...#...", "#.....#.", "#....##.",
  "#.....#.", "#......#"
];
const boundaryStandard = [
  ".#..####", "#.......", "#.......", "#....#..", "#....#..",
  "#....#..", "#..#..#.", "#...#...", "#.....#.", "#.....#.",
  "#....#..", "#......#"
];
const standardResult = generateTopology({ seed: 1, scaffoldIndex: 0, includeSpecialEleven: false, maxAttempts: 1 });
const specialResult = generateTopology({ seed: 1, includeSpecialEleven: true, specialPattern: special, maxAttempts: 1, maxTwoLetterSlots: 4 });
console.log(JSON.stringify({
  strictStandardPool: getStandardTopologyScaffolds().length,
  standardCandidate: inspect(standard, false),
  specialLowShortCandidate: inspect(special, true),
  ordinaryFromLowShortCandidate: inspect(ordinaryFromLowShort, false),
  boundaryStandardCandidate: inspect(boundaryStandard, false),
  specialSplitCandidate: inspect(generatedSpecial, true),
  standardGeneration: { ok: standardResult.ok, reason: standardResult.reason, metrics: standardResult.topology?.metrics },
  specialGeneration: { ok: specialResult.ok, reason: specialResult.reason, metrics: specialResult.topology?.metrics }
}, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; });

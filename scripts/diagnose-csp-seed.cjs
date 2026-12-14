async function main() {
  const { getTopologyScaffolds, getStandardTopologyDiagnostics } = await import("../scanword-engine/src/topology-builder.js");
  const { createEmptyGrid } = await import("../scanword-engine/src/grid.js");
  const { validateTopology } = await import("../scanword-engine/src/topology.js");
  const scaffolds = getTopologyScaffolds();
  console.log("STANDARD_SCAFFOLD_SEARCH_DIAGNOSTICS", JSON.stringify(getStandardTopologyDiagnostics(), null, 2));
  const results = scaffolds.map((rows, index) => {
    const grid = createEmptyGrid();
    for (let row = 0; row < 12; row++) {
      for (let col = 0; col < 8; col++) {
        if (row === 0 && col === 0) continue;
        grid[row][col].type = rows[row][col] === "#" ? "question" : "letter";
        grid[row][col].letter = rows[row][col] === "#" ? null : "А";
      }
    }
    const validation = validateTopology(grid, {
      requireConnected: true,
      allowSpecialElevenBoundary: index === 3
    });
    return {
      index,
      rows,
      valid: validation.valid,
      errors: validation.errors.map(error => ({
        type: error.type, row: error.row, col: error.col, slotIds: error.slotIds
      })),
      metrics: validation.metrics
    };
  });
  console.log(JSON.stringify(results, null, 2));
  if (results.some(item => !item.valid)) process.exitCode = 1;
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

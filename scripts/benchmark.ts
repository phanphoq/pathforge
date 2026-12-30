import os from "node:os";
import { encodeShareQuery } from "../src/game/codec/mapCodec";
import { findSingleTile } from "../src/game/core/grid";
import { findPath } from "../src/game/core/pathfinding";
import { createPrng } from "../src/game/core/prng";
import { PathForgeSimulation } from "../src/game/core/simulation";
import type { GridData, PathAlgorithm, TileType } from "../src/game/core/types";
import { MAP_PRESETS } from "../src/game/presets/maps";

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx]!;
}

function buildStressGrid(size: number, seed: string): { grid: GridData; start: { x: number; y: number }; goal: { x: number; y: number } } {
  const prng = createPrng(seed);
  const tiles: TileType[] = Array<TileType>(size * size).fill("empty");

  // Deterministic vertical baffles with gaps + weighted mud corridors
  for (let x = 6; x < size - 6; x += 6) {
    const gapY = prng.nextInt(4, size - 5);
    for (let y = 1; y < size - 1; y++) {
      if (Math.abs(y - gapY) <= 2) continue;
      tiles[y * size + x] = "wall";
    }
  }

  // Scatter deterministic weighted mud pockets (cost 3) across center band
  for (let y = Math.floor(size * 0.25); y < Math.floor(size * 0.75); y++) {
    for (let x = Math.floor(size * 0.2); x < Math.floor(size * 0.8); x++) {
      const idx = y * size + x;
      if (tiles[idx] === "empty" && prng.next() < 0.35) {
        tiles[idx] = "slow";
      }
    }
  }

  const start = { x: 1, y: Math.floor(size / 2) };
  const goal = { x: size - 2, y: Math.floor(size / 2) };
  tiles[start.y * size + start.x] = "spawn";
  tiles[goal.y * size + goal.x] = "goal";

  return {
    grid: { width: size, height: size, tiles },
    start,
    goal,
  };
}

function benchmarkPathfinding(
  label: string,
  grid: GridData,
  start: { x: number; y: number },
  goal: { x: number; y: number },
  iterations: number
) {
  const algos: PathAlgorithm[] = ["astar", "dijkstra", "bfs"];
  const rows: {
    algo: PathAlgorithm;
    meanMs: number;
    p95Ms: number;
    nodesExplored: number;
    totalCost: number;
    pathSteps: number;
  }[] = [];

  for (const algo of algos) {
    // Warmup JIT
    for (let i = 0; i < 20; i++) {
      findPath(grid, start, goal, algo);
    }

    const samples: number[] = [];
    let lastResult = findPath(grid, start, goal, algo);
    for (let i = 0; i < iterations; i++) {
      const t0 = performance.now();
      lastResult = findPath(grid, start, goal, algo);
      samples.push(performance.now() - t0);
    }

    samples.sort((a, b) => a - b);
    const sum = samples.reduce((acc, v) => acc + v, 0);
    rows.push({
      algo,
      meanMs: sum / samples.length,
      p95Ms: percentile(samples, 95),
      nodesExplored: lastResult.nodesExplored,
      totalCost: lastResult.totalCost,
      pathSteps: Math.max(0, lastResult.path.length - 1),
    });
  }

  return { label, iterations, cells: grid.width * grid.height, rows };
}

function benchmarkSimulation(totalTicks: number) {
  const map = MAP_PRESETS[0]!;
  // Warmup
  const warmSim = new PathForgeSimulation({ map, seed: "PF-BENCH", algorithm: "astar" });
  warmSim.gold = 2000;
  warmSim.dispatch({ type: "PLACE_TOWER", x: 3, y: 4, towerType: "pulse" });
  warmSim.dispatch({ type: "START_WAVE" });
  for (let i = 0; i < 200; i++) warmSim.step();

  // Heavy combat benchmark: 12 towers actively firing across consecutive waves
  const sim = new PathForgeSimulation({ map, seed: "PF-BENCH", algorithm: "astar" });
  sim.gold = 5000;
  const coords: [number, number, "pulse" | "cryo" | "railgun"][] = [
    [2, 4, "pulse"],
    [2, 6, "pulse"],
    [3, 3, "cryo"],
    [3, 7, "pulse"],
    [6, 2, "pulse"],
    [8, 2, "railgun"],
    [10, 2, "cryo"],
    [12, 2, "pulse"],
    [6, 8, "pulse"],
    [8, 8, "railgun"],
    [10, 8, "cryo"],
    [12, 8, "pulse"],
  ];
  for (const [x, y, towerType] of coords) {
    sim.dispatch({ type: "PLACE_TOWER", x, y, towerType });
  }

  const tickTimes: number[] = [];
  let wavesStarted = 0;
  let peakEnemies = 0;
  let totalEvents = 0;

  const tStart = performance.now();
  for (let t = 0; t < totalTicks; t++) {
    if (!sim.waveActive && sim.status !== "won" && sim.status !== "lost") {
      sim.dispatch({ type: "START_WAVE" });
      wavesStarted++;
    }
    const ts = performance.now();
    const events = sim.step();
    tickTimes.push(performance.now() - ts);
    totalEvents += events.length;
    if (sim.enemies.length > peakEnemies) {
      peakEnemies = sim.enemies.length;
    }
  }
  const totalMs = performance.now() - tStart;
  tickTimes.sort((a, b) => a - b);

  const hud = sim.getHudSnapshot();
  return {
    totalTicks,
    totalMs,
    meanTickMs: totalMs / totalTicks,
    p95TickMs: percentile(tickTimes, 95),
    p99TickMs: percentile(tickTimes, 99),
    wavesStarted,
    peakEnemies,
    totalEvents,
    poolStats: hud.projectilePool,
  };
}

function benchmarkCodec() {
  return MAP_PRESETS.map((preset) => {
    const rawJsonBytes = Buffer.byteLength(
      JSON.stringify({
        width: preset.width,
        height: preset.height,
        tiles: preset.tiles,
        seed: preset.defaultSeed,
        algorithm: "astar",
      }),
      "utf8"
    );
    const encodedQuery = encodeShareQuery({
      grid: preset,
      seed: preset.defaultSeed,
      algorithm: "astar",
    });
    const encodedBytes = Buffer.byteLength(encodedQuery, "utf8");
    const reductionPct = ((1 - encodedBytes / rawJsonBytes) * 100).toFixed(1);
    return {
      preset: preset.name,
      rawJsonBytes,
      encodedBytes,
      reductionPct,
    };
  });
}

function main() {
  const cpu = os.cpus()[0]?.model ?? "Unknown CPU";
  const gameplayMap = MAP_PRESETS[0]!;
  const gameplayStart = findSingleTile(gameplayMap, "spawn")!;
  const gameplayGoal = findSingleTile(gameplayMap, "goal")!;

  const gameplayPathBench = benchmarkPathfinding(
    "Gameplay Grid (20x12 Switchback Lab — Weighted Terrain)",
    gameplayMap,
    gameplayStart,
    gameplayGoal,
    1000
  );

  const stress = buildStressGrid(60, "PF-STRESS-60");
  const stressPathBench = benchmarkPathfinding(
    "Stress Grid (60x60 = 3,600 cells — Baffles + 35% Slow Zones)",
    stress.grid,
    stress.start,
    stress.goal,
    100
  );

  const simBench = benchmarkSimulation(1000);
  const codecBench = benchmarkCodec();

  const output = {
    environment: {
      nodeVersion: process.version,
      platform: `${os.platform()} ${os.arch()}`,
      cpu,
      measuredAt: new Date().toISOString().slice(0, 10),
    },
    gameplayPathBench,
    stressPathBench,
    simBench,
    codecBench,
  };

  console.log(JSON.stringify(output, null, 2));
}

main();

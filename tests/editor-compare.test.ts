import { describe, expect, it } from "vitest";
import { decodeShareQuery, encodeShareQuery } from "@/game/codec/mapCodec";
import { cloneGrid, findSingleTile, setTile, validateMapLayout } from "@/game/core/grid";
import { PathForgeSimulation } from "@/game/core/simulation";
import { MAP_PRESETS } from "@/game/presets/maps";

describe("Algorithm Compare Snapshot & Map Editor Share Workflow", () => {
  it("compares A*, Dijkstra, and BFS consistently across all built-in presets", () => {
    for (const preset of MAP_PRESETS) {
      const sim = new PathForgeSimulation({ map: preset });
      const cmp = sim.compareCurrentAlgorithms();

      expect(cmp.astar.found).toBe(true);
      expect(cmp.dijkstra.found).toBe(true);
      expect(cmp.bfs.found).toBe(true);
      expect(cmp.astar.totalCost).toBe(cmp.dijkstra.totalCost);
      expect(cmp.astar.nodesExplored).toBeLessThanOrEqual(cmp.dijkstra.nodesExplored);
    }
  });

  it("validates custom edited map (moved Spawn/Goal + painted Slow Zones) and round-trips via URL", () => {
    const edited = cloneGrid(MAP_PRESETS[2]!);
    const oldSpawn = findSingleTile(edited, "spawn")!;
    const oldGoal = findSingleTile(edited, "goal")!;
    setTile(edited, oldSpawn.x, oldSpawn.y, "empty");
    setTile(edited, oldGoal.x, oldGoal.y, "empty");
    setTile(edited, 1, 1, "spawn");
    setTile(edited, 18, 10, "goal");
    for (let y = 2; y <= 8; y++) {
      setTile(edited, 10, y, "slow");
    }

    const validation = validateMapLayout(edited);
    expect(validation.valid).toBe(true);

    const query = encodeShareQuery({
      grid: edited,
      seed: "PF-EDIT",
      algorithm: "astar",
    });
    const decoded = decodeShareQuery(query);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.data.seed).toBe("PF-EDIT");
      expect(decoded.data.tiles).toEqual(edited.tiles);
    }
  });

  it("supports transitioning to Endless SeedRun waves after clearing Wave 10", () => {
    const sim = new PathForgeSimulation({ map: MAP_PRESETS[2]!, seed: "PF-ENDL" });
    sim.wave = 10;
    sim.status = "won";

    sim.dispatch({ type: "ENABLE_ENDLESS" });
    expect(sim.endless).toBe(true);
    expect(sim.status).toBe("playing");

    const events = sim.dispatch({ type: "START_WAVE" });
    expect(sim.wave).toBe(11);
    expect(sim.waveActive).toBe(true);
    expect(events.some((e) => e.type === "WAVE_STARTED" && e.wave === 11)).toBe(true);
  });
});

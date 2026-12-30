import { describe, expect, it } from "vitest";
import {
  canPlaceTowerOnGrid,
  cloneGrid,
  findSingleTile,
  setTile,
  validateMapLayout,
} from "@/game/core/grid";
import { compareAlgorithms, findPath } from "@/game/core/pathfinding";
import type { GridData, TileType } from "@/game/core/types";
import { MAP_PRESETS } from "@/game/presets/maps";

function gridFromAscii(rows: readonly string[]): GridData {
  const map: Record<string, TileType> = {
    ".": "empty",
    "#": "wall",
    "~": "slow",
    S: "spawn",
    G: "goal",
  };
  const height = rows.length;
  const width = rows[0]!.length;
  const tiles: TileType[] = [];
  for (const row of rows) {
    for (const ch of row) {
      tiles.push(map[ch]!);
    }
  }
  return { width, height, tiles };
}

describe("Pathfinding Suite (A*, Dijkstra, BFS) & Grid Invariants", () => {
  it("validates all built-in preset maps", () => {
    for (const preset of MAP_PRESETS) {
      const check = validateMapLayout(preset);
      expect(check.valid, preset.id).toBe(true);
      expect(check.spawn).not.toBeNull();
      expect(check.goal).not.toBeNull();
    }
  });

  it("A* and Dijkstra find identical minimum weighted cost while BFS takes costly mud shortcut", () => {
    const switchback = MAP_PRESETS[0]!;
    const spawn = findSingleTile(switchback, "spawn")!;
    const goal = findSingleTile(switchback, "goal")!;

    const cmp = compareAlgorithms(switchback, spawn, goal);

    expect(cmp.astar.found).toBe(true);
    expect(cmp.dijkstra.found).toBe(true);
    expect(cmp.bfs.found).toBe(true);

    // Weighted optimality invariant
    expect(cmp.astar.totalCost).toBe(cmp.dijkstra.totalCost);
    // Heuristic efficiency: A* never expands more nodes than Dijkstra
    expect(cmp.astar.nodesExplored).toBeLessThanOrEqual(cmp.dijkstra.nodesExplored);
    // BFS ignores slow zone weight (3) and walks straight through mud
    expect(cmp.bfs.totalCost).toBeGreaterThan(cmp.astar.totalCost);

    // Path continuity check (adjacent 4-directional steps only)
    for (const result of [cmp.astar, cmp.dijkstra, cmp.bfs]) {
      expect(result.path[0]).toEqual(spawn);
      expect(result.path[result.path.length - 1]).toEqual(goal);
      for (let i = 1; i < result.path.length; i++) {
        const a = result.path[i - 1]!;
        const b = result.path[i]!;
        expect(Math.abs(a.x - b.x) + Math.abs(a.y - b.y)).toBe(1);
      }
    }
  });

  it("returns found=false when goal is completely walled off", () => {
    const grid = gridFromAscii([
      "S..#..G",
      "...#...",
      "...#...",
      "...#...",
    ]);

    for (const algo of ["astar", "dijkstra", "bfs"] as const) {
      const res = findPath(grid, { x: 0, y: 0 }, { x: 6, y: 0 }, algo);
      expect(res.found).toBe(false);
      expect(res.path).toEqual([]);
      expect(res.totalCost).toBe(0);
    }
  });

  it("enforces anti-blocking invariant for Spawn->Goal and trapped active enemies", () => {
    const grid = gridFromAscii([
      "########",
      "S......G",
      "########",
    ]);
    const spawn = { x: 0, y: 1 };
    const goal = { x: 7, y: 1 };

    // Sealing single corridor must fail without mutating grid
    const blocked = canPlaceTowerOnGrid(grid, 3, 1, spawn, goal);
    expect(blocked.ok).toBe(false);
    expect(grid.tiles[1 * grid.width + 3]).toBe("empty");

    // Two-lane map where placing tower traps an enemy in a cul-de-sac
    const alcove = gridFromAscii([
      "S..#...G",
      "...#....",
      "........",
    ]);
    const trapCheck = canPlaceTowerOnGrid(
      alcove,
      2,
      1,
      { x: 0, y: 0 },
      { x: 7, y: 0 },
      [{ x: 2, y: 0 }]
    );
    // Still has path via (1,0)->(1,1)->(1,2)->... so ok
    expect(trapCheck.ok).toBe(true);

    // Build wall to create a 1-exit pocket and try sealing enemy inside
    const pocket = cloneGrid(alcove);
    setTile(pocket, 1, 0, "wall");
    setTile(pocket, 1, 1, "wall");
    const sealedEnemy = canPlaceTowerOnGrid(
      pocket,
      2,
      1,
      { x: 0, y: 0 },
      { x: 7, y: 0 },
      [{ x: 2, y: 0 }]
    );
    expect(sealedEnemy.ok).toBe(false);
    expect(sealedEnemy.reason).toContain("trap");
  });
});

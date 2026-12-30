import { EMPTY_TILE_COST, SLOW_ZONE_COST } from "./config";
import type { GridCoord, GridData, TileType } from "./types";

export function toIndex(x: number, y: number, width: number): number {
  return y * width + x;
}

export function fromIndex(index: number, width: number): GridCoord {
  return {
    x: index % width,
    y: Math.floor(index / width),
  };
}

export function inBounds(grid: GridData, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < grid.width && y < grid.height;
}

export function getTile(grid: GridData, x: number, y: number): TileType | undefined {
  if (!inBounds(grid, x, y)) return undefined;
  return grid.tiles[toIndex(x, y, grid.width)];
}

export function setTile(grid: GridData, x: number, y: number, tile: TileType): boolean {
  if (!inBounds(grid, x, y)) return false;
  grid.tiles[toIndex(x, y, grid.width)] = tile;
  return true;
}

export function isWalkable(tile: TileType | undefined): boolean {
  return tile === "empty" || tile === "slow" || tile === "spawn" || tile === "goal";
}

export function getTileCost(tile: TileType): number {
  if (tile === "slow") return SLOW_ZONE_COST;
  if (isWalkable(tile)) return EMPTY_TILE_COST;
  return Number.POSITIVE_INFINITY;
}

export function cloneGrid(grid: GridData): GridData {
  return {
    width: grid.width,
    height: grid.height,
    tiles: [...grid.tiles],
  };
}

export function findAllTiles(grid: GridData, target: TileType): GridCoord[] {
  const found: GridCoord[] = [];
  for (let i = 0; i < grid.tiles.length; i++) {
    if (grid.tiles[i] === target) {
      found.push(fromIndex(i, grid.width));
    }
  }
  return found;
}

export function findSingleTile(grid: GridData, target: TileType): GridCoord | null {
  const all = findAllTiles(grid, target);
  return all.length === 1 ? all[0]! : null;
}

/** Fast unweighted BFS reachability check using typed arrays (zero object churn). */
export function hasPath(grid: GridData, start: GridCoord, goal: GridCoord): boolean {
  const { width, height, tiles } = grid;
  if (!inBounds(grid, start.x, start.y) || !inBounds(grid, goal.x, goal.y)) {
    return false;
  }
  const startIdx = toIndex(start.x, start.y, width);
  const goalIdx = toIndex(goal.x, goal.y, width);
  if (!isWalkable(tiles[startIdx]) || !isWalkable(tiles[goalIdx])) {
    return false;
  }
  if (startIdx === goalIdx) return true;

  const total = width * height;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  visited[startIdx] = 1;
  queue[tail++] = startIdx;

  while (head < tail) {
    const curr = queue[head++]!;
    const cx = curr % width;
    const cy = (curr - cx) / width;

    // 4-directional cardinal neighbors
    if (cx + 1 < width) {
      const next = curr + 1;
      if (next === goalIdx) return true;
      if (!visited[next] && isWalkable(tiles[next])) {
        visited[next] = 1;
        queue[tail++] = next;
      }
    }
    if (cx - 1 >= 0) {
      const next = curr - 1;
      if (next === goalIdx) return true;
      if (!visited[next] && isWalkable(tiles[next])) {
        visited[next] = 1;
        queue[tail++] = next;
      }
    }
    if (cy + 1 < height) {
      const next = curr + width;
      if (next === goalIdx) return true;
      if (!visited[next] && isWalkable(tiles[next])) {
        visited[next] = 1;
        queue[tail++] = next;
      }
    }
    if (cy - 1 >= 0) {
      const next = curr - width;
      if (next === goalIdx) return true;
      if (!visited[next] && isWalkable(tiles[next])) {
        visited[next] = 1;
        queue[tail++] = next;
      }
    }
  }

  return false;
}

export interface GridValidationResult {
  valid: boolean;
  spawn: GridCoord | null;
  goal: GridCoord | null;
  error?: string;
}

export function validateMapLayout(grid: GridData): GridValidationResult {
  if (grid.width < 8 || grid.width > 64 || grid.height < 6 || grid.height > 64) {
    return { valid: false, spawn: null, goal: null, error: "Map dimensions out of bounds." };
  }
  if (grid.tiles.length !== grid.width * grid.height) {
    return { valid: false, spawn: null, goal: null, error: "Tile buffer size mismatch." };
  }

  const spawns = findAllTiles(grid, "spawn");
  if (spawns.length !== 1) {
    return { valid: false, spawn: null, goal: null, error: "Map must contain exactly 1 Spawn." };
  }
  const goals = findAllTiles(grid, "goal");
  if (goals.length !== 1) {
    return { valid: false, spawn: spawns[0]!, goal: null, error: "Map must contain exactly 1 Goal." };
  }

  const spawn = spawns[0]!;
  const goal = goals[0]!;
  if (!hasPath(grid, spawn, goal)) {
    return { valid: false, spawn, goal, error: "No valid path exists between Spawn and Goal." };
  }

  return { valid: true, spawn, goal };
}

export interface PlacementCheckResult {
  ok: boolean;
  reason?: string;
}

/**
 * Validates anti-blocking invariant in-place without cloning the grid:
 * 1) Tile must be 'empty'
 * 2) Spawn -> Goal remains reachable
 * 3) Every active enemy cell can still reach Goal and is not standing on (x, y)
 */
export function canPlaceTowerOnGrid(
  grid: GridData,
  x: number,
  y: number,
  spawn: GridCoord,
  goal: GridCoord,
  activeEnemyCells: readonly GridCoord[] = []
): PlacementCheckResult {
  if (!inBounds(grid, x, y)) {
    return { ok: false, reason: "Out of bounds" };
  }
  const idx = toIndex(x, y, grid.width);
  const current = grid.tiles[idx];
  if (current !== "empty") {
    return {
      ok: false,
      reason:
        current === "slow"
          ? "Cannot build on Slow Zone"
          : current === "tower"
            ? "Tile already occupied"
            : "Tile is not buildable",
    };
  }

  for (const cell of activeEnemyCells) {
    if (cell.x === x && cell.y === y) {
      return { ok: false, reason: "Enemy currently occupies tile" };
    }
  }

  // Temporarily mark tile blocked and restore via finally
  grid.tiles[idx] = "tower";
  try {
    if (!hasPath(grid, spawn, goal)) {
      return { ok: false, reason: "Path blocked — must leave route to Nexus" };
    }

    // Deduplicate enemy cells before checking reachability
    if (activeEnemyCells.length > 0) {
      const checked = new Set<number>();
      for (const cell of activeEnemyCells) {
        const cellIdx = toIndex(cell.x, cell.y, grid.width);
        if (checked.has(cellIdx)) continue;
        checked.add(cellIdx);
        if (!hasPath(grid, cell, goal)) {
          return { ok: false, reason: "Would trap an active enemy" };
        }
      }
    }

    return { ok: true };
  } finally {
    grid.tiles[idx] = "empty";
  }
}

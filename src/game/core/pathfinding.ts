import { BinaryMinHeap } from "./binaryHeap";
import { fromIndex, getTileCost, inBounds, isWalkable, toIndex } from "./grid";
import type { AlgorithmComparison, GridCoord, GridData, PathAlgorithm, PathResult } from "./types";

interface HeapNode {
  index: number;
  f: number;
  h: number;
  g: number;
}

const CARDINAL_DIRS: readonly [number, number][] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

function nowMs(): number {
  return typeof performance !== "undefined" ? performance.now() : 0;
}

function manhattan(x1: number, y1: number, x2: number, y2: number): number {
  return Math.abs(x1 - x2) + Math.abs(y1 - y2);
}

function reconstructPath(
  cameFrom: Int32Array,
  startIdx: number,
  goalIdx: number,
  width: number
): GridCoord[] {
  const reversed: GridCoord[] = [];
  let curr = goalIdx;
  while (curr !== -1) {
    reversed.push(fromIndex(curr, width));
    if (curr === startIdx) break;
    curr = cameFrom[curr]!;
  }
  reversed.reverse();
  return reversed;
}

function computePathCost(grid: GridData, path: readonly GridCoord[]): number {
  if (path.length <= 1) return 0;
  let cost = 0;
  for (let i = 1; i < path.length; i++) {
    const step = path[i]!;
    const tile = grid.tiles[toIndex(step.x, step.y, grid.width)]!;
    cost += getTileCost(tile);
  }
  return cost;
}

function runWeightedSearch(
  grid: GridData,
  start: GridCoord,
  goal: GridCoord,
  algorithm: "astar" | "dijkstra"
): PathResult {
  const t0 = nowMs();
  const { width, height, tiles } = grid;
  const total = width * height;
  const startIdx = toIndex(start.x, start.y, width);
  const goalIdx = toIndex(goal.x, goal.y, width);

  if (
    !inBounds(grid, start.x, start.y) ||
    !inBounds(grid, goal.x, goal.y) ||
    !isWalkable(tiles[startIdx]) ||
    !isWalkable(tiles[goalIdx])
  ) {
    return {
      algorithm,
      found: false,
      path: [],
      visitedOrder: [],
      totalCost: 0,
      nodesExplored: 0,
      durationMs: nowMs() - t0,
    };
  }

  const gScore = new Float64Array(total);
  gScore.fill(Number.POSITIVE_INFINITY);
  const closed = new Uint8Array(total);
  const cameFrom = new Int32Array(total);
  cameFrom.fill(-1);

  const visitedOrder: number[] = [];
  const useHeuristic = algorithm === "astar";

  const heap = new BinaryMinHeap<HeapNode>((a, b) => {
    if (a.f !== b.f) return a.f - b.f;
    if (a.h !== b.h) return a.h - b.h;
    return a.index - b.index;
  });

  const startH = useHeuristic ? manhattan(start.x, start.y, goal.x, goal.y) : 0;
  gScore[startIdx] = 0;
  heap.push({ index: startIdx, g: 0, h: startH, f: startH });

  let found = false;

  while (!heap.isEmpty()) {
    const curr = heap.pop()!;
    if (closed[curr.index]) continue;

    closed[curr.index] = 1;
    visitedOrder.push(curr.index);

    if (curr.index === goalIdx) {
      found = true;
      break;
    }

    const cx = curr.index % width;
    const cy = (curr.index - cx) / width;

    for (let d = 0; d < 4; d++) {
      const [dx, dy] = CARDINAL_DIRS[d]!;
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;

      const nextIdx = ny * width + nx;
      if (closed[nextIdx]) continue;

      const tile = tiles[nextIdx]!;
      if (!isWalkable(tile)) continue;

      const tentativeG = curr.g + getTileCost(tile);
      if (tentativeG < gScore[nextIdx]!) {
        gScore[nextIdx] = tentativeG;
        cameFrom[nextIdx] = curr.index;
        const h = useHeuristic ? manhattan(nx, ny, goal.x, goal.y) : 0;
        heap.push({ index: nextIdx, g: tentativeG, h, f: tentativeG + h });
      }
    }
  }

  const path = found ? reconstructPath(cameFrom, startIdx, goalIdx, width) : [];
  const totalCost = found ? gScore[goalIdx]! : 0;

  return {
    algorithm,
    found,
    path,
    visitedOrder,
    totalCost,
    nodesExplored: visitedOrder.length,
    durationMs: nowMs() - t0,
  };
}

function runBfs(grid: GridData, start: GridCoord, goal: GridCoord): PathResult {
  const t0 = nowMs();
  const { width, height, tiles } = grid;
  const total = width * height;
  const startIdx = toIndex(start.x, start.y, width);
  const goalIdx = toIndex(goal.x, goal.y, width);

  if (
    !inBounds(grid, start.x, start.y) ||
    !inBounds(grid, goal.x, goal.y) ||
    !isWalkable(tiles[startIdx]) ||
    !isWalkable(tiles[goalIdx])
  ) {
    return {
      algorithm: "bfs",
      found: false,
      path: [],
      visitedOrder: [],
      totalCost: 0,
      nodesExplored: 0,
      durationMs: nowMs() - t0,
    };
  }

  const seen = new Uint8Array(total);
  const cameFrom = new Int32Array(total);
  cameFrom.fill(-1);
  const queue = new Int32Array(total);
  const visitedOrder: number[] = [];

  let head = 0;
  let tail = 0;
  seen[startIdx] = 1;
  queue[tail++] = startIdx;

  let found = false;

  while (head < tail) {
    const currIdx = queue[head++]!;
    visitedOrder.push(currIdx);

    if (currIdx === goalIdx) {
      found = true;
      break;
    }

    const cx = currIdx % width;
    const cy = (currIdx - cx) / width;

    for (let d = 0; d < 4; d++) {
      const [dx, dy] = CARDINAL_DIRS[d]!;
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;

      const nextIdx = ny * width + nx;
      if (seen[nextIdx]) continue;
      if (!isWalkable(tiles[nextIdx])) continue;

      seen[nextIdx] = 1;
      cameFrom[nextIdx] = currIdx;
      queue[tail++] = nextIdx;
    }
  }

  const path = found ? reconstructPath(cameFrom, startIdx, goalIdx, width) : [];
  // BFS optimizes hop count, ignoring terrain cost; report real traversal cost for comparison.
  const totalCost = found ? computePathCost(grid, path) : 0;

  return {
    algorithm: "bfs",
    found,
    path,
    visitedOrder,
    totalCost,
    nodesExplored: visitedOrder.length,
    durationMs: nowMs() - t0,
  };
}

export function findPath(
  grid: GridData,
  start: GridCoord,
  goal: GridCoord,
  algorithm: PathAlgorithm
): PathResult {
  if (algorithm === "bfs") {
    return runBfs(grid, start, goal);
  }
  return runWeightedSearch(grid, start, goal, algorithm);
}

/** Run A*, Dijkstra, and BFS on the identical grid snapshot for live comparison. */
export function compareAlgorithms(
  grid: GridData,
  start: GridCoord,
  goal: GridCoord
): AlgorithmComparison {
  return {
    astar: findPath(grid, start, goal, "astar"),
    dijkstra: findPath(grid, start, goal, "dijkstra"),
    bfs: findPath(grid, start, goal, "bfs"),
  };
}

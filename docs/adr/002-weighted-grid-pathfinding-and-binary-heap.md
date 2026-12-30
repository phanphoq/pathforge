# ADR 002: Weighted Grid Pathfinding (A*, Dijkstra, BFS) with Binary Min-Heap

- **Status:** Accepted
- **Date:** 2026-12-30

## Context

On a uniform-cost grid where every walkable tile costs `1`, unweighted BFS and weighted Dijkstra expand identical node rings and produce identical paths—reducing the educational and gameplay value of comparing all three algorithms live. Additionally, naive JavaScript priority queues that call `Array.prototype.sort()` on each iteration degrade to $O(V^2 \log V)$ on larger maps.

## Decision

1. Introduce weighted terrain (`SLOW_ZONE` tiles with movement cost `3` and `0.55x` enemy speed, rendered with colorblind-safe diagonal hatching and a `3x` indicator).
2. Implement a zero-dependency **`BinaryMinHeap<T>`** (`O(log V)` push/pop) shared by **A\*** and **Dijkstra**, with deterministic tie-breaking `(f, h, cellIndex)`.
3. Use an admissible **Manhattan distance heuristic** for 4-directional cardinal movement in A\* (minimum edge weight is `1`, guaranteeing optimal weighted cost matching Dijkstra while exploring significantly fewer nodes).
4. Implement **BFS** with an `Int32Array` index queue (`O(1)` enqueue/dequeue, zero `Array.shift()` overhead) and report its true weighted `totalCost` alongside A\* and Dijkstra in the live **Compare Snapshot**.

## Consequences

- **Positive:** Players immediately see BFS route straight through costly `SLOW_ZONE` mud while A\* and Dijkstra detour cleanly around it—and see A\* achieve the exact same optimal cost as Dijkstra while exploring far fewer cells.
- **Tradeoff:** Cardinal-only movement prevents diagonal corner-cutting through adjacent tower diagonals (desirable for Mazing TD readability) at the cost of Manhattan-shaped paths.

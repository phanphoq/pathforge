# PathForge Performance Benchmarks

All figures below were measured directly via `npm run benchmark` ([scripts/benchmark.ts](../scripts/benchmark.ts)) with JIT warmup prior to timing. Re-run locally at any time to verify on your hardware.

## Test Environment

- **CPU:** 12th Gen Intel(R) Core(TM) i5-12450H
- **Runtime:** Node.js `v26.13.0` (`win32 x64`)
- **Measured Date:** `2026-12-30`
- **Command:** `npm run benchmark`

---

## 1. Pathfinding Suite — Gameplay Grid (`20 × 12`, Switchback Lab)

*1,000 timed runs per algorithm after 20 warmup runs on a 240-cell weighted map containing `SLOW_ZONE` (`cost = 3`) tiles.*

| Algorithm | Mean (ms) | p95 (ms) | Nodes Explored | Path Cost | Path Steps | Notes |
|---|---:|---:|---:|---:|---:|---|
| **A\*** (Binary Min-Heap + Manhattan) | `0.057` | `0.104` | **58** | **25** (optimal) | 25 | **72.2% fewer nodes** explored than Dijkstra |
| **Dijkstra** (Binary Min-Heap) | `0.046` | `0.072` | 209 | **25** (optimal) | 25 | Expands uniformly across all weighted directions |
| **BFS** (`Int32Array` FIFO Queue) | `0.042` | `0.108` | 173 | 31 (+24% cost) | 19 | Unweighted: routes through muddy `3x` tiles |

> **Key takeaway:** On `20 × 12`, A\* cuts node expansions by **72.2%** (`58` vs `209`) while matching Dijkstra's optimal cost (`25`), whereas unweighted BFS pays a **+24% traversal penalty** (`31` vs `25`).

---

## 2. Pathfinding Scaling — Stress Grid (`60 × 60` = 3,600 Cells)

*100 timed runs per algorithm after 20 warmup runs on a deterministic `60 × 60` maze with vertical wall baffles and 35% weighted `SLOW_ZONE` coverage.*

| Algorithm | Mean (ms) | p95 (ms) | Nodes Explored | Path Cost | Path Steps |
|---|---:|---:|---:|---:|---:|
| **A\*** (Binary Min-Heap + Manhattan) | **0.552** | **0.815** | **1,345** | **115** | 115 |
| **Dijkstra** (Binary Min-Heap) | 1.003 | 1.561 | 3,171 | **115** | 115 |
| **BFS** (`Int32Array` FIFO Queue) | 0.298 | 0.463 | 3,169 | 115 | 115 |

> **Key takeaway:** At 3,600 cells, A\* explores **57.6% fewer nodes** (`1,345` vs `3,171`) and runs **1.82× faster** (`0.552 ms` vs `1.003 ms`) than Dijkstra while staying well below `1 ms` at p95.

---

## 3. Fixed-Timestep Core Simulation Throughput (`1,000 Ticks`)

*1,000 consecutive `PathForgeSimulation.step()` calls (`16.67 s` of simulated combat) with 12 active towers (Pulse, Cryo, Railgun) firing across 3 consecutive waves.*

| Metric | Measured Result |
|---|---:|
| Total Time (1,000 ticks) | **`24.52 ms`** |
| Mean Time per Tick | **`0.025 ms`** (`0.15%` of `16.67 ms` 60 FPS budget) |
| p95 Tick Time | `0.049 ms` |
| p99 Tick Time | `0.174 ms` |
| Simulation Events Emitted | `286` |
| Projectile Pool (`ObjectPool`) | `130` acquisitions served from `64` pre-warmed objects (**0 extra allocations / 100% reuse**) |

---

## 4. Stateless Map + Seed URL Codec Compression

*Compares raw JSON payload bytes against PathForge's versioned 1-byte RLE + Base64URL query string (`?m=...&s=...&a=...`).*

| Preset Map (`20 × 12`) | Raw JSON (bytes) | Encoded URL Query (bytes) | Size Reduction |
|---|---:|---:|---:|
| **Switchback Lab** | 1,938 B | **84 B** | **95.7%** |
| **Mud Basin** | 1,924 B | **79 B** | **95.9%** |
| **Open Sandbox** | 1,982 B | **57 B** | **97.1%** |

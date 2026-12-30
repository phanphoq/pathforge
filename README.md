# PathForge

[![CI](https://github.com/phanphoq/pathforge/actions/workflows/ci.yml/badge.svg)](https://github.com/phanphoq/pathforge/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6.svg)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-16_Static_Export-0f172a.svg)](https://nextjs.org/)

**Mazing Tower Defense + Map Editor + Live Pathfinding Algorithm Visualizer (A\*, Dijkstra, BFS)** running on deterministic **SeedRun** waves — built with a pure TypeScript fixed-timestep simulation engine, HiDPI HTML5 Canvas 2D renderer, and stateless URL map sharing.

> **Live Demo:** Deployable in 1 click on Vercel / Cloudflare Pages (0 VNĐ static export) — no login, no backend, click **Play Instantly** and watch A\*, Dijkstra, and BFS compete live on weighted terrain.

---

## Screenshots

### 1. Gameplay, Live Visited-Nodes Heatmap & Algorithm Compare Snapshot
![PathForge active wave gameplay with A* heatmap and A*/Dijkstra/BFS comparison](docs/assets/gameplay-heatmap-compare.png)

### 2. 1-Click "Play Instantly" Start Screen & SeedRun Selection
![PathForge Start Overlay over live animated pathfinding canvas](docs/assets/start-screen.png)

### 3. Integrated Map Editor & Stateless Share URL
![PathForge live Map Editor with drag-paint terrain, path validation, and Share URL](docs/assets/map-editor.png)

---

## Why PathForge?

- **Weighted Terrain Exposes Real Algorithmic Tradeoffs:** Unlike uniform-cost grids where BFS and Dijkstra behave identically, PathForge includes `SLOW_ZONE` (`3x` cost, colorblind-safe diagonal hatch) tiles. Switching algorithms live reveals unweighted **BFS** taking a costly muddy shortcut (`cost 31`) while **A\*** and **Dijkstra** find the optimal detour (`cost 25`) — with A\* exploring **72.2% fewer nodes** (`58` vs `209`).
- **Strict Pure-TypeScript Core Isolation:** `src/game/core/` contains zero React, Next.js, DOM, Canvas, `Math.random()`, or `Date.now()` references — statically enforced via ESLint rules (`eslint.config.mjs`) and tested in Node with Vitest.
- **Deterministic SeedRun Waves & Replay Verification:** A custom **Mulberry32** PRNG + FNV-1a seed hash drives all wave spawns; identical map + seed + command log reproduces bit-identical state across 1,800 ticks (`tests/simulation.test.ts`).
- **Real-Time 60+ FPS Rendering Discipline:** Combines offscreen static terrain caching (`CanvasRenderer`), generic `ObjectPool<T>` reuse for projectiles/particles/rings/labels, throttled React HUD snapshots (~12 Hz), and zero-asset procedural **Web Audio API** sound synthesis.
- **Stateless Map + Seed URL Sharing:** Custom maps painted in the live Map Editor compress via 1-byte RLE + Base64URL (`?m=...&s=...&a=...`) with strict defensive schema & reachability validation — **95.7%–97.1% smaller** than raw JSON.

---

## Architecture (3 Decoupled Layers)

```mermaid
flowchart TB
    subgraph L3["Layer 3: UI Shell & Persistence (Next.js 16 + Tailwind 4)"]
        Overlay["StartOverlay (1-Click Play Instantly)"]
        HUD["TopHudBar & TowerDock (~12 Hz Throttled Snapshot)"]
        Inspector["AlgoInspectorPanel & Compare All 3"]
        Editor["MapEditorBar (Live Paint + Path Validator)"]
        Codec["Stateless RLE + Base64URL Codec"]
    end

    subgraph L2["Layer 2: Renderer & Audio/VFX (Imperative 60 FPS Loop)"]
        Loop["GameLoop (rAF + Fixed Accumulator)"]
        Canvas["CanvasRenderer (HiDPI + Offscreen Static Cache)"]
        VFX["VfxManager (Pooled Particles, Rings & Screen Shake)"]
        Audio["ProceduralAudio (Zero-Asset Web Audio Synth)"]
    end

    subgraph L1["Layer 1: Core Simulation Engine (Pure TypeScript, Zero DOM)"]
        Sim["PathForgeSimulation (60 Hz Fixed Timestep)"]
        Grid["Grid & Anti-Blocking Validator"]
        Path["Pathfinding Suite (A*, Dijkstra, BFS + BinaryMinHeap)"]
        Waves["SeedRun Wave Generator (Mulberry32 PRNG)"]
        Pool["Generic ObjectPool"]
    end

    Overlay --> Loop
    HUD -->|"SimCommand"| Sim
    Inspector -->|"Switch / Compare"| Path
    Editor -->|"Encode / Decode"| Codec
    Codec --> Sim
    Loop -->|"dt = 1/60s"| Sim
    Sim -->|"Read-only State"| Canvas
    Sim -->|"SimEvent[]"| VFX
    Sim -->|"SimEvent[]"| Audio
    Sim -.->|"HudSnapshot"| HUD
    Sim --> Grid
    Sim --> Path
    Sim --> Waves
    Sim --> Pool
```

Deep dive into architecture and trade-offs:
- [Architecture Guide](docs/architecture.md)
- [ADR 001 — Fixed-Timestep Simulation & Pure Core Isolation](docs/adr/001-fixed-timestep-core-isolation.md)
- [ADR 002 — Weighted Grid Pathfinding & Binary Min-Heap](docs/adr/002-weighted-grid-pathfinding-and-binary-heap.md)
- [ADR 003 — Stateless RLE + Base64URL Map Serialization](docs/adr/003-stateless-url-map-serialization.md)

---

## Verified Benchmarks

Measured locally via `npm run benchmark` on Intel Core i5-12450H / Node.js `v26.13.0` (full methodology & tables in [docs/benchmarks.md](docs/benchmarks.md)):

| Benchmark | Measured Result |
|---|---|
| **20 × 12 Gameplay Grid** (1,000 runs, Switchback Lab) | **A\*** explores **58 nodes** (**72.2% fewer** than Dijkstra's 209) at optimal cost `25` (`0.057 ms` mean); **BFS** hits suboptimal cost `31` (+24%) |
| **60 × 60 Stress Grid** (100 runs, 3,600 weighted cells) | **A\*** runs in **`0.552 ms`** mean (`0.815 ms` p95) — **1.82× faster** & **57.6% fewer nodes** (`1,345` vs `3,171`) than Dijkstra (`1.003 ms`) |
| **1,000-Tick Combat Simulation** (12 active towers, 3 waves) | **`24.52 ms`** total (**`0.025 ms`/tick**, **0.15%** of a `16.67 ms` 60 FPS frame budget); **130** projectiles served from 64 pooled objects (**0 extra allocations**) |
| **Stateless URL Codec Compression** (240-cell maps) | `1,938 B` JSON → **`84 B`** query string (**95.7%–97.1% size reduction**) |

---

## Controls & Shortcuts

| Input | Action |
|---|---|
| `Left Click` / `Tap` | Place selected tower, inspect built tower, or paint in Map Editor |
| `Right Click` / `Esc` | Deselect active tower or brush |
| `1` / `2` / `3` | Select **Pulse** (`50g`), **Cryo** (`80g`), or **Railgun** (`120g`) |
| `Space` | Start next wave / Pause or Resume active wave |
| `A` | Cycle active pathfinder (`A*` → `Dijkstra` → `BFS`) |
| `V` | Cycle live visualizer overlay (`Heatmap` → `Path` → `Off`) |
| `F` | Toggle simulation speed (`1x` / `2x`) |
| `M` | Toggle procedural Web Audio SFX mute |

---

## Local Development & Testing

```bash
# Install dependencies
npm install

# Start development server at http://localhost:3000
npm run dev

# Run quality gates
npm run lint        # ESLint + pure-core isolation checks
npm run typecheck   # Strict TypeScript checking
npm test            # 23 Vitest unit & determinism tests (Node env)
npm run benchmark   # Run live pathfinding, simulation & codec benchmarks
npm run build       # Generate static production export in out/
```

---

## Free Static Deployment (0 VNĐ)

PathForge uses Next.js static export (`output: "export"` in `next.config.ts`) and requires **zero backend services or environment secrets**:

- **Vercel Hobby (Recommended):** Import `phanphoq/pathforge` → Framework Preset: `Next.js` → Deploy (`out/` served from global CDN with zero cold start).
- **Cloudflare Pages:** Build command `npm run build`, output directory `out`.
- **GitHub Pages:** Set `NEXT_PUBLIC_BASE_PATH=/pathforge` in build env and publish `out/`.

---

## License

Released under the [MIT License](LICENSE).

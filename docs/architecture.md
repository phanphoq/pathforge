# PathForge Architecture

PathForge is structured into **three strictly decoupled layers** plus a pure TypeScript URL serialization codec. The simulation core has zero knowledge of React, Next.js, HTML5 Canvas, or browser APIs, enabling deterministic replay and fast Node-based unit tests.

## Layer Overview

```mermaid
flowchart TB
    subgraph L3["Layer 3: UI Shell & Persistence (Next.js App Router + Tailwind)"]
        Overlay["StartOverlay (1-Click Play Instantly)"]
        HUD["TopHudBar & TowerDock (Throttled ~12 Hz)"]
        Inspector["AlgoInspectorPanel & Compare Snapshot"]
        Editor["MapEditorBar (Drag Paint + Live Validator)"]
        Codec["Stateless URL Codec (RLE + Base64URL)"]
        Store["LocalStorage (Best Scores & Mute Prefs)"]
    end

    subgraph L2["Layer 2: Renderer & Audio/VFX (60 FPS Imperative Loop)"]
        Loop["GameLoop (rAF + Fixed Accumulator)"]
        Canvas["CanvasRenderer (HiDPI + Offscreen Static Cache)"]
        VFX["VfxManager (Pooled Particles, Rings & Screen Shake)"]
        Audio["ProceduralAudio (Web Audio API Synth)"]
    end

    subgraph L1["Layer 1: Core Simulation Engine (Pure TypeScript, Zero DOM)"]
        Sim["PathForgeSimulation (60 Hz Fixed Timestep)"]
        Grid["Grid & Anti-Blocking Validator"]
        Path["Pathfinding Suite (A*, Dijkstra, BFS + BinaryMinHeap)"]
        Waves["SeedRun Wave Generator (Mulberry32 PRNG)"]
        Pool["Generic ObjectPool"]
    end

    Overlay -->|"Init Map + Seed"| Loop
    HUD -->|"SimCommand"| Sim
    Inspector -->|"Switch Algo / Compare"| Path
    Editor -->|"Mutate & Encode"| Codec
    Codec -->|"Validated Grid + Seed"| Sim
    HUD <--> Store

    Loop -->|"step() at dt = 1/60s"| Sim
    Sim -->|"SimState + PathResult"| Canvas
    Sim -->|"SimEvent[]"| VFX
    Sim -->|"SimEvent[]"| Audio
    Sim -.->|"Throttled HudSnapshot"| HUD

    Sim --> Grid
    Sim --> Path
    Sim --> Waves
    Sim --> Pool
    Path --> Grid
```

## Module Boundaries & Enforcement

| Layer | Directory | Allowed Dependencies | Enforced By |
|---|---|---|---|
| **Core Simulation** | `src/game/core/` | Standard ES2022 only (zero DOM, zero React, no `Math.random`, no `Date.now`) | ESLint `no-restricted-imports`, `no-restricted-globals`, `no-restricted-properties`; Vitest `environment: "node"` |
| **Codec & Presets** | `src/game/codec/`, `src/game/presets/` | `src/game/core/` only | ESLint pure-module rules + unit tests |
| **Render & Audio/VFX** | `src/game/render/` | `src/game/core/`, Canvas 2D API, Web Audio API | Never imported by `core/` |
| **UI Shell** | `src/app/`, `src/components/` | React 19, Next.js 16, Tailwind CSS 4, `render/`, `codec/`, `core/` | Static export (`output: "export"`) |

## Key Engineering Flows

### 1. Fixed-Timestep Game Loop & Throttled React Bridge
- `GameLoop` runs `requestAnimationFrame` outside React state.
- Frame delta is clamped to `MAX_FRAME_DT = 0.1s` to avoid spiral-of-death stalls when a browser tab returns from background.
- `PathForgeSimulation.step()` advances in exact `1/60s` (`16.67ms`) ticks regardless of display refresh rate (60Hz / 120Hz / 144Hz).
- React HUD state receives immutable `HudSnapshot` updates at ~12 Hz (every 85ms) or immediately on discrete events (tower placement, wave cleared, victory/defeat), avoiding 60fps React reconciliation overhead.

### 2. Anti-Blocking Invariant & Dynamic Re-Pathing
Before placing any tower at `(x, y)`, `canPlaceTowerOnGrid()` temporarily marks `(x, y)` occupied in-place (zero grid cloning), checks unweighted reachability from `Spawn → Goal` and from every active enemy's cell `→ Goal` via a typed-array BFS (`Uint8Array` + `Int32Array` queue), and restores the cell in a `finally` block. If valid, the tile is committed and all live enemies recompute their route under the active pathfinding algorithm.

### 3. Rendering Pipeline Optimization
1. **Offscreen Static Cache:** Grid lines, beveled walls, and hatched `3x` `SLOW_ZONE` tiles are rendered once onto an offscreen canvas keyed by `(gridVersion, pixelWidth, pixelHeight, dpr)`. Steady-state frames blit static terrain with a single `ctx.drawImage()`.
2. **Object Pooling:** Projectiles (`simulation.ts`) and particles/rings/labels (`vfx.ts`) reuse preallocated objects via `ObjectPool<T>`, eliminating GC stutter during high-density waves.

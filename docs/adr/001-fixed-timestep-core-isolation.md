# ADR 001: Fixed-Timestep Simulation & Pure TypeScript Core Isolation

- **Status:** Accepted
- **Date:** 2026-12-30

## Context

Browser games implemented directly inside React hooks (`useState` / `useEffect`) suffer from frame-rate-dependent physics drift, frequent garbage collection pauses from re-renders, and brittle tests requiring jsdom or browser mocks. PathForge also requires deterministic **SeedRun** waves where sharing a seed reproduces the exact same simulation across devices.

## Decision

1. Place all game rules, PRNG, pathfinding, entity updates, and wave scheduling inside `src/game/core/` as **pure TypeScript** with zero DOM, Canvas, or React dependencies.
2. Advance simulation exclusively via a **fixed timestep (`FIXED_DT = 1/60s`)** driven by a frame-clamped accumulator (`MAX_FRAME_DT = 0.1s`) in `src/game/render/gameLoop.ts`.
3. Enforce isolation statically in `eslint.config.mjs` by forbidding `react`, `next`, DOM globals (`window`, `document`, `requestAnimationFrame`), `Math.random`, and `Date.now` inside `src/game/core/`.
4. Run all core tests in Vitest's fast `node` environment (`vitest.config.mts`).

## Consequences

- **Positive:** Bit-identical replay determinism proven across 1,800 ticks (`tests/simulation.test.ts`); full test suite runs in ~1.5 seconds without DOM overhead; simulation engine can be ported to a Web Worker or Node authoritative server with zero core rewrites.
- **Tradeoff:** Requires a thin bridge (`HudSnapshot` pushed at ~12 Hz + `SimEvent[]` queue) to keep React HUD and imperative VFX/Audio synchronized with core state.

# Contributing to PathForge

Thank you for your interest in contributing to **PathForge**!

## Development Setup

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

## Architectural Boundaries

PathForge enforces a strict 3-layer architecture:

1. `src/game/core/` — **Pure TypeScript simulation engine.** Must have zero imports from `react`, `next`, `window`, `document`, or Canvas APIs. Must remain deterministic (no `Math.random()` or `Date.now()`).
2. `src/game/render/` — Imperative HTML5 Canvas 2D renderer, pooled VFX, and procedural Web Audio API synth.
3. `src/app/` & `src/components/` — Next.js UI Shell, HUD, Map Editor controls, and URL codec integration.

ESLint (`npm run lint`) enforces core isolation automatically.

## Quality Checks

Before opening a pull request, run:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Commit Convention

We follow [Conventional Commits](https://www.conventionalcommits.org/):

- `feat(core): add binary min-heap and weighted A* solver`
- `fix(render): clamp accumulator dt after background tab switch`
- `test(codec): add malformed URL fuzz cases`
- `docs(adr): document fixed-timestep simulation architecture`

## Pull Request Workflow

1. Branch from `main` using `feat/<topic>`, `fix/<topic>`, or `docs/<topic>`.
2. Keep PRs focused and include unit tests for any engine or codec behavior change.
3. Ensure GitHub Actions CI passes all checks before Squash & Merge.

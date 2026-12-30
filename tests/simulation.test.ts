import { describe, expect, it } from "vitest";
import { SELL_REFUND_RATE, STARTING_GOLD, TOWER_CONFIGS } from "@/game/core/config";
import { PathForgeSimulation, replaySimulation } from "@/game/core/simulation";
import type { RecordedCommand } from "@/game/core/types";
import { MAP_PRESETS } from "@/game/presets/maps";

describe("PathForgeSimulation — Fixed-Timestep Engine", () => {
  it("places, upgrades, and sells towers with exact economy & grid restoration", () => {
    const sim = new PathForgeSimulation({
      map: MAP_PRESETS[2]!, // Open Sandbox
      seed: "PF-ECON",
    });

    const placeEvents = sim.dispatch({ type: "PLACE_TOWER", x: 5, y: 5, towerType: "pulse" });
    expect(placeEvents.some((e) => e.type === "TOWER_PLACED")).toBe(true);
    expect(sim.gold).toBe(STARTING_GOLD - TOWER_CONFIGS.pulse.cost);
    expect(sim.grid.tiles[5 * sim.grid.width + 5]).toBe("tower");

    const tower = sim.getTowerAt(5, 5)!;
    expect(tower.level).toBe(1);

    // Upgrade to Lv2
    const upEvents = sim.dispatch({ type: "UPGRADE_TOWER", towerId: tower.id });
    expect(upEvents.some((e) => e.type === "TOWER_UPGRADED")).toBe(true);
    expect(tower.level).toBe(2);
    const totalInvested = TOWER_CONFIGS.pulse.cost + TOWER_CONFIGS.pulse.upgradeCosts[0];
    expect(sim.gold).toBe(STARTING_GOLD - totalInvested);

    // Sell refunds 70% and restores tile to empty
    const sellEvents = sim.dispatch({ type: "SELL_TOWER", towerId: tower.id });
    expect(sellEvents.some((e) => e.type === "TOWER_SOLD")).toBe(true);
    expect(sim.grid.tiles[5 * sim.grid.width + 5]).toBe("empty");
    expect(sim.gold).toBe(STARTING_GOLD - totalInvested + Math.round(totalInvested * SELL_REFUND_RATE));
  });

  it("rejects tower placement that seals off Spawn->Goal without spending gold", () => {
    const map = {
      id: "corridor",
      name: "Corridor",
      description: "1-tile bottleneck",
      width: 8,
      height: 6,
      defaultSeed: "PF-BLK1",
      tiles: [
        "########",
        "########",
        "S......G",
        "########",
        "########",
        "########",
      ]
        .join("")
        .split("")
        .map((c) => (c === "#" ? "wall" : c === "S" ? "spawn" : c === "G" ? "goal" : "empty")) as typeof MAP_PRESETS[0]["tiles"],
    };

    const sim = new PathForgeSimulation({ map });
    const startGold = sim.gold;
    const events = sim.dispatch({ type: "PLACE_TOWER", x: 3, y: 2, towerType: "pulse" });

    expect(events[0]?.type).toBe("TOWER_REJECTED");
    expect(sim.gold).toBe(startGold);
    expect(sim.towers).toHaveLength(0);
  });

  it("recomputes paths live when switching algorithms (A* vs BFS vs Dijkstra)", () => {
    const sim = new PathForgeSimulation({
      map: MAP_PRESETS[0]!, // Switchback Lab with weighted mud shortcut
      algorithm: "astar",
    });

    const astarCost = sim.currentPath.totalCost;
    const events = sim.dispatch({ type: "SET_ALGORITHM", algorithm: "bfs" });
    expect(events.some((e) => e.type === "PATH_RECOMPUTED")).toBe(true);
    expect(sim.currentPath.algorithm).toBe("bfs");
    expect(sim.currentPath.totalCost).toBeGreaterThan(astarCost);

    sim.dispatch({ type: "SET_ALGORITHM", algorithm: "dijkstra" });
    expect(sim.currentPath.totalCost).toBe(astarCost);
  });

  it("is 100% deterministic across independent replays of identical seed + command log", () => {
    const map = MAP_PRESETS[0]!;
    const seed = "PF-DET9";

    const simA = new PathForgeSimulation({ map, seed, algorithm: "astar" });
    simA.dispatch({ type: "PLACE_TOWER", x: 3, y: 4, towerType: "pulse" });
    simA.dispatch({ type: "PLACE_TOWER", x: 6, y: 2, towerType: "cryo" });
    simA.dispatch({ type: "START_WAVE" });

    for (let t = 1; t <= 1800; t++) {
      simA.step();
      if (t === 360) {
        simA.dispatch({ type: "PLACE_TOWER", x: 12, y: 2, towerType: "pulse" });
      }
      if (t === 900) {
        simA.dispatch({ type: "SET_ALGORITHM", algorithm: "dijkstra" });
      }
    }

    const log: readonly RecordedCommand[] = simA.getCommandLog();
    const simB = replaySimulation({ map, seed, algorithm: "astar" }, log, 1800);

    expect(simB.tick).toBe(simA.tick);
    expect(simB.gold).toBe(simA.gold);
    expect(simB.lives).toBe(simA.lives);
    expect(simB.score).toBe(simA.score);
    expect(simB.status).toBe(simA.status);
    expect(simB.wave).toBe(simA.wave);
    expect(simB.towers.map((t) => ({ id: t.id, kills: t.kills, dmg: t.damageDealt }))).toEqual(
      simA.towers.map((t) => ({ id: t.id, kills: t.kills, dmg: t.damageDealt }))
    );
    expect(simB.enemies.map((e) => ({ id: e.id, x: e.x, y: e.y, hp: e.hp }))).toEqual(
      simA.enemies.map((e) => ({ id: e.id, x: e.x, y: e.y, hp: e.hp }))
    );
  });

  it("reaches defeat cleanly when undefended enemies drain all lives", () => {
    const sim = new PathForgeSimulation({
      map: MAP_PRESETS[2]!,
      seed: "PF-LOSS",
    });

    let lostEvent = false;
    for (let w = 0; w < 5 && sim.lives > 0; w++) {
      sim.dispatch({ type: "START_WAVE" });
      for (let t = 0; t < 2400 && sim.lives > 0 && sim.waveActive; t++) {
        const events = sim.step();
        if (events.some((e) => e.type === "GAME_LOST")) {
          lostEvent = true;
        }
      }
    }

    expect(sim.status).toBe("lost");
    expect(sim.lives).toBe(0);
    expect(lostEvent).toBe(true);
  });

  it("clears wave 1 with defense and reuses pooled projectiles without unbounded allocations", () => {
    const sim = new PathForgeSimulation({
      map: MAP_PRESETS[2]!,
      seed: "PF-WIN1",
    });

    sim.dispatch({ type: "PLACE_TOWER", x: 6, y: 4, towerType: "pulse" });
    sim.dispatch({ type: "PLACE_TOWER", x: 9, y: 6, towerType: "pulse" });
    sim.dispatch({ type: "PLACE_TOWER", x: 11, y: 4, towerType: "cryo" });
    sim.dispatch({ type: "START_WAVE" });

    let cleared = false;
    for (let t = 0; t < 3000 && sim.waveActive; t++) {
      const events = sim.step();
      if (events.some((e) => e.type === "WAVE_CLEARED")) {
        cleared = true;
      }
    }

    const hud = sim.getHudSnapshot();
    expect(cleared).toBe(true);
    expect(hud.lives).toBe(20);
    expect(hud.score).toBeGreaterThan(0);
    expect(hud.projectilePool.reusedCount).toBeGreaterThan(0);
    expect(hud.projectilePool.active).toBe(0);
  });
});

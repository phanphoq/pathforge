import {
  ENEMY_CONFIGS,
  FIXED_DT,
  getTowerStatsForLevel,
  SELL_REFUND_RATE,
  SLOW_ZONE_SPEED_MULT,
  STARTING_GOLD,
  STARTING_LIVES,
  TOWER_CONFIGS,
  TOTAL_WAVES,
} from "./config";
import {
  canPlaceTowerOnGrid,
  cloneGrid,
  findSingleTile,
  getTile,
  setTile,
  validateMapLayout,
} from "./grid";
import { compareAlgorithms, findPath } from "./pathfinding";
import { ObjectPool } from "./pool";
import { normalizeSeed } from "./prng";
import type {
  AlgorithmComparison,
  EnemyEntity,
  GameStatus,
  GridCoord,
  GridData,
  HudSnapshot,
  MapDefinition,
  PathAlgorithm,
  PathResult,
  ProjectileEntity,
  RecordedCommand,
  SimCommand,
  SimEvent,
  TowerEntity,
  TowerType,
  WaveDefinition,
} from "./types";
import { generateWave } from "./waves";

export interface SimulationOptions {
  map: MapDefinition;
  seed?: string;
  algorithm?: PathAlgorithm;
}

function createEmptyProjectile(): ProjectileEntity {
  return {
    active: false,
    id: 0,
    towerType: "pulse",
    x: 0,
    y: 0,
    startX: 0,
    startY: 0,
    targetId: 0,
    targetX: 0,
    targetY: 0,
    speed: 0,
    damage: 0,
    splashRadius: 0,
    slowFactor: 1,
    slowDuration: 0,
    armorPierce: false,
  };
}

function resetProjectile(p: ProjectileEntity): void {
  p.active = false;
  p.id = 0;
  p.targetId = 0;
  p.damage = 0;
  p.splashRadius = 0;
  p.slowFactor = 1;
  p.slowDuration = 0;
  p.armorPierce = false;
}

export class PathForgeSimulation {
  readonly mapId: string;
  readonly mapName: string;
  readonly grid: GridData;
  readonly spawn: GridCoord;
  readonly goal: GridCoord;
  readonly seed: string;

  algorithm: PathAlgorithm;
  status: GameStatus = "ready";
  speed: 1 | 2 = 1;
  tick = 0;
  wave = 0;
  totalWaves = TOTAL_WAVES;
  endless = false;
  waveActive = false;
  gold = STARTING_GOLD;
  lives = STARTING_LIVES;
  readonly maxLives = STARTING_LIVES;
  score = 0;
  gridVersion = 1;

  towers: TowerEntity[] = [];
  enemies: EnemyEntity[] = [];
  projectiles: ProjectileEntity[] = [];
  currentPath: PathResult;

  private readonly projectilePool: ObjectPool<ProjectileEntity>;
  private readonly commandLog: RecordedCommand[] = [];
  private activeWaveDef: WaveDefinition | null = null;
  private waveTick = 0;
  private nextSpawnIndex = 0;
  private nextEntityId = 1;

  constructor(options: SimulationOptions) {
    const grid = cloneGrid({
      width: options.map.width,
      height: options.map.height,
      tiles: options.map.tiles,
    });
    const check = validateMapLayout(grid);
    if (!check.valid || !check.spawn || !check.goal) {
      throw new Error(`Invalid map layout: ${check.error ?? "unknown error"}`);
    }

    this.mapId = options.map.id;
    this.mapName = options.map.name;
    this.grid = grid;
    this.spawn = check.spawn;
    this.goal = check.goal;
    this.seed = normalizeSeed(options.seed ?? options.map.defaultSeed);
    this.algorithm = options.algorithm ?? "astar";

    this.projectilePool = new ObjectPool<ProjectileEntity>(
      createEmptyProjectile,
      resetProjectile,
      64,
      512
    );

    this.currentPath = findPath(this.grid, this.spawn, this.goal, this.algorithm);
  }

  getCommandLog(): readonly RecordedCommand[] {
    return this.commandLog;
  }

  getTowerAt(x: number, y: number): TowerEntity | undefined {
    return this.towers.find((t) => t.x === x && t.y === y);
  }

  getTowerById(id: number): TowerEntity | undefined {
    return this.towers.find((t) => t.id === id);
  }

  canPlaceTower(x: number, y: number, towerType: TowerType): { ok: boolean; reason?: string } {
    if (this.status === "won" || this.status === "lost") {
      return { ok: false, reason: "Match already ended" };
    }
    const cfg = TOWER_CONFIGS[towerType];
    if (this.gold < cfg.cost) {
      return { ok: false, reason: `Need ${cfg.cost}g` };
    }
    return canPlaceTowerOnGrid(
      this.grid,
      x,
      y,
      this.spawn,
      this.goal,
      this.getActiveEnemyCells()
    );
  }

  compareCurrentAlgorithms(): AlgorithmComparison {
    return compareAlgorithms(this.grid, this.spawn, this.goal);
  }

  dispatch(command: SimCommand): SimEvent[] {
    const events: SimEvent[] = [];

    switch (command.type) {
      case "PLACE_TOWER": {
        const check = this.canPlaceTower(command.x, command.y, command.towerType);
        if (!check.ok) {
          events.push({
            type: "TOWER_REJECTED",
            x: command.x,
            y: command.y,
            reason: check.reason ?? "Invalid placement",
          });
          return events;
        }

        const cfg = TOWER_CONFIGS[command.towerType];
        this.gold -= cfg.cost;
        setTile(this.grid, command.x, command.y, "tower");
        this.gridVersion++;

        const tower: TowerEntity = {
          id: this.nextEntityId++,
          type: command.towerType,
          x: command.x,
          y: command.y,
          level: 1,
          cooldown: 0,
          angle: 0,
          totalInvested: cfg.cost,
          kills: 0,
          damageDealt: 0,
        };
        this.towers.push(tower);
        this.commandLog.push({ tick: this.tick, command });

        events.push({
          type: "TOWER_PLACED",
          towerId: tower.id,
          x: tower.x,
          y: tower.y,
          towerType: tower.type,
        });
        this.recomputeAllPaths(events);
        return events;
      }

      case "UPGRADE_TOWER": {
        if (this.status === "won" || this.status === "lost") return events;
        const tower = this.getTowerById(command.towerId);
        if (!tower || tower.level >= 3) return events;
        const cfg = TOWER_CONFIGS[tower.type];
        const upgradeCost = cfg.upgradeCosts[tower.level - 1]!;
        if (this.gold < upgradeCost) return events;

        this.gold -= upgradeCost;
        tower.level = (tower.level + 1) as 2 | 3;
        tower.totalInvested += upgradeCost;
        this.commandLog.push({ tick: this.tick, command });

        events.push({
          type: "TOWER_UPGRADED",
          towerId: tower.id,
          x: tower.x,
          y: tower.y,
          level: tower.level,
        });
        return events;
      }

      case "SELL_TOWER": {
        if (this.status === "won" || this.status === "lost") return events;
        const idx = this.towers.findIndex((t) => t.id === command.towerId);
        if (idx === -1) return events;
        const tower = this.towers[idx]!;
        this.towers.splice(idx, 1);

        const refund = Math.round(tower.totalInvested * SELL_REFUND_RATE);
        this.gold += refund;
        setTile(this.grid, tower.x, tower.y, "empty");
        this.gridVersion++;
        this.commandLog.push({ tick: this.tick, command });

        events.push({
          type: "TOWER_SOLD",
          towerId: tower.id,
          x: tower.x,
          y: tower.y,
          refund,
        });
        this.recomputeAllPaths(events);
        return events;
      }

      case "START_WAVE": {
        if (this.waveActive || this.status === "won" || this.status === "lost") {
          return events;
        }
        if (!this.endless && this.wave >= this.totalWaves) {
          return events;
        }

        this.wave += 1;
        this.activeWaveDef = generateWave(this.wave, this.seed);
        this.waveTick = 0;
        this.nextSpawnIndex = 0;
        this.waveActive = true;
        this.status = "playing";
        this.commandLog.push({ tick: this.tick, command });

        events.push({
          type: "WAVE_STARTED",
          wave: this.wave,
          label: this.activeWaveDef.label,
        });
        return events;
      }

      case "SET_ALGORITHM": {
        if (this.algorithm === command.algorithm) return events;
        this.algorithm = command.algorithm;
        this.commandLog.push({ tick: this.tick, command });
        this.recomputeAllPaths(events);
        return events;
      }

      case "SET_SPEED": {
        this.speed = command.speed;
        return events;
      }

      case "SET_PAUSED": {
        if (this.status === "playing" && command.paused) {
          this.status = "paused";
        } else if (this.status === "paused" && !command.paused) {
          this.status = "playing";
        }
        return events;
      }

      case "ENABLE_ENDLESS": {
        if (this.status !== "won") return events;
        this.endless = true;
        this.status = "playing";
        this.commandLog.push({ tick: this.tick, command });
        return events;
      }
    }
  }

  /** Advance simulation by exactly one deterministic fixed tick (1/60s). */
  step(): SimEvent[] {
    if (this.status === "paused" || this.status === "won" || this.status === "lost") {
      return [];
    }

    const events: SimEvent[] = [];
    this.tick++;

    // 1. Spawn scheduled enemies for current wave
    if (this.waveActive && this.activeWaveDef) {
      this.waveTick++;
      const entries = this.activeWaveDef.entries;
      while (
        this.nextSpawnIndex < entries.length &&
        this.waveTick >= entries[this.nextSpawnIndex]!.tickOffset
      ) {
        const entry = entries[this.nextSpawnIndex]!;
        this.spawnEnemy(entry.enemyType, entry.hpMultiplier, entry.speedMultiplier);
        this.nextSpawnIndex++;
      }
    }

    // 2. Move enemies along their grid paths
    this.updateEnemies(events);

    if (this.lives > 0) {
      // 3. Towers acquire targets & fire pooled projectiles
      this.updateTowers(events);

      // 4. Advance projectiles & resolve damage/slow/kills
      this.updateProjectiles(events);
    }

    // 5. Compact dead enemies
    if (this.enemies.length > 0) {
      let writeIdx = 0;
      for (let i = 0; i < this.enemies.length; i++) {
        const enemy = this.enemies[i]!;
        if (enemy.alive) {
          this.enemies[writeIdx++] = enemy;
        }
      }
      this.enemies.length = writeIdx;
    }

    // 6. Check wave clear & victory
    if (
      this.waveActive &&
      this.activeWaveDef &&
      this.status === "playing" &&
      this.nextSpawnIndex >= this.activeWaveDef.entries.length &&
      this.enemies.length === 0
    ) {
      const bonus = this.activeWaveDef.clearBonus;
      this.gold += bonus;
      this.score += this.wave * 100;
      this.waveActive = false;
      this.activeWaveDef = null;

      events.push({ type: "WAVE_CLEARED", wave: this.wave, bonus });

      if (!this.endless && this.wave >= this.totalWaves) {
        this.status = "won";
        this.score += this.lives * 25;
        events.push({ type: "GAME_WON", score: this.score });
      }
    }

    return events;
  }

  getHudSnapshot(): HudSnapshot {
    const remainingSpawns =
      this.waveActive && this.activeWaveDef
        ? Math.max(0, this.activeWaveDef.entries.length - this.nextSpawnIndex)
        : 0;

    return {
      tick: this.tick,
      status: this.status,
      wave: this.wave,
      totalWaves: this.totalWaves,
      endless: this.endless,
      waveActive: this.waveActive,
      gold: this.gold,
      lives: this.lives,
      maxLives: this.maxLives,
      score: this.score,
      seed: this.seed,
      algorithm: this.algorithm,
      speed: this.speed,
      towerCount: this.towers.length,
      activeEnemyCount: this.enemies.length,
      remainingSpawns,
      pathMetrics: {
        found: this.currentPath.found,
        nodesExplored: this.currentPath.nodesExplored,
        totalCost: this.currentPath.totalCost,
        pathLength: Math.max(0, this.currentPath.path.length - 1),
        durationMs: this.currentPath.durationMs,
      },
      projectilePool: this.projectilePool.getStats(),
      mapId: this.mapId,
      mapName: this.mapName,
    };
  }

  private getActiveEnemyCells(): GridCoord[] {
    const cells: GridCoord[] = [];
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const cx = Math.max(0, Math.min(this.grid.width - 1, Math.floor(enemy.x)));
      const cy = Math.max(0, Math.min(this.grid.height - 1, Math.floor(enemy.y)));
      cells.push({ x: cx, y: cy });
    }
    return cells;
  }

  private recomputeAllPaths(events: SimEvent[]): void {
    this.currentPath = findPath(this.grid, this.spawn, this.goal, this.algorithm);
    events.push({ type: "PATH_RECOMPUTED", result: this.currentPath });

    // Re-route every living enemy from its current tile to Goal
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const cx = Math.max(0, Math.min(this.grid.width - 1, Math.floor(enemy.x)));
      const cy = Math.max(0, Math.min(this.grid.height - 1, Math.floor(enemy.y)));
      const repath = findPath(this.grid, { x: cx, y: cy }, this.goal, this.algorithm);
      if (repath.found && repath.path.length > 0) {
        enemy.path = repath.path;
        enemy.pathIndex = repath.path.length > 1 ? 1 : 0;
      }
    }
  }

  private spawnEnemy(
    type: EnemyEntity["type"],
    hpMultiplier: number,
    speedMultiplier: number
  ): void {
    const cfg = ENEMY_CONFIGS[type];
    const maxHp = Math.round(cfg.maxHp * hpMultiplier);
    const enemy: EnemyEntity = {
      id: this.nextEntityId++,
      type,
      x: this.spawn.x + 0.5,
      y: this.spawn.y + 0.5,
      hp: maxHp,
      maxHp,
      baseSpeed: Number((cfg.speed * speedMultiplier).toFixed(4)),
      armor: cfg.armor,
      reward: cfg.reward,
      score: cfg.score,
      livesCost: cfg.livesCost,
      radius: cfg.radius,
      slowTimer: 0,
      slowFactor: 1,
      path: this.currentPath.path,
      pathIndex: this.currentPath.path.length > 1 ? 1 : 0,
      alive: true,
      reachedGoal: false,
      hitFlash: 0,
    };
    this.enemies.push(enemy);
  }

  private updateEnemies(events: SimEvent[]): void {
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;

      if (enemy.hitFlash > 0) {
        enemy.hitFlash = Math.max(0, enemy.hitFlash - FIXED_DT);
      }
      if (enemy.slowTimer > 0) {
        enemy.slowTimer = Math.max(0, enemy.slowTimer - FIXED_DT);
        if (enemy.slowTimer === 0) {
          enemy.slowFactor = 1;
        }
      }

      const cellX = Math.max(0, Math.min(this.grid.width - 1, Math.floor(enemy.x)));
      const cellY = Math.max(0, Math.min(this.grid.height - 1, Math.floor(enemy.y)));
      const tile = getTile(this.grid, cellX, cellY);
      const terrainMult = tile === "slow" ? SLOW_ZONE_SPEED_MULT : 1;

      let remainingMove = enemy.baseSpeed * enemy.slowFactor * terrainMult * FIXED_DT;

      while (remainingMove > 0 && enemy.pathIndex < enemy.path.length) {
        const wp = enemy.path[enemy.pathIndex]!;
        const tx = wp.x + 0.5;
        const ty = wp.y + 0.5;
        const dx = tx - enemy.x;
        const dy = ty - enemy.y;
        const dist = Math.hypot(dx, dy);

        if (dist <= remainingMove) {
          enemy.x = tx;
          enemy.y = ty;
          remainingMove -= dist;
          enemy.pathIndex++;
        } else {
          enemy.x += (dx / dist) * remainingMove;
          enemy.y += (dy / dist) * remainingMove;
          remainingMove = 0;
        }
      }

      if (enemy.pathIndex >= enemy.path.length) {
        enemy.alive = false;
        enemy.reachedGoal = true;
        this.lives = Math.max(0, this.lives - enemy.livesCost);
        events.push({
          type: "ENEMY_LEAKED",
          x: enemy.x,
          y: enemy.y,
          livesLost: enemy.livesCost,
        });

        if (this.lives === 0 && this.status !== "lost") {
          this.status = "lost";
          this.waveActive = false;
          events.push({ type: "GAME_LOST", score: this.score, wave: this.wave });
          return;
        }
      }
    }
  }

  private updateTowers(events: SimEvent[]): void {
    for (const tower of this.towers) {
      if (tower.cooldown > 0) {
        tower.cooldown = Math.max(0, tower.cooldown - FIXED_DT);
      }

      const stats = getTowerStatsForLevel(tower.type, tower.level);
      const cfg = TOWER_CONFIGS[tower.type];
      const cx = tower.x + 0.5;
      const cy = tower.y + 0.5;
      const rangeSq = stats.range * stats.range;

      // Target enemy in range closest to reaching Goal (highest path progress)
      let bestTarget: EnemyEntity | null = null;
      let bestProgress = -1;

      for (const enemy of this.enemies) {
        if (!enemy.alive) continue;
        const dx = enemy.x - cx;
        const dy = enemy.y - cy;
        if (dx * dx + dy * dy > rangeSq) continue;

        const progress = enemy.pathIndex;
        if (progress > bestProgress) {
          bestProgress = progress;
          bestTarget = enemy;
        }
      }

      if (!bestTarget) continue;

      tower.angle = Math.atan2(bestTarget.y - cy, bestTarget.x - cx);

      if (tower.cooldown <= 0) {
        const proj = this.projectilePool.acquire();
        proj.active = true;
        proj.id = this.nextEntityId++;
        proj.towerType = tower.type;
        proj.x = cx;
        proj.y = cy;
        proj.startX = cx;
        proj.startY = cy;
        proj.targetId = bestTarget.id;
        proj.targetX = bestTarget.x;
        proj.targetY = bestTarget.y;
        proj.speed = cfg.projectileSpeed;
        proj.damage = stats.damage;
        proj.splashRadius = stats.splashRadius;
        proj.slowFactor = stats.slowFactor;
        proj.slowDuration = stats.slowDuration;
        proj.armorPierce = cfg.armorPierce;

        this.projectiles.push(proj);
        tower.cooldown = 1 / stats.fireRate;

        events.push({
          type: "TOWER_FIRED",
          towerType: tower.type,
          fromX: cx,
          fromY: cy,
          toX: bestTarget.x,
          toY: bestTarget.y,
        });
      }
    }
  }

  private updateProjectiles(events: SimEvent[]): void {
    let writeIdx = 0;

    for (let i = 0; i < this.projectiles.length; i++) {
      const proj = this.projectiles[i]!;
      const liveTarget = this.findEnemyById(proj.targetId);
      if (liveTarget && liveTarget.alive) {
        proj.targetX = liveTarget.x;
        proj.targetY = liveTarget.y;
      }

      const dx = proj.targetX - proj.x;
      const dy = proj.targetY - proj.y;
      const dist = Math.hypot(dx, dy);
      const stepDist = proj.speed * FIXED_DT;

      if (dist <= stepDist + 0.14) {
        this.resolveProjectileImpact(proj, liveTarget, events);
        this.projectilePool.release(proj);
      } else {
        proj.x += (dx / dist) * stepDist;
        proj.y += (dy / dist) * stepDist;
        this.projectiles[writeIdx++] = proj;
      }
    }

    this.projectiles.length = writeIdx;
  }

  private resolveProjectileImpact(
    proj: ProjectileEntity,
    directTarget: EnemyEntity | undefined,
    events: SimEvent[]
  ): void {
    const sourceTower = this.towers.find(
      (t) => Math.abs(t.x + 0.5 - proj.startX) < 0.01 && Math.abs(t.y + 0.5 - proj.startY) < 0.01
    );

    if (proj.splashRadius > 0) {
      const rSq = proj.splashRadius * proj.splashRadius;
      for (const enemy of this.enemies) {
        if (!enemy.alive) continue;
        const dx = enemy.x - proj.targetX;
        const dy = enemy.y - proj.targetY;
        if (dx * dx + dy * dy <= rSq) {
          this.applyDamageToEnemy(enemy, proj, sourceTower, events);
        }
      }
    } else if (directTarget && directTarget.alive) {
      this.applyDamageToEnemy(directTarget, proj, sourceTower, events);
    }
  }

  private applyDamageToEnemy(
    enemy: EnemyEntity,
    proj: ProjectileEntity,
    sourceTower: TowerEntity | undefined,
    events: SimEvent[]
  ): void {
    const effectiveDamage = proj.armorPierce
      ? proj.damage
      : Math.max(1, proj.damage - enemy.armor);

    enemy.hp -= effectiveDamage;
    enemy.hitFlash = 0.12;

    if (proj.slowDuration > 0 && proj.slowFactor < 1) {
      enemy.slowFactor = Math.min(enemy.slowFactor, proj.slowFactor);
      enemy.slowTimer = Math.max(enemy.slowTimer, proj.slowDuration);
    }

    if (sourceTower) {
      sourceTower.damageDealt += effectiveDamage;
    }

    events.push({
      type: "ENEMY_HIT",
      x: enemy.x,
      y: enemy.y,
      damage: effectiveDamage,
      towerType: proj.towerType,
    });

    if (enemy.hp <= 0 && enemy.alive) {
      enemy.alive = false;
      this.gold += enemy.reward;
      this.score += enemy.score;
      if (sourceTower) {
        sourceTower.kills += 1;
      }
      events.push({
        type: "ENEMY_KILLED",
        x: enemy.x,
        y: enemy.y,
        enemyType: enemy.type,
        reward: enemy.reward,
      });
    }
  }

  private findEnemyById(id: number): EnemyEntity | undefined {
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i]!;
      if (e.id === id) return e;
    }
    return undefined;
  }
}

/** Deterministic replay helper: re-executes a command log for exact verification. */
export function replaySimulation(
  options: SimulationOptions,
  log: readonly RecordedCommand[],
  totalTicks: number
): PathForgeSimulation {
  const sim = new PathForgeSimulation(options);
  let logIdx = 0;

  while (logIdx < log.length && log[logIdx]!.tick === 0) {
    sim.dispatch(log[logIdx]!.command);
    logIdx++;
  }

  for (let t = 1; t <= totalTicks; t++) {
    sim.step();
    while (logIdx < log.length && log[logIdx]!.tick === t) {
      sim.dispatch(log[logIdx]!.command);
      logIdx++;
    }
  }

  return sim;
}

export function extractBaseGrid(map: MapDefinition): GridData {
  const spawn = findSingleTile(map, "spawn");
  const goal = findSingleTile(map, "goal");
  if (!spawn || !goal) {
    throw new Error("Map missing spawn or goal");
  }
  return cloneGrid({ width: map.width, height: map.height, tiles: map.tiles });
}

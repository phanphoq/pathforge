export type TileType = "empty" | "wall" | "slow" | "spawn" | "goal" | "tower";

export type PathAlgorithm = "astar" | "dijkstra" | "bfs";

export type VisualizerMode = "off" | "path" | "heatmap";

export type TowerType = "pulse" | "cryo" | "railgun";

export type EnemyType = "swarm" | "vanguard" | "juggernaut";

export type GameStatus = "ready" | "playing" | "paused" | "won" | "lost";

export interface GridCoord {
  x: number;
  y: number;
}

export interface GridData {
  width: number;
  height: number;
  tiles: TileType[];
}

export interface MapDefinition {
  id: string;
  name: string;
  description: string;
  width: number;
  height: number;
  tiles: TileType[];
  defaultSeed: string;
}

export interface PathResult {
  algorithm: PathAlgorithm;
  found: boolean;
  path: GridCoord[];
  visitedOrder: number[];
  totalCost: number;
  nodesExplored: number;
  durationMs: number;
}

export interface AlgorithmComparison {
  astar: PathResult;
  dijkstra: PathResult;
  bfs: PathResult;
}

export interface TowerConfig {
  type: TowerType;
  name: string;
  shortLabel: string;
  description: string;
  cost: number;
  upgradeCosts: [number, number];
  damage: number;
  range: number;
  fireRate: number;
  projectileSpeed: number;
  splashRadius: number;
  slowFactor: number;
  slowDuration: number;
  armorPierce: boolean;
  hotkey: string;
}

export interface EnemyConfig {
  type: EnemyType;
  name: string;
  maxHp: number;
  speed: number;
  armor: number;
  reward: number;
  score: number;
  livesCost: number;
  radius: number;
}

export interface TowerEntity {
  id: number;
  type: TowerType;
  x: number;
  y: number;
  level: 1 | 2 | 3;
  cooldown: number;
  angle: number;
  totalInvested: number;
  kills: number;
  damageDealt: number;
}

export interface EnemyEntity {
  id: number;
  type: EnemyType;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  baseSpeed: number;
  armor: number;
  reward: number;
  score: number;
  livesCost: number;
  radius: number;
  slowTimer: number;
  slowFactor: number;
  path: GridCoord[];
  pathIndex: number;
  alive: boolean;
  reachedGoal: boolean;
  hitFlash: number;
}

export interface ProjectileEntity {
  active: boolean;
  id: number;
  towerType: TowerType;
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetId: number;
  targetX: number;
  targetY: number;
  speed: number;
  damage: number;
  splashRadius: number;
  slowFactor: number;
  slowDuration: number;
  armorPierce: boolean;
}

export interface WaveSpawnEntry {
  tickOffset: number;
  enemyType: EnemyType;
  hpMultiplier: number;
  speedMultiplier: number;
}

export interface WaveDefinition {
  waveNumber: number;
  label: string;
  entries: WaveSpawnEntry[];
  clearBonus: number;
}

export type SimCommand =
  | { type: "PLACE_TOWER"; x: number; y: number; towerType: TowerType }
  | { type: "UPGRADE_TOWER"; towerId: number }
  | { type: "SELL_TOWER"; towerId: number }
  | { type: "START_WAVE" }
  | { type: "SET_ALGORITHM"; algorithm: PathAlgorithm }
  | { type: "SET_SPEED"; speed: 1 | 2 }
  | { type: "SET_PAUSED"; paused: boolean }
  | { type: "ENABLE_ENDLESS" };

export interface RecordedCommand {
  tick: number;
  command: SimCommand;
}

export type SimEvent =
  | { type: "TOWER_PLACED"; towerId: number; x: number; y: number; towerType: TowerType }
  | { type: "TOWER_REJECTED"; x: number; y: number; reason: string }
  | { type: "TOWER_UPGRADED"; towerId: number; x: number; y: number; level: number }
  | { type: "TOWER_SOLD"; towerId: number; x: number; y: number; refund: number }
  | {
      type: "TOWER_FIRED";
      towerType: TowerType;
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
    }
  | { type: "ENEMY_HIT"; x: number; y: number; damage: number; towerType: TowerType }
  | { type: "ENEMY_KILLED"; x: number; y: number; enemyType: EnemyType; reward: number }
  | { type: "ENEMY_LEAKED"; x: number; y: number; livesLost: number }
  | { type: "WAVE_STARTED"; wave: number; label: string }
  | { type: "WAVE_CLEARED"; wave: number; bonus: number }
  | { type: "PATH_RECOMPUTED"; result: PathResult }
  | { type: "GAME_WON"; score: number }
  | { type: "GAME_LOST"; score: number; wave: number };

export interface PoolStats {
  active: number;
  available: number;
  totalCreated: number;
  reusedCount: number;
}

export interface HudSnapshot {
  tick: number;
  status: GameStatus;
  wave: number;
  totalWaves: number;
  endless: boolean;
  waveActive: boolean;
  gold: number;
  lives: number;
  maxLives: number;
  score: number;
  seed: string;
  algorithm: PathAlgorithm;
  speed: 1 | 2;
  towerCount: number;
  activeEnemyCount: number;
  remainingSpawns: number;
  pathMetrics: {
    found: boolean;
    nodesExplored: number;
    totalCost: number;
    pathLength: number;
    durationMs: number;
  };
  projectilePool: PoolStats;
  mapId: string;
  mapName: string;
}

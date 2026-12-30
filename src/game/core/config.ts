import type { EnemyConfig, EnemyType, TowerConfig, TowerType } from "./types";

export const GRID_WIDTH = 20;
export const GRID_HEIGHT = 12;

export const TICKS_PER_SECOND = 60;
export const FIXED_DT = 1 / TICKS_PER_SECOND;
export const MAX_FRAME_DT = 0.1;

export const EMPTY_TILE_COST = 1;
export const SLOW_ZONE_COST = 3;
export const SLOW_ZONE_SPEED_MULT = 0.55;

export const STARTING_GOLD = 220;
export const STARTING_LIVES = 20;
export const TOTAL_WAVES = 10;
export const SELL_REFUND_RATE = 0.7;

export const TOWER_CONFIGS: Record<TowerType, TowerConfig> = {
  pulse: {
    type: "pulse",
    name: "Pulse Turret",
    shortLabel: "Pulse",
    description: "Rapid kinetic bolts. Cheap maze builder with steady DPS.",
    cost: 50,
    upgradeCosts: [65, 110],
    damage: 16,
    range: 3.1,
    fireRate: 2.6,
    projectileSpeed: 12.5,
    splashRadius: 0,
    slowFactor: 1,
    slowDuration: 0,
    armorPierce: false,
    hotkey: "1",
  },
  cryo: {
    type: "cryo",
    name: "Cryo Emitter",
    shortLabel: "Cryo",
    description: "Frost nova slows enemies by 40% in an area. Excels at chokepoints.",
    cost: 80,
    upgradeCosts: [90, 140],
    damage: 10,
    range: 2.8,
    fireRate: 1.0,
    projectileSpeed: 9.0,
    splashRadius: 1.35,
    slowFactor: 0.6,
    slowDuration: 2.2,
    armorPierce: false,
    hotkey: "2",
  },
  railgun: {
    type: "railgun",
    name: "Railgun Spire",
    shortLabel: "Railgun",
    description: "Long-range armor-piercing slug built to melt Juggernauts.",
    cost: 120,
    upgradeCosts: [130, 195],
    damage: 64,
    range: 4.9,
    fireRate: 0.58,
    projectileSpeed: 22.0,
    splashRadius: 0,
    slowFactor: 1,
    slowDuration: 0,
    armorPierce: true,
    hotkey: "3",
  },
};

export const TOWER_LIST: TowerConfig[] = [
  TOWER_CONFIGS.pulse,
  TOWER_CONFIGS.cryo,
  TOWER_CONFIGS.railgun,
];

export const ENEMY_CONFIGS: Record<EnemyType, EnemyConfig> = {
  swarm: {
    type: "swarm",
    name: "Swarm Scout",
    maxHp: 42,
    speed: 2.45,
    armor: 0,
    reward: 9,
    score: 25,
    livesCost: 1,
    radius: 0.24,
  },
  vanguard: {
    type: "vanguard",
    name: "Vanguard Drone",
    maxHp: 95,
    speed: 1.65,
    armor: 3,
    reward: 15,
    score: 50,
    livesCost: 1,
    radius: 0.3,
  },
  juggernaut: {
    type: "juggernaut",
    name: "Juggernaut Core",
    maxHp: 340,
    speed: 1.02,
    armor: 9,
    reward: 45,
    score: 180,
    livesCost: 3,
    radius: 0.38,
  },
};

export function getTowerStatsForLevel(type: TowerType, level: 1 | 2 | 3) {
  const base = TOWER_CONFIGS[type];
  const dmgMult = level === 1 ? 1 : level === 2 ? 1.55 : 2.3;
  const rangeBonus = level === 1 ? 0 : level === 2 ? 0.35 : 0.7;
  const rateMult = level === 1 ? 1 : level === 2 ? 1.15 : 1.3;
  return {
    damage: Math.round(base.damage * dmgMult),
    range: Number((base.range + rangeBonus).toFixed(2)),
    fireRate: Number((base.fireRate * rateMult).toFixed(2)),
    splashRadius: base.splashRadius > 0 ? Number((base.splashRadius + (level - 1) * 0.2).toFixed(2)) : 0,
    slowFactor: base.slowFactor < 1 ? Math.max(0.45, base.slowFactor - (level - 1) * 0.06) : 1,
    slowDuration: base.slowDuration > 0 ? base.slowDuration + (level - 1) * 0.4 : 0,
  };
}

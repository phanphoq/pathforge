import { TICKS_PER_SECOND } from "./config";
import { createPrng } from "./prng";
import type { EnemyType, WaveDefinition, WaveSpawnEntry } from "./types";

const WAVE_LABELS: readonly string[] = [
  "Scout Probe",
  "Dual Vector",
  "Swarm Rush",
  "Armored Column",
  "Juggernaut Vanguard",
  "Split Formation",
  "Rapid Surge",
  "Heavy Phalanx",
  "Apex Siege",
  "Core Assault",
];

/**
 * Generates a deterministic wave schedule from (waveNumber, seed).
 * Identical seed + waveNumber always produces bit-identical spawn ticks and enemy stats.
 */
export function generateWave(waveNumber: number, seed: string): WaveDefinition {
  const w = Math.max(1, Math.floor(waveNumber));
  const prng = createPrng(`${seed}:wave:${w}`);

  const entries: WaveSpawnEntry[] = [];
  const hpScale = w <= 10 ? 1 + (w - 1) * 0.22 : 2.98 * Math.pow(1.18, w - 10);
  const speedScale = Math.min(1.38, 1 + (w - 1) * 0.025);

  // Composition grows smoothly over 10 waves and scales indefinitely in Endless mode
  const swarmCount = w === 1 ? 6 : 6 + Math.floor(w * 1.8) + prng.nextInt(0, 2);
  const vanguardCount = w === 1 ? 2 : Math.floor(w * 1.25) + prng.nextInt(0, 2);
  const juggernautCount = w < 5 ? 0 : w === 5 ? 1 : Math.floor((w - 3) / 2);

  const pool: EnemyType[] = [];
  for (let i = 0; i < swarmCount; i++) pool.push("swarm");
  for (let i = 0; i < vanguardCount; i++) pool.push("vanguard");
  for (let i = 0; i < juggernautCount; i++) pool.push("juggernaut");

  // Deterministic Fisher-Yates shuffle keeping Juggernauts near mid/end of wave
  const nonBoss = pool.filter((t) => t !== "juggernaut");
  for (let i = nonBoss.length - 1; i > 0; i--) {
    const j = prng.nextInt(0, i);
    const tmp = nonBoss[i]!;
    nonBoss[i] = nonBoss[j]!;
    nonBoss[j] = tmp;
  }

  const ordered: EnemyType[] = [];
  const bossInterval = juggernautCount > 0 ? Math.max(3, Math.floor(nonBoss.length / (juggernautCount + 1))) : 0;
  let bossesInserted = 0;

  for (let i = 0; i < nonBoss.length; i++) {
    ordered.push(nonBoss[i]!);
    if (
      juggernautCount > 0 &&
      bossesInserted < juggernautCount &&
      (i + 1) % bossInterval === 0
    ) {
      ordered.push("juggernaut");
      bossesInserted++;
    }
  }
  while (bossesInserted < juggernautCount) {
    ordered.push("juggernaut");
    bossesInserted++;
  }

  let tickCursor = 15;
  for (let i = 0; i < ordered.length; i++) {
    const enemyType = ordered[i]!;
    const baseGap =
      enemyType === "swarm"
        ? Math.max(16, Math.round(TICKS_PER_SECOND * 0.45 - w * 1.2))
        : enemyType === "vanguard"
          ? Math.max(28, Math.round(TICKS_PER_SECOND * 0.72 - w * 1.1))
          : Math.round(TICKS_PER_SECOND * 1.15);

    const jitter = prng.nextInt(-3, 5);
    entries.push({
      tickOffset: tickCursor,
      enemyType,
      hpMultiplier: Number(hpScale.toFixed(3)),
      speedMultiplier: Number(speedScale.toFixed(3)),
    });
    tickCursor += Math.max(12, baseGap + jitter);
  }

  const label =
    w <= WAVE_LABELS.length
      ? WAVE_LABELS[w - 1]!
      : `Endless Surge #${w}`;

  return {
    waveNumber: w,
    label,
    entries,
    clearBonus: 35 + w * 10,
  };
}

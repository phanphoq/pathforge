export interface SeededPrng {
  next: () => number;
  nextInt: (min: number, max: number) => number;
  pick: <T>(items: readonly T[]) => T;
  getState: () => number;
}

export const DEFAULT_SEED = "PF-7K92";

/** Normalize user-provided seed strings into deterministic, URL-safe tokens. */
export function normalizeSeed(raw: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .slice(0, 16);
  return cleaned.length > 0 ? cleaned : DEFAULT_SEED;
}

/** Deterministic FNV-1a 32-bit string hash returning a non-zero unsigned int. */
export function hashSeed(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const unsigned = hash >>> 0;
  return unsigned === 0 ? 0x9e3779b9 : unsigned;
}

/** Mulberry32 deterministic PRNG — pure integer math, zero platform drift. */
export function createPrng(seed: string | number): SeededPrng {
  let state = typeof seed === "number" ? seed >>> 0 : hashSeed(seed);
  if (state === 0) state = 0x9e3779b9;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const nextInt = (min: number, max: number): number => {
    if (max <= min) return min;
    return min + Math.floor(next() * (max - min + 1));
  };

  const pick = <T>(items: readonly T[]): T => {
    if (items.length === 0) {
      throw new Error("Cannot pick from an empty array");
    }
    const idx = Math.floor(next() * items.length);
    return items[idx]!;
  };

  return {
    next,
    nextInt,
    pick,
    getState: () => state,
  };
}

/** Generate a readable deterministic seed derived from an integer counter/hash. */
export function formatSeedFromInt(value: number): string {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  let n = value >>> 0;
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += alphabet[n % alphabet.length];
    n = Math.floor(n / alphabet.length);
  }
  return `PF-${suffix}`;
}

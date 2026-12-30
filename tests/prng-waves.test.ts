import { describe, expect, it } from "vitest";
import { createPrng, DEFAULT_SEED, normalizeSeed } from "@/game/core/prng";
import { generateWave } from "@/game/core/waves";

describe("Deterministic PRNG & SeedRun Wave Generator", () => {
  it("normalizes seeds safely", () => {
    expect(normalizeSeed(" pf-9a!@# ")).toBe("PF-9A");
    expect(normalizeSeed("   ")).toBe(DEFAULT_SEED);
    expect(normalizeSeed("ABCDEFGHIJKLMNOPQRSTUVWXYZ")).toHaveLength(16);
  });

  it("produces identical sequences for identical seeds and diverges for different seeds", () => {
    const a = createPrng("PF-7K92");
    const b = createPrng("PF-7K92");
    const c = createPrng("PF-DIFF");

    const seqA = Array.from({ length: 25 }, () => a.next());
    const seqB = Array.from({ length: 25 }, () => b.next());
    const seqC = Array.from({ length: 25 }, () => c.next());

    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
  });

  it("generates bit-identical waves for identical seed and scales Juggernauts/Endless properly", () => {
    const w1a = generateWave(1, "PF-7K92");
    const w1b = generateWave(1, "PF-7K92");
    expect(w1a).toEqual(w1b);
    expect(w1a.entries.some((e) => e.enemyType === "juggernaut")).toBe(false);

    const w5 = generateWave(5, "PF-7K92");
    expect(w5.entries.some((e) => e.enemyType === "juggernaut")).toBe(true);

    const w12 = generateWave(12, "PF-7K92");
    expect(w12.label).toContain("Endless");
    expect(w12.entries[0]!.hpMultiplier).toBeGreaterThan(w5.entries[0]!.hpMultiplier);

    // Strictly monotonic spawn tick offsets
    for (let i = 1; i < w12.entries.length; i++) {
      expect(w12.entries[i]!.tickOffset).toBeGreaterThan(w12.entries[i - 1]!.tickOffset);
    }
  });
});

import { describe, expect, it } from "vitest";
import { BinaryMinHeap } from "@/game/core/binaryHeap";
import { createPrng } from "@/game/core/prng";

describe("BinaryMinHeap", () => {
  it("pops elements in ascending order with duplicates", () => {
    const heap = new BinaryMinHeap<number>((a, b) => a - b);
    const input = [9, 3, 7, 1, 3, 8, 2, 1, 5, 0];
    for (const n of input) heap.push(n);

    const out: number[] = [];
    while (!heap.isEmpty()) {
      out.push(heap.pop()!);
    }

    expect(out).toEqual([0, 1, 1, 2, 3, 3, 5, 7, 8, 9]);
    expect(heap.pop()).toBeUndefined();
    expect(heap.peek()).toBeUndefined();
  });

  it("maintains heap invariant across 500 interleaved deterministic operations", () => {
    const prng = createPrng("HEAP-STRESS");
    const heap = new BinaryMinHeap<{ key: number; id: number }>((a, b) =>
      a.key !== b.key ? a.key - b.key : a.id - b.id
    );

    const popped: number[] = [];
    for (let i = 0; i < 500; i++) {
      heap.push({ key: prng.nextInt(0, 1000), id: i });
      if (i % 5 === 0) {
        const min = heap.peek();
        expect(min).toBeDefined();
      }
    }

    while (!heap.isEmpty()) {
      popped.push(heap.pop()!.key);
    }

    expect(popped).toHaveLength(500);
    for (let i = 1; i < popped.length; i++) {
      expect(popped[i]!).toBeGreaterThanOrEqual(popped[i - 1]!);
    }
  });
});

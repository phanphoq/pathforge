import { describe, expect, it } from "vitest";
import { ObjectPool } from "@/game/core/pool";

describe("ObjectPool", () => {
  it("reuses released instances and resets state without extra allocations", () => {
    const pool = new ObjectPool<{ value: number }>(
      () => ({ value: 0 }),
      (item) => {
        item.value = 0;
      },
      2,
      4
    );

    expect(pool.getStats()).toEqual({
      active: 0,
      available: 2,
      totalCreated: 2,
      reusedCount: 0,
    });

    const a = pool.acquire();
    a.value = 42;
    const b = pool.acquire();
    b.value = 99;
    expect(pool.getStats().totalCreated).toBe(2);
    expect(pool.getStats().reusedCount).toBe(2);

    pool.release(a);
    expect(a.value).toBe(0);

    const c = pool.acquire();
    expect(c).toBe(a);
    expect(pool.getStats().active).toBe(2);
  });

  it("caps stored free instances at maxSize", () => {
    const pool = new ObjectPool(() => ({ id: 1 }), () => {}, 0, 2);
    const items = [pool.acquire(), pool.acquire(), pool.acquire(), pool.acquire()];
    for (const it of items) pool.release(it);

    expect(pool.getStats().available).toBe(2);
    expect(pool.getStats().active).toBe(0);
  });
});

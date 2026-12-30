import type { PoolStats } from "./types";

/**
 * Reusable generic object pool to avoid per-frame allocations & GC pauses
 * for projectiles, particles, and floating combat text.
 */
export class ObjectPool<T> {
  private readonly factory: () => T;
  private readonly resetFn: (item: T) => void;
  private readonly maxSize: number;
  private readonly freeList: T[] = [];
  private activeCount = 0;
  private totalCreated = 0;
  private reusedCount = 0;

  constructor(factory: () => T, resetFn: (item: T) => void, initialSize = 0, maxSize = 512) {
    this.factory = factory;
    this.resetFn = resetFn;
    this.maxSize = Math.max(1, maxSize);

    const prewarm = Math.min(initialSize, this.maxSize);
    for (let i = 0; i < prewarm; i++) {
      this.freeList.push(this.factory());
      this.totalCreated++;
    }
  }

  acquire(): T {
    let item: T;
    if (this.freeList.length > 0) {
      item = this.freeList.pop()!;
      this.reusedCount++;
    } else {
      item = this.factory();
      this.totalCreated++;
    }
    this.activeCount++;
    return item;
  }

  release(item: T): void {
    this.resetFn(item);
    if (this.activeCount > 0) {
      this.activeCount--;
    }
    if (this.freeList.length < this.maxSize) {
      this.freeList.push(item);
    }
  }

  getStats(): PoolStats {
    return {
      active: this.activeCount,
      available: this.freeList.length,
      totalCreated: this.totalCreated,
      reusedCount: this.reusedCount,
    };
  }
}

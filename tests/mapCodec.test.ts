import { describe, expect, it } from "vitest";
import {
  decodeMapGrid,
  decodeShareQuery,
  encodeMapGrid,
  encodeShareQuery,
} from "@/game/codec/mapCodec";
import { cloneGrid, setTile } from "@/game/core/grid";
import { MAP_PRESETS } from "@/game/presets/maps";

describe("Stateless URL Map + Seed Codec", () => {
  it("round-trips all preset maps cleanly into compact URL queries", () => {
    for (const preset of MAP_PRESETS) {
      const query = encodeShareQuery({
        grid: preset,
        seed: preset.defaultSeed,
        algorithm: "dijkstra",
      });
      // Compact enough to share comfortably anywhere
      expect(query.length).toBeLessThan(180);

      const decoded = decodeShareQuery(query);
      expect(decoded.ok).toBe(true);
      if (decoded.ok) {
        expect(decoded.data.width).toBe(preset.width);
        expect(decoded.data.height).toBe(preset.height);
        expect(decoded.data.tiles).toEqual(preset.tiles);
        expect(decoded.data.seed).toBe(preset.defaultSeed);
        expect(decoded.data.algorithm).toBe("dijkstra");
      }
    }
  });

  it("strips runtime towers back to empty tiles when encoding", () => {
    const grid = cloneGrid(MAP_PRESETS[2]!);
    setTile(grid, 3, 3, "tower");
    const encoded = encodeMapGrid(grid);
    const decoded = decodeMapGrid(encoded);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.grid.tiles[3 * grid.width + 3]).toBe("empty");
    }
  });

  it("safely rejects malformed, truncated, or unsolvable payloads without throwing", () => {
    const invalidCases = [
      "",
      "not-valid-base64!!!",
      "AAAA", // wrong version 0
      encodeMapGrid({ width: 20, height: 12, tiles: Array(240).fill("empty") }), // missing spawn/goal
    ];

    for (const bad of invalidCases) {
      const res = decodeMapGrid(bad);
      expect(res.ok).toBe(false);
    }

    // Map with Spawn & Goal sealed apart by wall column
    const sealed = cloneGrid(MAP_PRESETS[2]!);
    for (let y = 0; y < sealed.height; y++) {
      setTile(sealed, 10, y, "wall");
    }
    const sealedRes = decodeMapGrid(encodeMapGrid(sealed));
    expect(sealedRes.ok).toBe(false);

    // Query with unknown algo safely defaults to astar
    const fallbackAlgo = decodeShareQuery(
      `?m=${encodeMapGrid(MAP_PRESETS[0]!)}&s=custom-1&a=invalid`
    );
    expect(fallbackAlgo.ok).toBe(true);
    if (fallbackAlgo.ok) {
      expect(fallbackAlgo.data.algorithm).toBe("astar");
      expect(fallbackAlgo.data.seed).toBe("CUSTOM-1");
    }
  });
});

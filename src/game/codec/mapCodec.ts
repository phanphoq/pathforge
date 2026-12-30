import { validateMapLayout } from "../core/grid";
import { normalizeSeed } from "../core/prng";
import type { GridData, PathAlgorithm, TileType } from "../core/types";

const CODEC_VERSION = 1;
const MIN_DIM = 8;
const MAX_DIM = 32;

const TILE_TO_CODE: Record<TileType, number> = {
  empty: 0,
  wall: 1,
  slow: 2,
  spawn: 3,
  goal: 4,
  tower: 0, // Shared maps serialize base terrain, never mid-game towers
};

const CODE_TO_TILE: readonly TileType[] = ["empty", "wall", "slow", "spawn", "goal"];

const VALID_ALGOS: ReadonlySet<PathAlgorithm> = new Set(["astar", "dijkstra", "bfs"]);

export interface ShareMapPayload {
  width: number;
  height: number;
  tiles: TileType[];
  seed: string;
  algorithm: PathAlgorithm;
}

export type DecodeResult =
  | { ok: true; data: ShareMapPayload }
  | { ok: false; error: string };

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  const b64 =
    typeof btoa === "function"
      ? btoa(binary)
      : Buffer.from(bytes).toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(input: string): Uint8Array | null {
  if (!input || !/^[A-Za-z0-9_-]+$/.test(input)) {
    return null;
  }
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((input.length + 3) % 4);
  try {
    if (typeof atob === "function") {
      const binary = atob(padded);
      const out = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        out[i] = binary.charCodeAt(i);
      }
      return out;
    }
    return new Uint8Array(Buffer.from(padded, "base64"));
  } catch {
    return null;
  }
}

/**
 * Encodes grid tiles using compact 1-byte RLE packets:
 * High 3 bits = tile code (0..4), Low 5 bits = run length (1..31).
 */
export function encodeMapGrid(grid: GridData): string {
  const bytes: number[] = [CODEC_VERSION, grid.width, grid.height];
  const total = grid.width * grid.height;

  let i = 0;
  while (i < total) {
    const code = TILE_TO_CODE[grid.tiles[i] ?? "empty"] ?? 0;
    let run = 1;
    while (
      i + run < total &&
      run < 31 &&
      (TILE_TO_CODE[grid.tiles[i + run] ?? "empty"] ?? 0) === code
    ) {
      run++;
    }
    bytes.push((code << 5) | run);
    i += run;
  }

  return bytesToBase64Url(Uint8Array.from(bytes));
}

export function decodeMapGrid(encoded: string): { ok: true; grid: GridData } | { ok: false; error: string } {
  if (encoded.length > 1024) {
    return { ok: false, error: "Encoded map payload exceeds maximum length." };
  }
  const bytes = base64UrlToBytes(encoded);
  if (!bytes || bytes.length < 4) {
    return { ok: false, error: "Malformed Base64URL map payload." };
  }

  const version = bytes[0]!;
  if (version !== CODEC_VERSION) {
    return { ok: false, error: `Unsupported map codec version: ${version}.` };
  }

  const width = bytes[1]!;
  const height = bytes[2]!;
  if (width < MIN_DIM || width > MAX_DIM || height < MIN_DIM || height > MAX_DIM) {
    return { ok: false, error: `Invalid map dimensions: ${width}x${height}.` };
  }

  const expectedCells = width * height;
  const tiles: TileType[] = [];

  for (let i = 3; i < bytes.length; i++) {
    const packet = bytes[i]!;
    const code = (packet >> 5) & 0x07;
    const run = packet & 0x1f;
    if (run === 0 || code >= CODE_TO_TILE.length) {
      return { ok: false, error: "Corrupted RLE tile packet." };
    }
    const tile = CODE_TO_TILE[code]!;
    for (let r = 0; r < run; r++) {
      tiles.push(tile);
      if (tiles.length > expectedCells) {
        return { ok: false, error: "Decoded tile count overflows grid dimensions." };
      }
    }
  }

  if (tiles.length !== expectedCells) {
    return { ok: false, error: `Expected ${expectedCells} tiles, decoded ${tiles.length}.` };
  }

  const grid: GridData = { width, height, tiles };
  const validation = validateMapLayout(grid);
  if (!validation.valid) {
    return { ok: false, error: validation.error ?? "Invalid map layout." };
  }

  return { ok: true, grid };
}

export function encodeShareQuery(payload: {
  grid: GridData;
  seed: string;
  algorithm: PathAlgorithm;
}): string {
  const params = new URLSearchParams();
  params.set("m", encodeMapGrid(payload.grid));
  params.set("s", normalizeSeed(payload.seed));
  params.set("a", VALID_ALGOS.has(payload.algorithm) ? payload.algorithm : "astar");
  return `?${params.toString()}`;
}

export function decodeShareQuery(search: string): DecodeResult {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const rawMap = params.get("m");
  if (!rawMap) {
    return { ok: false, error: "Missing map parameter." };
  }

  const decoded = decodeMapGrid(rawMap);
  if (!decoded.ok) {
    return decoded;
  }

  const rawAlgo = params.get("a") as PathAlgorithm | null;
  const algorithm: PathAlgorithm =
    rawAlgo && VALID_ALGOS.has(rawAlgo) ? rawAlgo : "astar";
  const seed = normalizeSeed(params.get("s") ?? "");

  return {
    ok: true,
    data: {
      width: decoded.grid.width,
      height: decoded.grid.height,
      tiles: decoded.grid.tiles,
      seed,
      algorithm,
    },
  };
}

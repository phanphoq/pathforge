import { GRID_HEIGHT, GRID_WIDTH } from "../core/config";
import type { MapDefinition, TileType } from "../core/types";

const CHAR_TO_TILE: Record<string, TileType> = {
  ".": "empty",
  "#": "wall",
  "~": "slow",
  S: "spawn",
  G: "goal",
};

function parseAsciiMap(rows: readonly string[]): TileType[] {
  if (rows.length !== GRID_HEIGHT) {
    throw new Error(`Expected ${GRID_HEIGHT} rows, got ${rows.length}`);
  }
  const tiles: TileType[] = [];
  for (const row of rows) {
    if (row.length !== GRID_WIDTH) {
      throw new Error(`Expected row width ${GRID_WIDTH}, got ${row.length}`);
    }
    for (let i = 0; i < row.length; i++) {
      const ch = row[i]!;
      const tile = CHAR_TO_TILE[ch];
      if (!tile) {
        throw new Error(`Unknown tile char '${ch}'`);
      }
      tiles.push(tile);
    }
  }
  return tiles;
}

/**
 * 3 curated 20x12 tactical maps.
 * Legend: '.' empty (cost 1), '~' slow mud zone (cost 3), '#' wall, 'S' spawn, 'G' goal.
 */
export const MAP_PRESETS: readonly MapDefinition[] = [
  {
    id: "switchback",
    name: "Switchback Lab",
    description:
      "Weighted mud shortcut vs clean flank routes — showcases why A*/Dijkstra beat unweighted BFS.",
    width: GRID_WIDTH,
    height: GRID_HEIGHT,
    defaultSeed: "PF-7K92",
    tiles: parseAsciiMap([
      "....................",
      "....###......###....",
      "....#..........#....",
      "....#..~~~~~~..#....",
      "....#..~~~~~~..#....",
      "S......~~~~~~......G",
      ".......~~~~~~.......",
      "....#..~~~~~~..#....",
      "....#..........#....",
      "....###......###....",
      "....................",
      "....................",
    ]),
  },
  {
    id: "mud-basin",
    name: "Mud Basin",
    description:
      "Deep central hazard swamp flanked by buildable choke corridors for multi-bend mazes.",
    width: GRID_WIDTH,
    height: GRID_HEIGHT,
    defaultSeed: "PF-MUD4",
    tiles: parseAsciiMap([
      "....................",
      "......########......",
      "....................",
      "...~~..~~~~~~..~~...",
      "...~~..~~~~~~..~~...",
      "S..~~..~~~~~~..~~..G",
      "...~~..~~~~~~..~~...",
      "...~~..~~~~~~..~~...",
      "....................",
      "......########......",
      "....................",
      "....................",
    ]),
  },
  {
    id: "open-sandbox",
    name: "Open Sandbox",
    description:
      "Clean open field with minimal pillars — ideal for designing custom serpentine mazes.",
    width: GRID_WIDTH,
    height: GRID_HEIGHT,
    defaultSeed: "PF-OPEN",
    tiles: parseAsciiMap([
      "....................",
      "....................",
      ".....#........#.....",
      ".....#........#.....",
      "....................",
      "S..................G",
      "....................",
      "....................",
      ".....#........#.....",
      ".....#........#.....",
      "....................",
      "....................",
    ]),
  },
];

export function getPresetById(id: string): MapDefinition {
  return MAP_PRESETS.find((m) => m.id === id) ?? MAP_PRESETS[0]!;
}

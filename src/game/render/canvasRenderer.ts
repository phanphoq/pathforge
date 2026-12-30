import { getTowerStatsForLevel, TOWER_CONFIGS } from "../core/config";
import { fromIndex, getTile } from "../core/grid";
import type { PathForgeSimulation } from "../core/simulation";
import type { GridCoord, TowerType, VisualizerMode } from "../core/types";

export interface RenderFrameOptions {
  visualizerMode: VisualizerMode;
  hoverCell: GridCoord | null;
  selectedTowerTool: TowerType | null;
  selectedTowerId: number | null;
  ambientDemoMode: boolean;
  elapsedSec: number;
  reducedMotion: boolean;
  shakeX?: number;
  shakeY?: number;
  editorMode?: boolean;
  editorBrushLabel?: string;
}

const COLORS = {
  void: "#090E1A",
  gridLine: "#162035",
  gridDot: "#24324D",
  wallFill: "#1E293B",
  wallBorder: "#334155",
  wallInner: "#0F172A",
  slowFill: "rgba(217, 119, 6, 0.18)",
  slowHatch: "rgba(245, 158, 11, 0.3)",
  slowText: "rgba(251, 191, 36, 0.65)",
  spawn: "#F43F5E",
  goal: "#22C55E",
  pathClean: "#22C55E",
  pathSlow: "#F59E0B",
  visitedRgb: "56, 189, 248",
  pulse: "#F59E0B",
  cryo: "#06B6D4",
  railgun: "#A78BFA",
  swarm: "#FB7185",
  vanguard: "#F97316",
  juggernaut: "#C084FC",
  danger: "#EF4444",
  white: "#F8FAFC",
};

export class CanvasRenderer {
  private staticCanvas: HTMLCanvasElement | null = null;
  private cachedGridVersion = -1;
  private cachedWidth = 0;
  private cachedHeight = 0;
  private cachedDpr = 0;

  /** Invalidates the cached offscreen static terrain canvas. */
  invalidateCache(): void {
    this.cachedGridVersion = -1;
  }

  render(
    ctx: CanvasRenderingContext2D,
    sim: PathForgeSimulation,
    cssWidth: number,
    cssHeight: number,
    dpr: number,
    opts: RenderFrameOptions
  ): void {
    const cellSize = Math.min(cssWidth / sim.grid.width, cssHeight / sim.grid.height);
    const boardW = cellSize * sim.grid.width;
    const boardH = cellSize * sim.grid.height;
    const offsetX = Math.floor((cssWidth - boardW) / 2);
    const offsetY = Math.floor((cssHeight - boardH) / 2);

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Clear full stage
    ctx.fillStyle = COLORS.void;
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    const sx = opts.reducedMotion ? 0 : (opts.shakeX ?? 0);
    const sy = opts.reducedMotion ? 0 : (opts.shakeY ?? 0);
    ctx.translate(offsetX + sx, offsetY + sy);

    // 1. Draw cached static terrain (grid, walls, slow zones, spawn/goal base)
    this.ensureStaticCache(sim, boardW, boardH, cellSize, dpr);
    if (this.staticCanvas) {
      ctx.drawImage(this.staticCanvas, 0, 0, boardW, boardH);
    }

    // 2. Live Pathfinding Visualizer (Visited Heatmap + Computed Path)
    if (opts.visualizerMode === "heatmap") {
      this.drawVisitedHeatmap(ctx, sim, cellSize, opts.ambientDemoMode, opts.elapsedSec);
    }
    if (opts.visualizerMode === "path" || opts.visualizerMode === "heatmap") {
      this.drawComputedPath(ctx, sim, cellSize, opts.elapsedSec, opts.reducedMotion);
    }

    // 3. Animated Spawn & Goal beacons
    this.drawPortals(ctx, sim, cellSize, opts.elapsedSec, opts.reducedMotion);

    // 4. Towers & selected tower range ring
    this.drawTowers(ctx, sim, cellSize, opts.selectedTowerId);

    // 5. Enemies
    this.drawEnemies(ctx, sim, cellSize);

    // 6. Pooled Projectiles
    this.drawProjectiles(ctx, sim, cellSize);

    // 7. Hover placement / editor cursor preview
    if (opts.hoverCell) {
      this.drawHoverPreview(ctx, sim, cellSize, opts);
    }

    // Subtle crisp outer border around arena
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0.5, 0.5, boardW - 1, boardH - 1);

    ctx.restore();
  }

  /** Converts canvas-local CSS pointer coordinates into grid coordinates. */
  screenToGrid(
    localX: number,
    localY: number,
    cssWidth: number,
    cssHeight: number,
    gridWidth: number,
    gridHeight: number
  ): GridCoord | null {
    const cellSize = Math.min(cssWidth / gridWidth, cssHeight / gridHeight);
    const boardW = cellSize * gridWidth;
    const boardH = cellSize * gridHeight;
    const offsetX = Math.floor((cssWidth - boardW) / 2);
    const offsetY = Math.floor((cssHeight - boardH) / 2);

    const gx = Math.floor((localX - offsetX) / cellSize);
    const gy = Math.floor((localY - offsetY) / cellSize);

    if (gx < 0 || gy < 0 || gx >= gridWidth || gy >= gridHeight) {
      return null;
    }
    return { x: gx, y: gy };
  }

  private ensureStaticCache(
    sim: PathForgeSimulation,
    boardW: number,
    boardH: number,
    cellSize: number,
    dpr: number
  ): void {
    const pixelW = Math.max(1, Math.round(boardW * dpr));
    const pixelH = Math.max(1, Math.round(boardH * dpr));

    if (
      this.staticCanvas &&
      this.cachedGridVersion === sim.gridVersion &&
      this.cachedWidth === pixelW &&
      this.cachedHeight === pixelH &&
      this.cachedDpr === dpr
    ) {
      return;
    }

    if (!this.staticCanvas) {
      this.staticCanvas = document.createElement("canvas");
    }
    this.staticCanvas.width = pixelW;
    this.staticCanvas.height = pixelH;

    const sctx = this.staticCanvas.getContext("2d");
    if (!sctx) return;

    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sctx.fillStyle = COLORS.void;
    sctx.fillRect(0, 0, boardW, boardH);

    // Subtle gridlines
    sctx.strokeStyle = COLORS.gridLine;
    sctx.lineWidth = 1;
    sctx.beginPath();
    for (let x = 0; x <= sim.grid.width; x++) {
      const px = Math.round(x * cellSize) + 0.5;
      sctx.moveTo(px, 0);
      sctx.lineTo(px, boardH);
    }
    for (let y = 0; y <= sim.grid.height; y++) {
      const py = Math.round(y * cellSize) + 0.5;
      sctx.moveTo(0, py);
      sctx.lineTo(boardW, py);
    }
    sctx.stroke();

    // Draw static terrain tiles
    for (let y = 0; y < sim.grid.height; y++) {
      for (let x = 0; x < sim.grid.width; x++) {
        const tile = getTile(sim.grid, x, y);
        const px = x * cellSize;
        const py = y * cellSize;

        if (tile === "wall") {
          const pad = Math.max(1.5, cellSize * 0.06);
          sctx.fillStyle = COLORS.wallFill;
          sctx.fillRect(px + pad, py + pad, cellSize - pad * 2, cellSize - pad * 2);

          sctx.strokeStyle = COLORS.wallBorder;
          sctx.lineWidth = 1.25;
          sctx.strokeRect(px + pad + 0.5, py + pad + 0.5, cellSize - pad * 2 - 1, cellSize - pad * 2 - 1);

          // Inner recessed core
          const innerPad = cellSize * 0.24;
          sctx.fillStyle = COLORS.wallInner;
          sctx.fillRect(px + innerPad, py + innerPad, cellSize - innerPad * 2, cellSize - innerPad * 2);
        } else if (tile === "slow") {
          // Weighted mud/hazard tile: amber tint + 45-deg hatch pattern (colorblind-safe)
          sctx.fillStyle = COLORS.slowFill;
          sctx.fillRect(px + 1, py + 1, cellSize - 2, cellSize - 2);

          sctx.save();
          sctx.beginPath();
          sctx.rect(px + 1, py + 1, cellSize - 2, cellSize - 2);
          sctx.clip();
          sctx.strokeStyle = COLORS.slowHatch;
          sctx.lineWidth = 1.2;
          const step = Math.max(7, cellSize * 0.24);
          sctx.beginPath();
          for (let offset = -cellSize; offset < cellSize * 2; offset += step) {
            sctx.moveTo(px + offset, py);
            sctx.lineTo(px + offset - cellSize, py + cellSize);
          }
          sctx.stroke();
          sctx.restore();

          // Cost badge "3x"
          if (cellSize >= 28) {
            sctx.fillStyle = COLORS.slowText;
            sctx.font = `600 ${Math.max(8, Math.round(cellSize * 0.22))}px "JetBrains Mono", monospace`;
            sctx.textAlign = "right";
            sctx.textBaseline = "bottom";
            sctx.fillText("3x", px + cellSize - 3, py + cellSize - 2);
          }
        }
      }
    }

    this.cachedGridVersion = sim.gridVersion;
    this.cachedWidth = pixelW;
    this.cachedHeight = pixelH;
    this.cachedDpr = dpr;
  }

  private drawVisitedHeatmap(
    ctx: CanvasRenderingContext2D,
    sim: PathForgeSimulation,
    cellSize: number,
    ambientDemoMode: boolean,
    elapsedSec: number
  ): void {
    const visited = sim.currentPath.visitedOrder;
    const total = visited.length;
    if (total === 0) return;

    const visibleLimit = ambientDemoMode
      ? Math.min(total, Math.floor((elapsedSec * 55) % (total + 38)))
      : total;

    const pad = Math.max(1.5, cellSize * 0.08);
    const size = cellSize - pad * 2;

    for (let i = 0; i < visibleLimit; i++) {
      const idx = visited[i]!;
      const { x, y } = fromIndex(idx, sim.grid.width);
      const ratio = i / Math.max(1, total - 1);
      // Earlier explored nodes have richer cyan; frontier glows slightly brighter at leading edge
      const isFrontier = ambientDemoMode && i >= visibleLimit - 4;
      const alpha = isFrontier ? 0.45 : 0.1 + (1 - ratio) * 0.24;

      ctx.fillStyle = `rgba(${COLORS.visitedRgb}, ${alpha.toFixed(3)})`;
      ctx.fillRect(x * cellSize + pad, y * cellSize + pad, size, size);

      if (isFrontier) {
        ctx.strokeStyle = "rgba(125, 211, 252, 0.85)";
        ctx.lineWidth = 1;
        ctx.strokeRect(x * cellSize + pad, y * cellSize + pad, size, size);
      }
    }
  }

  private drawComputedPath(
    ctx: CanvasRenderingContext2D,
    sim: PathForgeSimulation,
    cellSize: number,
    elapsedSec: number,
    reducedMotion: boolean
  ): void {
    const path = sim.currentPath.path;
    if (path.length < 2) return;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Draw per-segment so mud-penalty hops (e.g. BFS) stand out visually in amber
    for (let i = 1; i < path.length; i++) {
      const prev = path[i - 1]!;
      const curr = path[i]!;
      const tile = getTile(sim.grid, curr.x, curr.y);
      const isMudStep = tile === "slow";

      const x1 = (prev.x + 0.5) * cellSize;
      const y1 = (prev.y + 0.5) * cellSize;
      const x2 = (curr.x + 0.5) * cellSize;
      const y2 = (curr.y + 0.5) * cellSize;

      ctx.strokeStyle = isMudStep ? COLORS.pathSlow : COLORS.pathClean;
      ctx.lineWidth = Math.max(2.5, cellSize * 0.09);
      ctx.globalAlpha = 0.82;
      ctx.shadowColor = isMudStep ? COLORS.pathSlow : COLORS.pathClean;
      ctx.shadowBlur = 8;

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    // Animated directional pulse dots traveling along the path
    ctx.shadowBlur = 0;
    const speedPhase = reducedMotion ? 0 : (elapsedSec * 2.2) % 1;
    const stepStride = 3;
    ctx.fillStyle = "#DCFCE7";
    ctx.globalAlpha = 0.9;

    for (let i = 0; i < path.length - 1; i += stepStride) {
      const segIdx = Math.min(path.length - 2, i);
      const a = path[segIdx]!;
      const b = path[segIdx + 1]!;
      const px = (a.x + 0.5 + (b.x - a.x) * speedPhase) * cellSize;
      const py = (a.y + 0.5 + (b.y - a.y) * speedPhase) * cellSize;

      ctx.beginPath();
      ctx.arc(px, py, Math.max(2, cellSize * 0.075), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawPortals(
    ctx: CanvasRenderingContext2D,
    sim: PathForgeSimulation,
    cellSize: number,
    elapsedSec: number,
    reducedMotion: boolean
  ): void {
    const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(elapsedSec * 3.2);

    // Spawn Portal
    const sx = (sim.spawn.x + 0.5) * cellSize;
    const sy = (sim.spawn.y + 0.5) * cellSize;
    ctx.save();
    ctx.strokeStyle = COLORS.spawn;
    ctx.fillStyle = "rgba(244, 63, 94, 0.18)";
    ctx.lineWidth = 2;
    const sr = cellSize * (0.34 + pulse * 0.04);
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#FFE4E6";
    ctx.font = `700 ${Math.max(9, Math.round(cellSize * 0.27))}px "JetBrains Mono", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("IN", sx, sy + 0.5);
    ctx.restore();

    // Core Nexus (Goal)
    const gx = (sim.goal.x + 0.5) * cellSize;
    const gy = (sim.goal.y + 0.5) * cellSize;
    ctx.save();
    ctx.strokeStyle = COLORS.goal;
    ctx.fillStyle = "rgba(34, 197, 94, 0.18)";
    ctx.lineWidth = 2;
    this.tracePolygon(ctx, gx, gy, cellSize * (0.36 + pulse * 0.03), 6, Math.PI / 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#DCFCE7";
    ctx.font = `700 ${Math.max(9, Math.round(cellSize * 0.24))}px "JetBrains Mono", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("CORE", gx, gy + 0.5);
    ctx.restore();
  }

  private drawTowers(
    ctx: CanvasRenderingContext2D,
    sim: PathForgeSimulation,
    cellSize: number,
    selectedTowerId: number | null
  ): void {
    for (const tower of sim.towers) {
      const cx = (tower.x + 0.5) * cellSize;
      const cy = (tower.y + 0.5) * cellSize;
      const isSelected = tower.id === selectedTowerId;

      if (isSelected) {
        const stats = getTowerStatsForLevel(tower.type, tower.level);
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, stats.range * cellSize, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(248, 250, 252, 0.05)";
        ctx.fill();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = "rgba(248, 250, 252, 0.5)";
        ctx.lineWidth = 1.25;
        ctx.stroke();
        ctx.restore();
      }

      // Tower base pad
      const pad = cellSize * 0.1;
      ctx.fillStyle = "#162033";
      ctx.strokeStyle = isSelected ? COLORS.white : "#475569";
      ctx.lineWidth = isSelected ? 2 : 1.2;
      ctx.fillRect(
        tower.x * cellSize + pad,
        tower.y * cellSize + pad,
        cellSize - pad * 2,
        cellSize - pad * 2
      );
      ctx.strokeRect(
        tower.x * cellSize + pad,
        tower.y * cellSize + pad,
        cellSize - pad * 2,
        cellSize - pad * 2
      );

      // Distinct geometric turret body per archetype
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tower.angle);

      if (tower.type === "pulse") {
        // Amber twin-barrel turret
        ctx.fillStyle = COLORS.pulse;
        ctx.fillRect(-cellSize * 0.18, -cellSize * 0.18, cellSize * 0.36, cellSize * 0.36);
        ctx.fillStyle = "#FDE68A";
        ctx.fillRect(cellSize * 0.06, -cellSize * 0.1, cellSize * 0.28, cellSize * 0.06);
        ctx.fillRect(cellSize * 0.06, cellSize * 0.04, cellSize * 0.28, cellSize * 0.06);
      } else if (tower.type === "cryo") {
        // Cyan hexagonal cryo prism
        ctx.fillStyle = "rgba(6, 182, 212, 0.25)";
        ctx.strokeStyle = COLORS.cryo;
        ctx.lineWidth = 2;
        this.tracePolygon(ctx, 0, 0, cellSize * 0.28, 6, 0);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#A5F3FC";
        ctx.beginPath();
        ctx.arc(0, 0, cellSize * 0.11, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Violet long-barrel Railgun spire
        ctx.fillStyle = "#4C1D95";
        ctx.strokeStyle = COLORS.railgun;
        ctx.lineWidth = 1.8;
        this.tracePolygon(ctx, 0, 0, cellSize * 0.26, 4, 0);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#DDD6FE";
        ctx.fillRect(0, -cellSize * 0.055, cellSize * 0.38, cellSize * 0.11);
      }
      ctx.restore();

      // Upgrade level pips at bottom of tower tile
      const pipSpacing = cellSize * 0.16;
      const startX = cx - ((tower.level - 1) * pipSpacing) / 2;
      const pipY = (tower.y + 0.87) * cellSize;
      ctx.fillStyle =
        tower.type === "pulse"
          ? COLORS.pulse
          : tower.type === "cryo"
            ? COLORS.cryo
            : COLORS.railgun;
      for (let i = 0; i < tower.level; i++) {
        ctx.beginPath();
        ctx.arc(startX + i * pipSpacing, pipY, Math.max(2, cellSize * 0.05), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawEnemies(
    ctx: CanvasRenderingContext2D,
    sim: PathForgeSimulation,
    cellSize: number
  ): void {
    for (const enemy of sim.enemies) {
      if (!enemy.alive) continue;
      const px = enemy.x * cellSize;
      const py = enemy.y * cellSize;
      const r = enemy.radius * cellSize;

      // Compute heading toward next waypoint for directional chevron orientation
      let angle = 0;
      if (enemy.pathIndex < enemy.path.length) {
        const wp = enemy.path[enemy.pathIndex]!;
        angle = Math.atan2(wp.y + 0.5 - enemy.y, wp.x + 0.5 - enemy.x);
      }

      // Cryo slow halo
      if (enemy.slowTimer > 0) {
        ctx.beginPath();
        ctx.arc(px, py, r * 1.32, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(6, 182, 212, 0.85)";
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(angle);

      const fillColor =
        enemy.hitFlash > 0
          ? COLORS.white
          : enemy.type === "swarm"
            ? COLORS.swarm
            : enemy.type === "vanguard"
              ? COLORS.vanguard
              : COLORS.juggernaut;

      ctx.fillStyle = fillColor;
      ctx.strokeStyle = "#090E1A";
      ctx.lineWidth = 1.5;

      if (enemy.type === "swarm") {
        // Directional chevron triangle
        ctx.beginPath();
        ctx.moveTo(r * 1.15, 0);
        ctx.lineTo(-r * 0.85, -r * 0.85);
        ctx.lineTo(-r * 0.45, 0);
        ctx.lineTo(-r * 0.85, r * 0.85);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (enemy.type === "vanguard") {
        // Armored diamond
        this.tracePolygon(ctx, 0, 0, r * 1.05, 4, 0);
        ctx.fill();
        ctx.stroke();
      } else {
        // Juggernaut heavy octagon
        this.tracePolygon(ctx, 0, 0, r * 1.05, 8, Math.PI / 8);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = "#F5D0FE";
        ctx.lineWidth = 1.5;
        this.tracePolygon(ctx, 0, 0, r * 0.56, 8, Math.PI / 8);
        ctx.stroke();
      }

      ctx.restore();

      // Health bar when damaged
      if (enemy.hp < enemy.maxHp) {
        const barW = Math.max(18, r * 2.4);
        const barH = 3.5;
        const bx = px - barW / 2;
        const by = py - r - 8;
        const hpRatio = Math.max(0, enemy.hp / enemy.maxHp);

        ctx.fillStyle = "rgba(9, 14, 26, 0.85)";
        ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
        ctx.fillStyle = hpRatio > 0.5 ? "#22C55E" : hpRatio > 0.25 ? "#F59E0B" : "#EF4444";
        ctx.fillRect(bx, by, barW * hpRatio, barH);
      }
    }
  }

  private drawProjectiles(
    ctx: CanvasRenderingContext2D,
    sim: PathForgeSimulation,
    cellSize: number
  ): void {
    for (const proj of sim.projectiles) {
      const px = proj.x * cellSize;
      const py = proj.y * cellSize;

      ctx.save();
      if (proj.towerType === "railgun") {
        const dx = proj.targetX - proj.startX;
        const dy = proj.targetY - proj.startY;
        const len = Math.max(0.001, Math.hypot(dx, dy));
        const tail = cellSize * 0.65;
        const tx = px - (dx / len) * tail;
        const ty = py - (dy / len) * tail;

        ctx.strokeStyle = COLORS.railgun;
        ctx.shadowColor = COLORS.railgun;
        ctx.shadowBlur = 10;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(px, py);
        ctx.stroke();

        ctx.fillStyle = COLORS.white;
        ctx.beginPath();
        ctx.arc(px, py, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (proj.towerType === "cryo") {
        ctx.fillStyle = COLORS.cryo;
        ctx.shadowColor = COLORS.cryo;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(3.5, cellSize * 0.11), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = "#FDE68A";
        ctx.shadowColor = COLORS.pulse;
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(2.6, cellSize * 0.085), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawHoverPreview(
    ctx: CanvasRenderingContext2D,
    sim: PathForgeSimulation,
    cellSize: number,
    opts: RenderFrameOptions
  ): void {
    const cell = opts.hoverCell!;
    const px = cell.x * cellSize;
    const py = cell.y * cellSize;

    if (opts.editorMode) {
      ctx.save();
      ctx.strokeStyle = "#38BDF8";
      ctx.fillStyle = "rgba(56, 189, 248, 0.14)";
      ctx.lineWidth = 2;
      ctx.fillRect(px + 1, py + 1, cellSize - 2, cellSize - 2);
      ctx.strokeRect(px + 1, py + 1, cellSize - 2, cellSize - 2);
      ctx.restore();
      return;
    }

    if (!opts.selectedTowerTool) {
      ctx.save();
      ctx.strokeStyle = "rgba(148, 163, 184, 0.55)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 1, py + 1, cellSize - 2, cellSize - 2);
      ctx.restore();
      return;
    }

    const check = sim.canPlaceTower(cell.x, cell.y, opts.selectedTowerTool);
    const cfg = TOWER_CONFIGS[opts.selectedTowerTool];
    const cx = px + cellSize / 2;
    const cy = py + cellSize / 2;

    ctx.save();
    // Range preview circle
    ctx.beginPath();
    ctx.arc(cx, cy, cfg.range * cellSize, 0, Math.PI * 2);
    ctx.fillStyle = check.ok ? "rgba(34, 197, 94, 0.07)" : "rgba(239, 68, 68, 0.07)";
    ctx.fill();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = check.ok ? "rgba(34, 197, 94, 0.65)" : "rgba(239, 68, 68, 0.7)";
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.setLineDash([]);

    // Tile highlight
    ctx.fillStyle = check.ok ? "rgba(34, 197, 94, 0.22)" : "rgba(239, 68, 68, 0.22)";
    ctx.strokeStyle = check.ok ? "#22C55E" : "#EF4444";
    ctx.lineWidth = 2;
    ctx.fillRect(px + 1.5, py + 1.5, cellSize - 3, cellSize - 3);
    ctx.strokeRect(px + 1.5, py + 1.5, cellSize - 3, cellSize - 3);

    // Compact placement label
    const label = check.ok ? `${cfg.cost}g` : check.reason?.includes("blocked") ? "BLOCKED" : check.reason?.includes("Need") ? `${cfg.cost}g!` : "X";
    ctx.font = `700 ${Math.max(9, Math.round(cellSize * 0.22))}px "JetBrains Mono", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = check.ok ? "#DCFCE7" : "#FEE2E2";
    ctx.fillText(label, cx, cy);
    ctx.restore();
  }

  private tracePolygon(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    sides: number,
    rotation: number
  ): void {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = rotation + (i * Math.PI * 2) / sides;
      const x = cx + Math.cos(a) * radius;
      const y = cy + Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }
}

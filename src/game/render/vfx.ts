import { ObjectPool } from "../core/pool";
import type { SimEvent, TowerType } from "../core/types";

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface RingWave {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

interface FloatingLabel {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

const TOWER_COLORS: Record<TowerType, string> = {
  pulse: "#F59E0B",
  cryo: "#06B6D4",
  railgun: "#A78BFA",
};

export class VfxManager {
  private readonly particlePool: ObjectPool<Particle>;
  private readonly ringPool: ObjectPool<RingWave>;
  private readonly textPool: ObjectPool<FloatingLabel>;

  private readonly particles: Particle[] = [];
  private readonly rings: RingWave[] = [];
  private readonly labels: FloatingLabel[] = [];

  private shakeMagnitude = 0;
  private shakePhase = 0;
  private seedState = 0x517cc1b7;

  constructor() {
    this.particlePool = new ObjectPool<Particle>(
      () => ({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 0.3,
        size: 2,
        color: "#F8FAFC",
      }),
      (p) => {
        p.active = false;
      },
      160,
      400
    );

    this.ringPool = new ObjectPool<RingWave>(
      () => ({
        active: false,
        x: 0,
        y: 0,
        radius: 0,
        maxRadius: 1,
        life: 0,
        maxLife: 0.3,
        color: "#38BDF8",
      }),
      (r) => {
        r.active = false;
      },
      24,
      64
    );

    this.textPool = new ObjectPool<FloatingLabel>(
      () => ({
        active: false,
        x: 0,
        y: 0,
        vy: -0.9,
        text: "",
        color: "#F8FAFC",
        life: 0,
        maxLife: 0.6,
      }),
      (t) => {
        t.active = false;
        t.text = "";
      },
      32,
      100
    );
  }

  clear(): void {
    for (const p of this.particles) this.particlePool.release(p);
    this.particles.length = 0;
    for (const r of this.rings) this.ringPool.release(r);
    this.rings.length = 0;
    for (const t of this.labels) this.textPool.release(t);
    this.labels.length = 0;
    this.shakeMagnitude = 0;
  }

  ingestEvents(events: readonly SimEvent[], reducedMotion: boolean): void {
    const density = reducedMotion ? 0.45 : 1;

    for (const ev of events) {
      switch (ev.type) {
        case "TOWER_FIRED": {
          if (ev.towerType === "railgun") {
            this.spawnBurst(ev.fromX, ev.fromY, Math.round(5 * density), "#DDD6FE", 2.4, 0.22);
          }
          break;
        }
        case "ENEMY_HIT": {
          const color = TOWER_COLORS[ev.towerType];
          this.spawnBurst(ev.x, ev.y, Math.max(2, Math.round(4 * density)), color, 2.2, 0.25);
          if (ev.towerType === "cryo") {
            this.spawnRing(ev.x, ev.y, 1.35, "#06B6D4", 0.32);
          }
          break;
        }
        case "ENEMY_KILLED": {
          const count = ev.enemyType === "juggernaut" ? 18 : ev.enemyType === "vanguard" ? 10 : 7;
          const color =
            ev.enemyType === "juggernaut"
              ? "#C084FC"
              : ev.enemyType === "vanguard"
                ? "#F97316"
                : "#FB7185";
          this.spawnBurst(ev.x, ev.y, Math.max(3, Math.round(count * density)), color, 3.6, 0.42);
          this.spawnLabel(ev.x, ev.y - 0.2, `+${ev.reward}g`, "#FBBF24");
          if (ev.enemyType === "juggernaut") {
            this.spawnRing(ev.x, ev.y, 1.8, "#C084FC", 0.42);
            if (!reducedMotion) {
              this.shakeMagnitude = Math.max(this.shakeMagnitude, 4.5);
            }
          }
          break;
        }
        case "ENEMY_LEAKED": {
          this.spawnRing(ev.x, ev.y, 2.1, "#EF4444", 0.45);
          this.spawnBurst(ev.x, ev.y, Math.max(4, Math.round(14 * density)), "#EF4444", 3.8, 0.45);
          this.spawnLabel(ev.x, ev.y - 0.3, `-${ev.livesLost} HP`, "#EF4444");
          if (!reducedMotion) {
            this.shakeMagnitude = Math.max(this.shakeMagnitude, 7.5);
          }
          break;
        }
        case "TOWER_PLACED": {
          this.spawnRing(ev.x + 0.5, ev.y + 0.5, 0.85, "#22C55E", 0.28);
          break;
        }
        case "TOWER_UPGRADED": {
          this.spawnRing(ev.x + 0.5, ev.y + 0.5, 1.0, "#F59E0B", 0.34);
          this.spawnLabel(ev.x + 0.5, ev.y + 0.1, `LV ${ev.level}`, "#FDE68A");
          break;
        }
        case "TOWER_SOLD": {
          this.spawnLabel(ev.x + 0.5, ev.y + 0.2, `+${ev.refund}g`, "#86EFAC");
          break;
        }
        case "TOWER_REJECTED": {
          this.spawnRing(ev.x + 0.5, ev.y + 0.5, 0.65, "#EF4444", 0.26);
          break;
        }
        default:
          break;
      }
    }
  }

  getShakeOffset(reducedMotion: boolean): { x: number; y: number } {
    if (reducedMotion || this.shakeMagnitude < 0.2) {
      return { x: 0, y: 0 };
    }
    return {
      x: Math.sin(this.shakePhase * 37) * this.shakeMagnitude,
      y: Math.cos(this.shakePhase * 29) * this.shakeMagnitude * 0.75,
    };
  }

  updateAndRender(
    ctx: CanvasRenderingContext2D,
    gridWidth: number,
    gridHeight: number,
    cssWidth: number,
    cssHeight: number,
    dpr: number,
    dt: number,
    reducedMotion: boolean
  ): void {
    // Decay screen shake smoothly
    if (this.shakeMagnitude > 0) {
      this.shakePhase += dt;
      this.shakeMagnitude *= Math.pow(0.015, dt);
      if (this.shakeMagnitude < 0.15) this.shakeMagnitude = 0;
    }

    if (this.particles.length === 0 && this.rings.length === 0 && this.labels.length === 0) {
      return;
    }

    const cellSize = Math.min(cssWidth / gridWidth, cssHeight / gridHeight);
    const boardW = cellSize * gridWidth;
    const boardH = cellSize * gridHeight;
    const offsetX = Math.floor((cssWidth - boardW) / 2);
    const offsetY = Math.floor((cssHeight - boardH) / 2);
    const shake = this.getShakeOffset(reducedMotion);

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.translate(offsetX + shake.x, offsetY + shake.y);

    // 1. Shockwave rings
    let rWrite = 0;
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i]!;
      r.life -= dt;
      if (r.life <= 0) {
        this.ringPool.release(r);
        continue;
      }
      const progress = 1 - r.life / r.maxLife;
      const radius = (0.2 + progress * (r.maxRadius - 0.2)) * cellSize;
      ctx.globalAlpha = (1 - progress) * 0.75;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x * cellSize, r.y * cellSize, radius, 0, Math.PI * 2);
      ctx.stroke();
      this.rings[rWrite++] = r;
    }
    this.rings.length = rWrite;

    // 2. Pooled particles
    let pWrite = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i]!;
      p.life -= dt;
      if (p.life <= 0) {
        this.particlePool.release(p);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;

      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      const px = p.x * cellSize;
      const py = p.y * cellSize;
      ctx.fillRect(px - p.size / 2, py - p.size / 2, p.size, p.size);
      this.particles[pWrite++] = p;
    }
    this.particles.length = pWrite;

    // 3. Floating combat labels
    let tWrite = 0;
    ctx.font = `700 ${Math.max(10, Math.round(cellSize * 0.26))}px "JetBrains Mono", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < this.labels.length; i++) {
      const l = this.labels[i]!;
      l.life -= dt;
      if (l.life <= 0) {
        this.textPool.release(l);
        continue;
      }
      l.y += l.vy * dt;
      ctx.globalAlpha = Math.min(1, (l.life / l.maxLife) * 1.4);
      ctx.fillStyle = l.color;
      ctx.fillText(l.text, l.x * cellSize, l.y * cellSize);
      this.labels[tWrite++] = l;
    }
    this.labels.length = tWrite;

    ctx.restore();
  }

  private fastRand(): number {
    this.seedState = (this.seedState * 1664525 + 1013904223) >>> 0;
    return this.seedState / 4294967296;
  }

  private spawnBurst(
    x: number,
    y: number,
    count: number,
    color: string,
    speed: number,
    maxLife: number
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particlePool.acquire();
      const angle = this.fastRand() * Math.PI * 2;
      const mag = (0.35 + this.fastRand() * 0.85) * speed;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * mag;
      p.vy = Math.sin(angle) * mag;
      p.maxLife = maxLife * (0.7 + this.fastRand() * 0.5);
      p.life = p.maxLife;
      p.size = 2.2 + this.fastRand() * 2.5;
      p.color = color;
      this.particles.push(p);
    }
  }

  private spawnRing(
    x: number,
    y: number,
    maxRadius: number,
    color: string,
    maxLife: number
  ): void {
    const r = this.ringPool.acquire();
    r.active = true;
    r.x = x;
    r.y = y;
    r.radius = 0.2;
    r.maxRadius = maxRadius;
    r.maxLife = maxLife;
    r.life = maxLife;
    r.color = color;
    this.rings.push(r);
  }

  private spawnLabel(x: number, y: number, text: string, color: string): void {
    const l = this.textPool.acquire();
    l.active = true;
    l.x = x;
    l.y = y;
    l.vy = -0.85;
    l.text = text;
    l.color = color;
    l.maxLife = 0.65;
    l.life = 0.65;
    this.labels.push(l);
  }
}

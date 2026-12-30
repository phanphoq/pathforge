import { FIXED_DT, MAX_FRAME_DT } from "../core/config";
import type { PathForgeSimulation } from "../core/simulation";
import type { HudSnapshot, SimEvent } from "../core/types";
import { CanvasRenderer, type RenderFrameOptions } from "./canvasRenderer";

export interface GameLoopCallbacks {
  getRenderOptions: (elapsedSec: number) => RenderFrameOptions;
  onHudUpdate: (snapshot: HudSnapshot, fps: number) => void;
  onSimEvents?: (events: SimEvent[]) => void;
  onAfterRender?: (
    ctx: CanvasRenderingContext2D,
    sim: PathForgeSimulation,
    cssWidth: number,
    cssHeight: number,
    dpr: number,
    dt: number
  ) => void;
}

const HUD_PUSH_INTERVAL_MS = 85; // ~12 Hz React updates — zero 60fps React thrashing

export class GameLoop {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly renderer: CanvasRenderer;
  private readonly callbacks: GameLoopCallbacks;

  private sim: PathForgeSimulation;
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private accumulator = 0;
  private elapsedSec = 0;
  private lastHudPush = 0;

  private fpsFrameCount = 0;
  private fpsSampleStart = 0;
  private currentFps = 60;

  private cssWidth = 800;
  private cssHeight = 480;
  private dpr = 1;

  constructor(
    canvas: HTMLCanvasElement,
    sim: PathForgeSimulation,
    callbacks: GameLoopCallbacks
  ) {
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Could not initialize 2D canvas context");
    }
    this.canvas = canvas;
    this.ctx = ctx;
    this.sim = sim;
    this.renderer = new CanvasRenderer();
    this.callbacks = callbacks;
  }

  setSimulation(sim: PathForgeSimulation): void {
    this.sim = sim;
    this.accumulator = 0;
    this.renderer.invalidateCache();
    this.pushHudNow();
  }

  invalidateStaticCache(): void {
    this.renderer.invalidateCache();
  }

  resize(cssWidth: number, cssHeight: number): void {
    this.cssWidth = Math.max(240, Math.floor(cssWidth));
    this.cssHeight = Math.max(160, Math.floor(cssHeight));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);

    this.canvas.width = Math.round(this.cssWidth * this.dpr);
    this.canvas.height = Math.round(this.cssHeight * this.dpr);
    this.canvas.style.width = `${this.cssWidth}px`;
    this.canvas.style.height = `${this.cssHeight}px`;
    this.renderer.invalidateCache();
  }

  screenToGrid(localX: number, localY: number) {
    return this.renderer.screenToGrid(
      localX,
      localY,
      this.cssWidth,
      this.cssHeight,
      this.sim.grid.width,
      this.sim.grid.height
    );
  }

  pushHudNow(): void {
    this.lastHudPush = performance.now();
    this.callbacks.onHudUpdate(this.sim.getHudSnapshot(), this.currentFps);
  }

  start(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    this.fpsSampleStart = this.lastTimestamp;
    this.fpsFrameCount = 0;
    this.pushHudNow();
    this.rafId = requestAnimationFrame(this.frame);
  }

  stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private readonly frame = (now: number): void => {
    const rawDt = Math.max(0, (now - this.lastTimestamp) / 1000);
    this.lastTimestamp = now;
    const clampedDt = Math.min(MAX_FRAME_DT, rawDt);
    this.elapsedSec += clampedDt;

    // Rolling FPS meter updated every 300ms
    this.fpsFrameCount++;
    if (now - this.fpsSampleStart >= 300) {
      this.currentFps = Math.round((this.fpsFrameCount * 1000) / (now - this.fpsSampleStart));
      this.fpsFrameCount = 0;
      this.fpsSampleStart = now;
    }

    // Fixed-timestep simulation ticks (1x or 2x speed)
    this.accumulator += clampedDt * this.sim.speed;
    let discreteEventFired = false;

    let maxSteps = 8;
    while (this.accumulator >= FIXED_DT && maxSteps > 0) {
      const events = this.sim.step();
      if (events.length > 0) {
        this.callbacks.onSimEvents?.(events);
        for (const ev of events) {
          if (
            ev.type === "WAVE_CLEARED" ||
            ev.type === "ENEMY_LEAKED" ||
            ev.type === "GAME_WON" ||
            ev.type === "GAME_LOST"
          ) {
            discreteEventFired = true;
          }
        }
      }
      this.accumulator -= FIXED_DT;
      maxSteps--;
    }

    // Render 60 FPS Canvas frame
    const renderOpts = this.callbacks.getRenderOptions(this.elapsedSec);
    this.renderer.render(
      this.ctx,
      this.sim,
      this.cssWidth,
      this.cssHeight,
      this.dpr,
      renderOpts
    );

    if (this.callbacks.onAfterRender) {
      this.callbacks.onAfterRender(
        this.ctx,
        this.sim,
        this.cssWidth,
        this.cssHeight,
        this.dpr,
        clampedDt
      );
    }

    if (discreteEventFired || now - this.lastHudPush >= HUD_PUSH_INTERVAL_MS) {
      this.lastHudPush = now;
      this.callbacks.onHudUpdate(this.sim.getHudSnapshot(), this.currentFps);
    }

    this.rafId = requestAnimationFrame(this.frame);
  };
}

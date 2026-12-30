import type { SimEvent } from "../core/types";

/**
 * Lightweight zero-asset procedural Web Audio API synthesizer.
 * AudioContext is lazily created & unlocked on first user gesture.
 */
export class ProceduralAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private readonly lastPlayed = new Map<string, number>();

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  unlock(): void {
    if (this.muted || typeof window === "undefined") return;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        this.ctx = new AudioCtor();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
  }

  playEvents(events: readonly SimEvent[]): void {
    if (this.muted || events.length === 0) return;

    for (const ev of events) {
      switch (ev.type) {
        case "TOWER_FIRED":
          if (ev.towerType === "pulse") {
            this.playTone("pulse", "triangle", 520, 260, 0.045, 0.045, 55);
          } else if (ev.towerType === "cryo") {
            this.playTone("cryo", "sine", 860, 420, 0.09, 0.05, 85);
          } else {
            this.playTone("railgun", "sawtooth", 210, 62, 0.14, 0.07, 110);
          }
          break;
        case "ENEMY_KILLED":
          this.playTone("kill", "sine", 460, 690, 0.065, 0.05, 65);
          break;
        case "ENEMY_LEAKED":
          this.playTone("leak", "sawtooth", 140, 68, 0.18, 0.09, 100);
          break;
        case "TOWER_PLACED":
          this.playTone("place", "sine", 340, 560, 0.055, 0.07, 40);
          break;
        case "TOWER_UPGRADED":
          this.playChord("upgrade", [523.25, 783.99], 0.12, 0.065);
          break;
        case "TOWER_SOLD":
          this.playTone("sell", "triangle", 620, 360, 0.08, 0.06, 50);
          break;
        case "TOWER_REJECTED":
          this.playTone("reject", "square", 155, 115, 0.09, 0.045, 80);
          break;
        case "WAVE_STARTED":
          this.playTone("waveStart", "triangle", 330, 660, 0.16, 0.07, 120);
          break;
        case "WAVE_CLEARED":
        case "GAME_WON":
          this.playChord("clear", [523.25, 659.25, 783.99], 0.18, 0.065);
          break;
        case "GAME_LOST":
          this.playChord("loss", [246.94, 196.0, 146.83], 0.28, 0.08);
          break;
        default:
          break;
      }
    }
  }

  private canPlay(key: string, minIntervalMs: number): boolean {
    const now = performance.now();
    const prev = this.lastPlayed.get(key) ?? 0;
    if (now - prev < minIntervalMs) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  private playTone(
    key: string,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    durationSec: number,
    volume: number,
    minIntervalMs: number
  ): void {
    if (!this.canPlay(key, minIntervalMs)) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + durationSec);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.01);
  }

  private playChord(key: string, freqs: readonly number[], durationSec: number, volume: number): void {
    if (!this.canPlay(key, 120)) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;

    const now = ctx.currentTime;
    freqs.forEach((freq, i) => {
      const start = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + durationSec);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + durationSec + 0.01);
    });
  }
}

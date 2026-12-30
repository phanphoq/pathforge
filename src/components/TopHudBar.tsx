"use client";

import {
  Coins,
  FastForward,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Wrench,
} from "lucide-react";
import type { HudSnapshot } from "@/game/core/types";

interface TopHudBarProps {
  hud: HudSnapshot;
  muted?: boolean;
  editorMode?: boolean;
  onTogglePause: () => void;
  onToggleSpeed: () => void;
  onRestart: () => void;
  onToggleMute?: () => void;
  onToggleEditor?: () => void;
  showEditorButton?: boolean;
}

export function TopHudBar({
  hud,
  muted = false,
  editorMode = false,
  onTogglePause,
  onToggleSpeed,
  onRestart,
  onToggleMute,
  onToggleEditor,
  showEditorButton = false,
}: TopHudBarProps) {
  const hpPercent = Math.round((hud.lives / Math.max(1, hud.maxLives)) * 100);
  const hpTone =
    hpPercent > 50 ? "text-[#22c55e]" : hpPercent > 25 ? "text-[#f59e0b]" : "text-[#ef4444]";

  return (
    <header className="h-13 shrink-0 border-b border-[var(--color-border)] bg-[var(--color-card)] px-3 sm:px-4 flex items-center justify-between gap-2 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {/* Brand & Map */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#22c55e]/40 bg-[#22c55e]/12 text-[#22c55e]">
          <Shield className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="leading-tight">
          <div className="flex items-center gap-2">
            <span className="font-bold tracking-tight text-sm text-[var(--color-foreground)]">
              PathForge
            </span>
            <span className="hidden md:inline-block rounded border border-[var(--color-border)] bg-[var(--color-muted)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--color-muted-foreground)]">
              {hud.mapName}
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 font-mono text-[11px] text-[var(--color-muted-foreground)]">
            <Sparkles className="h-3 w-3 text-[#38bdf8]" aria-hidden="true" />
            <span>SEED {hud.seed}</span>
          </div>
        </div>
      </div>

      {/* Live Telemetry Strip */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0 font-mono text-xs sm:text-sm tabular-nums">
        <div
          className="flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-1"
          title="Current Wave"
        >
          <span className="text-[11px] uppercase text-[var(--color-muted-foreground)]">Wave</span>
          <span className="font-semibold text-[var(--color-foreground)]">
            {hud.wave}
            {hud.endless ? "∞" : `/${hud.totalWaves}`}
          </span>
        </div>

        <div
          className="flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-1"
          title="Available Gold"
        >
          <Coins className="h-3.5 w-3.5 text-[#f59e0b]" aria-hidden="true" />
          <span className="font-semibold text-[#fbbf24]">{hud.gold}</span>
        </div>

        <div
          className="flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-1"
          title="Core Nexus Integrity"
        >
          <Heart className={`h-3.5 w-3.5 ${hpTone}`} aria-hidden="true" />
          <span className={`font-semibold ${hpTone}`}>
            {hud.lives}/{hud.maxLives}
          </span>
        </div>

        <div
          className="hidden sm:flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-1"
          title="Run Score"
        >
          <Trophy className="h-3.5 w-3.5 text-[#a78bfa]" aria-hidden="true" />
          <span className="font-semibold text-[var(--color-foreground)]">{hud.score}</span>
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-1.5 shrink-0">
        {showEditorButton && onToggleEditor && (
          <button
            type="button"
            onClick={onToggleEditor}
            className={`cursor-pointer inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors ${
              editorMode
                ? "border-[#38bdf8] bg-[#38bdf8]/15 text-[#e0f2fe]"
                : "border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-foreground)] hover:border-[var(--color-border-strong)]"
            }`}
            aria-label="Toggle Map Editor"
          >
            <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden lg:inline">{editorMode ? "Exit Editor" : "Map Editor"}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleSpeed}
          aria-label={`Simulation speed ${hud.speed}x`}
          className={`cursor-pointer inline-flex h-9 min-w-[44px] items-center justify-center gap-1 rounded-md border px-2 font-mono text-xs font-semibold transition-colors ${
            hud.speed === 2
              ? "border-[#22c55e] bg-[#22c55e]/15 text-[#86efac]"
              : "border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-foreground)] hover:border-[var(--color-border-strong)]"
          }`}
        >
          <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
          {hud.speed}x
        </button>

        <button
          type="button"
          onClick={onTogglePause}
          disabled={hud.status === "ready" || hud.status === "won" || hud.status === "lost"}
          aria-label={hud.status === "paused" ? "Resume simulation" : "Pause simulation"}
          className="cursor-pointer inline-flex h-9 w-9 items-center justify-center rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-foreground)] hover:border-[var(--color-border-strong)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          {hud.status === "paused" ? (
            <Play className="h-4 w-4 text-[#22c55e]" aria-hidden="true" />
          ) : (
            <Pause className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        {onToggleMute && (
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? "Unmute sound effects" : "Mute sound effects"}
            className="cursor-pointer inline-flex h-9 w-9 items-center justify-center rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-foreground)] hover:border-[var(--color-border-strong)] transition-colors"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-[var(--color-muted-foreground)]" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4 text-[#38bdf8]" aria-hidden="true" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onRestart}
          aria-label="Restart run"
          title="Restart run (same map & seed)"
          className="cursor-pointer inline-flex h-9 w-9 items-center justify-center rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-foreground)] hover:border-[var(--color-border-strong)] transition-colors"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}

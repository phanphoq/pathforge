"use client";

import { Crosshair, Play, Snowflake, Zap } from "lucide-react";
import { TOWER_LIST } from "@/game/core/config";
import type { HudSnapshot, TowerType } from "@/game/core/types";

interface TowerDockProps {
  hud: HudSnapshot;
  selectedTool: TowerType | null;
  onSelectTool: (tool: TowerType | null) => void;
  onStartWave: () => void;
}

const TOWER_STYLES: Record<TowerType, { color: string; border: string; Icon: typeof Zap }> = {
  pulse: {
    color: "text-[#f59e0b]",
    border: "border-[#f59e0b] bg-[#f59e0b]/12",
    Icon: Zap,
  },
  cryo: {
    color: "text-[#06b6d4]",
    border: "border-[#06b6d4] bg-[#06b6d4]/12",
    Icon: Snowflake,
  },
  railgun: {
    color: "text-[#a78bfa]",
    border: "border-[#a78bfa] bg-[#a78bfa]/12",
    Icon: Crosshair,
  },
};

export function TowerDock({
  hud,
  selectedTool,
  onSelectTool,
  onStartWave,
}: TowerDockProps) {
  const canStartWave =
    !hud.waveActive &&
    hud.status !== "won" &&
    hud.status !== "lost" &&
    hud.status !== "paused" &&
    (hud.endless || hud.wave < hud.totalWaves);

  return (
    <footer className="shrink-0 border-t border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
      {/* Tower Selector Cards (min 44px touch targets) */}
      <div className="flex items-center gap-2 flex-1 min-w-0">
        {TOWER_LIST.map((tower) => {
          const style = TOWER_STYLES[tower.type];
          const Icon = style.Icon;
          const active = selectedTool === tower.type;
          const affordable = hud.gold >= tower.cost;

          return (
            <button
              key={tower.type}
              type="button"
              onClick={() => onSelectTool(active ? null : tower.type)}
              className={`cursor-pointer min-h-[48px] flex-1 sm:flex-initial sm:min-w-[148px] rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                active
                  ? style.border
                  : "border-[var(--color-border)] bg-[var(--color-background)] hover:border-[var(--color-border-strong)]"
              } ${!affordable ? "opacity-55" : ""}`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-foreground)]">
                  <Icon className={`h-3.5 w-3.5 ${style.color}`} aria-hidden="true" />
                  {tower.shortLabel}
                </span>
                <span className="font-mono text-xs font-bold tabular-nums text-[#fbbf24]">
                  {tower.cost}g
                </span>
              </div>
              <div className="mt-0.5 flex items-center justify-between font-mono text-[10px] text-[var(--color-muted-foreground)]">
                <span>
                  DMG {tower.damage} · RNG {tower.range}
                </span>
                <span className="hidden sm:inline rounded bg-[var(--color-muted)] px-1">
                  {tower.hotkey}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Wave Trigger CTA */}
      <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
        {hud.waveActive ? (
          <div className="h-12 w-full sm:w-auto sm:min-w-[184px] rounded-lg border border-[#38bdf8]/40 bg-[#38bdf8]/10 px-4 flex items-center justify-between sm:justify-center gap-2 font-mono text-xs font-semibold tabular-nums text-[#bae6fd]">
            <span>WAVE {hud.wave} ACTIVE</span>
            <span className="rounded bg-[#090e1a] px-2 py-0.5 text-[#38bdf8]">
              {hud.activeEnemyCount + hud.remainingSpawns} left
            </span>
          </div>
        ) : (
          <button
            type="button"
            disabled={!canStartWave}
            onClick={onStartWave}
            className="cursor-pointer h-12 w-full sm:w-auto sm:min-w-[184px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#22c55e] px-4 font-semibold text-sm text-[#0f172a] hover:bg-[#16a34a] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            <span>Start Wave {hud.wave + 1}</span>
            <span className="hidden sm:inline font-mono text-[11px] opacity-75">[Space]</span>
          </button>
        )}
      </div>
    </footer>
  );
}

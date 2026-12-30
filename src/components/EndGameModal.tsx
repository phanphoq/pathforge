"use client";

import { Infinity as InfinityIcon, RotateCcw, Share2, Skull, Trophy } from "lucide-react";
import type { HudSnapshot } from "@/game/core/types";

interface EndGameModalProps {
  hud: HudSnapshot;
  onReplaySameSeed: () => void;
  onEnableEndless: () => void;
  onCopyShareUrl?: () => void;
}

export function EndGameModal({
  hud,
  onReplaySameSeed,
  onEnableEndless,
  onCopyShareUrl,
}: EndGameModalProps) {
  if (hud.status !== "won" && hud.status !== "lost") return null;

  const won = hud.status === "won";

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-[#090e1a]/78 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="endgame-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-card)] p-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-11 w-11 items-center justify-center rounded-lg border ${
              won
                ? "border-[#22c55e]/50 bg-[#22c55e]/15 text-[#22c55e]"
                : "border-[#ef4444]/50 bg-[#ef4444]/15 text-[#ef4444]"
            }`}
          >
            {won ? (
              <Trophy className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Skull className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div>
            <h2
              id="endgame-title"
              className="text-xl font-bold text-[var(--color-foreground)]"
            >
              {won ? "Core Defended — Victory" : "Core Breached — Defeat"}
            </h2>
            <p className="font-mono text-xs text-[var(--color-muted-foreground)]">
              {hud.mapName} · SEED {hud.seed}
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2 font-mono tabular-nums">
          <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] p-3 text-center">
            <div className="text-[10px] uppercase text-[var(--color-muted-foreground)]">Score</div>
            <div className="mt-0.5 text-lg font-bold text-[#a78bfa]">{hud.score}</div>
          </div>
          <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] p-3 text-center">
            <div className="text-[10px] uppercase text-[var(--color-muted-foreground)]">Wave</div>
            <div className="mt-0.5 text-lg font-bold text-[var(--color-foreground)]">
              {hud.wave}/{hud.totalWaves}
            </div>
          </div>
          <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] p-3 text-center">
            <div className="text-[10px] uppercase text-[var(--color-muted-foreground)]">Lives</div>
            <div className="mt-0.5 text-lg font-bold text-[#22c55e]">{hud.lives}</div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2">
          {won && (
            <button
              type="button"
              onClick={onEnableEndless}
              className="cursor-pointer h-11 inline-flex items-center justify-center gap-2 rounded-lg bg-[#22c55e] px-4 text-sm font-semibold text-[#0f172a] hover:bg-[#16a34a] transition-colors"
            >
              <InfinityIcon className="h-4 w-4" aria-hidden="true" />
              Continue Endless SeedRun
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onReplaySameSeed}
              className="cursor-pointer h-10 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] px-3 text-xs font-semibold text-[var(--color-foreground)] hover:border-[#22c55e] transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry Seed
            </button>
            {onCopyShareUrl && (
              <button
                type="button"
                onClick={onCopyShareUrl}
                className="cursor-pointer h-10 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] px-3 text-xs font-semibold text-[var(--color-foreground)] hover:border-[#38bdf8] transition-colors"
              >
                <Share2 className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
                Share Map + Seed
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import { Dices, Map, Play, Shield, Wrench } from "lucide-react";
import type { MapDefinition } from "@/game/core/types";

interface StartOverlayProps {
  presets: readonly MapDefinition[];
  selectedPresetId: string;
  seedInput: string;
  bestScore?: number | null;
  onSelectPreset: (id: string) => void;
  onSeedChange: (seed: string) => void;
  onRandomizeSeed: () => void;
  onPlayInstantly: () => void;
  onOpenEditor?: () => void;
}

export function StartOverlay({
  presets,
  selectedPresetId,
  seedInput,
  bestScore,
  onSelectPreset,
  onSeedChange,
  onRandomizeSeed,
  onPlayInstantly,
  onOpenEditor,
}: StartOverlayProps) {
  const activePreset = presets.find((p) => p.id === selectedPresetId) ?? presets[0]!;

  return (
    <div
      className="absolute inset-0 z-20 flex items-center justify-center bg-[#090e1a]/72 backdrop-blur-[3px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pathforge-start-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-card)]/96 p-5 sm:p-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#22c55e]/50 bg-[#22c55e]/15 text-[#22c55e]">
            <Shield className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1
              id="pathforge-start-title"
              className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--color-foreground)]"
            >
              PathForge
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-muted-foreground)]">
              Mazing Tower Defense · Live A*, Dijkstra &amp; BFS Visualizer
            </p>
          </div>
        </div>

        {/* Preset Map Selector */}
        <div className="mt-5">
          <div className="flex items-center justify-between mb-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
              <Map className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
              Arena Preset
            </label>
            {typeof bestScore === "number" && bestScore > 0 && (
              <span className="font-mono text-xs text-[#a78bfa] tabular-nums">
                Best: {bestScore}
              </span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {presets.map((preset) => {
              const selected = preset.id === selectedPresetId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPreset(preset.id)}
                  className={`cursor-pointer rounded-lg border px-2.5 py-2 text-left transition-colors ${
                    selected
                      ? "border-[#22c55e] bg-[#22c55e]/12 text-[var(--color-foreground)]"
                      : "border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
                  }`}
                >
                  <div className="text-xs font-semibold truncate">{preset.name}</div>
                  <div className="mt-0.5 font-mono text-[10px] opacity-75">
                    {preset.width}×{preset.height}
                  </div>
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-[var(--color-muted-foreground)] leading-relaxed">
            {activePreset.description}
          </p>
        </div>

        {/* SeedRun Input */}
        <div className="mt-4">
          <label
            htmlFor="seedrun-input"
            className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)] mb-1.5"
          >
            SeedRun Code (Deterministic Waves)
          </label>
          <div className="flex gap-2">
            <input
              id="seedrun-input"
              type="text"
              value={seedInput}
              onChange={(e) => onSeedChange(e.target.value)}
              maxLength={16}
              placeholder="PF-7K92"
              className="flex-1 h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 font-mono text-sm uppercase text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)]"
            />
            <button
              type="button"
              onClick={onRandomizeSeed}
              aria-label="Generate random seed"
              title="Randomize Seed"
              className="cursor-pointer h-10 w-10 shrink-0 inline-flex items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-foreground)] hover:border-[#38bdf8] transition-colors"
            >
              <Dices className="h-4 w-4 text-[#38bdf8]" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Primary 1-Click Play CTA */}
        <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={onPlayInstantly}
            className="cursor-pointer flex-1 h-11 inline-flex items-center justify-center gap-2 rounded-lg bg-[#22c55e] px-5 font-semibold text-sm text-[#0f172a] hover:bg-[#16a34a] transition-colors"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            Play Instantly
          </button>

          {onOpenEditor && (
            <button
              type="button"
              onClick={onOpenEditor}
              className="cursor-pointer h-11 inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] px-4 text-sm font-medium text-[var(--color-foreground)] hover:border-[#38bdf8] transition-colors"
            >
              <Wrench className="h-4 w-4 text-[#38bdf8]" aria-hidden="true" />
              Map Editor
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

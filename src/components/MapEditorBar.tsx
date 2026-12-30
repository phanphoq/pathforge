"use client";

import {
  AlertTriangle,
  BrickWall,
  CheckCircle2,
  Eraser,
  Flag,
  Play,
  RotateCcw,
  Share2,
  Target,
  Waves,
} from "lucide-react";
import type { MapDefinition, TileType } from "@/game/core/types";

export type EditorBrush = Extract<TileType, "wall" | "slow" | "empty" | "spawn" | "goal">;

interface MapEditorBarProps {
  brush: EditorBrush;
  pathValid: boolean;
  pathCost: number;
  presets: readonly MapDefinition[];
  onSelectBrush: (brush: EditorBrush) => void;
  onLoadPreset: (presetId: string) => void;
  onClearBoard: () => void;
  onCopyShareUrl: () => void;
  onPlayCustomMap: () => void;
}

const BRUSHES: {
  id: EditorBrush;
  label: string;
  accent: string;
  Icon: typeof BrickWall;
}[] = [
  { id: "wall", label: "Wall", accent: "border-[#94a3b8] bg-[#334155]/45 text-[#f8fafc]", Icon: BrickWall },
  { id: "slow", label: "Mud 3x", accent: "border-[#d97706] bg-[#d97706]/20 text-[#fde68a]", Icon: Waves },
  { id: "empty", label: "Erase", accent: "border-[#64748b] bg-[#1e293b] text-[#e2e8f0]", Icon: Eraser },
  { id: "spawn", label: "Spawn", accent: "border-[#f43f5e] bg-[#f43f5e]/20 text-[#ffe4e6]", Icon: Flag },
  { id: "goal", label: "Core", accent: "border-[#22c55e] bg-[#22c55e]/20 text-[#dcfce7]", Icon: Target },
];

export function MapEditorBar({
  brush,
  pathValid,
  pathCost,
  presets,
  onSelectBrush,
  onLoadPreset,
  onClearBoard,
  onCopyShareUrl,
  onPlayCustomMap,
}: MapEditorBarProps) {
  return (
    <footer className="shrink-0 border-t border-[#38bdf8]/40 bg-[var(--color-card)] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
      {/* Brushes */}
      <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Map Editor Brush">
        {BRUSHES.map(({ id, label, accent, Icon }) => {
          const active = brush === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onSelectBrush(id)}
              className={`cursor-pointer h-11 min-w-[68px] inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                active
                  ? accent
                  : "border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
            </button>
          );
        })}

        <div className="hidden xl:flex items-center gap-1 ml-1 pl-2 border-l border-[var(--color-border)]">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onLoadPreset(p.id)}
              className="cursor-pointer h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 text-[11px] text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] transition-colors"
            >
              {p.name.split(" ")[0]}
            </button>
          ))}
          <button
            type="button"
            onClick={onClearBoard}
            title="Clear all walls and mud"
            aria-label="Clear map terrain"
            className="cursor-pointer h-9 w-9 inline-flex items-center justify-center rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-muted-foreground)] hover:text-[#ef4444] transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Validation Status + Share & Play Actions */}
      <div className="flex flex-wrap items-center gap-2">
        <div
          className={`h-9 inline-flex items-center gap-1.5 rounded-md border px-2.5 font-mono text-xs tabular-nums ${
            pathValid
              ? "border-[#22c55e]/45 bg-[#22c55e]/12 text-[#86efac]"
              : "border-[#ef4444]/60 bg-[#ef4444]/15 text-[#fca5a5]"
          }`}
        >
          {pathValid ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Valid · Cost {pathCost}</span>
            </>
          ) : (
            <>
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>No Path</span>
            </>
          )}
        </div>

        <button
          type="button"
          disabled={!pathValid}
          onClick={onCopyShareUrl}
          className="cursor-pointer h-11 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#38bdf8]/60 bg-[#38bdf8]/12 px-3 text-xs font-semibold text-[#bae6fd] hover:bg-[#38bdf8]/22 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
          Share URL
        </button>

        <button
          type="button"
          disabled={!pathValid}
          onClick={onPlayCustomMap}
          className="cursor-pointer h-11 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#22c55e] px-4 text-xs sm:text-sm font-semibold text-[#0f172a] hover:bg-[#16a34a] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <Play className="h-4 w-4 fill-current" aria-hidden="true" />
          Play Map
        </button>
      </div>
    </footer>
  );
}

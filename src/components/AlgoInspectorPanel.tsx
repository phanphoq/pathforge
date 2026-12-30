"use client";

import {
  Activity,
  ArrowUpCircle,
  Cpu,
  Eye,
  GitCompare,
  Layers,
  Trash2,
  X,
} from "lucide-react";
import { getTowerStatsForLevel, SELL_REFUND_RATE, TOWER_CONFIGS } from "@/game/core/config";
import type {
  AlgorithmComparison,
  HudSnapshot,
  PathAlgorithm,
  TowerEntity,
  VisualizerMode,
} from "@/game/core/types";

interface AlgoInspectorPanelProps {
  hud: HudSnapshot;
  fps: number;
  visualizerMode: VisualizerMode;
  selectedTower: TowerEntity | null;
  comparison?: AlgorithmComparison | null;
  onSelectAlgorithm: (algo: PathAlgorithm) => void;
  onSelectVisualizer: (mode: VisualizerMode) => void;
  onCompareAlgorithms?: () => void;
  onUpgradeTower: (towerId: number) => void;
  onSellTower: (towerId: number) => void;
  onClearTowerSelection: () => void;
}

const ALGO_OPTIONS: { id: PathAlgorithm; label: string; hint: string }[] = [
  { id: "astar", label: "A*", hint: "Manhattan heuristic + Min-Heap (optimal, fewest nodes)" },
  { id: "dijkstra", label: "Dijkstra", hint: "Weighted Min-Heap (optimal, expands radially)" },
  { id: "bfs", label: "BFS", hint: "Unweighted FIFO queue (ignores 3x mud penalty)" },
];

const VIZ_OPTIONS: { id: VisualizerMode; label: string }[] = [
  { id: "heatmap", label: "Heatmap" },
  { id: "path", label: "Path" },
  { id: "off", label: "Off" },
];

export function AlgoInspectorPanel({
  hud,
  fps,
  visualizerMode,
  selectedTower,
  comparison,
  onSelectAlgorithm,
  onSelectVisualizer,
  onCompareAlgorithms,
  onUpgradeTower,
  onSellTower,
  onClearTowerSelection,
}: AlgoInspectorPanelProps) {
  const activeAlgoInfo = ALGO_OPTIONS.find((a) => a.id === hud.algorithm) ?? ALGO_OPTIONS[0]!;

  return (
    <aside className="w-full lg:w-[304px] shrink-0 border-t lg:border-t-0 lg:border-l border-[var(--color-border)] bg-[var(--color-card)] p-3 flex flex-col gap-3 overflow-y-auto">
      {/* Pathfinder Selection */}
      <section className="rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] p-3">
        <div className="flex items-center justify-between mb-2">
          <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
            <Cpu className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
            Pathfinding Engine
          </h2>
          <span className="font-mono text-[10px] text-[var(--color-muted-foreground)]">[A]</span>
        </div>

        <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Pathfinding Algorithm">
          {ALGO_OPTIONS.map((algo) => {
            const active = hud.algorithm === algo.id;
            return (
              <button
                key={algo.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onSelectAlgorithm(algo.id)}
                className={`cursor-pointer h-9 rounded-md border font-mono text-xs font-semibold transition-colors ${
                  active
                    ? "border-[#22c55e] bg-[#22c55e]/15 text-[#86efac]"
                    : "border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
                }`}
              >
                {algo.label}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
          {activeAlgoInfo.hint}
        </p>

        {/* Overlay Toggle */}
        <div className="mt-3 pt-3 border-t border-[var(--color-border)]">
          <div className="flex items-center justify-between mb-1.5">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
              <Eye className="h-3.5 w-3.5 text-[#22c55e]" aria-hidden="true" />
              Live Overlay
            </span>
            <span className="font-mono text-[10px] text-[var(--color-muted-foreground)]">[V]</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {VIZ_OPTIONS.map((viz) => {
              const active = visualizerMode === viz.id;
              return (
                <button
                  key={viz.id}
                  type="button"
                  onClick={() => onSelectVisualizer(viz.id)}
                  className={`cursor-pointer h-8 rounded-md border text-xs font-medium transition-colors ${
                    active
                      ? "border-[#38bdf8] bg-[#38bdf8]/15 text-[#bae6fd]"
                      : "border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
                  }`}
                >
                  {viz.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Live Telemetry Metrics */}
      <section className="rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] p-3">
        <div className="flex items-center justify-between mb-2">
          <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">
            <Activity className="h-3.5 w-3.5 text-[#22c55e]" aria-hidden="true" />
            Live Telemetry
          </h2>
          <span className="font-mono text-[11px] tabular-nums text-[#22c55e]">{fps} FPS</span>
        </div>

        <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
          <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-2">
            <div className="text-[10px] uppercase text-[var(--color-muted-foreground)]">Explored</div>
            <div className="text-base font-bold text-[#38bdf8]">
              {hud.pathMetrics.nodesExplored}
            </div>
          </div>
          <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-2">
            <div className="text-[10px] uppercase text-[var(--color-muted-foreground)]">Path Cost</div>
            <div className="text-base font-bold text-[#22c55e]">
              {hud.pathMetrics.totalCost}
            </div>
          </div>
          <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-2">
            <div className="text-[10px] uppercase text-[var(--color-muted-foreground)]">Solve Time</div>
            <div className="text-sm font-semibold text-[var(--color-foreground)]">
              {hud.pathMetrics.durationMs.toFixed(2)} ms
            </div>
          </div>
          <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-2">
            <div className="text-[10px] uppercase text-[var(--color-muted-foreground)]">Pool Reused</div>
            <div className="text-sm font-semibold text-[var(--color-foreground)]">
              {hud.projectilePool.reusedCount}
            </div>
          </div>
        </div>

        {onCompareAlgorithms && (
          <div className="mt-2.5">
            <button
              type="button"
              onClick={onCompareAlgorithms}
              className="cursor-pointer w-full h-9 inline-flex items-center justify-center gap-1.5 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-card)] px-3 text-xs font-medium text-[var(--color-foreground)] hover:border-[#38bdf8] hover:text-[#e0f2fe] transition-colors"
            >
              <GitCompare className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
              Compare All 3 on Current Map
            </button>

            {comparison && (
              <div className="mt-2 rounded-md border border-[var(--color-border)] bg-[var(--color-card)] overflow-hidden">
                <table className="w-full text-left font-mono text-[11px] tabular-nums">
                  <thead className="border-b border-[var(--color-border)] text-[10px] uppercase text-[var(--color-muted-foreground)]">
                    <tr>
                      <th className="px-2 py-1.5">Algo</th>
                      <th className="px-2 py-1.5 text-right">Nodes</th>
                      <th className="px-2 py-1.5 text-right">Cost</th>
                      <th className="px-2 py-1.5 text-right">ms</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(["astar", "dijkstra", "bfs"] as const).map((key) => {
                      const row = comparison[key];
                      const optimalCost = comparison.astar.totalCost;
                      const suboptimal = row.totalCost > optimalCost;
                      return (
                        <tr
                          key={key}
                          className={`border-b last:border-b-0 border-[var(--color-border)]/60 ${
                            hud.algorithm === key ? "bg-[#22c55e]/8" : ""
                          }`}
                        >
                          <td className="px-2 py-1.5 font-semibold uppercase text-[var(--color-foreground)]">
                            {key === "astar" ? "A*" : key}
                          </td>
                          <td className="px-2 py-1.5 text-right text-[#38bdf8]">
                            {row.nodesExplored}
                          </td>
                          <td
                            className={`px-2 py-1.5 text-right font-semibold ${
                              suboptimal ? "text-[#f59e0b]" : "text-[#22c55e]"
                            }`}
                          >
                            {row.totalCost}
                          </td>
                          <td className="px-2 py-1.5 text-right text-[var(--color-muted-foreground)]">
                            {row.durationMs.toFixed(2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Selected Tower Inspector OR Legend */}
      {selectedTower ? (
        <section className="rounded-lg border border-[#f59e0b]/40 bg-[var(--color-background)] p-3">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="text-xs font-semibold text-[var(--color-foreground)]">
                {TOWER_CONFIGS[selectedTower.type].name}
              </h3>
              <span className="font-mono text-[11px] text-[#f59e0b]">
                Level {selectedTower.level}/3
              </span>
            </div>
            <button
              type="button"
              onClick={onClearTowerSelection}
              aria-label="Close tower inspector"
              className="cursor-pointer p-1 rounded text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {(() => {
            const stats = getTowerStatsForLevel(selectedTower.type, selectedTower.level);
            const cfg = TOWER_CONFIGS[selectedTower.type];
            const upgradeCost =
              selectedTower.level < 3 ? cfg.upgradeCosts[selectedTower.level - 1]! : null;
            const refund = Math.round(selectedTower.totalInvested * SELL_REFUND_RATE);

            return (
              <>
                <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px] tabular-nums text-[var(--color-muted-foreground)] mb-3">
                  <div>
                    DMG <span className="text-[var(--color-foreground)] font-semibold">{stats.damage}</span>
                  </div>
                  <div>
                    RNG <span className="text-[var(--color-foreground)] font-semibold">{stats.range}</span>
                  </div>
                  <div>
                    ROF <span className="text-[var(--color-foreground)] font-semibold">{stats.fireRate}/s</span>
                  </div>
                  <div>
                    KILLS <span className="text-[var(--color-foreground)] font-semibold">{selectedTower.kills}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={upgradeCost === null || hud.gold < upgradeCost}
                    onClick={() => onUpgradeTower(selectedTower.id)}
                    className="cursor-pointer h-9 inline-flex items-center justify-center gap-1 rounded-md border border-[#22c55e]/60 bg-[#22c55e]/15 px-2 font-mono text-xs font-semibold text-[#86efac] hover:bg-[#22c55e]/25 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <ArrowUpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    {upgradeCost !== null ? `${upgradeCost}g` : "MAX"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSellTower(selectedTower.id)}
                    className="cursor-pointer h-9 inline-flex items-center justify-center gap-1 rounded-md border border-[#ef4444]/50 bg-[#ef4444]/12 px-2 font-mono text-xs font-semibold text-[#fca5a5] hover:bg-[#ef4444]/22 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    +{refund}g
                  </button>
                </div>
              </>
            );
          })()}
        </section>
      ) : (
        <section className="rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] p-3 text-[11px] text-[var(--color-muted-foreground)] space-y-1.5">
          <div className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[var(--color-foreground)]">
            <Layers className="h-3.5 w-3.5 text-[#f59e0b]" aria-hidden="true" />
            Terrain Legend
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2">
              <span className="inline-block h-3 w-3 rounded-sm bg-[#22c55e]" />
              Optimal Path
            </span>
            <span className="font-mono">Cost 1</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2">
              <span className="inline-block h-3 w-3 rounded-sm border border-[#d97706] bg-[#d97706]/30" />
              Slow Zone (Hatched)
            </span>
            <span className="font-mono text-[#fbbf24]">Cost 3</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2">
              <span className="inline-block h-3 w-3 rounded-sm bg-[#38bdf8]/40 border border-[#38bdf8]" />
              Explored Frontier
            </span>
            <span className="font-mono">Visited</span>
          </div>
        </section>
      )}
    </aside>
  );
}

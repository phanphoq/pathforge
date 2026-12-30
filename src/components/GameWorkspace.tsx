"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { decodeShareQuery } from "@/game/codec/mapCodec";
import { formatSeedFromInt, normalizeSeed } from "@/game/core/prng";
import { PathForgeSimulation } from "@/game/core/simulation";
import type {
  GridCoord,
  HudSnapshot,
  MapDefinition,
  PathAlgorithm,
  SimEvent,
  TowerEntity,
  TowerType,
  VisualizerMode,
} from "@/game/core/types";
import { getPresetById, MAP_PRESETS } from "@/game/presets/maps";
import { GameLoop } from "@/game/render/gameLoop";
import { AlgoInspectorPanel } from "./AlgoInspectorPanel";
import { EndGameModal } from "./EndGameModal";
import { StartOverlay } from "./StartOverlay";
import { TopHudBar } from "./TopHudBar";
import { TowerDock } from "./TowerDock";

const ALGO_CYCLE: readonly PathAlgorithm[] = ["astar", "dijkstra", "bfs"];
const VIZ_CYCLE: readonly VisualizerMode[] = ["heatmap", "path", "off"];

function createInitialSimulation(map: MapDefinition): PathForgeSimulation {
  return new PathForgeSimulation({
    map,
    seed: map.defaultSeed,
    algorithm: "astar",
  });
}

export function GameWorkspace() {
  const defaultPreset = MAP_PRESETS[0]!;

  const simRef = useRef<PathForgeSimulation | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const loopRef = useRef<GameLoop | null>(null);

  const [showStartOverlay, setShowStartOverlay] = useState(true);
  const [selectedPresetId, setSelectedPresetId] = useState(defaultPreset.id);
  const [activeMap, setActiveMap] = useState<MapDefinition>(defaultPreset);
  const [seedInput, setSeedInput] = useState(defaultPreset.defaultSeed);
  const [hud, setHud] = useState<HudSnapshot>(() =>
    createInitialSimulation(defaultPreset).getHudSnapshot()
  );
  const [fps, setFps] = useState(60);
  const [visualizerMode, setVisualizerMode] = useState<VisualizerMode>("heatmap");
  const [selectedTool, setSelectedTool] = useState<TowerType | null>("pulse");
  const [selectedTower, setSelectedTower] = useState<TowerEntity | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Refs synced for zero-rebind rAF rendering
  const hoverCellRef = useRef<GridCoord | null>(null);
  const visualizerModeRef = useRef<VisualizerMode>(visualizerMode);
  const selectedToolRef = useRef<TowerType | null>(selectedTool);
  const selectedTowerIdRef = useRef<number | null>(null);
  const showStartOverlayRef = useRef<boolean>(showStartOverlay);
  const reducedMotionRef = useRef<boolean>(false);
  const toastTimerRef = useRef<number | null>(null);
  const seedCounterRef = useRef<number>(104729);

  useEffect(() => {
    visualizerModeRef.current = visualizerMode;
  }, [visualizerMode]);

  useEffect(() => {
    selectedToolRef.current = selectedTool;
  }, [selectedTool]);

  useEffect(() => {
    selectedTowerIdRef.current = selectedTower ? selectedTower.id : null;
  }, [selectedTower]);

  useEffect(() => {
    showStartOverlayRef.current = showStartOverlay;
  }, [showStartOverlay]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2400);
  }, []);

  const syncSelectedTower = useCallback((towerId: number | null) => {
    if (towerId === null || !simRef.current) {
      setSelectedTower(null);
      return;
    }
    const found = simRef.current.getTowerById(towerId);
    setSelectedTower(found ? { ...found } : null);
  }, []);

  const rebuildSimulation = useCallback(
    (map: MapDefinition, seed: string, algorithm: PathAlgorithm) => {
      const nextSim = new PathForgeSimulation({ map, seed, algorithm });
      simRef.current = nextSim;
      setSelectedTower(null);
      loopRef.current?.setSimulation(nextSim);
      setHud(nextSim.getHudSnapshot());
    },
    []
  );

  const handleSimEvents = useCallback(
    (events: SimEvent[]) => {
      for (const ev of events) {
        if (ev.type === "TOWER_REJECTED") {
          showToast(ev.reason);
        } else if (ev.type === "WAVE_CLEARED") {
          showToast(`Wave ${ev.wave} cleared! +${ev.bonus}g bonus`);
        }
      }
    },
    [showToast]
  );

  // Mount Canvas GameLoop, decode URL query if present, and observe stage resize
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = media.matches;

    let initialMap = defaultPreset;
    let initialSeed = defaultPreset.defaultSeed;
    let initialAlgo: PathAlgorithm = "astar";
    let loadedFromUrl = false;
    let urlError: string | null = null;

    if (window.location.search.includes("m=")) {
      const decoded = decodeShareQuery(window.location.search);
      if (decoded.ok) {
        initialMap = {
          id: "shared-custom",
          name: "Shared Map",
          description: "Loaded from shareable URL",
          width: decoded.data.width,
          height: decoded.data.height,
          tiles: decoded.data.tiles,
          defaultSeed: decoded.data.seed,
        };
        initialSeed = decoded.data.seed;
        initialAlgo = decoded.data.algorithm;
        loadedFromUrl = true;
      } else {
        urlError = decoded.error;
      }
    }

    const sim = new PathForgeSimulation({
      map: initialMap,
      seed: initialSeed,
      algorithm: initialAlgo,
    });
    simRef.current = sim;

    const loop = new GameLoop(canvas, sim, {
      getRenderOptions: (elapsedSec) => ({
        visualizerMode: visualizerModeRef.current,
        hoverCell: hoverCellRef.current,
        selectedTowerTool: selectedToolRef.current,
        selectedTowerId: selectedTowerIdRef.current,
        ambientDemoMode: showStartOverlayRef.current,
        elapsedSec,
        reducedMotion: reducedMotionRef.current,
      }),
      onHudUpdate: (snapshot, measuredFps) => {
        setHud(snapshot);
        setFps(measuredFps);
        const selId = selectedTowerIdRef.current;
        if (selId !== null && simRef.current) {
          const t = simRef.current.getTowerById(selId);
          setSelectedTower(t ? { ...t } : null);
        }
      },
      onSimEvents: handleSimEvents,
    });

    loopRef.current = loop;
    const rect = stage.getBoundingClientRect();
    loop.resize(rect.width, rect.height);
    loop.start();

    if (loadedFromUrl) {
      queueMicrotask(() => {
        setActiveMap(initialMap);
        setSeedInput(initialSeed);
        setShowStartOverlay(false);
        showToast(`Loaded shared map · Seed ${initialSeed}`);
      });
    } else if (urlError) {
      queueMicrotask(() => {
        showToast(`Invalid share URL (${urlError}) — loaded default map`);
      });
    }

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      loop.resize(entry.contentRect.width, entry.contentRect.height);
    });
    ro.observe(stage);

    return () => {
      ro.disconnect();
      loop.stop();
      loopRef.current = null;
    };
  }, [defaultPreset, handleSimEvents, showToast]);

  const dispatchCommand = useCallback(
    (cmd: Parameters<PathForgeSimulation["dispatch"]>[0]) => {
      const sim = simRef.current;
      if (!sim) return;
      const events = sim.dispatch(cmd);
      if (events.length > 0) {
        handleSimEvents(events);
      }
      if (selectedTowerIdRef.current !== null) {
        syncSelectedTower(selectedTowerIdRef.current);
      }
      loopRef.current?.pushHudNow();
    },
    [handleSimEvents, syncSelectedTower]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (showStartOverlayRef.current) {
        if (e.key === "Enter") {
          setShowStartOverlay(false);
        }
        return;
      }

      const key = e.key.toLowerCase();
      if (key === "1") {
        setSelectedTool("pulse");
        setSelectedTower(null);
      } else if (key === "2") {
        setSelectedTool("cryo");
        setSelectedTower(null);
      } else if (key === "3") {
        setSelectedTool("railgun");
        setSelectedTower(null);
      } else if (key === "escape") {
        setSelectedTool(null);
        setSelectedTower(null);
      } else if (key === " ") {
        e.preventDefault();
        const sim = simRef.current;
        if (!sim) return;
        if (!sim.waveActive && (sim.status === "ready" || sim.status === "playing")) {
          dispatchCommand({ type: "START_WAVE" });
        } else if (sim.status === "playing" || sim.status === "paused") {
          dispatchCommand({ type: "SET_PAUSED", paused: sim.status === "playing" });
        }
      } else if (key === "v") {
        setVisualizerMode((prev) => VIZ_CYCLE[(VIZ_CYCLE.indexOf(prev) + 1) % VIZ_CYCLE.length]!);
      } else if (key === "a") {
        const sim = simRef.current;
        if (!sim) return;
        const nextAlgo = ALGO_CYCLE[(ALGO_CYCLE.indexOf(sim.algorithm) + 1) % ALGO_CYCLE.length]!;
        dispatchCommand({ type: "SET_ALGORITHM", algorithm: nextAlgo });
      } else if (key === "f") {
        const sim = simRef.current;
        if (!sim) return;
        dispatchCommand({ type: "SET_SPEED", speed: sim.speed === 1 ? 2 : 1 });
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dispatchCommand]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const loop = loopRef.current;
    const canvas = canvasRef.current;
    if (!loop || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    hoverCellRef.current = loop.screenToGrid(e.clientX - rect.left, e.clientY - rect.top);
  };

  const handlePointerLeave = () => {
    hoverCellRef.current = null;
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button === 2) {
      setSelectedTool(null);
      setSelectedTower(null);
      return;
    }

    const loop = loopRef.current;
    const canvas = canvasRef.current;
    const sim = simRef.current;
    if (!loop || !canvas || !sim) return;

    const rect = canvas.getBoundingClientRect();
    const cell = loop.screenToGrid(e.clientX - rect.left, e.clientY - rect.top);
    if (!cell) return;

    const existingTower = sim.getTowerAt(cell.x, cell.y);
    if (existingTower) {
      setSelectedTower({ ...existingTower });
      return;
    }

    if (selectedTool) {
      dispatchCommand({
        type: "PLACE_TOWER",
        x: cell.x,
        y: cell.y,
        towerType: selectedTool,
      });
    } else {
      setSelectedTower(null);
    }
  };

  const handleSelectPreset = (id: string) => {
    const preset = getPresetById(id);
    setSelectedPresetId(preset.id);
    setActiveMap(preset);
    setSeedInput(preset.defaultSeed);
    rebuildSimulation(preset, preset.defaultSeed, simRef.current?.algorithm ?? "astar");
  };

  const handleRandomizeSeed = () => {
    seedCounterRef.current = (seedCounterRef.current * 1664525 + 1013904223) >>> 0;
    const next = formatSeedFromInt(seedCounterRef.current);
    setSeedInput(next);
    rebuildSimulation(activeMap, next, simRef.current?.algorithm ?? "astar");
  };

  const handlePlayInstantly = () => {
    const normalized = normalizeSeed(seedInput);
    setSeedInput(normalized);
    if (simRef.current && simRef.current.seed !== normalized) {
      rebuildSimulation(activeMap, normalized, simRef.current.algorithm);
    }
    setShowStartOverlay(false);
  };

  const handleRestart = () => {
    rebuildSimulation(activeMap, normalizeSeed(seedInput), simRef.current?.algorithm ?? "astar");
  };

  return (
    <div className="h-dvh w-screen overflow-hidden flex flex-col bg-[var(--color-background)]">
      <TopHudBar
        hud={hud}
        onTogglePause={() =>
          dispatchCommand({ type: "SET_PAUSED", paused: hud.status !== "paused" })
        }
        onToggleSpeed={() =>
          dispatchCommand({ type: "SET_SPEED", speed: hud.speed === 1 ? 2 : 1 })
        }
        onRestart={handleRestart}
      />

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Tactical Canvas Stage */}
        <main className="relative flex-1 min-h-0 flex flex-col bg-[var(--color-canvas-bg)]">
          <div ref={stageRef} className="relative flex-1 min-h-0 p-2 sm:p-3">
            <canvas
              ref={canvasRef}
              onPointerMove={handlePointerMove}
              onPointerLeave={handlePointerLeave}
              onPointerDown={handleCanvasPointerDown}
              onContextMenu={(e) => e.preventDefault()}
              className="block w-full h-full touch-none cursor-crosshair select-none"
              aria-label="PathForge tactical tower defense arena"
            />

            {toast && (
              <div
                role="status"
                aria-live="polite"
                className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-10 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-card)]/95 px-3.5 py-1.5 font-mono text-xs text-[var(--color-foreground)] shadow-lg"
              >
                {toast}
              </div>
            )}
          </div>

          <TowerDock
            hud={hud}
            selectedTool={selectedTool}
            onSelectTool={(tool) => {
              setSelectedTool(tool);
              if (tool) setSelectedTower(null);
            }}
            onStartWave={() => dispatchCommand({ type: "START_WAVE" })}
          />

          {showStartOverlay && (
            <StartOverlay
              presets={MAP_PRESETS}
              selectedPresetId={selectedPresetId}
              seedInput={seedInput}
              onSelectPreset={handleSelectPreset}
              onSeedChange={(val) => setSeedInput(val.toUpperCase())}
              onRandomizeSeed={handleRandomizeSeed}
              onPlayInstantly={handlePlayInstantly}
            />
          )}

          <EndGameModal
            hud={hud}
            onReplaySameSeed={handleRestart}
            onEnableEndless={() => dispatchCommand({ type: "ENABLE_ENDLESS" })}
          />
        </main>

        <AlgoInspectorPanel
          hud={hud}
          fps={fps}
          visualizerMode={visualizerMode}
          selectedTower={selectedTower}
          onSelectAlgorithm={(algo) => dispatchCommand({ type: "SET_ALGORITHM", algorithm: algo })}
          onSelectVisualizer={setVisualizerMode}
          onUpgradeTower={(towerId) => dispatchCommand({ type: "UPGRADE_TOWER", towerId })}
          onSellTower={(towerId) => {
            dispatchCommand({ type: "SELL_TOWER", towerId });
            setSelectedTower(null);
          }}
          onClearTowerSelection={() => setSelectedTower(null)}
        />
      </div>
    </div>
  );
}

"use client";

import { SlidersHorizontal, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { decodeShareQuery, encodeShareQuery } from "@/game/codec/mapCodec";
import { cloneGrid, findSingleTile, setTile, toIndex, validateMapLayout } from "@/game/core/grid";
import { findPath } from "@/game/core/pathfinding";
import { formatSeedFromInt, normalizeSeed } from "@/game/core/prng";
import { PathForgeSimulation } from "@/game/core/simulation";
import type {
  AlgorithmComparison,
  GridCoord,
  GridData,
  HudSnapshot,
  MapDefinition,
  PathAlgorithm,
  SimEvent,
  TowerEntity,
  TowerType,
  VisualizerMode,
} from "@/game/core/types";
import { getPresetById, MAP_PRESETS } from "@/game/presets/maps";
import { ProceduralAudio } from "@/game/render/audio";
import { GameLoop } from "@/game/render/gameLoop";
import { VfxManager } from "@/game/render/vfx";
import { AlgoInspectorPanel } from "./AlgoInspectorPanel";
import { EndGameModal } from "./EndGameModal";
import { type EditorBrush, MapEditorBar } from "./MapEditorBar";
import { StartOverlay } from "./StartOverlay";
import { TopHudBar } from "./TopHudBar";
import { TowerDock } from "./TowerDock";

const ALGO_CYCLE: readonly PathAlgorithm[] = ["astar", "dijkstra", "bfs"];
const VIZ_CYCLE: readonly VisualizerMode[] = ["heatmap", "path", "off"];
const STORAGE_SCORES_KEY = "pathforge:best-scores:v1";
const STORAGE_MUTE_KEY = "pathforge:muted:v1";

function createInitialHudSnapshot(map: MapDefinition): HudSnapshot {
  const snapshot = new PathForgeSimulation({
    map,
    seed: map.defaultSeed,
    algorithm: "astar",
  }).getHudSnapshot();
  // Keep SSR/client initial text deterministic (live timing updates after mount)
  return {
    ...snapshot,
    pathMetrics: {
      ...snapshot.pathMetrics,
      durationMs: 0,
    },
  };
}

function readBestScores(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(STORAGE_SCORES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function writeBestScore(mapId: string, score: number): Record<string, number> {
  const existing = readBestScores();
  if (score <= (existing[mapId] ?? 0)) return existing;
  const next = { ...existing, [mapId]: score };
  try {
    window.localStorage.setItem(STORAGE_SCORES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors in private browsing
  }
  return next;
}

export function GameWorkspace() {
  const defaultPreset = MAP_PRESETS[0]!;

  const simRef = useRef<PathForgeSimulation | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const loopRef = useRef<GameLoop | null>(null);
  const vfxRef = useRef<VfxManager | null>(null);
  const audioRef = useRef<ProceduralAudio | null>(null);

  const [showStartOverlay, setShowStartOverlay] = useState(true);
  const [selectedPresetId, setSelectedPresetId] = useState(defaultPreset.id);
  const [activeMap, setActiveMap] = useState<MapDefinition>(defaultPreset);
  const [seedInput, setSeedInput] = useState(defaultPreset.defaultSeed);
  const [hud, setHud] = useState<HudSnapshot>(() => createInitialHudSnapshot(defaultPreset));
  const [fps, setFps] = useState(60);
  const [visualizerMode, setVisualizerMode] = useState<VisualizerMode>("heatmap");
  const [selectedTool, setSelectedTool] = useState<TowerType | null>("pulse");
  const [selectedTower, setSelectedTower] = useState<TowerEntity | null>(null);
  const [comparison, setComparison] = useState<AlgorithmComparison | null>(null);
  const [editorMode, setEditorMode] = useState(false);
  const [editorBrush, setEditorBrush] = useState<EditorBrush>("wall");
  const [editorPathValid, setEditorPathValid] = useState(true);
  const [muted, setMuted] = useState(false);
  const [bestScores, setBestScores] = useState<Record<string, number>>({});
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Refs synced for zero-rebind rAF rendering & painting
  const hoverCellRef = useRef<GridCoord | null>(null);
  const visualizerModeRef = useRef<VisualizerMode>(visualizerMode);
  const selectedToolRef = useRef<TowerType | null>(selectedTool);
  const selectedTowerIdRef = useRef<number | null>(null);
  const showStartOverlayRef = useRef<boolean>(showStartOverlay);
  const editorModeRef = useRef<boolean>(editorMode);
  const editorBrushRef = useRef<EditorBrush>(editorBrush);
  const isPaintingRef = useRef<boolean>(false);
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

  useEffect(() => {
    editorModeRef.current = editorMode;
  }, [editorMode]);

  useEffect(() => {
    editorBrushRef.current = editorBrush;
  }, [editorBrush]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2600);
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
      vfxRef.current?.clear();
      setSelectedTower(null);
      setComparison(null);
      setEditorPathValid(nextSim.currentPath.found);
      loopRef.current?.setSimulation(nextSim);
      setHud(nextSim.getHudSnapshot());
    },
    []
  );

  const handleSimEvents = useCallback(
    (events: SimEvent[]) => {
      vfxRef.current?.ingestEvents(events, reducedMotionRef.current);
      audioRef.current?.playEvents(events);

      for (const ev of events) {
        if (ev.type === "TOWER_REJECTED") {
          showToast(ev.reason);
        } else if (ev.type === "WAVE_CLEARED") {
          showToast(`Wave ${ev.wave} cleared! +${ev.bonus}g bonus`);
        } else if (ev.type === "PATH_RECOMPUTED") {
          setComparison((prev) => (prev && simRef.current ? simRef.current.compareCurrentAlgorithms() : null));
        } else if (ev.type === "GAME_WON" || ev.type === "GAME_LOST") {
          const sim = simRef.current;
          if (sim) {
            setBestScores(writeBestScore(sim.mapId, ev.score));
          }
        }
      }
    },
    [showToast]
  );

  // Mount Canvas GameLoop, Audio/VFX, LocalStorage preferences, and URL query decoding
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = media.matches;

    const vfx = new VfxManager();
    const audio = new ProceduralAudio();
    vfxRef.current = vfx;
    audioRef.current = audio;

    let savedMuted = false;
    try {
      savedMuted = window.localStorage.getItem(STORAGE_MUTE_KEY) === "1";
    } catch {
      savedMuted = false;
    }
    audio.setMuted(savedMuted);
    const savedScores = readBestScores();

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
      getRenderOptions: (elapsedSec) => {
        const shake = vfx.getShakeOffset(reducedMotionRef.current);
        return {
          visualizerMode: visualizerModeRef.current,
          hoverCell: hoverCellRef.current,
          selectedTowerTool: editorModeRef.current ? null : selectedToolRef.current,
          selectedTowerId: editorModeRef.current ? null : selectedTowerIdRef.current,
          ambientDemoMode: showStartOverlayRef.current,
          elapsedSec,
          reducedMotion: reducedMotionRef.current,
          shakeX: shake.x,
          shakeY: shake.y,
          editorMode: editorModeRef.current,
        };
      },
      onAfterRender: (ctx, activeSim, cssWidth, cssHeight, dpr, dt) => {
        vfx.updateAndRender(
          ctx,
          activeSim.grid.width,
          activeSim.grid.height,
          cssWidth,
          cssHeight,
          dpr,
          dt,
          reducedMotionRef.current
        );
      },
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
    const rect = canvas.getBoundingClientRect();
    loop.resize(rect.width, rect.height);
    loop.start();

    queueMicrotask(() => {
      setMuted(savedMuted);
      setBestScores(savedScores);
      if (loadedFromUrl) {
        setActiveMap(initialMap);
        setSeedInput(initialSeed);
        setShowStartOverlay(false);
        showToast(`Loaded shared map · Seed ${initialSeed}`);
      } else if (urlError) {
        showToast(`Invalid share URL (${urlError}) — loaded default map`);
      }
    });

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      loop.resize(entry.contentRect.width, entry.contentRect.height);
    });
    ro.observe(canvas);

    return () => {
      ro.disconnect();
      loop.stop();
      loopRef.current = null;
      vfx.clear();
    };
  }, [defaultPreset, handleSimEvents, showToast]);

  const dispatchCommand = useCallback(
    (cmd: Parameters<PathForgeSimulation["dispatch"]>[0]) => {
      const sim = simRef.current;
      if (!sim) return;
      audioRef.current?.unlock();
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

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      audioRef.current?.setMuted(next);
      try {
        window.localStorage.setItem(STORAGE_MUTE_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  /** Live Map Editor brush painting with instant pathfinding recalculation. */
  const applyEditorBrush = useCallback((cell: GridCoord) => {
    const sim = simRef.current;
    if (!sim) return;
    const brush = editorBrushRef.current;
    const idx = toIndex(cell.x, cell.y, sim.grid.width);
    const current = sim.grid.tiles[idx];

    if (current === brush) return;
    // Never overwrite Spawn or Goal with Wall/Slow/Empty directly (must move them instead)
    if ((current === "spawn" || current === "goal") && brush !== "spawn" && brush !== "goal") {
      return;
    }

    if (brush === "spawn") {
      if (current === "goal") return;
      const oldSpawn = findSingleTile(sim.grid, "spawn");
      if (oldSpawn) setTile(sim.grid, oldSpawn.x, oldSpawn.y, "empty");
      setTile(sim.grid, cell.x, cell.y, "spawn");
      sim.spawn.x = cell.x;
      sim.spawn.y = cell.y;
    } else if (brush === "goal") {
      if (current === "spawn") return;
      const oldGoal = findSingleTile(sim.grid, "goal");
      if (oldGoal) setTile(sim.grid, oldGoal.x, oldGoal.y, "empty");
      setTile(sim.grid, cell.x, cell.y, "goal");
      sim.goal.x = cell.x;
      sim.goal.y = cell.y;
    } else {
      setTile(sim.grid, cell.x, cell.y, brush);
    }

    sim.gridVersion++;
    sim.currentPath = findPath(sim.grid, sim.spawn, sim.goal, sim.algorithm);
    setEditorPathValid(sim.currentPath.found);
    setComparison((prev) => (prev ? sim.compareCurrentAlgorithms() : null));
    loopRef.current?.invalidateStaticCache();
    loopRef.current?.pushHudNow();
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (showStartOverlayRef.current) {
        if (e.key === "Enter") {
          audioRef.current?.unlock();
          setShowStartOverlay(false);
        }
        return;
      }

      const key = e.key.toLowerCase();
      if (key === "m") {
        toggleMute();
        return;
      }
      if (key === "v") {
        setVisualizerMode((prev) => VIZ_CYCLE[(VIZ_CYCLE.indexOf(prev) + 1) % VIZ_CYCLE.length]!);
        return;
      }
      if (key === "a") {
        const sim = simRef.current;
        if (!sim) return;
        const nextAlgo = ALGO_CYCLE[(ALGO_CYCLE.indexOf(sim.algorithm) + 1) % ALGO_CYCLE.length]!;
        dispatchCommand({ type: "SET_ALGORITHM", algorithm: nextAlgo });
        return;
      }

      if (editorModeRef.current) return;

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
      } else if (key === "f") {
        const sim = simRef.current;
        if (!sim) return;
        dispatchCommand({ type: "SET_SPEED", speed: sim.speed === 1 ? 2 : 1 });
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dispatchCommand, toggleMute]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const loop = loopRef.current;
    const canvas = canvasRef.current;
    if (!loop || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cell = loop.screenToGrid(e.clientX - rect.left, e.clientY - rect.top);
    hoverCellRef.current = cell;

    if (editorModeRef.current && isPaintingRef.current && cell) {
      applyEditorBrush(cell);
    }
  };

  const handlePointerUp = () => {
    isPaintingRef.current = false;
  };

  const handlePointerLeave = () => {
    hoverCellRef.current = null;
    isPaintingRef.current = false;
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    audioRef.current?.unlock();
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

    if (editorModeRef.current) {
      isPaintingRef.current = true;
      applyEditorBrush(cell);
      return;
    }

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
    audioRef.current?.unlock();
    const normalized = normalizeSeed(seedInput);
    setSeedInput(normalized);
    if (simRef.current && simRef.current.seed !== normalized) {
      rebuildSimulation(activeMap, normalized, simRef.current.algorithm);
    }
    setEditorMode(false);
    setShowStartOverlay(false);
  };

  const handleEnterEditor = () => {
    audioRef.current?.unlock();
    const sim = simRef.current;
    // Strip active towers/enemies cleanly when entering Map Editor
    const baseMap: MapDefinition = {
      ...activeMap,
      tiles: activeMap.tiles.map((t) => (t === "tower" ? "empty" : t)),
    };
    rebuildSimulation(baseMap, normalizeSeed(seedInput), sim?.algorithm ?? "astar");
    setVisualizerMode("heatmap");
    setShowStartOverlay(false);
    setEditorMode(true);
  };

  const handleToggleEditor = () => {
    if (editorMode) {
      handlePlayCustomMap();
    } else {
      handleEnterEditor();
    }
  };

  const handleClearEditorBoard = () => {
    const sim = simRef.current;
    if (!sim) return;
    for (let i = 0; i < sim.grid.tiles.length; i++) {
      const tile = sim.grid.tiles[i];
      if (tile === "wall" || tile === "slow" || tile === "tower") {
        sim.grid.tiles[i] = "empty";
      }
    }
    sim.gridVersion++;
    sim.currentPath = findPath(sim.grid, sim.spawn, sim.goal, sim.algorithm);
    setEditorPathValid(sim.currentPath.found);
    setComparison((prev) => (prev ? sim.compareCurrentAlgorithms() : null));
    loopRef.current?.invalidateStaticCache();
    loopRef.current?.pushHudNow();
  };

  const handlePlayCustomMap = () => {
    const sim = simRef.current;
    if (!sim) return;
    const validation = validateMapLayout(sim.grid);
    if (!validation.valid) {
      showToast(validation.error ?? "Fix blocked map before playing");
      return;
    }
    const customMap: MapDefinition = {
      id: "custom-editor",
      name: "Custom Forge",
      description: "Created in PathForge Map Editor",
      width: sim.grid.width,
      height: sim.grid.height,
      tiles: cloneGrid(sim.grid).tiles,
      defaultSeed: normalizeSeed(seedInput),
    };
    setActiveMap(customMap);
    rebuildSimulation(customMap, customMap.defaultSeed, sim.algorithm);
    setEditorMode(false);
    showToast("Custom map locked — ready to build towers!");
  };

  const handleCopyShareUrl = async () => {
    const sim = simRef.current;
    if (!sim) return;
    const cleanGrid: GridData = {
      width: sim.grid.width,
      height: sim.grid.height,
      tiles: sim.grid.tiles.map((t) => (t === "tower" ? "empty" : t)),
    };
    const validation = validateMapLayout(cleanGrid);
    if (!validation.valid) {
      showToast(validation.error ?? "Cannot share invalid map");
      return;
    }

    const query = encodeShareQuery({
      grid: cleanGrid,
      seed: normalizeSeed(seedInput),
      algorithm: sim.algorithm,
    });
    const shareUrl = `${window.location.origin}${window.location.pathname}${query}`;
    window.history.replaceState(null, "", query);

    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast(`Share URL copied (${query.length} chars)!`);
    } catch {
      showToast("Share URL updated in address bar!");
    }
  };

  const handleCompareAlgorithms = () => {
    const sim = simRef.current;
    if (!sim) return;
    setComparison(sim.compareCurrentAlgorithms());
  };

  const handleRestart = () => {
    rebuildSimulation(activeMap, normalizeSeed(seedInput), simRef.current?.algorithm ?? "astar");
    setEditorMode(false);
  };

  return (
    <div className="h-dvh w-screen overflow-hidden flex flex-col bg-[var(--color-background)]">
      <TopHudBar
        hud={hud}
        muted={muted}
        editorMode={editorMode}
        showEditorButton={!showStartOverlay}
        onTogglePause={() =>
          dispatchCommand({ type: "SET_PAUSED", paused: hud.status !== "paused" })
        }
        onToggleSpeed={() =>
          dispatchCommand({ type: "SET_SPEED", speed: hud.speed === 1 ? 2 : 1 })
        }
        onRestart={handleRestart}
        onToggleMute={toggleMute}
        onToggleEditor={handleToggleEditor}
      />

      <div className="relative flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Tactical Canvas Stage */}
        <main className="relative flex-1 min-w-0 min-h-0 flex flex-col bg-[var(--color-canvas-bg)]">
          <div ref={stageRef} className="relative flex-1 min-w-0 min-h-0 overflow-hidden p-2 sm:p-3">
            <canvas
              ref={canvasRef}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerLeave}
              onPointerDown={handleCanvasPointerDown}
              onContextMenu={(e) => e.preventDefault()}
              className="block w-full h-full touch-none cursor-crosshair select-none"
              aria-label="PathForge tactical tower defense arena"
            />

            {/* Mobile Inspector Toggle Pill */}
            {!showStartOverlay && (
              <button
                type="button"
                onClick={() => setMobileInspectorOpen((v) => !v)}
                aria-label="Toggle Algorithm Inspector"
                className="lg:hidden cursor-pointer absolute top-3 right-3 z-10 h-10 inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-card)]/92 px-3 font-mono text-xs font-semibold text-[var(--color-foreground)] shadow-lg"
              >
                {mobileInspectorOpen ? (
                  <X className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <SlidersHorizontal className="h-4 w-4 text-[#38bdf8]" aria-hidden="true" />
                )}
                <span>{hud.algorithm === "astar" ? "A*" : hud.algorithm.toUpperCase()}</span>
              </button>
            )}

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

          {editorMode ? (
            <MapEditorBar
              brush={editorBrush}
              pathValid={editorPathValid}
              pathCost={hud.pathMetrics.totalCost}
              presets={MAP_PRESETS}
              onSelectBrush={setEditorBrush}
              onLoadPreset={(id) => {
                const preset = getPresetById(id);
                setActiveMap(preset);
                setSelectedPresetId(preset.id);
                rebuildSimulation(preset, normalizeSeed(seedInput), simRef.current?.algorithm ?? "astar");
              }}
              onClearBoard={handleClearEditorBoard}
              onCopyShareUrl={() => void handleCopyShareUrl()}
              onPlayCustomMap={handlePlayCustomMap}
            />
          ) : (
            <TowerDock
              hud={hud}
              selectedTool={selectedTool}
              onSelectTool={(tool) => {
                setSelectedTool(tool);
                if (tool) setSelectedTower(null);
              }}
              onStartWave={() => dispatchCommand({ type: "START_WAVE" })}
            />
          )}

          {showStartOverlay && (
            <StartOverlay
              presets={MAP_PRESETS}
              selectedPresetId={selectedPresetId}
              seedInput={seedInput}
              bestScore={bestScores[selectedPresetId] ?? null}
              onSelectPreset={handleSelectPreset}
              onSeedChange={(val) => setSeedInput(val.toUpperCase())}
              onRandomizeSeed={handleRandomizeSeed}
              onPlayInstantly={handlePlayInstantly}
              onOpenEditor={handleEnterEditor}
            />
          )}

          <EndGameModal
            hud={hud}
            onReplaySameSeed={handleRestart}
            onEnableEndless={() => dispatchCommand({ type: "ENABLE_ENDLESS" })}
            onCopyShareUrl={() => void handleCopyShareUrl()}
          />
        </main>

        {/* Desktop Sidebar & Mobile Drawer for Algorithm Inspector */}
        <div
          className={`${
            mobileInspectorOpen
              ? "absolute inset-y-0 right-0 z-20 w-[304px] max-w-[90vw] shadow-2xl flex shrink-0"
              : "hidden lg:flex shrink-0"
          }`}
        >
          <AlgoInspectorPanel
            hud={hud}
            fps={fps}
            visualizerMode={visualizerMode}
            selectedTower={editorMode ? null : selectedTower}
            comparison={comparison}
            onSelectAlgorithm={(algo) =>
              dispatchCommand({ type: "SET_ALGORITHM", algorithm: algo })
            }
            onSelectVisualizer={setVisualizerMode}
            onCompareAlgorithms={handleCompareAlgorithms}
            onUpgradeTower={(towerId) => dispatchCommand({ type: "UPGRADE_TOWER", towerId })}
            onSellTower={(towerId) => {
              dispatchCommand({ type: "SELL_TOWER", towerId });
              setSelectedTower(null);
            }}
            onClearTowerSelection={() => setSelectedTower(null)}
          />
        </div>
      </div>
    </div>
  );
}

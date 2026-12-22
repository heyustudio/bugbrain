import React, { useCallback, useEffect, useRef, useState } from 'react';
import { sfx } from './audio/sfx';
import { CircuitBoard } from './components/CircuitBoard';
import { IsometricStage } from './components/IsometricStage';
import {
  BriefingModal,
  ChipPeekModal,
  LevelPickerModal,
  LevelProgressRecord,
  VictoryModal,
} from './components/Modals';
import { PaletteBar } from './components/PaletteBar';
import { PlaySpeed, PlaybackBar } from './components/PlaybackBar';
import { BrainRuntimeState, createBrainState } from './engine/brain';
import {
  AbstractionChipKind,
  BrainGraph,
  BrainNode,
  BrainWire,
  PaletteBlockKind,
  cloneBrain,
  countPlaceableNodes,
} from './engine/types';
import { CHAPTER_1_LEVELS } from './game/levels';
import { createInitialWorldState, stepCanopyWorld } from './game/simulator';
import { CanopyWorldState } from './game/types';

const STORAGE_PROGRESS_KEY = 'bugbrain_v2_progress';
const STORAGE_BRAINS_KEY = 'bugbrain_v2_brains';
const STORAGE_CHIPS_KEY = 'bugbrain_v2_chips';

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

const PREFERRED_SPOTS: [number, number][] = [
  [416, 176],
  [416, 88],
  [416, 264],
  [264, 240],
  [264, 112],
  [504, 176],
  [344, 176],
  [344, 88],
  [344, 264],
];

function pickOpenSpot(nodes: BrainNode[]): { x: number; y: number } {
  for (const [cx, cy] of PREFERRED_SPOTS) {
    const occupied = nodes.some((n) => Math.hypot(n.x - cx, n.y - cy) < 62);
    if (!occupied) return { x: cx, y: cy };
  }
  return {
    x: 280 + ((nodes.length * 47) % 240),
    y: 88 + ((nodes.length * 53) % 176),
  };
}

function hydrateSavedBrain(level: (typeof CHAPTER_1_LEVELS)[number], saved?: BrainGraph): BrainGraph {
  if (!saved) return cloneBrain(level.initialBrain);
  const next = cloneBrain(saved);
  const initById = new Map(level.initialBrain.nodes.map((n) => [n.id, n]));
  for (const n of next.nodes) {
    if (n.fixed) {
      const ref = initById.get(n.id);
      if (ref) {
        n.x = ref.x;
        n.y = ref.y;
      }
    }
  }
  return next;
}

const SPEED_TO_MS: Record<PlaySpeed, number> = {
  1: 420,
  2: 210,
  4: 105,
};

export const App: React.FC = () => {
  const [levelIdx, setLevelIdx] = useState(0);
  const level = CHAPTER_1_LEVELS[levelIdx];

  const [savedBrains, setSavedBrains] = useState<Record<string, BrainGraph>>(() =>
    loadJson<Record<string, BrainGraph>>(STORAGE_BRAINS_KEY, {}),
  );
  const [progress, setProgress] = useState<Record<string, LevelProgressRecord>>(() =>
    loadJson<Record<string, LevelProgressRecord>>(STORAGE_PROGRESS_KEY, {}),
  );
  const [unlockedChips, setUnlockedChips] = useState<AbstractionChipKind[]>(() =>
    loadJson<AbstractionChipKind[]>(STORAGE_CHIPS_KEY, []),
  );

  const [brain, setBrain] = useState<BrainGraph>(() =>
    hydrateSavedBrain(level, savedBrains[level.id]),
  );
  const [undoStack, setUndoStack] = useState<BrainGraph[]>([]);
  const [redoStack, setRedoStack] = useState<BrainGraph[]>([]);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);

  const [world, setWorld] = useState<CanopyWorldState>(() =>
    createInitialWorldState(level),
  );
  const [worldChangedAt, setWorldChangedAt] = useState<number>(() => performance.now());
  const brainStateRef = useRef<BrainRuntimeState>(createBrainState(brain));

  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<PlaySpeed>(1);
  const [muted, setMuted] = useState(false);

  const [showBriefing, setShowBriefing] = useState(false);
  const [showLevelPicker, setShowLevelPicker] = useState(false);
  const [peekChip, setPeekChip] = useState<AbstractionChipKind | null>(null);
  const [victoryInfo, setVictoryInfo] = useState<{
    ticks: number;
    blocks: number;
    newlyUnlockedChip?: AbstractionChipKind;
  } | null>(null);

  const idCounterRef = useRef(1);

  // Persist brain changes for current level
  const persistBrain = useCallback(
    (levelId: string, nextBrain: BrainGraph) => {
      setSavedBrains((prev) => {
        const updated = { ...prev, [levelId]: cloneBrain(nextBrain) };
        saveJson(STORAGE_BRAINS_KEY, updated);
        return updated;
      });
    },
    [],
  );

  const resetSimulation = useCallback(
    (targetLevel = level, targetBrain = brain) => {
      setIsPlaying(false);
      setVictoryInfo(null);
      brainStateRef.current = createBrainState(targetBrain);
      setWorld(createInitialWorldState(targetLevel));
      setWorldChangedAt(performance.now());
    },
    [level, brain],
  );

  const commitBrain = useCallback(
    (nextBrain: BrainGraph, recordUndo = true) => {
      if (recordUndo) {
        setUndoStack((prev) => [...prev.slice(-29), cloneBrain(brain)]);
        setRedoStack([]);
      }
      setBrain(nextBrain);
      persistBrain(level.id, nextBrain);
      // Reset live run smoothly when circuit changes so player sees fresh results
      setIsPlaying(false);
      setVictoryInfo(null);
      brainStateRef.current = createBrainState(nextBrain);
      setWorld(createInitialWorldState(level));
      setWorldChangedAt(performance.now());
    },
    [brain, level, persistBrain],
  );

  const switchToLevel = useCallback(
    (newIdx: number) => {
      const target = CHAPTER_1_LEVELS[newIdx];
      const nextBrain = hydrateSavedBrain(target, savedBrains[target.id]);
      setLevelIdx(newIdx);
      setBrain(nextBrain);
      setUndoStack([]);
      setRedoStack([]);
      setSelectedNodeId(null);
      setSelectedWireId(null);
      setIsPlaying(false);
      setVictoryInfo(null);
      setShowBriefing(false);
      brainStateRef.current = createBrainState(nextBrain);
      setWorld(createInitialWorldState(target));
      setWorldChangedAt(performance.now());
    },
    [savedBrains],
  );

  // Execute one deterministic simulation tick + playful foley SFX
  const advanceOneTick = useCallback(() => {
    setWorld((prevWorld) => {
      if (prevWorld.status === 'won' || prevWorld.status === 'failed') {
        setIsPlaying(false);
        return prevWorld;
      }
      const { nextWorld, nextBrainState } = stepCanopyWorld(
        level,
        brain,
        prevWorld,
        brainStateRef.current,
      );
      brainStateRef.current = nextBrainState;
      setWorldChangedAt(performance.now());

      // Trigger cozy Web Audio foley
      if (nextWorld.status === 'won') {
        setIsPlaying(false);
        const blocks = countPlaceableNodes(brain);
        const parBlocks = blocks <= level.par.maxBlocks;
        const parTicks = nextWorld.tick <= level.par.maxTicks;

        let newlyUnlockedChip: AbstractionChipKind | undefined;
        if (level.unlocksChip && !unlockedChips.includes(level.unlocksChip)) {
          newlyUnlockedChip = level.unlocksChip;
          const nextChips = [...unlockedChips, level.unlocksChip];
          setUnlockedChips(nextChips);
          saveJson(STORAGE_CHIPS_KEY, nextChips);
          sfx.unlock();
        } else {
          sfx.win();
        }

        setProgress((prevProg) => {
          const old = prevProg[level.id];
          const updated: Record<string, LevelProgressRecord> = {
            ...prevProg,
            [level.id]: {
              solved: true,
              bestBlocks: old ? Math.min(old.bestBlocks, blocks) : blocks,
              bestTicks: old ? Math.min(old.bestTicks, nextWorld.tick) : nextWorld.tick,
              parBlocksEarned: Boolean(old?.parBlocksEarned || parBlocks),
              parTicksEarned: Boolean(old?.parTicksEarned || parTicks),
            },
          };
          saveJson(STORAGE_PROGRESS_KEY, updated);
          return updated;
        });

        setVictoryInfo({
          ticks: nextWorld.tick,
          blocks,
          newlyUnlockedChip,
        });
      } else if (nextWorld.status === 'failed') {
        setIsPlaying(false);
        if (nextWorld.failReason === 'hawk') sfx.hawk();
        else sfx.snap();
      } else if (nextWorld.ateAphidThisTick) {
        sfx.munch();
      } else if (nextWorld.berryTriggered) {
        sfx.berry();
      } else if (nextWorld.ladybug.action === 'freeze') {
        sfx.freeze();
      } else if (nextWorld.ladybug.action === 'bonk') {
        sfx.bonk();
      } else if (
        nextWorld.ladybug.action === 'turnL' ||
        nextWorld.ladybug.action === 'turnR'
      ) {
        sfx.turn();
      } else if (nextWorld.ladybug.action === 'walk') {
        sfx.step();
      }

      return nextWorld;
    });
  }, [brain, level, unlockedChips]);

  // Playback timer driven by speed (1×, 2×, 4×)
  useEffect(() => {
    if (!isPlaying) return;
    const ms = SPEED_TO_MS[speed];
    const id = window.setInterval(advanceOneTick, ms);
    return () => window.clearInterval(id);
  }, [isPlaying, speed, advanceOneTick]);

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (world.status === 'won' || world.status === 'failed') {
      brainStateRef.current = createBrainState(brain);
      setWorld(createInitialWorldState(level));
      setWorldChangedAt(performance.now());
      setVictoryInfo(null);
      setIsPlaying(true);
      return;
    }
    // Kick off first tick immediately so tapping Play feels ultra-responsive!
    setIsPlaying(true);
    advanceOneTick();
  }, [isPlaying, world.status, brain, level, advanceOneTick]);

  const handleStep = useCallback(() => {
    if (world.status === 'won' || world.status === 'failed') {
      resetSimulation();
      return;
    }
    advanceOneTick();
  }, [world.status, resetSimulation, advanceOneTick]);

  // Circuit Editing Handlers
  const handleAddTool = (tool: PaletteBlockKind) => {
    const next = cloneBrain(brain);
    const spot = pickOpenSpot(next.nodes);
    const id = `${tool}_${Date.now().toString(36)}_${idCounterRef.current++}`;
    const newNode: BrainNode = {
      id,
      kind: tool,
      x: spot.x,
      y: spot.y,
      ...(tool === 'neuron' ? { threshold: 2 } : {}),
      ...(tool === 'bias' ? { biasValue: 1 } : {}),
      ...(tool === 'pacemaker' ? { period: 2 } : {}),
    };
    next.nodes.push(newNode);
    sfx.place();
    commitBrain(next);
    setSelectedNodeId(id);
    setSelectedWireId(null);
  };

  const handleMoveNode = (nodeId: string, x: number, y: number) => {
    setBrain((prev) => {
      const next = {
        ...prev,
        nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, x, y } : n)),
      };
      persistBrain(level.id, next);
      return next;
    });
  };

  const handleAddWire = (
    fromNode: string,
    fromPort: string,
    toNode: string,
    toPort: string,
  ) => {
    // Avoid exact duplicate wire between same ports
    const existing = brain.wires.find(
      (w) =>
        w.fromNode === fromNode &&
        w.fromPort === fromPort &&
        w.toNode === toNode &&
        w.toPort === toPort,
    );
    if (existing) {
      setSelectedWireId(existing.id);
      setSelectedNodeId(null);
      return;
    }

    const next = cloneBrain(brain);
    const id = `w_${Date.now().toString(36)}_${idCounterRef.current++}`;
    const defaultWeight = level.allowedWeights.includes(1)
      ? 1
      : level.allowedWeights[0] ?? 1;
    const wire: BrainWire = {
      id,
      fromNode,
      fromPort,
      toNode,
      toPort,
      weight: defaultWeight,
    };
    next.wires.push(wire);
    sfx.connect();
    commitBrain(next);
    setSelectedWireId(id);
    setSelectedNodeId(null);
  };

  const handleUpdateWire = (wireId: string, patch: Partial<BrainWire>) => {
    const next = cloneBrain(brain);
    const target = next.wires.find((w) => w.id === wireId);
    if (!target) return;
    Object.assign(target, patch);
    sfx.click();
    commitBrain(next);
  };

  const handleDeleteWire = useCallback(
    (wireId: string) => {
      const next = cloneBrain(brain);
      next.wires = next.wires.filter((w) => w.id !== wireId);
      sfx.remove();
      commitBrain(next);
      setSelectedWireId(null);
    },
    [brain, commitBrain],
  );

  const handleUpdateNode = (nodeId: string, patch: Partial<BrainNode>) => {
    const next = cloneBrain(brain);
    const target = next.nodes.find((n) => n.id === nodeId);
    if (!target) return;
    Object.assign(target, patch);
    sfx.click();
    commitBrain(next);
  };

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      const node = brain.nodes.find((n) => n.id === nodeId);
      if (!node || node.fixed) return;
      const next = cloneBrain(brain);
      next.nodes = next.nodes.filter((n) => n.id !== nodeId);
      next.wires = next.wires.filter(
        (w) => w.fromNode !== nodeId && w.toNode !== nodeId,
      );
      sfx.remove();
      commitBrain(next);
      setSelectedNodeId(null);
    },
    [brain, commitBrain],
  );

  const handleClearBoard = () => {
    sfx.remove();
    commitBrain(cloneBrain(level.initialBrain));
    setSelectedNodeId(null);
    setSelectedWireId(null);
  };

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, cloneBrain(brain)]);
    setUndoStack((u) => u.slice(0, -1));
    sfx.click();
    commitBrain(prev, false);
  }, [undoStack, brain, commitBrain]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, cloneBrain(brain)]);
    setRedoStack((r) => r.slice(0, -1));
    sfx.click();
    commitBrain(next, false);
  }, [redoStack, brain, commitBrain]);

  // Desktop keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showBriefing || showLevelPicker || peekChip || victoryInfo) {
        if (e.key === 'Escape') {
          setShowBriefing(false);
          setShowLevelPicker(false);
          setPeekChip(null);
          setVictoryInfo(null);
        }
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if (e.key === ' ') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!isPlaying) handleStep();
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        resetSimulation();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedWireId) {
          e.preventDefault();
          handleDeleteWire(selectedWireId);
        } else if (selectedNodeId) {
          e.preventDefault();
          handleDeleteNode(selectedNodeId);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    showBriefing,
    showLevelPicker,
    peekChip,
    victoryInfo,
    handleUndo,
    handleRedo,
    handleTogglePlay,
    handleStep,
    resetSimulation,
    isPlaying,
    selectedWireId,
    selectedNodeId,
    handleDeleteWire,
    handleDeleteNode,
  ]);

  const placedCount = countPlaceableNodes(brain);

  return (
    <div className="app-shell">
      {/* ==================== TOP HEADER BAR ==================== */}
      <header className="top-header">
        <div className="header-left">
          <img
            src="/assets/art/chapter1-emblem.png"
            alt="Bug Brain"
            className="brand-avatar"
          />
          <button
            type="button"
            className="level-selector-btn"
            onClick={() => setShowLevelPicker(true)}
            data-testid="level-picker-btn"
          >
            <span className="ch-tag">Ch 1 · Lv {level.index}/6</span>
            <span className="lv-name">{level.title}</span>
            <span className="caret">▾</span>
          </button>
        </div>

        <div className="header-center-goal" title={level.briefing}>
          {level.newConcept && (
            <span className="goal-pill">✨ {level.newConcept}</span>
          )}
          <span className="goal-brief">{level.briefing}</span>
        </div>

        <div className="header-right">
          <button
            type="button"
            className="header-icon-btn"
            onClick={() => setShowBriefing(true)}
            data-testid="open-briefing-btn"
            title="Mission Notes & Hint"
          >
            📖 <span className="hide-xs">Notes / Hint</span>
          </button>
          <button
            type="button"
            className="header-icon-btn icon-sq"
            onClick={() => {
              const nextMuted = !muted;
              sfx.muted = nextMuted;
              setMuted(nextMuted);
            }}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            title={muted ? 'Unmute' : 'Mute'}
          >
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
      </header>

      {/* Compact mobile/narrow goal ribbon (tappable for full Notes & Hint) */}
      <button
        type="button"
        className="mobile-goal-strip"
        onClick={() => setShowBriefing(true)}
      >
        {level.newConcept && (
          <span className="goal-pill">✨ {level.newConcept}</span>
        )}
        <span className="goal-brief">{level.briefing}</span>
      </button>

      {/* ==================== RESPONSIVE SPLIT WORKSPACE ==================== */}
      <main className="split-workspace">
        {/* LEFT (Desktop 52%) / TOP (Mobile 42%): Isometric Canopy Stage */}
        <section className="stage-pane" aria-label="Isometric Canopy Stage">
          <IsometricStage
            level={level}
            world={world}
            tickMs={SPEED_TO_MS[speed]}
            worldChangedAt={worldChangedAt}
            isPlaying={isPlaying}
          />
        </section>

        {/* RIGHT (Desktop 48%) / BOTTOM (Mobile 58%): Neural Circuit Board */}
        <section className="board-pane" aria-label="Neural Circuit Board">
          <PlaybackBar
            isPlaying={isPlaying}
            status={world.status}
            speed={speed}
            onTogglePlay={handleTogglePlay}
            onStep={handleStep}
            onReset={() => resetSimulation()}
            onSetSpeed={setSpeed}
          />

          <CircuitBoard
            level={level}
            brain={brain}
            trace={world.trace}
            liveSensors={world.sensors}
            selectedNodeId={selectedNodeId}
            selectedWireId={selectedWireId}
            onSelectNode={setSelectedNodeId}
            onSelectWire={setSelectedWireId}
            onMoveNode={handleMoveNode}
            onAddWire={handleAddWire}
            onUpdateWire={handleUpdateWire}
            onDeleteWire={handleDeleteWire}
            onUpdateNode={handleUpdateNode}
            onDeleteNode={handleDeleteNode}
            onPeekChip={setPeekChip}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            onUndo={handleUndo}
            onRedo={handleRedo}
          />

          <PaletteBar
            level={level}
            unlockedChips={unlockedChips}
            placedCount={placedCount}
            onAddTool={handleAddTool}
            onPeekChip={setPeekChip}
            onClearBoard={handleClearBoard}
          />
        </section>
      </main>

      {/* ==================== MODALS ==================== */}
      {showBriefing && (
        <BriefingModal level={level} onClose={() => setShowBriefing(false)} />
      )}

      {showLevelPicker && (
        <LevelPickerModal
          currentIndex={levelIdx}
          progress={progress}
          unlockedChips={unlockedChips}
          onSelectLevel={switchToLevel}
          onPeekChip={setPeekChip}
          onClose={() => setShowLevelPicker(false)}
        />
      )}

      {victoryInfo && (
        <VictoryModal
          level={level}
          ticks={victoryInfo.ticks}
          blocks={victoryInfo.blocks}
          newlyUnlockedChip={victoryInfo.newlyUnlockedChip}
          hasNextLevel={levelIdx < CHAPTER_1_LEVELS.length - 1}
          onNextLevel={() => switchToLevel(levelIdx + 1)}
          onReplay={() => setVictoryInfo(null)}
          onPeekChip={(chip) => setPeekChip(chip)}
        />
      )}

      {peekChip && <ChipPeekModal chip={peekChip} onClose={() => setPeekChip(null)} />}
    </div>
  );
};

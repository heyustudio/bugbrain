import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sfx } from './audio/sfx';
import { CircuitBoard } from './components/CircuitBoard';
import {
  BossMemoModal,
  LevelPickerModal,
  LevelProgressRecord,
  VictoryModal,
} from './components/Modals';
import { PaletteBar } from './components/PaletteBar';
import { PlaybackBar } from './components/PlaybackBar';
import { TerrariumStage } from './components/TerrariumStage';
import { trainBrain } from './engine/train';
import {
  BrainGraph,
  BrainNode,
  BrainWire,
  cloneBrain,
  getPortKind,
} from './engine/types';
import { runSingleCase, validateLevel } from './levels/simulator';
import {
  CaseRunResult,
  LevelValidationResult,
  PaletteTool,
  countPlacedBlocks,
} from './levels/types';
import { VERTICAL_SLICE_LEVELS } from './levels/verticalSlice';

const STORAGE_PROGRESS_KEY = 'biologic_progress_v1';
const STORAGE_BRAINS_KEY = 'biologic_brains_v1';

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
    // ignore storage quota errors
  }
}

const SPOTS_BY_TOOL: Record<PaletteTool, [number, number][]> = {
  bias: [
    [220, 62],
    [220, 278],
    [250, 170],
  ],
  split: [
    [200, 128],
    [200, 232],
  ],
  neuron: [
    [380, 170],
    [276, 92],
    [276, 248],
    [484, 170],
    [484, 92],
    [484, 248],
  ],
  merge: [
    [430, 170],
    [430, 258],
  ],
  antenna: [
    [564, 170],
    [480, 170],
    [390, 170],
  ],
};

const COLONY_NEURON_SPOTS: [number, number][] = [
  [312, 80],
  [312, 170],
  [312, 260],
  [312, 125],
  [312, 215],
];

const FALLBACK_SPOTS: [number, number][] = [
  [380, 170],
  [276, 92],
  [276, 248],
  [484, 92],
  [484, 248],
  [380, 80],
  [380, 260],
];

function pickOpenSpot(nodes: BrainNode[], tool: PaletteTool): { x: number; y: number } {
  const hasSplit = nodes.some((n) => n.kind === 'split');
  const preferred = tool === 'neuron' && hasSplit ? COLONY_NEURON_SPOTS : SPOTS_BY_TOOL[tool];
  const candidates = [...preferred, ...FALLBACK_SPOTS];
  for (const [cx, cy] of candidates) {
    const occupied = nodes.some((n) => Math.hypot(n.x - cx, n.y - cy) < 62);
    if (!occupied) return { x: cx, y: cy };
  }
  return { x: 260 + ((nodes.length * 41) % 240), y: 80 + ((nodes.length * 47) % 180) };
}

export const App: React.FC = () => {
  const [levelIdx, setLevelIdx] = useState(0);
  const level = VERTICAL_SLICE_LEVELS[levelIdx];

  const [savedBrains, setSavedBrains] = useState<Record<string, BrainGraph>>(() =>
    loadJson<Record<string, BrainGraph>>(STORAGE_BRAINS_KEY, {}),
  );
  const [progress, setProgress] = useState<Record<string, LevelProgressRecord>>(() =>
    loadJson<Record<string, LevelProgressRecord>>(STORAGE_PROGRESS_KEY, {}),
  );

  const [brain, setBrain] = useState<BrainGraph>(() =>
    cloneBrain(savedBrains[level.id] ?? level.initialBrain),
  );
  const [undoStack, setUndoStack] = useState<BrainGraph[]>([]);
  const [redoStack, setRedoStack] = useState<BrainGraph[]>([]);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [selectedBugIdx, setSelectedBugIdx] = useState(0);

  const [caseIndex, setCaseIndex] = useState(0);
  const [tick, setTick] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [muted, setMuted] = useState(false);

  const [caseResults, setCaseResults] = useState<CaseRunResult[] | undefined>(undefined);
  const [validationBanner, setValidationBanner] = useState<string | null>(null);

  const [showMemo, setShowMemo] = useState(true);
  const [showHintInSide, setShowHintInSide] = useState(false);
  const [showLevelPicker, setShowLevelPicker] = useState(false);
  const [victoryResult, setVictoryResult] = useState<LevelValidationResult | null>(null);

  const [trainingOverlay, setTrainingOverlay] = useState<{
    epoch: number;
    totalEpochs: number;
    accuracy: number;
    loss: number;
  } | null>(null);

  const trainTimersRef = useRef<number[]>([]);
  const idCounterRef = useRef(1);

  const clearTrainTimers = useCallback(() => {
    for (const id of trainTimersRef.current) window.clearTimeout(id);
    trainTimersRef.current = [];
    setTrainingOverlay(null);
  }, []);

  // Switch levels cleanly
  const switchToLevel = useCallback(
    (newIdx: number) => {
      clearTrainTimers();
      const target = VERTICAL_SLICE_LEVELS[newIdx];
      setLevelIdx(newIdx);
      const nextBrain = cloneBrain(savedBrains[target.id] ?? target.initialBrain);
      setBrain(nextBrain);
      setUndoStack([]);
      setRedoStack([]);
      setSelectedNodeId(null);
      setSelectedWireId(null);
      setSelectedBugIdx(0);
      setCaseIndex(0);
      setTick(0);
      setIsPlaying(false);
      setCaseResults(undefined);
      setValidationBanner(null);
      setVictoryResult(null);
      setShowHintInSide(false);
      setShowMemo(true);
    },
    [clearTrainTimers, savedBrains],
  );

  // Persist current level brain whenever it changes (when not mid-training animation)
  useEffect(() => {
    if (trainingOverlay) return;
    setSavedBrains((prev) => {
      const next = { ...prev, [level.id]: brain };
      saveJson(STORAGE_BRAINS_KEY, next);
      return next;
    });
  }, [brain, level.id, trainingOverlay]);

  // Compute current test case frames deterministically from current brain
  const activeRun = useMemo(
    () => runSingleCase(level, brain, caseIndex),
    [level, brain, caseIndex],
  );

  const maxTick = Math.max(0, activeRun.frames.length - 1);
  const clampedTick = Math.min(tick, maxTick);
  const currentFrame = activeRun.frames[clampedTick] ?? activeRun.frames[0];

  // Pick live circuit trace (in Colony mode, reflect whichever bug is tapped on the branch!)
  const activeTrace =
    level.stageMode === 'colony'
      ? currentFrame.slotTraces?.[selectedBugIdx]
      : currentFrame.trace;

  // Mutation helper with Undo/Redo
  const commitBrain = useCallback(
    (updater: (prev: BrainGraph) => BrainGraph, recordHistory = true) => {
      setIsPlaying(false);
      setValidationBanner(null);
      setCaseResults(undefined);
      setBrain((prev) => {
        if (recordHistory) {
          setUndoStack((u) => [...u.slice(-39), cloneBrain(prev)]);
          setRedoStack([]);
        }
        return updater(cloneBrain(prev));
      });
    },
    [],
  );

  const handleUndo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      setRedoStack((r) => [...r, cloneBrain(brain)]);
      setBrain(previous);
      setSelectedNodeId(null);
      setSelectedWireId(null);
      setIsPlaying(false);
      setCaseResults(undefined);
      setValidationBanner(null);
      sfx.click();
      return stack.slice(0, -1);
    });
  }, [brain]);

  const handleRedo = useCallback(() => {
    setRedoStack((stack) => {
      if (stack.length === 0) return stack;
      const next = stack[stack.length - 1];
      setUndoStack((u) => [...u, cloneBrain(brain)]);
      setBrain(next);
      setSelectedNodeId(null);
      setSelectedWireId(null);
      setIsPlaying(false);
      setCaseResults(undefined);
      setValidationBanner(null);
      sfx.click();
      return stack.slice(0, -1);
    });
  }, [brain]);

  const handleAddTool = useCallback(
    (tool: PaletteTool) => {
      const placed = countPlacedBlocks(brain);
      if (level.maxPlaceableNodes !== undefined && placed >= level.maxPlaceableNodes) {
        sfx.fail();
        return;
      }
      const spot = pickOpenSpot(brain.nodes, tool);
      const id = `${tool}-${Date.now().toString(36)}-${idCounterRef.current++}`;
      const newNode: BrainNode = {
        id,
        kind: tool,
        x: spot.x,
        y: spot.y,
        ...(tool === 'neuron'
          ? {
              mode: level.defaultNeuronMode,
              threshold: level.defaultNeuronMode === 'threshold' ? 2 : 0,
            }
          : {}),
        ...(tool === 'bias' ? { biasValue: 2 } : {}),
        ...(tool === 'antenna' ? { sharpness: 2.0 } : {}),
      };
      commitBrain((b) => {
        b.nodes.push(newNode);
        return b;
      });
      setSelectedWireId(null);
      setSelectedNodeId(id);
      sfx.place();
    },
    [brain, commitBrain, level.defaultNeuronMode, level.maxPlaceableNodes],
  );

  const handleMoveNode = useCallback((id: string, x: number, y: number) => {
    setBrain((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => (n.id === id ? { ...n, x, y } : n)),
    }));
  }, []);

  const handleAddWire = useCallback(
    (fromNode: string, fromPort: string, toNode: string, toPort: string) => {
      // Prevent exact duplicate wire between same ports
      const exists = brain.wires.some(
        (w) =>
          w.fromNode === fromNode &&
          w.fromPort === fromPort &&
          w.toNode === toNode &&
          w.toPort === toPort,
      );
      if (exists) {
        sfx.click();
        return;
      }
      const src = brain.nodes.find((n) => n.id === fromNode);
      const dst = brain.nodes.find((n) => n.id === toNode);
      let kind = src ? getPortKind(src, 'out', fromPort) : 'scalar';
      // When Antenna feeds a scalar target (e.g. Report, Unlock, Neuron), draw as a scalar wire!
      if (src?.kind === 'antenna' && dst && getPortKind(dst, 'in', toPort) === 'scalar') {
        kind = 'scalar';
      }
      const wireId = `w-${Date.now().toString(36)}-${idCounterRef.current++}`;
      const newWire: BrainWire = {
        id: wireId,
        fromNode,
        fromPort,
        toNode,
        toPort,
        kind,
        weight: 1,
        // On Act 3 Auto-Tune levels, wires into Smooth neurons default to Auto-Tune ON!
        trainable:
          level.allowAutoTune &&
          kind === 'scalar' &&
          brain.nodes.find((n) => n.id === toNode)?.kind === 'neuron',
      };
      commitBrain((b) => {
        b.wires.push(newWire);
        return b;
      });
      setSelectedNodeId(null);
      setSelectedWireId(wireId);
      sfx.connect();
    },
    [brain.nodes, brain.wires, commitBrain, level.allowAutoTune],
  );

  const handleUpdateWire = useCallback(
    (wireId: string, patch: Partial<BrainWire>) => {
      commitBrain((b) => {
        b.wires = b.wires.map((w) => (w.id === wireId ? { ...w, ...patch } : w));
        return b;
      });
      sfx.click();
    },
    [commitBrain],
  );

  const handleDeleteWire = useCallback(
    (wireId: string) => {
      commitBrain((b) => {
        b.wires = b.wires.filter((w) => w.id !== wireId);
        return b;
      });
      setSelectedWireId(null);
      sfx.remove();
    },
    [commitBrain],
  );

  const handleUpdateNode = useCallback(
    (nodeId: string, patch: Partial<BrainNode>) => {
      commitBrain((b) => {
        b.nodes = b.nodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n));
        return b;
      });
      sfx.click();
    },
    [commitBrain],
  );

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      commitBrain((b) => {
        b.nodes = b.nodes.filter((n) => n.id !== nodeId || n.fixed);
        b.wires = b.wires.filter((w) => w.fromNode !== nodeId && w.toNode !== nodeId);
        return b;
      });
      setSelectedNodeId(null);
      sfx.remove();
    },
    [commitBrain],
  );

  const handleClearBoard = useCallback(() => {
    clearTrainTimers();
    commitBrain(() => cloneBrain(level.initialBrain));
    setSelectedNodeId(null);
    setSelectedWireId(null);
    setTick(0);
    sfx.remove();
  }, [clearTrainTimers, commitBrain, level.initialBrain]);

  const handleAutoTuneAll = useCallback(() => {
    commitBrain((b) => {
      b.wires = b.wires.map((w) => {
        if (w.kind !== 'scalar') return w;
        const target = b.nodes.find((n) => n.id === w.toNode);
        if (target?.kind === 'neuron') {
          return { ...w, trainable: true };
        }
        return w;
      });
      return b;
    });
    sfx.click();
  }, [commitBrain]);

  // Playback ticker
  useEffect(() => {
    if (!isPlaying) return;
    if (clampedTick >= maxTick) {
      setIsPlaying(false);
      if (activeRun.passed) {
        sfx.win();
      } else {
        sfx.fail();
      }
      return;
    }
    const intervalMs = speed === 2 ? 190 : 400;
    const timer = window.setTimeout(() => {
      setTick((t) => Math.min(maxTick, t + 1));
      sfx.step();
    }, intervalMs);
    return () => window.clearTimeout(timer);
  }, [isPlaying, clampedTick, maxTick, speed, activeRun.passed]);

  // Keyboard shortcuts (desktop QoL)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showMemo || showLevelPicker || victoryResult) return;
      if (e.key === ' ' && (e.target as HTMLElement)?.tagName !== 'BUTTON') {
        e.preventDefault();
        setIsPlaying((p) => {
          if (!p && clampedTick >= maxTick) setTick(0);
          return !p;
        });
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedWireId) handleDeleteWire(selectedWireId);
        else if (selectedNodeId) {
          const n = brain.nodes.find((x) => x.id === selectedNodeId);
          if (n && !n.fixed) handleDeleteNode(selectedNodeId);
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    brain.nodes,
    clampedTick,
    handleDeleteNode,
    handleDeleteWire,
    handleRedo,
    handleUndo,
    maxTick,
    selectedNodeId,
    selectedWireId,
    showLevelPicker,
    showMemo,
    victoryResult,
  ]);

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
    } else {
      if (clampedTick >= maxTick) {
        setTick(0);
      }
      setIsPlaying(true);
    }
  };

  // Act 3 Animated Auto-Tune Training!
  const handleTrain = () => {
    if (!level.trainingSamples) return;
    clearTrainTimers();
    setIsPlaying(false);
    setSelectedNodeId(null);
    setSelectedWireId(null);
    setCaseIndex(0);
    setValidationBanner(null);

    const preTrainSnapshot = cloneBrain(brain);
    const result = trainBrain(brain, level.trainingSamples, {
      epochs: 220,
      seed: 42,
      snapshotEvery: 16,
    });

    if (result.warnings.length > 0) {
      setValidationBanner(result.warnings[0]);
      sfx.fail();
      return;
    }

    setUndoStack((u) => [...u.slice(-39), preTrainSnapshot]);
    setRedoStack([]);

    const snaps = result.snapshots;
    const totalEpochs = snaps[snaps.length - 1]?.epoch ?? 220;
    const stepMs = 55;

    snaps.forEach((snap, idx) => {
      const id = window.setTimeout(() => {
        setTrainingOverlay({
          epoch: snap.epoch,
          totalEpochs,
          accuracy: snap.accuracy,
          loss: snap.loss,
        });
        setBrain((prev) => ({
          nodes: prev.nodes.map((n) =>
            snap.thresholds[n.id] !== undefined
              ? { ...n, threshold: Number(snap.thresholds[n.id].toFixed(2)) }
              : n,
          ),
          wires: prev.wires.map((w) =>
            snap.weights[w.id] !== undefined
              ? { ...w, weight: Number(snap.weights[w.id].toFixed(2)) }
              : w,
          ),
        }));
        if (idx % 2 === 0) sfx.trainTick(idx / Math.max(1, snaps.length - 1));
      }, idx * stepMs);
      trainTimersRef.current.push(id);
    });

    const endId = window.setTimeout(() => {
      setBrain(result.trainedBrain);
      setTrainingOverlay(null);
      const val = validateLevel(level, result.trainedBrain);
      setCaseResults(val.caseResults);
      const practiceFrames = val.caseResults[0]?.frames.length ?? 1;
      setTick(practiceFrames - 1);

      if (result.finalAccuracy >= 1) {
        setValidationBanner(
          `Training hit 100% on Practice! Click "✓ Test All" to run Final Inspection!`,
        );
        sfx.connect();
      } else {
        setValidationBanner(
          `Training stalled at ${Math.round(result.finalAccuracy * 100)}% accuracy — a single straight line can’t separate diagonal mimics! Try 2 Smooth hidden neurons.`,
        );
        sfx.fail();
      }
    }, snaps.length * stepMs + 40);
    trainTimersRef.current.push(endId);
  };

  // Validate across ALL test cases!
  const handleTestAll = () => {
    clearTrainTimers();
    setIsPlaying(false);
    setSelectedNodeId(null);
    setSelectedWireId(null);
    const val = validateLevel(level, brain);
    setCaseResults(val.caseResults);

    if (val.allPassed) {
      const targetFrames = val.caseResults[caseIndex]?.frames.length ?? 1;
      setTick(targetFrames - 1);
      setValidationBanner(null);
      setVictoryResult(val);
      sfx.win();

      setProgress((prev) => {
        const old = prev[level.id];
        const next: Record<string, LevelProgressRecord> = {
          ...prev,
          [level.id]: {
            solved: true,
            parBlocks: Boolean(old?.parBlocks || val.parBlocksMet),
            parWires: Boolean(old?.parWires || val.parWiresMet),
          },
        };
        saveJson(STORAGE_PROGRESS_KEY, next);
        return next;
      });
    } else {
      const firstFailIdx = val.caseResults.findIndex((r) => !r.passed);
      const failedCase = val.caseResults[firstFailIdx];
      setCaseIndex(firstFailIdx);
      setTick(Math.max(0, failedCase.frames.length - 1));
      setValidationBanner(failedCase.failureReason ?? 'Test failed — check the branch!');
      // In colony mode, auto-focus the first failing bug so arcs immediately show WHY it failed!
      if (level.stageMode === 'colony') {
        const lastFrame = failedCase.frames[failedCase.frames.length - 1];
        const badBug = lastFrame.colonyPassMask?.findIndex((ok) => !ok) ?? 0;
        if (badBug >= 0) setSelectedBugIdx(badBug);
      }
      sfx.fail();
    }
  };

  const placedCount = countPlacedBlocks(brain);
  const levelProg = progress[level.id];
  const displayFrame = validationBanner
    ? { ...currentFrame, statusMessage: validationBanner }
    : currentFrame;

  return (
    <div className="app-shell">
      {/* ==================== TOP BAR ==================== */}
      <header className="top-bar">
        <div className="brand-group">
          <span className="brand-stamp">BIOLOGIC CORP.</span>
          <button
            type="button"
            className="level-pill-btn"
            onClick={() => setShowLevelPicker(true)}
            data-testid="level-picker-btn"
          >
            <span>🛗</span>
            <span className="level-pill-text">
              Floor {level.number}: {level.title}
            </span>
            <span>▾</span>
          </button>
        </div>

        <div className="top-actions">
          <button
            type="button"
            className="icon-btn dark"
            onClick={() => setShowMemo(true)}
            data-testid="open-memo-btn"
          >
            📋 Memo
          </button>
          <button
            type="button"
            className="icon-btn dark"
            onClick={() => {
              const next = !muted;
              setMuted(next);
              sfx.muted = next;
            }}
            aria-label={muted ? 'Unmute Sound' : 'Mute Sound'}
            title={muted ? 'Unmute Sound' : 'Mute Sound'}
          >
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
      </header>

      {/* ==================== MAIN WORKSPACE ==================== */}
      <div className="workspace">
        <div className="main-column">
          <TerrariumStage
            level={level}
            caseIndex={caseIndex}
            onSelectCase={(idx) => {
              setIsPlaying(false);
              setCaseIndex(idx);
              setTick(level.stageMode === 'colony' ? 1 : 0);
            }}
            caseResults={caseResults}
            frame={displayFrame}
            selectedBugIndex={selectedBugIdx}
            onSelectBugIndex={setSelectedBugIdx}
            trainingOverlay={trainingOverlay}
          />

          <PlaybackBar
            isPlaying={isPlaying}
            isTraining={Boolean(trainingOverlay)}
            allowAutoTune={level.allowAutoTune}
            tick={clampedTick}
            maxTick={maxTick}
            speed={speed}
            onTogglePlay={handleTogglePlay}
            onStepBack={() => {
              setIsPlaying(false);
              setTick((t) => Math.max(0, t - 1));
              sfx.step();
            }}
            onStepForward={() => {
              setIsPlaying(false);
              setTick((t) => Math.min(maxTick, t + 1));
              sfx.step();
            }}
            onRewind={() => {
              setIsPlaying(false);
              setTick(0);
              sfx.click();
            }}
            onToggleSpeed={() => setSpeed((s) => (s === 1 ? 2 : 1))}
            onTrain={handleTrain}
            onTestAll={handleTestAll}
          />

          <section className="board-section" aria-label="Neural Circuit Board">
            <CircuitBoard
              level={level}
              brain={brain}
              trace={activeTrace}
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
              onAutoTuneAll={level.allowAutoTune ? handleAutoTuneAll : undefined}
              canUndo={undoStack.length > 0}
              canRedo={redoStack.length > 0}
              onUndo={handleUndo}
              onRedo={handleRedo}
            />

            <PaletteBar
              level={level}
              placedCount={placedCount}
              onAddTool={handleAddTool}
              onClearBoard={handleClearBoard}
            />
          </section>
        </div>

        {/* Desktop Sidebar: Always-visible Boss Memo, Par Badges, Hint */}
        <aside className="side-memo-panel" aria-label="Boss Briefing">
          <div className="memo-card">
            <h3>📋 {level.title}</h3>
            <p style={{ fontSize: 11, fontWeight: 800, color: '#6c5b4f', marginBottom: 6 }}>
              {level.actTitle} · {level.subtitle}
            </p>
            <p>“{level.bossMemo}”</p>
            <div className="par-row">
              <span className={`par-badge ${levelProg?.parBlocks ? 'earned' : ''}`}>
                {levelProg?.parBlocks ? '⭐' : '☆'} Blocks ≤ {level.par.maxBlocks}
              </span>
              <span className={`par-badge ${levelProg?.parWires ? 'earned' : ''}`}>
                {levelProg?.parWires ? '⭐' : '☆'} Wires ≤ {level.par.maxWires}
              </span>
            </div>
          </div>

          <div className="memo-card">
            <h3>🖐️ Quick Controls</h3>
            <p style={{ fontSize: 12 }}>
              • <strong>Wire:</strong> Tap an output port, then tap a glowing input port (or drag directly!).
              <br />• <strong>Edit:</strong> Tap any wire or block for instant weight, decay, threshold, or Auto-Tune pills.
              <br />• <strong>Move:</strong> Drag blocks anywhere on the drafting grid.
            </p>
          </div>

          <div className="memo-card">
            <button
              type="button"
              className="hint-toggle-btn"
              onClick={() => setShowHintInSide((v) => !v)}
            >
              {showHintInSide ? '🙈 Hide Hint' : '💡 Stuck? Show Hint'}
            </button>
            {showHintInSide && (
              <p style={{ marginTop: 8, fontSize: 12.5 }}>{level.hint}</p>
            )}
          </div>
        </aside>
      </div>

      {/* ==================== MODALS ==================== */}
      {showMemo && (
        <BossMemoModal level={level} onClose={() => setShowMemo(false)} />
      )}

      {showLevelPicker && (
        <LevelPickerModal
          levels={VERTICAL_SLICE_LEVELS}
          currentIndex={levelIdx}
          progress={progress}
          onSelect={switchToLevel}
          onClose={() => setShowLevelPicker(false)}
        />
      )}

      {victoryResult && (
        <VictoryModal
          level={level}
          validation={victoryResult}
          hasNextLevel={levelIdx < VERTICAL_SLICE_LEVELS.length - 1}
          onClose={() => setVictoryResult(null)}
          onNextLevel={() => switchToLevel(levelIdx + 1)}
        />
      )}
    </div>
  );
};

export default App;

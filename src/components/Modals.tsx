import React, { useState } from 'react';
import {
  AbstractionChipKind,
  CHIP_PEEK_CATALOG,
  getPortAbsPos,
} from '../engine/types';
import { CHAPTER_1_LEVELS } from '../game/levels';
import { CanopyLevelSpec } from '../game/types';

export interface LevelProgressRecord {
  solved: boolean;
  bestBlocks: number;
  bestTicks: number;
  parBlocksEarned: boolean;
  parTicksEarned: boolean;
}

interface BriefingModalProps {
  level: CanopyLevelSpec;
  onClose: () => void;
}

export const BriefingModal: React.FC<BriefingModalProps> = ({ level, onClose }) => {
  const [showHint, setShowHint] = useState(false);

  return (
    <div className="modal-backdrop" onClick={onClose} data-testid="briefing-modal">
      <div className="modal-card briefing-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-hero-row">
          <img
            src="/assets/art/chapter1-emblem.png"
            alt="Sunlit Canopy Ladybug Diorama"
            className="modal-emblem-img"
          />
          <div>
            <div className="modal-kicker">
              Chapter 1 · Level {level.index} of {CHAPTER_1_LEVELS.length}
            </div>
            <h2 className="modal-title">{level.title}</h2>
            <div className="modal-subtitle">{level.subtitle}</div>
            {level.newConcept && (
              <span className="concept-badge">✨ {level.newConcept}</span>
            )}
          </div>
        </div>

        <p className="modal-body-text">{level.briefing}</p>

        <div className="briefing-legend">
          <span>🌿 Sturdy Oak = <strong>2</strong></span>
          <span>🪵 Flimsy Twig = <strong>1</strong></span>
          <span>☁️ Open Air / Stump = <strong>0</strong></span>
        </div>

        {showHint ? (
          <div className="hint-box" data-testid="briefing-hint-text">
            <strong>💡 Naturalist Hint:</strong> {level.hint}
          </div>
        ) : (
          <button
            type="button"
            className="hint-reveal-btn"
            onClick={() => setShowHint(true)}
            data-testid="reveal-hint-btn"
          >
            💡 Need a hint?
          </button>
        )}

        <div className="modal-actions">
          <button
            type="button"
            className="primary-modal-btn"
            onClick={onClose}
            data-testid="start-level-btn"
          >
            Start Wiring 🌿
          </button>
        </div>
      </div>
    </div>
  );
};

interface LevelPickerModalProps {
  currentIndex: number;
  progress: Record<string, LevelProgressRecord>;
  unlockedChips: AbstractionChipKind[];
  onSelectLevel: (idx: number) => void;
  onPeekChip: (chip: AbstractionChipKind) => void;
  onClose: () => void;
}

export const LevelPickerModal: React.FC<LevelPickerModalProps> = ({
  currentIndex,
  progress,
  unlockedChips,
  onSelectLevel,
  onPeekChip,
  onClose,
}) => {
  const solvedCount = CHAPTER_1_LEVELS.filter((lv) => progress[lv.id]?.solved).length;

  return (
    <div className="modal-backdrop" onClick={onClose} data-testid="level-picker-modal">
      <div className="modal-card picker-card" onClick={(e) => e.stopPropagation()}>
        <div className="picker-header">
          <img
            src="/assets/art/chapter1-emblem.png"
            alt="Chapter 1"
            className="picker-thumb"
          />
          <div style={{ flex: 1 }}>
            <div className="modal-kicker">Chapter 1 · Sunlit Canopy</div>
            <h2 className="modal-title" style={{ marginBottom: 2 }}>
              Ladybug Campaign ({solvedCount}/{CHAPTER_1_LEVELS.length})
            </h2>
            <div className="modal-subtitle">
              Master thresholds, inhibition, bias, turning & self-loop memory
            </div>
          </div>
          <button type="button" className="close-x-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="level-grid">
          {CHAPTER_1_LEVELS.map((lv, idx) => {
            const rec = progress[lv.id];
            const isCur = idx === currentIndex;
            return (
              <button
                key={lv.id}
                type="button"
                className={`level-row-btn ${isCur ? 'current' : ''} ${rec?.solved ? 'solved' : ''}`}
                onClick={() => {
                  onSelectLevel(idx);
                  onClose();
                }}
                data-testid={`pick-level-${lv.index}`}
              >
                <div className="level-num-badge">{rec?.solved ? '✓' : lv.index}</div>
                <div className="level-row-info">
                  <div className="level-row-title">{lv.title}</div>
                  <div className="level-row-sub">
                    {lv.newConcept ?? lv.subtitle}
                  </div>
                </div>
                <div className="level-row-badges">
                  {rec?.parBlocksEarned && <span title="Lean Brain Par">🧠</span>}
                  {rec?.parTicksEarned && <span title="Swift Canopy Par">⚡</span>}
                </div>
              </button>
            );
          })}
        </div>

        {unlockedChips.length > 0 && (
          <div className="unlocked-chips-strip">
            <span className="strip-label">Earned Chips:</span>
            {unlockedChips.map((chip) => (
              <button
                key={chip}
                type="button"
                className="earned-chip-pill"
                onClick={() => onPeekChip(chip)}
              >
                🔐 {CHIP_PEEK_CATALOG[chip].name} · 👁 Peek
              </button>
            ))}
          </div>
        )}

        <div className="upcoming-chapters-strip">
          <span>🐛 Chapter 2: Inchworm Meadow (M3)</span>
          <span>🐜 Chapter 3: Ant Islands (M4)</span>
        </div>
      </div>
    </div>
  );
};

interface VictoryModalProps {
  level: CanopyLevelSpec;
  ticks: number;
  blocks: number;
  newlyUnlockedChip?: AbstractionChipKind;
  hasNextLevel: boolean;
  onNextLevel: () => void;
  onReplay: () => void;
  onPeekChip: (chip: AbstractionChipKind) => void;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  level,
  ticks,
  blocks,
  newlyUnlockedChip,
  hasNextLevel,
  onNextLevel,
  onReplay,
  onPeekChip,
}) => {
  const parBlocks = blocks <= level.par.maxBlocks;
  const parTicks = ticks <= level.par.maxTicks;

  return (
    <div className="modal-backdrop" data-testid="victory-modal">
      <div className="modal-card victory-card" onClick={(e) => e.stopPropagation()}>
        <div className="victory-banner">🎉 Canopy Cleared!</div>
        <h2 className="modal-title" style={{ textAlign: 'center', marginBottom: 4 }}>
          Level {level.index}: {level.title}
        </h2>
        <p className="modal-subtitle" style={{ textAlign: 'center', marginBottom: 14 }}>
          Every aphid munched safely across the sunlit oak!
        </p>

        <div className="victory-stats-row">
          <div className={`stat-box ${parBlocks ? 'earned' : ''}`}>
            <div className="stat-icon">🧠</div>
            <div className="stat-val">{blocks}</div>
            <div className="stat-lbl">
              Blocks {parBlocks ? '· PAR ★' : `(Par ≤ ${level.par.maxBlocks})`}
            </div>
          </div>
          <div className={`stat-box ${parTicks ? 'earned' : ''}`}>
            <div className="stat-icon">⚡</div>
            <div className="stat-val">{ticks}</div>
            <div className="stat-lbl">
              Ticks {parTicks ? '· PAR ★' : `(Par ≤ ${level.par.maxTicks})`}
            </div>
          </div>
        </div>

        {(newlyUnlockedChip || level.unlocksChip) && (
          <div className="chip-unlock-showcase" data-testid="latch-unlock-card">
            <img
              src="/assets/art/latch-chip-emblem.png"
              alt="Latch Abstraction Chip"
              className="unlock-chip-art"
            />
            <div className="unlock-chip-copy">
              <div className="unlock-kicker">
                {newlyUnlockedChip ? '✨ NEW ABSTRACTION CHIP UNLOCKED!' : '🔐 ABSTRACTION CHIP EARNED'}
              </div>
              <div className="unlock-name">
                {CHIP_PEEK_CATALOG[newlyUnlockedChip ?? level.unlocksChip!].name}
              </div>
              <div className="unlock-desc">
                You hand-wired self-loop memory! Drop the compact <strong>Latch Chip</strong> onto future boards anytime.
              </div>
              <button
                type="button"
                className="peek-inline-btn"
                onClick={() => onPeekChip(newlyUnlockedChip ?? level.unlocksChip!)}
              >
                👁 Peek Inside Circuit
              </button>
            </div>
          </div>
        )}

        <div className="modal-actions">
          <button type="button" className="secondary-modal-btn" onClick={onReplay}>
            Optimize Brain
          </button>
          {hasNextLevel ? (
            <button
              type="button"
              className="primary-modal-btn"
              onClick={onNextLevel}
              data-testid="next-level-btn"
            >
              Next Level →
            </button>
          ) : (
            <button
              type="button"
              className="primary-modal-btn"
              onClick={onReplay}
              data-testid="chapter-complete-btn"
            >
              Chapter 1 Mastered! 🏆
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

interface ChipPeekModalProps {
  chip: AbstractionChipKind;
  onClose: () => void;
}

export const ChipPeekModal: React.FC<ChipPeekModalProps> = ({ chip, onClose }) => {
  const info = CHIP_PEEK_CATALOG[chip];
  const nodeMap = new Map(info.internalGraph.nodes.map((n) => [n.id, n]));

  return (
    <div className="modal-backdrop" onClick={onClose} data-testid="chip-peek-modal">
      <div className="modal-card peek-card" onClick={(e) => e.stopPropagation()}>
        <div className="picker-header" style={{ marginBottom: 10 }}>
          {chip === 'latch' && (
            <img
              src="/assets/art/latch-chip-emblem.png"
              alt="Latch Chip"
              className="picker-thumb"
            />
          )}
          <div style={{ flex: 1 }}>
            <div className="modal-kicker">Inside Abstraction Chip</div>
            <h2 className="modal-title" style={{ marginBottom: 2 }}>
              {info.name}
            </h2>
            <div className="modal-subtitle">{info.tagline} · {info.unlockedIn}</div>
          </div>
          <button type="button" className="close-x-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <p className="modal-body-text" style={{ marginBottom: 12 }}>
          {info.summary}
        </p>

        <div className="peek-schematic-box">
          <svg viewBox="0 0 610 250" className="peek-svg">
            {info.internalGraph.wires.map((w) => {
              const fn = nodeMap.get(w.fromNode);
              const tn = nodeMap.get(w.toNode);
              if (!fn || !tn) return null;
              const p1 = getPortAbsPos(fn, 'out', w.fromPort);
              const p2 = getPortAbsPos(tn, 'in', w.toPort);
              const selfLoop = w.fromNode === w.toNode;
              const d = selfLoop
                ? `M ${p1.x} ${p1.y} C ${p1.x + 48} ${p1.y - 72}, ${p2.x - 48} ${p2.y - 72}, ${p2.x} ${p2.y}`
                : `M ${p1.x} ${p1.y} C ${(p1.x + p2.x) / 2} ${p1.y}, ${(p1.x + p2.x) / 2} ${p2.y}, ${p2.x} ${p2.y}`;
              const col = (w.decayTicks ?? 0) > 0 ? '#d97706' : w.weight < 0 ? '#e11d48' : '#0284c7';
              const midX = (p1.x + p2.x) / 2;
              const midY = selfLoop ? p1.y - 56 : (p1.y + p2.y) / 2;
              return (
                <g key={w.id}>
                  <path
                    d={d}
                    fill="none"
                    stroke={col}
                    strokeWidth={3}
                    strokeDasharray={selfLoop ? '8 3' : (w.decayTicks ?? 0) > 0 ? '6 3' : undefined}
                  />
                  <rect x={midX - 18} y={midY - 10} width={36} height={20} rx={10} fill="#fff" stroke={col} strokeWidth={1.6} />
                  <text x={midX} y={midY + 4} textAnchor="middle" fontSize="10" fontWeight="800" fill={col}>
                    {w.weight > 0 ? `+${w.weight}` : w.weight}
                    {selfLoop ? '↺' : w.decayTicks ? `·${w.decayTicks}t` : ''}
                  </text>
                </g>
              );
            })}

            {info.internalGraph.nodes.map((n) => (
              <g key={n.id} transform={`translate(${n.x}, ${n.y})`}>
                {n.kind === 'neuron' ? (
                  <>
                    <circle r={28} fill="#dcfce7" stroke="#15803d" strokeWidth={2.2} />
                    <text y={5} textAnchor="middle" fontSize="13" fontWeight="900" fill="#14532d">
                      ≥{n.threshold ?? 1}
                    </text>
                  </>
                ) : (
                  <>
                    <rect
                      x={-54}
                      y={-20}
                      width={108}
                      height={40}
                      rx={11}
                      fill={n.kind === 'input' ? '#f0fdf4' : n.kind === 'bias' ? '#dbeafe' : '#fff7ed'}
                      stroke={n.kind === 'input' ? '#15803d' : n.kind === 'bias' ? '#1d4ed8' : '#c2410c'}
                      strokeWidth={2}
                    />
                    <text y={4} textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#1e293b">
                      {n.kind === 'bias' ? `BIAS +${n.biasValue ?? 1}` : n.label ?? n.kind}
                    </text>
                  </>
                )}
              </g>
            ))}
          </svg>
        </div>

        <div className="modal-actions">
          <button type="button" className="primary-modal-btn" onClick={onClose}>
            Got It!
          </button>
        </div>
      </div>
    </div>
  );
};

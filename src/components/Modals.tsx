import React, { useState } from 'react';
import { LevelSpec, LevelValidationResult } from '../levels/types';

export interface LevelProgressRecord {
  solved: boolean;
  parBlocks: boolean;
  parWires: boolean;
}

export const BossMemoModal: React.FC<{
  level: LevelSpec;
  onClose: () => void;
}> = ({ level, onClose }) => {
  const [showHint, setShowHint] = useState(false);

  return (
    <div className="modal-backdrop" onClick={onClose} data-testid="boss-memo-modal">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <p className="modal-subtitle">
          {level.actTitle} · Floor {level.number}
        </p>
        <h2>📋 {level.title}</h2>
        <p style={{ lineHeight: 1.5, margin: '8px 0 12px', fontSize: 14 }}>
          <strong>Boss Memo:</strong> “{level.bossMemo}”
        </p>

        <div className="par-row">
          <span className="par-badge">⭐ Lean Headcount: ≤ {level.par.maxBlocks} blocks</span>
          <span className="par-badge">⭐ Tidy Wiring: ≤ {level.par.maxWires} wires</span>
        </div>

        <div style={{ marginTop: 12 }}>
          <button
            type="button"
            className="hint-toggle-btn"
            onClick={() => setShowHint((v) => !v)}
            data-testid="modal-hint-toggle"
          >
            {showHint ? '🙈 Hide Hint' : '💡 Need a Hint?'}
          </button>
          {showHint && (
            <p
              style={{
                marginTop: 8,
                padding: '9px 11px',
                background: '#fff3d6',
                border: '1.5px solid #c77e08',
                borderRadius: 8,
                fontSize: 13,
                lineHeight: 1.45,
              }}
            >
              {level.hint}
            </p>
          )}
        </div>

        <div className="modal-actions">
          <button type="button" className="ctrl-btn primary" onClick={onClose} data-testid="start-level-btn">
            Got it — Let’s Wire!
          </button>
        </div>
      </div>
    </div>
  );
};

export const VictoryModal: React.FC<{
  level: LevelSpec;
  validation: LevelValidationResult;
  hasNextLevel: boolean;
  onClose: () => void;
  onNextLevel: () => void;
}> = ({ level, validation, hasNextLevel, onClose, onNextLevel }) => {
  const [showRealAI, setShowRealAI] = useState(false);

  return (
    <div className="modal-backdrop" onClick={onClose} data-testid="victory-modal">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <p className="modal-subtitle">
          {level.actTitle} · Floor {level.number} Cleared!
        </p>
        <h2>🎉 Promotion Approved!</h2>
        <p style={{ lineHeight: 1.5, margin: '6px 0 10px', fontSize: 14 }}>
          All {validation.caseResults.length} test cases passed for <strong>{level.title}</strong>.
          Management is cautiously impressed.
        </p>

        <div className="par-row">
          <span className={`par-badge ${validation.parBlocksMet ? 'earned' : ''}`}>
            {validation.parBlocksMet ? '⭐' : '☆'} Blocks: {validation.placedBlockCount} / Par ≤ {level.par.maxBlocks}
          </span>
          <span className={`par-badge ${validation.parWiresMet ? 'earned' : ''}`}>
            {validation.parWiresMet ? '⭐' : '☆'} Wires: {validation.wireCount} / Par ≤ {level.par.maxWires}
          </span>
        </div>

        <div style={{ marginTop: 12 }}>
          <button
            type="button"
            className="hint-toggle-btn"
            onClick={() => setShowRealAI((v) => !v)}
            data-testid="real-ai-toggle"
          >
            {showRealAI ? '▾ Hide Real AI Note' : '🔬 Behind the Curtain (Real AI Note)'}
          </button>
          {showRealAI && (
            <div className="real-ai-box" data-testid="real-ai-content">
              {level.realAINote}
            </div>
          )}
        </div>

        <div className="modal-actions">
          <button type="button" className="ctrl-btn" onClick={onClose}>
            Keep Tinkering
          </button>
          {hasNextLevel && (
            <button
              type="button"
              className="ctrl-btn primary"
              onClick={onNextLevel}
              data-testid="next-level-btn"
            >
              Next Floor →
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const LevelPickerModal: React.FC<{
  levels: LevelSpec[];
  currentIndex: number;
  progress: Record<string, LevelProgressRecord>;
  onSelect: (idx: number) => void;
  onClose: () => void;
}> = ({ levels, currentIndex, progress, onSelect, onClose }) => {
  return (
    <div className="modal-backdrop" onClick={onClose} data-testid="level-picker-modal">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <p className="modal-subtitle">BioLogic Corp. · Elevator Directory</p>
        <h2>🛗 Select Floor</h2>

        <div className="level-list">
          {levels.map((lvl, idx) => {
            const p = progress[lvl.id];
            return (
              <button
                key={lvl.id}
                type="button"
                className={`level-item ${idx === currentIndex ? 'current' : ''}`}
                onClick={() => {
                  onSelect(idx);
                  onClose();
                }}
                data-testid={`pick-level-${lvl.id}`}
              >
                <div>
                  <div className="level-item-title">
                    Floor {lvl.number}: {lvl.title}
                  </div>
                  <div className="level-item-sub">
                    {lvl.actTitle} · {lvl.subtitle}
                  </div>
                </div>
                <div style={{ fontSize: 13, fontWeight: 900, whiteSpace: 'nowrap' }}>
                  {p?.solved ? '✅' : '⬜'} {p?.parBlocks ? '⭐' : ''}
                  {p?.parWires ? '⭐' : ''}
                </div>
              </button>
            );
          })}
        </div>

        <div className="modal-actions">
          <button type="button" className="ctrl-btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

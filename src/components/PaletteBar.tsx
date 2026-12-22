import React from 'react';
import { AbstractionChipKind, PaletteBlockKind } from '../engine/types';
import { CanopyLevelSpec } from '../game/types';

interface PaletteBarProps {
  level: CanopyLevelSpec;
  unlockedChips: AbstractionChipKind[];
  placedCount: number;
  onAddTool: (tool: PaletteBlockKind) => void;
  onPeekChip: (chip: AbstractionChipKind) => void;
  onClearBoard: () => void;
}

const TOOL_META: Record<
  PaletteBlockKind,
  { icon: string; label: string; isChip?: boolean }
> = {
  neuron: { icon: '🟢', label: '+ Neuron' },
  bias: { icon: '🔵', label: '+ Bias' },
  latch: { icon: '🔐', label: '+ Latch', isChip: true },
  pacemaker: { icon: '💓', label: '+ Pacemaker', isChip: true },
  inch_motor: { icon: '🐛', label: '+ Inch Motor', isChip: true },
  ant_walk: { icon: '🐜', label: '+ Ant Walk', isChip: true },
};

export const PaletteBar: React.FC<PaletteBarProps> = ({
  level,
  unlockedChips,
  placedCount,
  onAddTool,
  onPeekChip,
  onClearBoard,
}) => {
  const atCap =
    level.maxPlaceableNodes !== undefined && placedCount >= level.maxPlaceableNodes;

  // Include level's base palette + Latch chip if unlocked (for replay & experimentation!)
  const visibleTools: PaletteBlockKind[] = [...level.palette];
  if (
    unlockedChips.includes('latch') &&
    level.index >= 5 &&
    !visibleTools.includes('latch')
  ) {
    visibleTools.push('latch');
  }

  return (
    <div className="palette-dock" role="toolbar" aria-label="Circuit Component Palette">
      {visibleTools.length === 0 ? (
        <span className="palette-hint">
          Direct wire puzzle — connect the left sensor to the right actuator!
        </span>
      ) : (
        visibleTools.map((tool) => {
          const meta = TOOL_META[tool];
          return (
            <div key={tool} className="palette-tool-group">
              <button
                type="button"
                className={`tool-btn ${meta.isChip ? 'chip-btn' : ''}`}
                disabled={atCap}
                onClick={() => onAddTool(tool)}
                data-testid={`add-tool-${tool}`}
                title={`Add ${meta.label} to neural board`}
              >
                <span>{meta.icon}</span>
                <span>{meta.label}</span>
              </button>
              {meta.isChip && (
                <button
                  type="button"
                  className="chip-peek-mini"
                  onClick={() => onPeekChip(tool as AbstractionChipKind)}
                  title={`Peek inside ${meta.label}`}
                  aria-label={`Peek inside ${tool} chip`}
                >
                  👁
                </button>
              )}
            </div>
          );
        })
      )}

      <button
        type="button"
        className="tool-btn clear-btn"
        onClick={onClearBoard}
        data-testid="clear-board-btn"
        title="Remove all placed blocks and wires"
      >
        ↺ Clear
      </button>
    </div>
  );
};

import React from 'react';
import { LevelSpec, PaletteTool } from '../levels/types';

interface PaletteBarProps {
  level: LevelSpec;
  placedCount: number;
  onAddTool: (tool: PaletteTool) => void;
  onClearBoard: () => void;
}

const TOOL_META: Record<PaletteTool, { icon: string; label: string }> = {
  neuron: { icon: '🧠', label: '+ Neuron' },
  bias: { icon: '🔋', label: '+ Bias' },
  split: { icon: '🔀', label: '+ Split' },
  merge: { icon: '🔗', label: '+ Merge' },
  antenna: { icon: '📡', label: '+ Antenna' },
};

export const PaletteBar: React.FC<PaletteBarProps> = ({
  level,
  placedCount,
  onAddTool,
  onClearBoard,
}) => {
  const atCap =
    level.maxPlaceableNodes !== undefined && placedCount >= level.maxPlaceableNodes;

  return (
    <div className="palette-dock" role="toolbar" aria-label="Circuit Component Palette">
      <div className="palette-tools">
        {level.palette.map((tool) => {
          const meta = TOOL_META[tool];
          return (
            <button
              key={tool}
              type="button"
              className="tool-btn"
              disabled={atCap}
              onClick={() => onAddTool(tool)}
              data-testid={`add-tool-${tool}`}
              title={atCap ? `Max ${level.maxPlaceableNodes} blocks on this level` : `Add ${meta.label}`}
            >
              <span>{meta.icon}</span>
              <span>{meta.label}</span>
            </button>
          );
        })}
      </div>

      <div className="palette-meta">
        <button
          type="button"
          className="tool-btn"
          style={{ background: '#fde5e2', color: '#8c2219', borderColor: '#8c2219' }}
          onClick={onClearBoard}
          data-testid="clear-board-btn"
        >
          ↺ Clear
        </button>
      </div>
    </div>
  );
};

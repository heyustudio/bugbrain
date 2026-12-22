import React from 'react';
import { SimStatus } from '../game/types';

export type PlaySpeed = 1 | 2 | 4;

interface PlaybackBarProps {
  isPlaying: boolean;
  status: SimStatus;
  speed: PlaySpeed;
  onTogglePlay: () => void;
  onStep: () => void;
  onReset: () => void;
  onSetSpeed: (s: PlaySpeed) => void;
}

export const PlaybackBar: React.FC<PlaybackBarProps> = ({
  isPlaying,
  status,
  speed,
  onTogglePlay,
  onStep,
  onReset,
  onSetSpeed,
}) => {
  const finished = status === 'won' || status === 'failed';

  return (
    <div className="playback-bar" role="toolbar" aria-label="Simulation Controls">
      <button
        type="button"
        className={`play-btn ${isPlaying ? 'playing' : ''} ${finished ? 'replay' : ''}`}
        onClick={onTogglePlay}
        data-testid="play-pause-btn"
      >
        {isPlaying ? '⏸ Pause' : finished ? '▶ Run Again' : '▶ Play'}
      </button>

      <button
        type="button"
        className="ctrl-btn"
        onClick={onStep}
        disabled={isPlaying}
        data-testid="step-btn"
        title="Step forward 1 tick (S)"
      >
        ⏭ Step
      </button>

      <button
        type="button"
        className="ctrl-btn"
        onClick={onReset}
        data-testid="reset-btn"
        title="Reset ladybug to start (R)"
      >
        ↺ Reset
      </button>

      <div className="speed-group" role="group" aria-label="Simulation speed">
        {([1, 2, 4] as PlaySpeed[]).map((s) => (
          <button
            key={s}
            type="button"
            className={`speed-btn ${speed === s ? 'active' : ''}`}
            onClick={() => onSetSpeed(s)}
            data-testid={`speed-btn-${s}`}
          >
            {s}×
          </button>
        ))}
      </div>
    </div>
  );
};

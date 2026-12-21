import React from 'react';

interface PlaybackBarProps {
  isPlaying: boolean;
  isTraining: boolean;
  allowAutoTune: boolean;
  tick: number;
  maxTick: number;
  speed: 1 | 2;
  onTogglePlay: () => void;
  onStepBack: () => void;
  onStepForward: () => void;
  onRewind: () => void;
  onToggleSpeed: () => void;
  onTrain: () => void;
  onTestAll: () => void;
}

export const PlaybackBar: React.FC<PlaybackBarProps> = ({
  isPlaying,
  isTraining,
  allowAutoTune,
  tick,
  maxTick,
  speed,
  onTogglePlay,
  onStepBack,
  onStepForward,
  onRewind,
  onToggleSpeed,
  onTrain,
  onTestAll,
}) => {
  return (
    <div className="playback-bar" role="toolbar" aria-label="Simulation Controls">
      <div className="playback-group">
        <button
          type="button"
          className="ctrl-btn play-btn"
          onClick={onTogglePlay}
          disabled={isTraining}
          data-testid="play-pause-btn"
        >
          {isPlaying ? '⏸ Pause' : '▶ Play'}
        </button>
        <button
          type="button"
          className="ctrl-btn"
          onClick={onRewind}
          disabled={isTraining || tick === 0}
          aria-label="Rewind"
          title="Rewind"
          data-testid="rewind-btn"
        >
          ⏮
        </button>
        <button
          type="button"
          className="ctrl-btn"
          onClick={onStepBack}
          disabled={isTraining || tick === 0}
          aria-label="Step Back"
          title="Step Back"
          data-testid="step-back-btn"
        >
          ◀
        </button>
        <button
          type="button"
          className="ctrl-btn"
          onClick={onStepForward}
          disabled={isTraining || tick >= maxTick}
          aria-label="Step Forward"
          title="Step Forward"
          data-testid="step-fwd-btn"
        >
          ▶|
        </button>
        <button
          type="button"
          className="ctrl-btn"
          onClick={onToggleSpeed}
          disabled={isTraining}
          title="Playback Speed"
          data-testid="speed-btn"
        >
          {speed}×
        </button>
        <span className="tick-badge" data-testid="tick-badge">
          T {tick}/{maxTick}
        </span>
      </div>

      <div className="playback-group">
        {allowAutoTune && (
          <button
            type="button"
            className="ctrl-btn train-btn"
            onClick={onTrain}
            disabled={isTraining}
            data-testid="train-btn"
          >
            {isTraining ? '⚡ Training...' : '⚡ Train'}
          </button>
        )}
        <button
          type="button"
          className="ctrl-btn primary"
          onClick={onTestAll}
          disabled={isTraining}
          data-testid="test-all-btn"
        >
          ✓ Test All
        </button>
      </div>
    </div>
  );
};

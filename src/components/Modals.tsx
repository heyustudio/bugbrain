import { useState } from 'react';
import { assetUrl } from '../assets';
import { BrainGraph } from '../engine/types';
import { CanopyLevelSpec } from '../game/types';
import { CHAPTER_STARS, LevelRecord, result, stars } from '../game/progress';
import { Icon, Round, Stars, StarTally } from './Controls';
import { Dialog } from './Dialog';
import { Lessons, Sound } from './Menu';

interface PauseProps {
  level: CanopyLevelSpec;
  onResume: () => void;
  onMap: () => void;
  onRestart: () => void;
  onSkip?: () => void;
  onSound: () => void;
  muted: boolean;
}

export function Pause({ level, onResume, onMap, onRestart, onSkip, onSound, muted }: PauseProps) {
  const [help, setHelp] = useState(false);
  if (help) return <Lessons onClose={() => setHelp(false)}/>;
  return (
    <Dialog title={level.title} onClose={onResume} className="pause">
      <p>{level.briefing}</p>
      <div className="goals">
        <span title="Blocks for a star"><Icon name="neuron"/>{level.par.maxBlocks} {level.par.maxBlocks === 1 ? 'block' : 'blocks'}</span>
        <span title="Moves for a star"><Icon name="clock"/>{level.par.maxTicks} moves</span>
      </div>
      <div className="actions">
        <Round icon="levels" label="Levels" onClick={onMap}/>
        <Round icon="play" label="Resume" tone="green" className="large" onClick={onResume}/>
        <Sound muted={muted} onSound={onSound}/>
      </div>
      <div className="pause-footer">
        <button className="text-action" onClick={onRestart}><Icon name="restart"/> Restore puzzle</button>
        {onSkip && <button className="text-action" onClick={onSkip}><Icon name="skip"/> Skip level</button>}
        <button className="text-action" onClick={() => setHelp(true)}><Icon name="help"/> How to play</button>
      </div>
    </Dialog>
  );
}

interface VictoryProps {
  level: CanopyLevelSpec;
  ticks: number;
  brain: BrainGraph;
  onReplay: () => void;
  onMap: () => void;
  onNext?: () => void;
  best?: LevelRecord;
  total: number;
  gained: number;
}

export function Victory({ level, ticks, brain, onReplay, onMap, onNext, best, total, gained }: VictoryProps) {
  const earned = result(level, brain, ticks);
  const count = stars(earned);
  const { maxBlocks, maxTicks } = level.par;
  const blockGoal = maxBlocks === 1 ? '1 block' : maxBlocks + ' blocks';
  const personalBest = stars(best);
  const improved = gained > 0 && personalBest > gained;
  const title = gained > 0 && total === CHAPTER_STARS ? 'All stars collected!'
    : improved ? 'New best!' : count === 3 ? 'Perfect!' : 'Well done!';
  return (
    <Dialog title={title} onClose={onReplay} className="victory">
      <img className="winner" alt="" src={assetUrl('assets/forest/cheer.webp')}/>
      <StarTally total={total}/>
      <Stars count={improved ? personalBest : count}/>
      <p>Level {level.index} · {level.title}</p>
      <div className="goals">
        <span className={earned.parBlocksEarned ? 'met' : ''}>
          <Icon name="neuron"/>{earned.bestBlocks === 0 ? 'No blocks' : earned.bestBlocks === 1 ? '1 block' : earned.bestBlocks + ' blocks'}
        </span>
        <span className={earned.parTicksEarned ? 'met' : ''}>
          <Icon name="clock"/>{ticks} moves
        </span>
      </div>
      {personalBest > count ? <small>{improved ? 'All three stars across your runs!' : `Best so far · ${personalBest} stars`}</small>
        : personalBest < 3 && <small>Try {best?.parBlocksEarned ? maxTicks + ' moves' : blockGoal} for another star!</small>}
      <div className="actions">
        <Round icon="restart" label="Replay" onClick={onReplay}/>
        {onNext && <Round icon="levels" label="Levels" onClick={onMap}/>}
        <Round icon={onNext ? 'next' : 'levels'} tone="green" className="large"
          label={onNext ? 'Next level' : 'Levels'} onClick={onNext ?? onMap}/>
      </div>
    </Dialog>
  );
}

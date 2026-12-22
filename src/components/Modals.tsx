import { useState } from 'react';
import { assetUrl } from '../assets';
import { BrainGraph, countPlaceableNodes } from '../engine/types';
import { CanopyLevelSpec } from '../game/types';
import { result, stars } from '../game/progress';
import { Icon, Round, Stars } from './Controls';
import { Dialog } from './Dialog';
import { Lessons, Sound } from './Menu';

interface PauseProps {
  level: CanopyLevelSpec;
  onResume: () => void;
  onMap: () => void;
  onRestart: () => void;
  onSound: () => void;
  muted: boolean;
}

export function Pause({ level, onResume, onMap, onRestart, onSound, muted }: PauseProps) {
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
  chapterCleared: boolean;
}

export function Victory({ level, ticks, brain, onReplay, onMap, onNext, chapterCleared }: VictoryProps) {
  const earned = result(level, brain, ticks);
  const count = stars(earned);
  return (
    <Dialog title={chapterCleared && !onNext ? 'Canopy clear!' : count === 3 ? 'Perfect!' : 'Well done!'}
      onClose={onReplay} className="victory">
      <img className="winner" alt="" src={assetUrl('assets/forest/cheer.webp')}/>
      <Stars count={count}/>
      {count < 3 && <div className="goals">
        {!earned.parBlocksEarned && <span title="Blocks used">
          <Icon name="neuron"/>{countPlaceableNodes(brain)} / {level.par.maxBlocks}
        </span>}
        {!earned.parTicksEarned && <span title="Moves taken">
          <Icon name="clock"/>{ticks} / {level.par.maxTicks}
        </span>}
      </div>}
      <div className="actions">
        <Round icon="restart" label="Replay" onClick={onReplay}/>
        {onNext && <Round icon="levels" label="Levels" onClick={onMap}/>}
        <Round icon={onNext ? 'next' : 'levels'} tone="green" className="large"
          label={onNext ? 'Next level' : 'Levels'} onClick={onNext ?? onMap}/>
      </div>
    </Dialog>
  );
}

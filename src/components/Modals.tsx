import { useState } from 'react';
import { assetUrl } from '../assets';
import { BrainGraph } from '../engine/types';
import { CanopyLevelSpec } from '../game/types';
import { CHAPTER_STARS, LevelRecord, result, stars } from '../game/progress';
import { Icon, Round, StarMedals, StarTally } from './Controls';
import { Dialog } from './Dialog';
import { Lessons, Sound } from './Menu';

interface PauseProps {
  level: CanopyLevelSpec;
  best?: LevelRecord;
  onResume: () => void;
  onMap: () => void;
  onRestart: () => void;
  onSkip?: () => void;
  onSound: () => void;
  muted: boolean;
}

export function Pause({ level, best, onResume, onMap, onRestart, onSkip, onSound, muted }: PauseProps) {
  const [help, setHelp] = useState(false);
  if (help) return <Lessons onClose={() => setHelp(false)}/>;
  return (
    <Dialog title={level.title} onClose={onResume} className="pause">
      <p>{level.briefing}</p>
      <StarMedals
        solved={!!best?.solved}
        blocksEarned={!!best?.parBlocksEarned}
        ticksEarned={!!best?.parTicksEarned}
        blocks={best?.solved ? best.bestBlocks : undefined}
        ticks={best?.solved ? best.bestTicks : undefined}
      />
      <div className="actions">
        <Round icon="levels" label="Levels" onClick={onMap}/>
        <Round icon="play" label="Resume" tone="green" className="large" onClick={onResume}/>
        <Sound muted={muted} onSound={onSound}/>
      </div>
      <div className="pause-footer">
        <button className="text-action" onClick={onRestart}><Icon name="restart"/> Restore</button>
        {onSkip && <button className="text-action" onClick={onSkip}><Icon name="skip"/> Skip</button>}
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
  const combined = result(level, brain, ticks, best);
  const count = stars(combined);
  const improved = gained > 0 && count > gained;
  const title = gained > 0 && total === CHAPTER_STARS ? 'All stars collected!'
    : count === 3 ? 'Perfect!' : improved ? 'New star!' : 'Well done!';
  return (
    <Dialog title={title} onClose={onReplay} className="victory">
      <img className="winner" alt="" src={assetUrl('assets/forest/cheer.webp')}/>
      <StarTally total={total}/>
      <p>Level {level.index} · {level.title}</p>
      <StarMedals
        solved
        blocksEarned={combined.parBlocksEarned}
        ticksEarned={combined.parTicksEarned}
        blocks={combined.parBlocksEarned ? combined.bestBlocks : earned.bestBlocks}
        ticks={combined.parTicksEarned ? combined.bestTicks : ticks}
      />
      <div className="actions">
        <Round icon="restart" label="Replay" onClick={onReplay}/>
        {onNext && <Round icon="levels" label="Levels" onClick={onMap}/>}
        <Round icon={onNext ? 'next' : 'levels'} tone="green" className="large"
          label={onNext ? 'Next level' : 'Levels'} onClick={onNext ?? onMap}/>
      </div>
    </Dialog>
  );
}

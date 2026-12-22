import { CSSProperties, ReactNode, useEffect, useState } from 'react';
import { assetUrl } from '../assets';
import { sfx } from '../audio/sfx';
import { CHAPTER_1_LEVELS } from '../game/levels';
import { Campaign, stars, totalStars } from '../game/progress';
import { Icon, Pollen, Round, Stars } from './Controls';
import { Dialog } from './Dialog';
import { Sparks } from './Sparks';

interface HomeProps {
  muted: boolean;
  onSound: () => void;
  onPlay: () => void;
  phase?: 'loading' | 'exiting' | 'ready';
  fromBoot?: boolean;
  loadingBar?: ReactNode;
}

export function Sound({ muted, onSound }: Pick<HomeProps, 'muted' | 'onSound'>) {
  return <Round label={muted ? 'Unmute audio' : 'Mute audio'} icon={muted ? 'mute' : 'sound'} onClick={onSound} />;
}

export function Home({ muted, onSound, onPlay, phase = 'ready', fromBoot = false, loadingBar }: HomeProps) {
  const [help, setHelp] = useState(false);
  const [smiling, smile] = useState(false);
  useEffect(() => {
    if (!smiling) return;
    const timeout = window.setTimeout(() => smile(false), 1050);
    return () => clearTimeout(timeout);
  }, [smiling]);

  const loading = phase === 'loading';
  const showForeground = !loading;
  const moodClass = loading ? 'loading' : fromBoot ? 'revealed' : '';

  return (
    <main className={`home scene ${moodClass}`} aria-label="Bug Brain">
      <div className="illustration">
        <picture>
          <source media="(max-aspect-ratio: 1/1)" srcSet={assetUrl('assets/forest/grove-tall.webp')}/>
          <img src={assetUrl('assets/forest/grove.webp')} alt="" fetchPriority="high" />
        </picture>
        {showForeground && (
          <picture className={smiling ? 'smile greeting' : 'smile'}>
            <source media="(max-aspect-ratio: 1/1)" srcSet={assetUrl('assets/forest/smile-mobile.webp')}/>
            <img src={assetUrl('assets/forest/smile.webp')} alt="" />
          </picture>
        )}
      </div>
      <div className="home-scrim" aria-hidden="true" />
      <Pollen />
      {loadingBar}
      {showForeground && (
        <>
          <h1 className="brand"><img src={assetUrl('assets/forest/title.webp')} alt="Bug Brain" draggable={false}/></h1>
          <button className="start" onClick={onPlay} aria-label="Play">
            <span><Icon name="play"/>Play</span>
          </button>
          <button className="pet" aria-label="Say hello to Ruby" onClick={() => { smile(true); sfx.giggle(); }}>
            {smiling && <><Icon name="star"/><Icon name="star"/><Icon name="star"/></>}
          </button>
          <nav className="home-tools">
            <Sound muted={muted} onSound={onSound}/>
            <Round label="How to play" icon="help" onClick={() => setHelp(true)} />
          </nav>
          {help && <Lessons onClose={() => setHelp(false)}/>}
        </>
      )}
    </main>
  );
}

export function Lessons({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="How to play" onClose={onClose}>
      <div className="lesson">
        <div><img src={assetUrl('assets/forest/aphid.webp')} alt=""/>Help Ruby eat every aphid.</div>
        <div><Icon name="hand"/>Drag between dots, or tap a pair.</div>
        <div><Sparks value={2} slots/>Tap a wire or block, then slide to set its sparks.</div>
        <div><Sparks value={-1} signed/>Pink wires take sparks away.</div>
        <div><Icon name="hand"/>Drag a block to move it. Drag a gold dot to wire it.</div>
        <div><Icon name="play"/>Press play. Drag across the forest to rewind or skip ahead.</div>
      </div>
    </Dialog>
  );
}

// Stops on the painted path in landscape and portrait, in percent of each illustration.
const stops = [
  [12, 69, 21, 82], [27.5, 40, 74, 66], [42, 64, 16, 54],
  [57, 36, 76, 40], [73, 56, 23, 29], [86, 29, 73, 18],
];

interface MapProps {
  progress: Campaign['progress'];
  onHome: () => void;
  onChoose: (index: number) => void;
}

export function LevelMap({ progress, onHome, onChoose }: MapProps) {
  const current = CHAPTER_1_LEVELS.findIndex(level => !progress[level.id]?.solved);
  return (
    <main className="map scene" aria-label="Levels">
      <div className="trail">
        {CHAPTER_1_LEVELS.map((level, i) => {
          const [x, y, tx, ty] = stops[i];
          const count = stars(progress[level.id]);
          return (
            <button key={level.id} aria-label={`Level ${level.index}, ${level.title}, ${count} stars`}
              data-level={level.index} data-testid={`pick-level-${level.index}`}
              className={`stop ${i === current ? 'current' : ''}`}
              style={{ '--x': x + '%', '--y': y + '%', '--tx': tx + '%', '--ty': ty + '%', '--delay': 60 * i + 'ms' } as CSSProperties}
              onClick={() => onChoose(i)}>
              <span className={`marker ${i === current ? 'green' : count ? 'gold' : 'wood'}`}>
                {i === current && <img className="scout" src={assetUrl('assets/forest/ruby.webp')} alt="" />}
                {level.index}
                <Stars count={count}/>
              </span>
            </button>
          );
        })}
      </div>
      <Pollen/>
      <header className="hud">
        <Round label="Home" icon="back" onClick={onHome}/>
        <h1>Sunlit Canopy</h1>
        <div className="tally"><Icon name="star"/>{totalStars(progress)}/{CHAPTER_1_LEVELS.length * 3}</div>
      </header>
    </main>
  );
}

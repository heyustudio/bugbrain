import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { assetUrl } from '../assets';
import { sfx } from '../audio/sfx';
import { CHAPTER_1_LEVELS } from '../game/levels';
import { Campaign, stars, totalStars } from '../game/progress';
import { Icon, Pollen, Round, Stars, StarTally } from './Controls';
import { Dialog } from './Dialog';
import { Sparks } from './Sparks';
import '../styles/map.css';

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
        <div><img src={assetUrl('assets/forest/hand.webp')} alt=""/>Drag between dots, or tap a pair.</div>
        <div><Sparks value={2} slots/>Tap a wire to pick its sparks, or tap a block and slide.</div>
        <div><Sparks value={-1} signed/>Pink wires take sparks away.</div>
        <div><img src={assetUrl('assets/forest/hand.webp')} alt=""/>Drag a block to move it. Drag a gold dot to wire it.</div>
        <div><Icon name="play"/>Press play. Drag across the forest to rewind or skip ahead.</div>
      </div>
    </Dialog>
  );
}

// Coordinates on the painted oak, bottom to top. Nodes and the SVG curve
// share a 1000 × 3000 view box, including when the sides crop on phones.
const stops = [
  [500, 2800], [615, 2660], [545, 2530], [391, 2410],
  [424, 2260], [565, 2110], [613, 1955],
  [492, 1810], [385, 1665], [445, 1500], [591, 1335],
  [568, 1170], [410, 1040], [395, 906], [550, 793],
  [620, 682], [473, 577], [371, 473], [580, 376], [500, 272],
];

function pathTo(count: number) {
  return stops.slice(0, count).map(([x, y], i) => {
    if (!i) return `M${x} ${y}`;
    const [px, py] = stops[i - 1];
    const bend = (py - y) * .44;
    return `C${px} ${py - bend} ${x} ${y + bend} ${x} ${y}`;
  }).join(' ');
}

interface MapProps {
  campaign: Campaign;
  onHome: () => void;
  onChoose: (index: number) => void;
  onStory: (chapter: 'opening' | 'reunion') => void;
}

export function LevelMap({ campaign, onHome, onChoose, onStory }: MapProps) {
  const { progress, skipped, unlockedIndex } = campaign;
  const home = !!progress[CHAPTER_1_LEVELS.at(-1)!.id]?.solved;
  const scroll = useRef<HTMLDivElement>(null);
  const ruby = useRef<HTMLImageElement>(null);
  const [away, setAway] = useState(false);

  useLayoutEffect(() => {
    const el = scroll.current!;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let entrance = 0;
    function frame() {
      const here = ruby.current!.getBoundingClientRect();
      setAway(here.bottom < el.clientHeight * .13 || here.top > el.clientHeight);
      const progress = el.scrollTop / (el.scrollHeight - el.clientHeight || 1);
      el.parentElement!.style.setProperty('--climb', String(progress));
    }
    function focus() {
      // A rotation can arrive before the first frame. Never scroll back
      // to a position calculated for the previous viewport.
      cancelAnimationFrame(entrance);
      const top = el.scrollTop + ruby.current!.getBoundingClientRect().top - el.clientHeight * .48;
      el.scrollTo({ top, behavior: 'instant' });
      frame();
    }
    focus();
    if (!reduced.matches) {
      const top = el.scrollTop;
      el.scrollTop += top === el.scrollHeight - el.clientHeight ? -130 : 130;
      entrance = requestAnimationFrame(() => el.scrollTo({ top, behavior: 'smooth' }));
    }
    el.addEventListener('scroll', frame);
    window.addEventListener('resize', focus);
    return () => {
      el.removeEventListener('scroll', frame);
      cancelAnimationFrame(entrance);
      window.removeEventListener('resize', focus);
    };
  }, [unlockedIndex, home]);

  return (
    <main className="map scene" aria-label="Levels">
      <div className="oak-scroll" ref={scroll} tabIndex={0} aria-label="Climb the Great Oak">
        <div className="trail">
          <svg className="climb-path" aria-hidden="true" viewBox="0 0 1000 3000" preserveAspectRatio="none">
            <path className="groove" d={pathTo(stops.length)}/>
            <path className="unreached" d={pathTo(stops.length)}/>
            <path className="climbed" d={pathTo(unlockedIndex)}/>
          </svg>
          {CHAPTER_1_LEVELS.map((level, i) => {
            const [x, y] = stops[i];
            const count = stars(progress[level.id]);
            const current = level.index === unlockedIndex && !home;
            const locked = level.index > unlockedIndex;
            const passed = skipped.includes(level.id);
            const state = locked ? 'Locked' : passed ? 'Skipped' : count === 1 ? '1 star' : count + ' stars';
            return (
              <button key={level.id} aria-label={`Level ${level.index}, ${level.title}, ${state}`}
                title={level.title} aria-current={current ? 'step' : undefined} disabled={locked}
                data-level={level.index} data-testid={`pick-level-${level.index}`}
                className={`stop ${current ? 'current' : ''} ${passed ? 'skipped' : ''}`}
                style={{ left: x / 10 + '%', top: y / 30 + '%' }}
                onClick={() => onChoose(level.index)}>
                <span className={`marker ${current ? 'green' : count ? 'gold' : 'wood'}`}>
                  {current && <img ref={ruby} className={stops[i + 1]?.[0] < x ? 'scout right' : 'scout'}
                    src={assetUrl('assets/forest/ruby.webp')} alt="" />}
                  {level.index}
                  {locked || passed ? <span className="seal"><Icon name={locked ? 'lock' : 'skip'}/></span> : <Stars count={count}/>}
                </span>
              </button>
            );
          })}
          {home && <button className="home-nest" aria-label="Replay reunion" onClick={() => onStory('reunion')}>
            <img ref={ruby} src={assetUrl('assets/forest/ruby.webp')} alt="Ruby in her nest"/>
          </button>}
        </div>
      </div>
      <div className="oak-leaves" aria-hidden="true"/>
      <Pollen/>
      <header className="hud">
        <Round label="Home" icon="back" onClick={onHome}/>
        <h1>Climbing Home</h1>
        <StarTally total={totalStars(progress)}/>
      </header>
      <Round className="book" label="Replay story" icon="book" onClick={() => onStory('opening')}/>
      {away && <Round className="find-ruby" label="Find Ruby" tone="green" onClick={() => {
        const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
        ruby.current?.scrollIntoView({ block: 'center', behavior: reduced ? 'instant' : 'smooth' });
      }}><img src={assetUrl('assets/forest/ruby.webp')} alt=""/></Round>}
    </main>
  );
}

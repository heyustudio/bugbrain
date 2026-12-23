import { useEffect, useMemo, useState } from 'react';
import { assetUrl } from '../assets';
import { forest } from '../audio/recordings';
import { sfx } from '../audio/sfx';
import { BrainGraph } from '../engine/types';
import { restoreBrain, sameBrain, starterBrain } from '../game/circuits';
import { nextHint } from '../game/hints';
import { CHAPTER_STARS, LevelRecord, result, stars } from '../game/progress';
import { playback } from '../game/simulator';
import { animationDuration, biteTime, snapTime } from '../iso/motion';
import { CanopyLevelSpec, CanopyWorldState } from '../game/types';
import IsometricStage from './IsometricStage';
import { CircuitBoard } from './CircuitBoard';
import { Icon, Round } from './Controls';
import { Pause, Victory } from './Modals';
import { Story } from './Story';
import '../styles/game.css';


type Props = {
  level: CanopyLevelSpec;
  saved?: BrainGraph;
  muted: boolean;
  routePreview: boolean;
  best?: LevelRecord;
  total: number;
  showReunion: boolean;
  onSkip?: () => void;
  onEdit: (brain: BrainGraph) => void;
  onWin: (brain: BrainGraph, ticks: number) => void;
  onSound: () => void;
  onRoutePreview: () => void;
  onMap: () => void;
  onNext?: () => void;
};

function playSound(world: CanopyWorldState) {
  if (world.status === 'failed') world.failReason === 'fall' ? sfx.snap() : sfx.bonk();
  else if (world.ateAphidThisTick) sfx.munch();
  else if (world.berryTriggered) sfx.berry();
  else if (world.dewTriggered) sfx.dew();
  else switch (world.ladybug.action) {
    case 'freeze': sfx.freeze(); break;
    case 'walk': sfx.step(); break;
    case 'turnL': case 'turnR': sfx.turn(); break;
  }
}

const failure = { fall: 'Over the edge!', hawk: 'Spotted!', timeout: 'Out of moves!' };

export function Puzzle({ level, saved, best, total, showReunion, onSkip, onEdit, onWin, onMap, onNext, onSound, onRoutePreview, muted, routePreview }: Props) {
  const starter = useMemo(() => starterBrain(level), [level]);
  const [brain, setBrain] = useState(() => restoreBrain(level, saved));
  const [history, setHistory] = useState<BrainGraph[]>([]);
  const dirty = !sameBrain(brain, starter);
  // The simulator is deterministic. Playing, stepping and scrubbing all read
  // the same short run, including the history of feedback loops and hawks.
  const route = useMemo(() => playback(level, brain), [level, brain]);
  const cue = useMemo(() => nextHint(level, brain, route.at(-1)), [level, brain, route]);
  const [trial, setTrial] = useState<BrainGraph>();
  const trail = useMemo(() => trial && playback(level, trial), [level, trial]);
  const [run, setRun] = useState(() => ({ tick: 0, changedAt: performance.now(), soundAt: 0 }));
  const [preview, setPreview] = useState<number>();
  const [playing, setPlaying] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [panel, setPanel] = useState<'menu' | 'victory' | null>(null);
  const [gained, setGained] = useState(0);
  const [fails, setFails] = useState(0);
  const [dismissedLesson, setDismissedLesson] = useState(false);
  const [hint, setHint] = useState(false);
  const world = route[preview ?? run.tick];
  const shownTrail = routePreview ? (trail ?? (brain.wires.length ? route : undefined)) : undefined;
  const previewing = routePreview && !!trail;
  const scene = (previewing ? trail[0] : undefined) ?? world;
  const signals = (previewing ? trail[1] : undefined) ?? world;
  const won = preview === undefined && world.status === 'won';
  const failed = preview === undefined && world.status === 'failed';
  const tickMs = 480;
  const active = playing && !panel && preview === undefined;
  const background = panel === 'victory' && showReunion ? 'reunion' : forest[level.scenery];

  useEffect(() => { sfx.setBackground(background); }, [background]);

  function reset() {
    setPlaying(false);
    setRun({ tick: 0, changedAt: performance.now(), soundAt: 0 });
    setPreview(undefined);
    setTrial(undefined);
    setPanel(null);
    setHint(false);
  }

  function showHint() {
    sfx.click();
    setPlaying(false);
    setHint(!hint);
  }

  function edit(next: BrainGraph, action: 'edit' | 'undo' = 'edit') {
    if (won) return;
    setHistory(action === 'undo' ? history.slice(0, -1) : [...history.slice(-39), brain]);
    setBrain(next);
    onEdit(next);
    reset();
  }

  function undo() {
    if (history.length) { sfx.click(); edit(history[history.length - 1], 'undo'); }
  }

  function resetBoard() {
    if (!dirty || won) return;
    sfx.remove();
    edit(starterBrain(level));
  }

  function seek(tick: number, scrubbed = false) {
    setPreview(undefined);
    setHint(false);
    const next = route[tick];
    if (!next || won || tick === run.tick) return;
    const now = performance.now();
    const delay = next.ladybug.action === 'fall' ? snapTime : next.ateAphidThisTick ? tickMs * biteTime : 0;
    const duration = animationDuration(next, tickMs);
    setRun({ tick, changedAt: now - (scrubbed ? duration : 0),
      soundAt: tick > run.tick && next.status !== 'won' ? now + (scrubbed ? 0 : delay) : 0 });
    if (next.status === 'failed' && !scrubbed && tick > run.tick) {
      setFails(count => count + 1);
    }
    if (next.status === 'won') {
      setFails(0);
      const gain = stars(result(level, brain, next.tick, best)) - stars(best);
      setGained(gain);
      onWin(brain, next.tick);
      if (level.unlocksChip || showReunion || (gain > 0 && total + gain === CHAPTER_STARS)) sfx.unlock();
      else sfx.win();
    }
    if (next.status !== 'running' || scrubbed) setPlaying(false);
  }

  function step() {
    if (!won && !failed && brain.wires.length) seek(run.tick + 1);
  }

  useEffect(() => {
    if (!run.soundAt) return;
    const sound = window.setTimeout(() => playSound(route[run.tick]), run.soundAt - performance.now());
    return () => clearTimeout(sound);
  }, [route, run]);

  function toggle() {
    if (won) return;
    if (failed) { reset(); return; }
    if (!brain.wires.length) { setHint(true); return; }
    if (!playing) setExpanded(false);
    setPlaying(!playing);
    if (!playing) step();
  }

  // One timer per tick keeps the engine and the picture in sync. All side effects
  // happen outside React state updaters, even during Strict Mode replays.
  useEffect(() => {
    if (!active) return;
    const timeout = window.setTimeout(step, tickMs);
    return () => clearTimeout(timeout);
  }, [active, run, tickMs]);

  useEffect(() => {
    if (!won) return;
    const timeout = window.setTimeout(() => setPanel('victory'), 800);
    return () => clearTimeout(timeout);
  }, [won]);

  useEffect(() => {
    function hide() {
      if (document.hidden && active) setPanel('menu');
    }
    function key(e: KeyboardEvent) {
      if (panel || won || e.defaultPrevented || preview !== undefined || document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (hint) setHint(false);
        else if (expanded) setExpanded(false);
        else setPanel('menu');
      } else if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
          e.preventDefault();
          toggle();
        } else if ((e.key.toLowerCase() === 's' || e.key === 'ArrowRight') && !active) step();
        else if (e.key === 'ArrowLeft' && !active) seek(run.tick - 1, true);
        else if (e.key.toLowerCase() === 'r') reset();
      }
    }
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('keydown', key);
    };
  });

  const banner = failed && fails >= 3 && world.failReason ? (
    <button className="outcome" onClick={showHint}>
      {world.failReason === 'timeout' && world.tick < level.maxTicks ? 'Stuck!' : failure[world.failReason]}
      <span>Hint?</span>
    </button>
  ) : level.lesson && !best?.solved && !dirty && !world.tick && !dismissedLesson ? (
    <button className="outcome teaching" role="status" onClick={() => setDismissedLesson(true)}>
      {level.lesson} <Icon name="close"/>
    </button>
  ) : undefined;

  return (
    <main className={`scene game ${expanded ? 'expanded' : ''}`} data-puzzle={level.index}>
      <IsometricStage world={scene} route={(previewing ? trail : undefined) ?? route} trail={shownTrail} level={level} tickMs={tickMs} changedAt={run.changedAt} paused={!!panel}
        limit={brain.wires.length && !won ? route.length - 1 : 0} scrubbing={preview !== undefined} previewing={previewing}
        onScrub={tick => { setPlaying(false); setPreview(tick); }}
        onSeek={tick => seek(tick, true)} onStep={() => playing ? setPlaying(false) : step()}/>
      <header className="hud">
        <Round icon="pause" label="Menu" onClick={() => setPanel('menu')} disabled={won}/>
        <h1>Level {level.index}</h1>
        <div className="game-tools">
          <div className="catch" data-testid="aphid-counter" role="status"
            aria-label={`${scene.eatenAphidIds.length} of ${level.aphids.length} aphids eaten`}>
            {level.aphids.map((aphid, i) => <img key={aphid.id} src={assetUrl('assets/forest/aphid.webp')} alt=""
              className={i < scene.eatenAphidIds.length ? 'collected' : ''}/>)}
          </div>
          <Round label={routePreview ? 'Hide route preview' : 'Show route preview'}
            icon={routePreview ? 'route' : 'routeOff'}
            tone={routePreview ? 'green' : 'wood'}
            data-testid="route-preview-btn"
            aria-pressed={routePreview}
            onClick={() => { sfx.click(); onRoutePreview(); }}
            disabled={won}/>
          <Round label="Hint" icon="bulb" tone="gold" data-testid="open-briefing-btn" onClick={showHint} aria-pressed={hint} disabled={won}/>
        </div>
      </header>

      <section className="deck" aria-label="Ruby’s brain" inert={won}>
        <CircuitBoard brain={brain} level={level} world={world}
          signals={signals}
          hint={hint} dismissHint={() => setHint(false)} cue={cue} banner={banner}
          onEdit={edit} onPreview={setTrial} onPause={() => setPlaying(false)}
          playing={playing} onToggle={toggle} onReset={reset}
          expanded={expanded} onExpand={() => { sfx.click(); setExpanded(e => !e); }}
          undo={history.length ? undo : undefined} resetBoard={dirty ? resetBoard : undefined}/>
      </section>
      {panel === 'menu' && <Pause level={level} best={best} onResume={() => setPanel(null)} onMap={onMap}
        onSkip={onSkip} onRestart={() => dirty ? resetBoard() : reset()} onSound={onSound} muted={muted}/>}
      {panel === 'victory' && (showReunion
        ? <Story chapter="reunion" earned={stars(result(level, brain, world.tick, best))} onClose={onMap}/>
        : <Victory level={level} ticks={world.tick} brain={brain} best={best} total={total} gained={gained}
          onReplay={reset} onMap={onMap} onNext={onNext}/>)}
    </main>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { PRELOAD_MANIFEST, preloadAllAssets, PreloadProgress } from './assets';
import { sfx } from './audio/sfx';
import { LoadingBar } from './components/LoadingScreen';
import { Home, LevelMap } from './components/Menu';
import { Puzzle } from './components/Puzzle';
import { CHAPTER_1_LEVELS } from './game/levels';
import { Campaign, clearLevel, loadCampaign, saveChanges, skipLevel, totalStars } from './game/progress';
import { Story } from './components/Story';

type Page = 'home' | 'map' | number;
type BootPhase = 'loading' | 'exiting' | 'ready';

const INITIAL_PROGRESS: PreloadProgress = {
  loadedWeight: 0,
  totalWeight: PRELOAD_MANIFEST.reduce((sum, item) => sum + item.weight, 0),
  ratio: 0,
  completedCount: 0,
  totalCount: PRELOAD_MANIFEST.length,
  heroReady: false,
  failed: [],
};

export function App() {
  const [boot, setBoot] = useState<BootPhase>('loading');
  const [fromBoot, setFromBoot] = useState(true);
  const [preload, setPreload] = useState<PreloadProgress>(INITIAL_PROGRESS);
  const [page, setPage] = useState<Page>('home');
  const [campaign, setCampaign] = useState(loadCampaign);
  const [story, setStory] = useState<'opening' | 'reunion'>();
  const { progress, brains, muted, routePreview, storySeen, reunionSeen } = campaign;
  const home = !!progress[CHAPTER_1_LEVELS.at(-1)!.id]?.solved;
  const tally = totalStars(progress);

  useEffect(() => {
    let active = true;
    void preloadAllAssets({
      onProgress: next => {
        if (active) setPreload(next);
      },
    });
    return () => { active = false; };
  }, []);

  const finishLoading = useCallback(() => {
    setBoot(prev => (prev === 'loading' ? 'exiting' : prev));
  }, []);

  useEffect(() => {
    if (boot !== 'exiting') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => setBoot('ready'), reduced ? 0 : 400);
    return () => window.clearTimeout(timer);
  }, [boot]);

  const update = (changes: Partial<Campaign>) => {
    saveChanges(changes);
    setCampaign(prev => ({ ...prev, ...changes }));
  };

  function navigate(next: Page) {
    sfx.click();
    setFromBoot(false);
    setPage(next);
  }

  function toggleSound() {
    sfx.muted = !muted;
    update({ muted: !muted });
    sfx.click();
  }

  useEffect(() => sfx.listen(), []);
  useEffect(() => { sfx.muted = muted; }, [muted]);
  useEffect(() => {
    // Some puzzles already have a shadow on their very first frame.
    if (boot === 'ready' && !muted) sfx.prepareOwl();
  }, [boot, muted]);
  useEffect(() => {
    if (typeof page !== 'number' && boot !== 'loading') sfx.setBackground(story ?? 'menu');
  }, [boot, page, story]);

  useEffect(() => {
    function goBack(e: KeyboardEvent) {
      if (page === 'map' && !story && e.key === 'Escape') navigate('home');
    }
    window.addEventListener('keydown', goBack);
    return () => window.removeEventListener('keydown', goBack);
  }, [page, story]);

  if (page === 'home') {
    return (
      <Home
        muted={muted}
        onSound={toggleSound}
        onPlay={() => {
          if (home && !reunionSeen) setStory('reunion');
          else if (!storySeen) setStory('opening');
          navigate('map');
        }}
        phase={boot}
        fromBoot={fromBoot}
        loadingBar={boot !== 'ready'
          ? <LoadingBar progress={preload} exiting={boot === 'exiting'} onComplete={finishLoading} />
          : undefined}
      />
    );
  }

  if (page === 'map') return <>
    <LevelMap campaign={campaign} onHome={() => navigate('home')} onChoose={navigate} onStory={setStory}/>
    {story && <Story chapter={story} onClose={() => {
      update(story === 'opening' ? { storySeen: true } : { reunionSeen: true });
      setStory(undefined);
    }}/>}
  </>;

  const level = CHAPTER_1_LEVELS[page - 1];
  const skip = skipLevel(campaign, level);
  const next = CHAPTER_1_LEVELS[page];
  return (
    <Puzzle key={level.id} level={level} saved={brains[level.id]} muted={muted} onSound={toggleSound}
      routePreview={routePreview} onRoutePreview={() => update({ routePreview: !routePreview })}
      total={tally} best={progress[level.id]} showReunion={!next && !reunionSeen}
      onEdit={brain => update({ brains: { ...brains, [level.id]: brain } })}
      onWin={(brain, ticks) => update(clearLevel(campaign, level, brain, ticks))}
      onMap={() => {
        if (!next && home && !reunionSeen) update({ reunionSeen: true });
        navigate('map');
      }}
      onSkip={skip && (() => { update(skip); navigate('map'); })}
      onNext={next && (() => navigate(next.index))}
    />
  );
}

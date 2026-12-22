import { CSSProperties, useEffect, useState } from 'react';
import { assetUrl, PreloadProgress } from '../assets';
import '../styles/loading.css';

interface LoadingBarProps {
  progress: PreloadProgress;
  exiting: boolean;
  onComplete: () => void;
}

export function LoadingBar({ progress, exiting, onComplete }: LoadingBarProps) {
  const [displayed, setDisplayed] = useState(0);
  const [celebrating, setCelebrating] = useState(false);
  const [hopping, setHopping] = useState(false);
  const [burstId, setBurstId] = useState(0);

  const target = progress.ratio;
  const assetsDone = progress.completedCount >= progress.totalCount && progress.totalCount > 0;

  useEffect(() => {
    if (!hopping) return;
    const timer = window.setTimeout(() => setHopping(false), 540);
    return () => window.clearTimeout(timer);
  }, [hopping, burstId]);

  useEffect(() => {
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDisplayed(target);
      return;
    }

    let raf = 0;
    let last = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;

      setDisplayed(prev => {
        if (prev >= target) return prev;
        const maxStep = dt * 1.45;
        const gap = target - prev;
        const delta = Math.min(gap, Math.max(dt * 0.25, gap * dt * 6.5), maxStep);
        const next = prev + delta;
        return target - next < 0.004 ? target : next;
      });

      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);

  useEffect(() => {
    if (!assetsDone || displayed < 0.999 || celebrating) return;
    setCelebrating(true);
    setHopping(true);
    setBurstId(id => id + 1);
  }, [assetsDone, displayed, celebrating]);

  useEffect(() => {
    if (!celebrating) return;
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(onComplete, reduced ? 0 : 400);
    return () => window.clearTimeout(timer);
  }, [celebrating, onComplete]);

  function cheerRuby() {
    setHopping(true);
    setBurstId(id => id + 1);
  }

  const percent = Math.min(100, Math.round(displayed * 100));
  const moving = !celebrating && percent > 0 && percent < 100;

  return (
    <div
      className={`loader-dock ${exiting ? 'exiting' : ''}`}
      role="region"
      aria-label="Loading Bug Brain"
      aria-busy={!celebrating}
    >
      <div className="branch-track">
        <div
          className="branch-rail"
          role="progressbar"
          aria-label="Loading game assets"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <div className="branch-fill" style={{ width: `${Math.max(4, percent)}%` }} />
        </div>

        <button
          type="button"
          className={`runner ${hopping ? 'hop' : moving ? '' : 'idle'}`}
          style={{ '--pos': `${Math.max(3, Math.min(97, percent))}%` } as CSSProperties}
          aria-label="Cheer Ruby on"
          onClick={cheerRuby}
        >
          <img key={hopping ? `hop-${burstId}` : 'run'} src={assetUrl('assets/forest/ruby.webp')} alt="" draggable={false} />
          {burstId > 0 && (
            <span key={burstId} className="runner-burst" aria-hidden="true">
              <span /><span /><span />
            </span>
          )}
        </button>

        <span
          className={`target-aphid ${celebrating ? 'eaten' : percent >= 82 ? 'nervous' : ''}`}
          aria-hidden="true"
        >
          <img src={assetUrl('assets/forest/aphid.webp')} alt="" draggable={false} />
          {celebrating && <span className="chomp-ring" />}
        </span>
      </div>
    </div>
  );
}

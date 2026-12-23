import type { ButtonHTMLAttributes, CSSProperties } from 'react';
import { assetUrl } from '../assets';
import { CHAPTER_STARS } from '../game/progress';

const glyphs = {
  book: <path d="M12 7Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 2v13" strokeWidth="2.2"/>,
  lock: <><path d="M6.8 11V8a5.2 5.2 0 0 1 10.4 0v3"/><rect x="4" y="10" width="16" height="11" rx="3" fill="currentColor" strokeWidth="1"/></>,
  skip: <path d="m5 5 10 7-10 7zM19 5v14" strokeWidth="3.2" fill="currentColor"/>,
  play: <path d="M6 4.9c0-1.6 1.4-2.3 2.8-1.6l12 7.1q2.1 1.5 0 3.2l-12 7.1C7.4 21.4 6 20.8 6 19Z" fill="currentColor" strokeWidth="1.2" />,
  pause: <path d="M7.5 5v14m9-14v14" strokeWidth="5.7" />,
  restart: <path d="M3.3 10A8.6 8.6 0 1 1 5 17M3 4v6h6" />,
  back: <path d="M11 4 3 12l8 8M4 12h16" strokeWidth="3.8" />,
  next: <path d="m13 4 8 8-8 8M20 12H4" strokeWidth="3.8" />,
  home: <path d="M3 11 12 3l9 8m-16-1v10h5v-6h4v6h5V10" />,
  help: <path d="M6.8 8.1C6.8 1.8 17.6 1.3 17.6 8c0 3.4-5.6 3.7-5.6 7m0 5v.1" strokeWidth="3.8" />,
  sound: <><path fill="currentColor" d="M3 9h3l5-5v16l-5-5H3Z" strokeWidth="1.8"/><path d="M15 8q3 4 0 8m3-12q6.5 8 0 16" strokeWidth="2.3"/></>,
  mute: <><path fill="currentColor" d="M3 9h3l5-5v16l-5-5H3Z" strokeWidth="1.8"/><path d="m16 9 5 6m0-6-5 6"/></>,
  close: <path d="m5 5 14 14M5 19 19 5" strokeWidth="4.4"/>,
  levels: <path d="M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z" strokeWidth="1" fill="currentColor"/>,
  undo: <path d="M9 4 3 10l6 6m-5-6h9q8 0 8 9"/>,
  bin: <path d="M3 6h18m-12 0V3h6v3m-10 1 1.5 14h11L19 7m-9 3v7m4-7v7" strokeWidth="2.3"/>,
  add: <path d="M12 4v16M4 12h16" strokeWidth="4.5"/>,
  bulb: <path d="M9 17c0-3.6-4-4.1-4-9A7 7 0 0 1 19 8c0 4.9-4 5.4-4 9Zm1 4h4M9 8q0-2 2-2.5" strokeWidth="2.5"/>,
  expand: <path d="M15 3h6v6M21 3l-7 7M9 21H3v-6M3 21l7-7" strokeWidth="2.8"/>,
  collapse: <path d="M4 14h6v6M3 21l7-7M20 10h-6V4M21 3l-7 7" strokeWidth="2.8"/>,
  clock: <path d="M21 13a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 9v4l3 1.5M9 1h6" strokeWidth="2.5"/>,
  star: <path d="M10.6 2.5q1.4-2.6 2.8 0l2.3 4.9 5.4.8q2.8.4.8 2.6L18 14.6l.9 5.3q.5 2.7-2.1 1.4L12 18.8l-4.8 2.5q-2.6 1.3-2.1-1.4l.9-5.3L2.1 10.8q-2-2.2.8-2.6l5.4-.8Z" strokeWidth="1.5" fill="currentColor"/>,
  neuron: <><circle cx="12" cy="12" r="7.5"/><path d="M1 12h3.5m15 0H23m-8.5-3.5q-4-2-6 2.5" strokeWidth="2"/></>,
  loop: <><path d="M16.5 16H19q3 0 3-3V7q0-3-3-3H5Q2 4 2 7v9h5m-3-3 3 3-3 3" strokeWidth="2.3"/>
    <circle cx="13" cy="16" r="3.6" fill="currentColor" strokeWidth="1.5"/></>,
  route: <><circle cx="5.5" cy="18.5" r="2.3" fill="currentColor" strokeWidth="1.4"/>
    <circle cx="10.2" cy="15.2" r="1.5" fill="currentColor" stroke="none"/>
    <circle cx="14.2" cy="11.2" r="1.5" fill="currentColor" stroke="none"/>
    <path d="M13 5h6v6M19 5l-2.5 2.5" strokeWidth="2.7"/></>,
  routeOff: <><circle cx="5.5" cy="18.5" r="2.3" fill="currentColor" strokeWidth="1.4"/>
    <circle cx="10.2" cy="15.2" r="1.5" fill="currentColor" stroke="none"/>
    <path d="M13 5h6v6M4 4l16 16" strokeWidth="2.7"/></>,
  check: <path d="m4 12 5 5L20 6" strokeWidth="4"/>,
};

export type Glyph = keyof typeof glyphs;

export function Icon({ name }: { name: Glyph }) {
  return <svg aria-hidden="true" className="icon" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">{glyphs[name]}</svg>;
}

type RoundProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  icon?: Glyph;
  tone?: 'wood' | 'gold' | 'green';
};

export function Round({ label, icon, children, className = '', tone = 'wood', ...props }: RoundProps) {
  return (
    <button type="button" className={`round ${tone} ${className}`} title={label} aria-label={label} {...props}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

export function Stars({ count }: { count: number }) {
  return (
    <span role="img" aria-label={`${count} of 3 stars`} className="stars">
      {[1, 2, 3].map(i => <span key={i} className={count >= i ? 'earned' : ''}><Icon name="star" /></span>)}
    </span>
  );
}

interface StarMedalsProps {
  solved: boolean;
  blocksEarned: boolean;
  ticksEarned: boolean;
  blocks?: number;
  ticks?: number;
}

export function StarMedals({ solved, blocksEarned, ticksEarned, blocks, ticks }: StarMedalsProps) {
  const earnedCount = Number(solved) + Number(blocksEarned) + Number(ticksEarned);
  return (
    <div className="star-medals" role="group" aria-label={`${earnedCount} of 3 stars`}>
      <div className={`medal ${solved ? 'earned' : ''}`} title="Clear level"
        aria-label={`Clear star: ${solved ? 'earned' : 'not yet earned'}`}>
        <span className="medal-star"><Icon name="star"/></span>
        <span className="medal-badge clear"><img src={assetUrl('assets/forest/aphid.webp')} alt=""/></span>
      </div>
      <div className={`medal ${blocksEarned ? 'earned' : ''}`} title="Efficiency star (fewest neurons)"
        aria-label={`Efficiency star: ${blocksEarned ? 'earned' : 'not yet earned'}${blocks !== undefined ? `, ${blocks}` : ''}`}>
        <span className="medal-star"><Icon name="star"/></span>
        <span className="medal-badge efficiency">
          <Icon name="neuron"/>
          {blocks !== undefined && <b>{blocks}</b>}
        </span>
      </div>
      <div className={`medal ${ticksEarned ? 'earned' : ''}`} title="Speed star (fewest moves)"
        aria-label={`Speed star: ${ticksEarned ? 'earned' : 'not yet earned'}${ticks !== undefined ? `, ${ticks}` : ''}`}>
        <span className="medal-star"><Icon name="star"/></span>
        <span className="medal-badge speed">
          <Icon name="clock"/>
          {ticks !== undefined && <b>{ticks}</b>}
        </span>
      </div>
    </div>
  );
}

export function StarTally({ total }: { total: number }) {
  return (
    <span className={`tally${total === CHAPTER_STARS ? ' full' : ''}`} role="img"
      aria-label={`${total} of ${CHAPTER_STARS} stars on the oak`}>
      <Icon name="star"/>{total}/{CHAPTER_STARS}
    </span>
  );
}

export function Pollen() {
  return <div className="pollen" aria-hidden="true">
    {Array.from({ length: 24 }, (_, i) => (
      <i key={i} style={{
        left: `${(i * 37 + 7) % 100}%`, top: `${(i * 13 + 31) % 105}%`,
        animationDelay: `-${i * 1.87}s`, animationDuration: `${6 + i % 7}s`,
        '--size': `${2 + i % 5}px`,
      } as CSSProperties} />
    ))}
  </div>;
}

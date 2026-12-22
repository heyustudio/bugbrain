import { assetUrl } from '../assets';

// The blue controls sense the world. Orange controls move Ruby. Both use
// the same heading so a turn is readable before the circuit is connected.
function Ladybug() {
  return (
    <g stroke="#371329" strokeLinecap="round" strokeLinejoin="round">
      <path d="M13 13 9 6m15 7 4-7M9 20 3 16m6 11H2m8 5-6 6m24-18 6-4m-6 11h7m-8 5 6 6"
        fill="none" strokeWidth="4.2"/>
      <ellipse cx="18.5" cy="15" rx="10" ry="8" fill="#22203d" strokeWidth="2.2"/>
      <ellipse cx="18.5" cy="27" rx="14" ry="13.6" fill="#ff3137" strokeWidth="2.8"/>
      <path d="M18.5 14v25" strokeWidth="2"/>
      <g fill="#2d1430" stroke="none">
        <circle cx="12" cy="23" r="3.35"/><circle cx="25" cy="23" r="3.35"/>
        <circle cx="12.5" cy="33" r="2.85"/><circle cx="24.5" cy="33" r="2.85"/>
      </g>
      <path d="M7 25q2-8 9-8" fill="none" stroke="#ffa884" strokeWidth="2.8"/>
    </g>
  );
}

function Eye() {
  return (
    <g fill="#fffbe6">
      <path d="M0 23Q19-4 38 23 19 50 0 23Z"/>
      <circle cx="19" cy="23" r="10.2" fill="#164074"/>
      <circle cx="16" cy="19" r="3.7"/>
    </g>
  );
}

function Direction({ side, turn }: { side: number; turn: boolean }) {
  const arrow = side === 0 ? 'M56 38V7M44 19 56 7l12 12' : turn ?
    'M46 37v-6q0-14 13-14h11M60 7l10 10-10 10' :
    'M44 3v38M44 32c0-10 6-17 17-17h10M62 6l9 9-9 9';
  return (
    <path d={arrow} transform={side < 0 ? 'translate(115 0) scale(-1 1)' : undefined}
      stroke="#fffce9" strokeWidth={side && !turn ? 6 : 7} strokeLinecap="round" strokeLinejoin="round" fill="none"/>
  );
}

export function Symbol({ kind }: { kind: string }) {
  if (kind === 'berrySign' || kind === 'dewSign' || kind === 'skyShadow' || kind === 'bias') {
    const src = kind === 'skyShadow' ? assetUrl('assets/forest/hawk.webp')
      : kind === 'dewSign' ? assetUrl('assets/forest/dew.webp')
      : kind === 'berrySign' ? assetUrl('assets/forest/berry.webp')
      : assetUrl('assets/forest/bolt.webp');
    return <img className={`symbol ${kind}`} src={src} alt=""/>;
  }
  const action = kind === 'walk' || kind === 'turnL' || kind === 'turnR';
  const side = kind.endsWith('L') ? -1 : kind.endsWith('R') ? 1 : 0;
  return (
    <svg className="symbol" viewBox="-2 0 80 46" aria-hidden="true">
      {action ? <Ladybug/> : <Eye/>}
      <Direction side={side} turn={action}/>
    </svg>
  );
}

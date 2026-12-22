import { CSSProperties } from 'react';

const BOLT = 'M1 -13h8L2 -3h7L-5 13 -2 2h-7Z';

// A spark is one unit throughout the game. A sign distinguishes a wire's
// multiplier from a sensor reading, while recessed slots show a neuron's threshold.
export function SparkMarks({
  value,
  signed = false,
  slots = false,
  filled = 0,
}: {
  value: number;
  signed?: boolean;
  slots?: boolean;
  filled?: number;
}) {
  const count = Math.abs(value);
  const pair = count === 2;
  const scale = signed ? .75 : pair ? .94 : count > 2 ? .62 : 1.16;
  const x = signed ? 7 : 0;
  return (
    <g className={`marks ${slots ? 'slots' : ''}`} strokeLinejoin="round" strokeLinecap="round">
      {signed && <path d={value < 0 ? 'M-18 0h9' : 'M-18 0h9m-4.5-4.5v9'} stroke="currentColor" strokeWidth="4"/>}
      {Array.from({ length: count }, (_, i) => {
        const dx = count === 1 || (i === 2 && count === 3) ? 0 : i % 2 ? 10 : -10;
        const dy = count <= 2 ? 0 : i < 2 ? -13 : 13;
        const placement = `translate(${x} 0) scale(${scale}) translate(${dx} ${dy})`;
        if (!slots) {
          return (
            <path key={i} transform={placement} d={BOLT}
              stroke="var(--spark-edge, #a54a07)" strokeWidth="2" fill="var(--spark, #ffed51)"/>
          );
        }
        const charged = i < filled;
        return (
          <g key={i} transform={placement} className={`slot ${charged ? 'charged' : ''}`}
            style={{ '--slot-delay': `${i * 55}ms` } as CSSProperties}>
            <path className="slot-lip" d={BOLT} transform="translate(0 1.5)"/>
            <path className="slot-well" d={BOLT}/>
            <path className="slot-fill" d={BOLT}/>
          </g>
        );
      })}
    </g>
  );
}

export function Sparks({
  value,
  signed = false,
  slots = false,
  filled = 0,
}: {
  value: number;
  signed?: boolean;
  slots?: boolean;
  filled?: number;
}) {
  return (
    <svg className="sparks" viewBox="-22 -18 44 36" aria-hidden="true">
      <SparkMarks value={value} signed={signed} slots={slots} filled={filled}/>
    </svg>
  );
}

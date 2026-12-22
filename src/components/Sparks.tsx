// A spark is one unit throughout the game. A sign distinguishes a wire's
// multiplier from a sensor reading or the slots in a neuron.
export function SparkMarks({ value, signed = false }: { value: number; signed?: boolean }) {
  const count = Math.abs(value);
  const pair = count === 2;
  const scale = signed ? .75 : pair ? .94 : count > 2 ? .62 : 1.16;
  const x = signed ? 7 : 0;
  return (
    <g className="marks" strokeLinejoin="round" strokeLinecap="round">
      {signed && <path d={value < 0 ? 'M-18 0h9' : 'M-18 0h9m-4.5-4.5v9'} stroke="currentColor" strokeWidth="4"/>}
      {Array.from({ length: count }, (_, i) => {
        const dx = count === 1 || (i === 2 && count === 3) ? 0 : i % 2 ? 10 : -10;
        const dy = count <= 2 ? 0 : i < 2 ? -13 : 13;
        return (
          <path key={i} transform={`translate(${x} 0) scale(${scale}) translate(${dx} ${dy})`}
            d="M1 -13h8L2 -3h7L-5 13 -2 2h-7Z" stroke="var(--spark-edge, #a54a07)"
            strokeWidth="2" fill="var(--spark, #ffed51)"/>
        );
      })}
    </g>
  );
}

export function Sparks({ value, signed = false }: { value: number; signed?: boolean }) {
  return (
    <svg className="sparks" viewBox="-22 -18 44 36" aria-hidden="true">
      <SparkMarks value={value} signed={signed}/>
    </svg>
  );
}

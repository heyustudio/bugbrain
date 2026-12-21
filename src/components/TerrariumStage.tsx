import React from 'react';
import {
  CaseRunResult,
  ColonyTestCase,
  InspectionTestCase,
  LevelSpec,
  PourTestCase,
  SimulationFrame,
  WalkTestCase,
} from '../levels/types';

interface TerrariumStageProps {
  level: LevelSpec;
  caseIndex: number;
  onSelectCase: (index: number) => void;
  caseResults?: CaseRunResult[];
  frame: SimulationFrame;
  /** Which bug slot is selected for inspection in Colony mode (Act 4) */
  selectedBugIndex: number;
  onSelectBugIndex: (index: number) => void;
  /** Live training progress overlay (Act 3) */
  trainingOverlay?: { epoch: number; totalEpochs: number; accuracy: number; loss: number } | null;
}

const COLOR_HEX: Record<string, string> = {
  red: '#d9483b',
  green: '#2f8f4e',
  blue: '#2474db',
};

function LadybugSvg({
  x,
  y,
  scale = 1,
  state = 'idle',
  facingRight = true,
  tint = '#d94336',
  crown = false,
  selected = false,
}: {
  x: number;
  y: number;
  scale?: number;
  state?: SimulationFrame['bugState'];
  facingRight?: boolean;
  tint?: string;
  crown?: boolean;
  selected?: boolean;
}) {
  const dir = facingRight ? 1 : -1;
  const tilt = state === 'fell' ? 35 : state === 'caught' ? -20 : 0;
  const yOffset = state === 'fell' ? 28 : state === 'caught' ? -18 : 0;

  return (
    <g transform={`translate(${x}, ${y + yOffset}) rotate(${tilt}) scale(${scale * dir}, ${scale})`}>
      {selected && (
        <ellipse
          cx={0}
          cy={2}
          rx={28}
          ry={20}
          fill="rgba(230, 157, 24, 0.25)"
          stroke="#e69d18"
          strokeWidth={2.5}
          strokeDasharray="4 3"
        />
      )}
      {/* Shadow */}
      <ellipse cx={0} cy={14} rx={18} ry={4.5} fill="rgba(42,32,26,0.22)" />
      {/* Little legs */}
      <path d="M-10 10 L-13 15 M0 11 L0 16 M10 10 L13 15" stroke="#2a201a" strokeWidth={2.2} strokeLinecap="round" />
      {/* Antennae */}
      <path d="M16 -2 Q23 -12 27 -9 M16 2 Q24 -4 27 0" fill="none" stroke="#2a201a" strokeWidth={1.8} strokeLinecap="round" />
      <circle cx={27} cy={-9} r={2} fill="#2a201a" />
      <circle cx={27} cy={0} r={2} fill="#2a201a" />
      {/* Head */}
      <circle cx={14} cy={3} r={8.5} fill="#2c221e" />
      {/* Shell */}
      <path d="M-18 8 C-18 -13 12 -14 14 8 Z" fill={tint} stroke="#2a201a" strokeWidth={2.2} />
      <line x1={-16} y1={8} x2={14} y2={8} stroke="#2a201a" strokeWidth={2.2} />
      {/* Shell spots */}
      <circle cx={-8} cy={-2} r={3} fill="#2a201a" />
      <circle cx={2} cy={-5} r={2.8} fill="#2a201a" />
      <circle cx={-1} cy={3} r={2.3} fill="#2a201a" />
      {/* Expressive eyes */}
      {state === 'caught' || state === 'fell' ? (
        <g stroke="#fff" strokeWidth={1.6} strokeLinecap="round">
          <line x1={14} y1={-1} x2={19} y2={4} />
          <line x1={19} y1={-1} x2={14} y2={4} />
        </g>
      ) : (
        <g>
          <circle cx={16.5} cy={1} r={3.2} fill="#fff" />
          <circle cx={17.5} cy={1} r={1.6} fill="#1d1410" />
        </g>
      )}
      {crown && (
        <g transform="translate(-2, -16)">
          <path d="M-9 5 L-11 -6 L-4 0 L0 -8 L4 0 L11 -6 L9 5 Z" fill="#f7c948" stroke="#2a201a" strokeWidth={1.8} />
        </g>
      )}
      {state === 'victory' && (
        <text x={-2} y={-18} textAnchor="middle" fontSize="14">
          ✨
        </text>
      )}
    </g>
  );
}

export const TerrariumStage: React.FC<TerrariumStageProps> = ({
  level,
  caseIndex,
  onSelectCase,
  caseResults,
  frame,
  selectedBugIndex,
  onSelectBugIndex,
  trainingOverlay,
}) => {
  const casesMeta: { id: string; name: string }[] =
    level.walkCases ?? level.pourCases ?? level.inspectionCases ?? level.colonyCases ?? [];

  const activeCaseResult = caseResults?.[caseIndex];
  const statusClass =
    activeCaseResult?.passed === true
      ? 'pass'
      : activeCaseResult?.passed === false && frame.tick > 0
        ? 'fail'
        : '';

  const renderBranchBase = (hideRightLeaf = false) => (
    <g>
      {/* Decorative terrarium frame corner leaves */}
      <ellipse cx={26} cy={162} rx={22} ry={9} fill="#6ea063" stroke="#2a201a" strokeWidth={1.8} transform="rotate(-18 26 162)" />
      {!hideRightLeaf && (
        <ellipse cx={692} cy={156} rx={22} ry={9} fill="#5b8c5a" stroke="#2a201a" strokeWidth={1.8} transform="rotate(16 692 156)" />
      )}
      {/* Sunbeams */}
      <circle cx={656} cy={30} r={18} fill="#fce49c" opacity={0.75} />
    </g>
  );

  const renderWalkStage = (tc: WalkTestCase) => {
    const n = tc.tiles.length;
    const startX = 68;
    const spacing = (720 - 136) / Math.max(1, n - 1);
    const branchY = 128;
    const bugSlot = frame.bugSlot ?? 0;
    const bugX = startX + Math.min(n - 1, bugSlot) * spacing;
    const eatenSet = new Set(frame.eatenSlots ?? []);

    return (
      <g>
        {renderBranchBase(tc.tiles[n - 1]?.kind === 'gap')}
        {/* Hawk overhead when active */}
        {frame.hawkActive && (
          <g>
            {/* Dark warning shadow cone over branch */}
            <polygon
              points="360,34 110,136 610,136"
              fill="rgba(42, 32, 26, 0.24)"
            />
            <g transform="translate(360, 32)">
              <path
                d="M-54 8 Q-24 -16 0 -2 Q24 -16 54 8 Q26 2 0 12 Q-26 2 -54 8 Z"
                fill="#3a2c24"
                stroke="#1d1410"
                strokeWidth={2}
              />
              <text x={0} y={-14} textAnchor="middle" fontSize="11" fontWeight="800" fill="#8c2219">
                🦅 SKY SHADOW! (2)
              </text>
            </g>
          </g>
        )}

        {/* Branch segments */}
        {tc.tiles.map((tile, idx) => {
          const cx = startX + idx * spacing;
          const x0 = cx - spacing / 2 + 3;
          const w = spacing - 6;

          if (tile.kind === 'gap') {
            return (
              <g key={idx}>
                <text x={cx} y={branchY + 18} textAnchor="middle" fontSize="11" fontWeight="800" fill="#8c2219">
                  GAP (0)
                </text>
              </g>
            );
          }

          const isFlimsy = tile.kind === 'flimsy';
          return (
            <g key={idx}>
              <rect
                x={x0}
                y={isFlimsy ? branchY + 4 : branchY}
                width={w}
                height={isFlimsy ? 10 : 22}
                rx={6}
                fill={isFlimsy ? '#b89468' : '#7a5136'}
                stroke="#2a201a"
                strokeWidth={2}
                strokeDasharray={isFlimsy ? '5 3' : undefined}
              />
              {!isFlimsy && (
                <line
                  x1={x0 + 8}
                  y1={branchY + 8}
                  x2={x0 + w - 8}
                  y2={branchY + 8}
                  stroke="#9c6f4f"
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              )}
              <text x={cx} y={branchY + 38} textAnchor="middle" fontSize="10" fontWeight="800" fill="#5b4638">
                {isFlimsy ? 'Flimsy (1)' : tile.kind === 'goal' ? '🏁 Goal' : `Slot ${idx + 1}`}
              </text>

              {/* Aphid */}
              {tile.hasAphid && !eatenSet.has(idx) && (
                <g transform={`translate(${cx}, ${branchY - 12})`}>
                  <ellipse cx={0} cy={0} rx={9} ry={6.5} fill="#6ab04c" stroke="#2a201a" strokeWidth={1.8} />
                  <circle cx={6} cy={-1} r={1.4} fill="#2a201a" />
                </g>
              )}

              {/* Goal Flag */}
              {tile.kind === 'goal' && (
                <g transform={`translate(${cx + 16}, ${branchY})`}>
                  <line x1={0} y1={0} x2={0} y2={-38} stroke="#2a201a" strokeWidth={2.5} />
                  <polygon points="0,-38 22,-30 0,-22" fill="#e69d18" stroke="#2a201a" strokeWidth={1.8} />
                </g>
              )}
            </g>
          );
        })}

        {/* Ladybug */}
        <LadybugSvg x={bugX} y={branchY - 14} state={frame.bugState} />
      </g>
    );
  };

  const renderPourStage = (tc: PourTestCase) => {
    const branchY = 132;
    const tapX = 360;
    const activeIdx = frame.activeCupIndex ?? -1;
    const cupDrops = frame.cupDrops ?? tc.cups.map(() => 0);
    const cupStatus = frame.cupStatus ?? tc.cups.map(() => 'waiting');

    return (
      <g>
        {renderBranchBase()}
        {/* Continuous wooden branch counter */}
        <rect x={44} y={branchY} width={632} height={22} rx={9} fill="#7a5136" stroke="#2a201a" strokeWidth={2.2} />
        <line x1={62} y1={branchY + 8} x2={658} y2={branchY + 8} stroke="#9c6f4f" strokeWidth={2} strokeLinecap="round" />

        {/* Brass Nectar Tap above center */}
        <g transform={`translate(${tapX}, 16)`}>
          <rect x={-34} y={0} width={68} height={24} rx={6} fill="#c98e2b" stroke="#2a201a" strokeWidth={2.2} />
          <text x={0} y={16} textAnchor="middle" fontSize="11" fontWeight="900" fill="#24170f">
            NECTAR TAP
          </text>
          <rect x={-7} y={24} width={14} height={22} fill="#a8701a" stroke="#2a201a" strokeWidth={2} />
          {/* Pour stream */}
          {frame.pouring && (
            <g>
              <rect x={-4} y={46} width={8} height={68} fill="#f0a500" opacity={0.92} />
              <circle cx={0} cy={110} r={6} fill="#f7c948" />
            </g>
          )}
        </g>

        {/* Operator Ladybug standing left of tap */}
        <LadybugSvg x={118} y={branchY - 14} scale={0.95} state={activeCaseResult?.passed ? 'victory' : 'idle'} />

        {/* Cups laid out by timing relative to current tick */}
        {tc.cups.map((cup, idx) => {
          const isUnder = idx === activeIdx;
          const isDone = frame.tick >= cup.startTick + cup.duration;
          const xPos = isUnder
            ? tapX
            : isDone
              ? tapX + 115 + (tc.cups.length - 1 - idx) * 72
              : tapX - 115 - idx * 72;
          const clampedX = Math.max(195, Math.min(640, xPos));
          const drops = cupDrops[idx] ?? 0;
          const status = cupStatus[idx] ?? 'waiting';
          const fillH = Math.min(26, drops * 13);

          return (
            <g key={idx} transform={`translate(${clampedX}, ${branchY - 36})`}>
              {/* Cup body */}
              <path
                d="M-18 0 L18 0 L14 35 L-14 35 Z"
                fill={cup.cracked ? '#f2d9d5' : '#fffaf0'}
                stroke="#2a201a"
                strokeWidth={2.2}
              />
              {/* Handle */}
              <path d="M17 7 C26 7 26 24 15 24" fill="none" stroke="#2a201a" strokeWidth={2.2} />
              {/* Nectar inside */}
              {drops > 0 && (
                <rect
                  x={-13}
                  y={34 - fillH}
                  width={26}
                  height={fillH}
                  rx={2}
                  fill={status === 'overflow' || status === 'spilled' ? '#d9483b' : '#f0a500'}
                />
              )}
              {/* Crack line */}
              {cup.cracked && (
                <path d="M-4 3 L2 14 L-3 22 L4 32" fill="none" stroke="#9e2318" strokeWidth={2.2} />
              )}
              {/* Label below branch */}
              <text x={0} y={69} textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#2a201a">
                {cup.cracked ? '💥 Cracked' : `Cup ${idx + 1}: ${drops}/${cup.requiredDrops}`}
              </text>
              {status === 'perfect' && (
                <text x={0} y={-8} textAnchor="middle" fontSize="12" fontWeight="900" fill="#2f8f4e">
                  ✓ Perfect!
                </text>
              )}
              {status === 'skipped' && (
                <text x={0} y={-8} textAnchor="middle" fontSize="11" fontWeight="900" fill="#2f8f4e">
                  ✓ Skipped
                </text>
              )}
              {(status === 'overflow' || status === 'spilled') && (
                <text x={0} y={-8} textAnchor="middle" fontSize="12" fontWeight="900" fill="#d9483b">
                  💦 SPILL!
                </text>
              )}
            </g>
          );
        })}
      </g>
    );
  };

  const renderInspectionStage = (tc: InspectionTestCase) => {
    const n = tc.tiles.length;
    const startX = 68;
    const spacing = (720 - 136) / Math.max(1, n - 1);
    const branchY = 128;
    const currentIdx = frame.inspectedSlot ?? -1;
    const decisions = frame.decisions ?? [];

    return (
      <g>
        {renderBranchBase()}
        {/* Branch */}
        <rect x={36} y={branchY} width={648} height={22} rx={9} fill="#7a5136" stroke="#2a201a" strokeWidth={2.2} />
        <line x1={54} y1={branchY + 8} x2={666} y2={branchY + 8} stroke="#9c6f4f" strokeWidth={2} strokeLinecap="round" />

        {/* Practice vs Final Inspection banner */}
        <g transform="translate(360, 22)">
          <rect
            x={-118}
            y={-13}
            width={236}
            height={22}
            rx={11}
            fill={tc.isPractice ? '#f3e5ff' : '#fff0cc'}
            stroke={tc.isPractice ? '#863bb8' : '#b8760b'}
            strokeWidth={1.8}
          />
          <text x={0} y={2} textAnchor="middle" fontSize="11" fontWeight="900" fill="#2a201a">
            {trainingOverlay
              ? `⚡ TRAINING Epoch ${trainingOverlay.epoch}/${trainingOverlay.totalEpochs} · Acc ${Math.round(trainingOverlay.accuracy * 100)}%`
              : tc.isPractice
                ? '🧪 PRACTICE BRANCH (Boss Stickers Shown)'
                : '🔍 FINAL INSPECTION (Unseen Specimens!)'}
          </text>
        </g>

        {tc.tiles.map((tile, idx) => {
          const cx = startX + idx * spacing;
          const size = tile.traits?.size ?? 0;
          const redness = tile.traits?.redness ?? 0;
          const isBig = size >= 1.0;
          const isRed = redness >= 1.0;
          const radius = isBig ? 16 : 9.5;
          const fill = isRed ? '#d9483b' : '#2e7dd9';
          const dec = decisions[idx] ?? 'pending';

          return (
            <g key={idx} transform={`translate(${cx}, ${branchY})`}>
              {/* Active highlight */}
              {idx === currentIdx && (
                <rect
                  x={-26}
                  y={-62}
                  width={52}
                  height={88}
                  rx={10}
                  fill="rgba(230, 157, 24, 0.22)"
                  stroke="#e69d18"
                  strokeWidth={2}
                />
              )}
              {/* Specimen berry/mimic */}
              <circle cx={0} cy={-radius - 3} r={radius} fill={fill} stroke="#2a201a" strokeWidth={2} />
              <circle cx={-radius * 0.3} cy={-radius - 6} r={radius * 0.22} fill="rgba(255,255,255,0.45)" />

              {/* Practice label */}
              {tc.isPractice && (
                <text
                  x={0}
                  y={-46}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="900"
                  fill={tile.expectedEat ? '#2f8f4e' : '#9e2318'}
                >
                  {tile.expectedEat ? '✓ Eat' : '☠ Skip'}
                </text>
              )}

              {/* Decision badge */}
              {dec !== 'pending' && (
                <text
                  x={0}
                  y={-64}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="900"
                  fill={dec === 'eat-ok' || dec === 'skip-ok' ? '#2f8f4e' : '#d9483b'}
                >
                  {dec === 'eat-ok' ? '😋✓' : dec === 'skip-ok' ? '🛡️✓' : dec === 'poison' ? '🤢✗' : '😢✗'}
                </text>
              )}

              <text x={0} y={36} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#4f3d30">
                S:{size.toFixed(1)} R:{redness.toFixed(1)}
              </text>
            </g>
          );
        })}

        {/* Bug sitting above inspected slot */}
        {currentIdx >= 0 && (
          <LadybugSvg
            x={startX + currentIdx * spacing}
            y={branchY - 38}
            scale={0.75}
            state={
              decisions[currentIdx] === 'poison'
                ? 'caught'
                : activeCaseResult?.passed
                  ? 'victory'
                  : 'walking'
            }
          />
        )}
      </g>
    );
  };

  const renderColonyStage = (tc: ColonyTestCase) => {
    const n = tc.slots.length;
    const startX = 92;
    const spacing = (720 - 184) / Math.max(1, n - 1);
    const branchY = 136;

    // Pick first attention head trace if present
    const attentionHeads = Object.values(frame.attention ?? {});
    const primaryHead = attentionHeads[0];
    const focusIdx = Math.min(n - 1, Math.max(0, selectedBugIndex));

    return (
      <g>
        {renderBranchBase()}
        {/* Continuous branch */}
        <rect x={36} y={branchY} width={648} height={22} rx={9} fill="#7a5136" stroke="#2a201a" strokeWidth={2.2} />
        <line x1={54} y1={branchY + 8} x2={666} y2={branchY + 8} stroke="#9c6f4f" strokeWidth={2} strokeLinecap="round" />

        {/* Helper caption */}
        <text x={360} y={16} textAnchor="middle" fontSize="11" fontWeight="800" fill="#5b4638">
          Tap any bug to inspect its Antenna arcs &amp; live brain signals (Showing Bug #{focusIdx + 1})
        </text>

        {/* Glowing Attention Arcs curving ABOVE the bugs for the selected bug */}
        {primaryHead &&
          primaryHead.weights[focusIdx]?.map((weight, srcIdx) => {
            if (weight < 0.04) return null;
            const xFrom = startX + srcIdx * spacing;
            const xTo = startX + focusIdx * spacing;
            const midX = (xFrom + xTo) / 2;
            const dist = Math.abs(focusIdx - srcIdx);
            const arcY = srcIdx === focusIdx ? 36 : Math.max(24, 86 - dist * 16);
            const d =
              srcIdx === focusIdx
                ? `M ${xFrom - 12} 96 C ${xFrom - 34} ${arcY}, ${xFrom + 34} ${arcY}, ${xFrom + 12} 96`
                : `M ${xFrom} 96 Q ${midX} ${arcY}, ${xTo} 96`;
            const pct = Math.round(weight * 100);
            const strokeColor = weight > 0.7 ? '#e69d18' : '#863bb8';

            return (
              <g key={`arc-${srcIdx}`}>
                <path
                  d={d}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={1.8 + weight * 4.5}
                  strokeOpacity={0.25 + weight * 0.75}
                  strokeLinecap="round"
                />
                {pct >= 10 && (
                  <g transform={`translate(${srcIdx === focusIdx ? xFrom : midX}, ${srcIdx === focusIdx ? arcY + 12 : arcY + 16})`}>
                    <rect x={-18} y={-9} width={36} height={17} rx={8} fill="#fdf9ef" stroke={strokeColor} strokeWidth={1.5} />
                    <text x={0} y={3} textAnchor="middle" fontSize="10" fontWeight="900" fill="#2a201a">
                      {pct}%
                    </text>
                  </g>
                )}
              </g>
            );
          })}

        {/* 5 Shared-Brain Bugs perched on the branch */}
        {tc.slots.map((slot, idx) => {
          const cx = startX + idx * spacing;
          const got = frame.colonyOutputs?.[idx];
          const passed = frame.colonyPassMask?.[idx] ?? true;
          const isSelected = idx === focusIdx;
          const tint = slot.colorName ? COLOR_HEX[slot.colorName] : '#d94336';
          const needsCheck = !tc.checkLocksOnly || Boolean(slot.isLock);

          return (
            <g
              key={idx}
              style={{ cursor: 'pointer' }}
              onClick={() => onSelectBugIndex(idx)}
              data-testid={`colony-bug-${idx}`}
            >
              <LadybugSvg
                x={cx}
                y={branchY - 14}
                scale={0.9}
                tint={tint}
                crown={Boolean(slot.hasCrown)}
                selected={isSelected}
                state={frame.tick > 0 && passed && needsCheck ? 'victory' : 'idle'}
              />

              {/* Slot badge below branch */}
              <g transform={`translate(${cx}, ${branchY + 33})`}>
                <text x={0} y={0} textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#2a201a">
                  {slot.berries !== undefined
                    ? `${slot.hasCrown ? '👑 ' : ''}🫐×${slot.berries}`
                    : slot.isLock
                      ? `🔒 Lock`
                      : `🔑 Code ${slot.code}`}
                </text>
                {frame.tick > 0 && needsCheck && slot.expectedOutput !== undefined && (
                  <text
                    x={0}
                    y={14}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="900"
                    fill={passed ? '#2f8f4e' : '#d9483b'}
                  >
                    Out: {got?.toFixed(1)} {passed ? '✓' : `(want ${slot.expectedOutput})`}
                  </text>
                )}
              </g>
            </g>
          );
        })}
      </g>
    );
  };

  return (
    <section className="stage-section" aria-label="Terrarium Branch Stage">
      <div className="stage-header">
        <div className="case-tabs">
          {casesMeta.map((c, idx) => {
            const res = caseResults?.[idx];
            const cls = [
              'case-tab',
              idx === caseIndex ? 'active' : '',
              res?.passed === true ? 'pass' : res?.passed === false ? 'fail' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <button
                key={c.id}
                type="button"
                className={cls}
                onClick={() => onSelectCase(idx)}
                data-testid={`case-tab-${idx}`}
              >
                {res?.passed === true ? '✓ ' : res?.passed === false ? '✗ ' : ''}
                {c.name}
              </button>
            );
          })}
        </div>

        <div className={`stage-status-chip ${statusClass}`} data-testid="stage-status">
          {frame.statusMessage ?? level.subtitle}
        </div>
      </div>

      <div className="stage-svg-wrap">
        <svg className="stage-svg" viewBox="0 0 720 185" preserveAspectRatio="xMidYMid meet">
          {level.stageMode === 'branch-walk' && level.walkCases && renderWalkStage(level.walkCases[caseIndex])}
          {level.stageMode === 'tap-pour' && level.pourCases && renderPourStage(level.pourCases[caseIndex])}
          {level.stageMode === 'inspection' &&
            level.inspectionCases &&
            renderInspectionStage(level.inspectionCases[caseIndex])}
          {level.stageMode === 'colony' && level.colonyCases && renderColonyStage(level.colonyCases[caseIndex])}
        </svg>
      </div>
    </section>
  );
};

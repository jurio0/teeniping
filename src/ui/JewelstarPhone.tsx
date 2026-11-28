import { useId, type PointerEvent as ReactPointerEvent } from 'react';
import { bellCue } from '../core/catch/ring';
import { DEFAULT_PHONE_STYLE, STYLE_KINDS, type GemId, type PhoneStyle, type RibbonId } from '../core/phoneStyle';
import { BODIES, CHARMS, CHARM_ANCHOR, CHARM_EXTRA_H, CROWNS, HEART, SCREENS, SPARK, Stickers, starPoints } from './phoneArt';

/**
 * 쥬얼스타폰. 연보라→분홍 본체, 금빛 테두리 화면, 윗부분 하트 보석 왕관과 리본, 아래 별 1·하트 2 버튼.
 * 꾸미기 7종류(보석·리본·본체·화면·왕관·폰줄·스티커)가 그림에 반영되고, 그림 조각은 phoneArt.tsx의 표에 있다.
 * 모든 도형이 인라인 SVG(viewBox 0 0 120 192, 폰줄이 있으면 아래로 늘어난다)이고 글자가 없다. 화면에는 종 아이콘과 울림 파문, 찾은 친구 얼굴 5칸이 있다.
 * 종을 누르고 끌면 `onBellPointerDown`이 불린다(끌기 자체는 CatchHud가 맡는다).
 */

const VB_W = 120;
const VB_H = 192;
const BELL_X = 60;
const BELL_Y = 82;
const FACE_Y = 118;
const FACE_R = 6.4;
const FACE_XS = [33, 46.5, 60, 73.5, 87] as const;
/** 종 누르는 영역의 최소 지름(px) */
const BELL_HIT_MIN_PX = 64;
export const DEFAULT_PHONE_WIDTH_PX = 168;
const METER_RING_R = 29;
const METER_RING_C = 2 * Math.PI * METER_RING_R;
const clampUnit = (n: number): number => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

const GEMS: Record<GemId, { main: string; light: string; dark: string }> = {
  pink: { main: '#f58ab5', light: '#ffd0e3', dark: '#d9628f' },
  mint: { main: '#7fd3ae', light: '#cbf3df', dark: '#4fae88' },
  sky: { main: '#7fc6f2', light: '#d0ecff', dark: '#4f9fd6' },
  lavender: { main: '#b9a2f0', light: '#e6dcff', dark: '#8d73d6' },
  yellow: { main: '#ffd75e', light: '#fff0b0', dark: '#e3a92a' },
  rose: { main: '#f06a8c', light: '#ffc4d2', dark: '#c93f64' },
};
const RIBBONS: Record<RibbonId, { main: string; alt: string }> = {
  pink: { main: '#f58ab5', alt: '#ffffff' },
  white: { main: '#ffffff', alt: '#f58ab5' },
  mint: { main: '#8fd9b6', alt: '#ffffff' },
  sky: { main: '#8fcdf5', alt: '#ffffff' },
  lavender: { main: '#c3aff2', alt: '#ffffff' },
  yellow: { main: '#ffdf7a', alt: '#ffffff' },
};

/** 표에서 id의 항목을 찾는다. 모르는 id(손상된 저장 등)면 기본 항목으로 그린다 */
function lookup<T>(table: Record<string, T>, id: string, fallback: string): T {
  return Object.hasOwn(table, id) ? table[id]! : table[fallback]!;
}

/** 종 모양 윤곽 (중심 cx, 기준 y). 폰 화면의 종과 끌고 다니는 종 복제가 같은 모양을 쓴다 */
export const bellPath = (cx: number, cy: number): string =>
  `M${cx} ${cy - 14} c-9.5 0 -14.5 7.5 -14.5 16 v6 l-4.5 5.5 h38 l-4.5 -5.5 v-6 c0 -8.5 -5 -16 -14.5 -16 Z`;

export interface JewelstarPhoneProps {
  /** 종소리 세기 0..1 (0이면 조용) */
  strength: number;
  /** 종이 울릴 때마다 오르는 번호. 바뀌면 파문과 흔들림이 처음부터 다시 시작한다 */
  ringId: number;
  /** 찾은 친구 얼굴 그림 주소 5칸 (못 찾은 칸은 null) */
  faces: readonly (string | null)[];
  style?: Partial<PhoneStyle>;
  /** 종을 끌고 있는 동안 true: 폰의 종이 흐려진다 */
  draggingBell?: boolean;
  onBellPointerDown?: (e: ReactPointerEvent) => void;
  reducedMotion?: boolean;
  /** 화려하게 반짝인다(연속 캐치 별, 흡수 직전) */
  sparkle?: boolean;
  widthPx?: number;
  /** 붙잡는 동안: 얼굴 칸 대신 동그란 터치 칸들이, 종 둘레에 줄어드는 시간 링이 나온다. 글자는 없다 */
  meter?: { needed: number; touches: number; progress: number };
}

export function JewelstarPhone({
  strength,
  ringId,
  faces,
  style = DEFAULT_PHONE_STYLE,
  draggingBell = false,
  onBellPointerDown,
  reducedMotion = false,
  sparkle = false,
  widthPx = DEFAULT_PHONE_WIDTH_PX,
  meter,
}: JewelstarPhoneProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const s = Number.isFinite(strength) ? Math.min(1, Math.max(0, strength)) : 0;
  const quiet = s === 0;
  const cue = bellCue(s);
  const look = { ...DEFAULT_PHONE_STYLE, ...style };
  const gem = lookup(GEMS, look.gem, 'pink');
  const ribbon = lookup(RIBBONS, look.ribbon, 'pink');
  const body = lookup(BODIES, look.body, 'dream');
  const screen = lookup(SCREENS, look.screen, 'night');
  const Crown = lookup(CROWNS, look.crown, 'classic');
  const Charm = lookup(CHARMS, look.charm, 'none');
  const motion = !reducedMotion;
  const vbH = VB_H + (Charm ? CHARM_EXTRA_H : 0);
  const dotCount = meter ? Math.min(8, Math.max(1, Math.floor(meter.needed) || 1)) : 0;
  const rings = quiet ? 0 : s < 0.35 ? 1 : s < 0.7 ? 2 : 3;
  const hitR = Math.max(24, (BELL_HIT_MIN_PX / 2 + 0.5) * (VB_W / Math.max(1, widthPx)));
  const id = (n: string): string => `${uid}-${n}`;

  return (
    <svg
      className={`jewelstar-phone${sparkle ? ' phone-sparkle-on' : ''}`}
      viewBox={`0 0 ${VB_W} ${vbH}`}
      role="img"
      aria-label="쥬얼스타폰"
      data-strength={s.toFixed(2)}
      data-quiet={quiet}
      data-sparkle={sparkle}
      style={{ width: widthPx }}
      focusable="false"
      {...Object.fromEntries(STYLE_KINDS.map((k) => [`data-style-${k}`, look[k]]))}
    >
      <defs>
        <linearGradient id={id('body')} x1="0" y1="0" x2="0" y2="1">
          {body.stops.map(([o, c]) => (
            <stop key={o} offset={o} stopColor={c} />
          ))}
        </linearGradient>
        <clipPath id={id('body-clip')}>
          <rect x="10" y="38" width="100" height="150" rx="26" />
        </clipPath>
        <clipPath id={id('screen-clip')}>
          <rect x="23.5" y="56.5" width="73" height="79" rx="11.5" />
        </clipPath>
        <linearGradient id={id('gold')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff2b8" />
          <stop offset="0.5" stopColor="#f6c85a" />
          <stop offset="1" stopColor="#d99a2b" />
        </linearGradient>
        <linearGradient id={id('screen')} x1="0" y1="0" x2="0" y2="1">
          {screen.stops.map(([o, c]) => (
            <stop key={o} offset={o} stopColor={c} />
          ))}
        </linearGradient>
        <radialGradient id={id('gem')} cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor={gem.light} />
          <stop offset="0.55" stopColor={gem.main} />
          <stop offset="1" stopColor={gem.dark} />
        </radialGradient>
        {FACE_XS.map((x, i) => (
          <clipPath key={i} id={id(`face${i}`)}>
            <circle cx={x} cy={FACE_Y} r={FACE_R - 0.6} />
          </clipPath>
        ))}
      </defs>

      {/* 폰줄: 본체 뒤에서 늘어져 나오고, 움직임이 허락되면 살랑거린다 */}
      {Charm && (
        <g data-testid="phone-charm" transform={`translate(${CHARM_ANCHOR.x} ${CHARM_ANCHOR.y})`}>
          <g className={motion ? 'phone-charm-swing' : undefined}>
            <Charm />
          </g>
        </g>
      )}

      {/* 본체 */}
      <rect data-testid="phone-body" x="10" y="38" width="100" height="150" rx="26" fill={`url(#${id('body')})`} stroke={body.stroke} strokeWidth="2" />
      <g clipPath={`url(#${id('body-clip')})`} data-testid="phone-body-pattern">
        <body.Overlay motion={motion} />
      </g>
      <path d="M22 52 C22 46 26 43 32 43 L50 43" fill="none" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="2.4" strokeLinecap="round" />

      {/* 왕관: 모양은 꾸미기 표가 정하고, 가운데 하트 보석은 늘 얹힌다 */}
      <g data-testid="phone-crown">
        <Crown gold={`url(#${id('gold')})`} />
        <g data-testid="phone-gem" transform="translate(60 35) scale(1.45)">
          <path d={HEART} fill={`url(#${id('gem')})`} stroke={gem.dark} strokeWidth="0.8" strokeLinejoin="round" />
          <path d="M-4.2 -4.4 C-5.6 -3.6 -5.8 -1.6 -5 -0.4" fill="none" stroke="#fff" strokeOpacity="0.85" strokeWidth="1.1" strokeLinecap="round" />
        </g>
      </g>

      {/* 리본: 오른쪽 윗부분의 큰 나비매듭 */}
      <g data-testid="phone-ribbon" transform="translate(97 49) rotate(18)">
        <path d="M0 0 C-6 -10 -17 -9 -16 -1 C-15 6 -6 4 0 0 Z" fill={ribbon.main} stroke="#d9628f" strokeWidth="1" strokeLinejoin="round" />
        <path d="M0 0 C6 -10 17 -9 16 -1 C15 6 6 4 0 0 Z" fill={ribbon.alt} stroke="#d9628f" strokeWidth="1" strokeLinejoin="round" />
        <path d="M-1 3 L-7 17 L-2 14 L0 19 L2 3 Z" fill={ribbon.main} stroke="#d9628f" strokeWidth="1" strokeLinejoin="round" />
        <path d="M1 3 L7 16 L2 13 L1 18 Z" fill={ribbon.alt} stroke="#d9628f" strokeWidth="1" strokeLinejoin="round" />
        <circle r="3.2" fill={`url(#${id('gold')})`} stroke="#c98a22" strokeWidth="0.9" />
      </g>

      {/* 화면: 금빛 테두리 */}
      <rect data-testid="phone-screen-frame" x="19" y="52" width="82" height="88" rx="15" fill={`url(#${id('gold')})`} stroke="#c98a22" strokeWidth="1.4" />
      <rect x="23.5" y="56.5" width="73" height="79" rx="11.5" fill={`url(#${id('screen')})`} />
      <g clipPath={`url(#${id('screen-clip')})`} data-testid="phone-screen-pattern">
        <screen.Overlay motion={motion} />
      </g>
      <path d="M30 63 C34 60 40 59 46 59" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />

      {/* 울림 파문: 세기에 따라 1~3겹. 울림 번호가 바뀌면 새 노드라서 처음부터 다시 퍼진다 */}
      {Array.from({ length: rings }, (_, i) => (
        <circle
          key={`${ringId}-${i}`}
          className={`ring-pulse${reducedMotion ? '' : ' animate'}`}
          cx={BELL_X}
          cy={BELL_Y}
          r={15 + i * 9}
          fill="none"
          stroke="#ffd0e8"
          strokeWidth={2.4 - i * 0.5}
          style={{ animationDelay: reducedMotion ? undefined : `${i * 0.12}s` }}
        />
      ))}

      {/* 종: 누르고 끌 수 있다. 누르는 영역은 눈에 보이는 종보다 넉넉하다 */}
      <g className="bell-hit-area" onPointerDown={onBellPointerDown} style={{ touchAction: 'none', cursor: 'grab' }}>
        <circle data-testid="phone-bell-hit" cx={BELL_X} cy={BELL_Y} r={hitR} fill="transparent" />
        <g
          key={ringId}
          data-testid="phone-bell"
          data-dragging={draggingBell}
          className={`phone-bell${!quiet && !reducedMotion ? ' bell-shake' : ''}`}
          style={{ '--shake': `${cue.shakeDeg}deg`, '--bell-scale': String(cue.scale), opacity: draggingBell ? 0.35 : 1 } as React.CSSProperties}
        >
          <circle cx={BELL_X} cy={BELL_Y - 17} r="2.6" fill={`url(#${id('gold')})`} stroke="#c98a22" strokeWidth="0.8" />
          <path
            d={bellPath(BELL_X, BELL_Y)}
            fill={`url(#${id('gold')})`}
            stroke="#c98a22"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path d={`M${BELL_X - 8} ${BELL_Y - 4} c1.5 -3.5 4 -5.5 7 -6`} fill="none" stroke="#fff" strokeOpacity="0.8" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx={BELL_X} cy={BELL_Y + 14.5} r="3.6" fill={`url(#${id('gold')})`} stroke="#c98a22" strokeWidth="1" />
        </g>
      </g>

      {/* 붙잡는 동안의 계기판: 시간 링(종 둘레)과 터치 칸 */}
      {meter && (
        <g data-testid="catch-meter">
          <circle cx={BELL_X} cy={BELL_Y + 2} r={METER_RING_R} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="3.4" />
          <circle
            data-testid="catch-ring"
            data-progress={clampUnit(meter.progress).toFixed(2)}
            cx={BELL_X}
            cy={BELL_Y + 2}
            r={METER_RING_R}
            fill="none"
            stroke="#ffe27a"
            strokeWidth="3.4"
            strokeLinecap="round"
            strokeDasharray={METER_RING_C}
            strokeDashoffset={METER_RING_C * (1 - clampUnit(meter.progress))}
            transform={`rotate(-90 ${BELL_X} ${BELL_Y + 2})`}
          />
          {Array.from({ length: dotCount }, (_, i) => {
            const x = BELL_X + (i - (dotCount - 1) / 2) * Math.min(14, 66 / dotCount);
            const filled = i < meter.touches;
            return (
              <circle
                key={i}
                data-testid="catch-dot"
                data-filled={filled}
                cx={x}
                cy={FACE_Y}
                r={filled ? 5.6 : 5}
                fill={filled ? '#ffe27a' : 'rgba(255,255,255,0.12)'}
                stroke={filled ? '#f6c85a' : 'rgba(255,255,255,0.6)'}
                strokeWidth="1.4"
              />
            );
          })}
        </g>
      )}

      {/* 찾은 친구 얼굴 5칸 */}
      {!meter && FACE_XS.map((x, i) => {
        const url = faces[i] ?? null;
        return (
          <g key={i} data-testid={`phone-face-${i}`} data-found={url !== null}>
            <circle cx={x} cy={FACE_Y} r={FACE_R} fill={url ? '#fff6d6' : 'rgba(255,255,255,0.12)'} stroke={url ? '#f6c85a' : 'rgba(255,255,255,0.45)'} strokeWidth="1.2" strokeDasharray={url ? undefined : '2 2'} />
            {url && (
              <image href={url} x={x - FACE_R + 0.6} y={FACE_Y - FACE_R + 0.6} width={(FACE_R - 0.6) * 2} height={(FACE_R - 0.6) * 2} preserveAspectRatio="xMidYMid meet" clipPath={`url(#${id(`face${i}`)})`} />
            )}
          </g>
        );
      })}

      {/* 아래 버튼: 별 1개, 하트 2개 */}
      <g>
        <polygon data-testid="phone-button-star" points={starPoints(33, 163, 10.5, 4.6)} fill={`url(#${id('gold')})`} stroke="#c98a22" strokeWidth="1.2" strokeLinejoin="round" />
        <g data-testid="phone-button-heart-1" transform="translate(62 163) scale(1.5)">
          <path d={HEART} fill="#f58ab5" stroke="#d9628f" strokeWidth="0.8" strokeLinejoin="round" />
          <path d="M-3.8 -4 C-5 -3.2 -5.2 -1.6 -4.6 -0.6" fill="none" stroke="#fff" strokeOpacity="0.8" strokeWidth="1" strokeLinecap="round" />
        </g>
        <g data-testid="phone-button-heart-2" transform="translate(89 163) scale(1.5)">
          <path d={HEART} fill="#fff" stroke="#d9628f" strokeWidth="0.8" strokeLinejoin="round" />
          <path d="M-3.8 -4 C-5 -3.2 -5.2 -1.6 -4.6 -0.6" fill="none" stroke="#f9c0d8" strokeWidth="1" strokeLinecap="round" />
        </g>
      </g>

      <Stickers id={look.sticker} />

      {/* 화려한 반짝임(연속 캐치 별·흡수 직전) */}
      {sparkle && (
        <g className={reducedMotion ? 'phone-sparkles' : 'phone-sparkles animate'} fill="#fff6b8" stroke="#f6c85a" strokeWidth="0.6">
          {/* 자리는 바깥 g의 transform 속성이 정하고, CSS 애니메이션은 안쪽 path의 transform만 바꾼다(속성 transform을 덮어쓰지 않게) */}
          {[[16, 62], [104, 78], [20, 150], [102, 150], [60, 8]].map(([x, y], i) => (
            <g key={i} data-testid={`phone-sparkle-${i}`} transform={`translate(${x} ${y}) scale(${1.1 + (i % 3) * 0.35})`}>
              <path d={SPARK} style={{ animationDelay: reducedMotion ? undefined : `${i * 0.15}s` }} />
            </g>
          ))}
        </g>
      )}
    </svg>
  );
}

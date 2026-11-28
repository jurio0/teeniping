import type { CSSProperties, ReactNode } from 'react';
import type { BodyId, CharmId, CrownId, ScreenId, StickerId } from '../core/phoneStyle';

/**
 * 쥬얼스타폰 꾸미기 그림 표. 모든 도형은 인라인 SVG이고 좌표는 폰의 viewBox(0 0 120 192)를 따른다.
 * 항목마다 모양·무늬가 달라야 하므로 색 표가 아니라 그림 조각을 표로 둔다.
 * 움직임은 CSS 클래스로만 붙이고, 움직임 줄이기이면 클래스를 붙이지 않는다.
 */

export const HEART = 'M0 7 C-9 1 -8 -7 -3.5 -7 C-1.5 -7 0 -5.5 0 -4.5 C0 -5.5 1.5 -7 3.5 -7 C8 -7 9 1 0 7 Z';
/** 네 갈래 반짝이 */
export const SPARK = 'M0 -5 C0.6 -1.4 1.4 -0.6 5 0 C1.4 0.6 0.6 1.4 0 5 C-0.6 1.4 -1.4 0.6 -5 0 C-1.4 -0.6 -0.6 -1.4 0 -5 Z';

export function starPoints(cx: number, cy: number, outer: number, inner: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`);
  }
  return pts.join(' ');
}

const move = (on: boolean, cls: string, delay = 0): { className?: string; style?: CSSProperties } =>
  on ? { className: cls, style: { animationDelay: `${delay}s` } } : {};

/** 자리는 바깥 g가 정하고 움직임은 안쪽 path가 맡는다(CSS 애니메이션이 자리 transform을 덮어쓰지 않게) */
function Spark({ x, y, s, fill = '#fff', motion, delay = 0 }: { x: number; y: number; s: number; fill?: string; motion: boolean; delay?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d={SPARK} fill={fill} {...move(motion, 'style-twinkle', delay)} />
    </g>
  );
}

function Flower({ x, y, r, color, center = '#ffe49a' }: { x: number; y: number; r: number; color: string; center?: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {[0, 1, 2, 3, 4].map((i) => {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
        return <circle key={i} cx={Math.cos(a) * r * 0.78} cy={Math.sin(a) * r * 0.78} r={r * 0.6} fill={color} />;
      })}
      <circle r={r * 0.44} fill={center} />
    </g>
  );
}

function Cloud({ x, y, s, opacity = 0.92 }: { x: number; y: number; s: number; opacity?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="#fff" opacity={opacity}>
      <circle cx="-7" cy="0" r="6" />
      <circle cx="0" cy="-3" r="8" />
      <circle cx="8" cy="0" r="6" />
      <rect x="-13" y="0" width="26" height="6" rx="3" />
    </g>
  );
}

type Stops = readonly (readonly [number, string])[];

/* ───── 본체 ───── */

export interface BodyArt {
  stops: Stops;
  stroke: string;
  /** 본체 모양으로 잘려서 그려지는 무늬 */
  Overlay: (p: { motion: boolean }) => ReactNode;
}

const MINT_DOTS: readonly (readonly [number, number, number])[] = [
  [16, 46, 2.4], [34, 42, 1.8], [88, 43, 2], [104, 58, 2.6], [15, 72, 2.2], [105, 90, 2.2], [14, 108, 2.6], [105, 124, 2],
  [15, 138, 2], [28, 147, 2.2], [92, 146, 2.4], [16, 166, 2.8], [44, 177, 2.2], [76, 179, 2.6], [102, 170, 2.4], [60, 185, 1.8],
];
const GALAXY_STARS: readonly (readonly [number, number, number])[] = [
  [16, 50, 0.9], [102, 46, 1.1], [14, 86, 0.8], [106, 104, 1], [13, 124, 1], [24, 150, 1.2], [96, 148, 0.9], [40, 176, 1.1],
  [84, 178, 1], [60, 183, 0.8], [108, 168, 0.9], [18, 172, 1],
];
const RAINBOW_BANDS = ['#ff9aa8', '#ffc38a', '#ffe58a', '#a6e8b4', '#9fd3ff', '#c9b2f5'] as const;
const CREAM_HEARTS: readonly (readonly [number, number, number])[] = [
  [24, 56, 0.45], [96, 54, 0.45], [22, 130, 0.45], [98, 132, 0.45], [30, 178, 0.45], [90, 178, 0.45], [60, 181, 0.6],
];

export const BODIES: Record<BodyId, BodyArt> = {
  dream: { stops: [[0, '#dccbff'], [0.55, '#f3c6e6'], [1, '#f9a9cc']], stroke: '#a98be0', Overlay: () => null },
  sunset: {
    stops: [[0, '#ffd9a8'], [0.5, '#ff9fb8'], [1, '#b58be0']],
    stroke: '#c8678f',
    Overlay: () => (
      <>
        <path d="M10 90 C35 80 55 100 80 90 S105 84 110 88" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="6" />
        <path d="M10 120 C32 112 56 128 80 118 S104 112 110 116" fill="none" stroke="#fff" strokeOpacity=".3" strokeWidth="5" />
        <circle cx="60" cy="192" r="15" fill="#fff0b5" />
        <path d="M10 168 C30 160 45 176 62 168 C80 160 95 174 110 166 L110 190 L10 190Z" fill="#ff8fa9" opacity=".6" />
        <path d="M10 179 C28 173 46 185 64 178 C82 171 96 183 110 177 L110 190 L10 190Z" fill="#8a5bd0" opacity=".5" />
      </>
    ),
  },
  mint: {
    stops: [[0, '#c8f2de'], [0.55, '#8fdcb9'], [1, '#6ec9a6']],
    stroke: '#3f9c7c',
    Overlay: () => (
      <g opacity=".7">
        {MINT_DOTS.map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill={i % 3 === 0 ? '#ffe1ef' : '#fff'} />
        ))}
      </g>
    ),
  },
  sky: {
    stops: [[0, '#bfe6ff'], [0.6, '#8ccbf5'], [1, '#6fb4ec']],
    stroke: '#4a8fcf',
    Overlay: () => (
      <>
        <Cloud x={28} y={176} s={0.95} />
        <Cloud x={90} y={170} s={1.05} />
        <Cloud x={14} y={104} s={0.55} opacity={0.8} />
        <Cloud x={108} y={74} s={0.5} opacity={0.8} />
        <Cloud x={62} y={184} s={0.6} opacity={0.7} />
      </>
    ),
  },
  cream: {
    stops: [[0, '#fffaf0'], [0.6, '#fdeccd'], [1, '#f7dcb4']],
    stroke: '#d9a86c',
    Overlay: () => (
      <>
        <rect x="15" y="43" width="90" height="140" rx="21" fill="none" stroke="#e0a870" strokeWidth="1.3" strokeDasharray="3.2 3" />
        <g fill="#e9a29a" opacity=".75">
          {CREAM_HEARTS.map(([x, y, s], i) => (
            <path key={i} d={HEART} transform={`translate(${x} ${y}) scale(${s})`} />
          ))}
        </g>
      </>
    ),
  },
  galaxy: {
    stops: [[0, '#2c2060'], [0.55, '#4a2f8f'], [1, '#1d1747']],
    stroke: '#8d7be6',
    Overlay: ({ motion }) => (
      <>
        <ellipse cx="30" cy="170" rx="38" ry="24" fill="#ff7ad9" opacity=".16" />
        <ellipse cx="30" cy="170" rx="22" ry="13" fill="#ff7ad9" opacity=".2" />
        <ellipse cx="98" cy="62" rx="32" ry="26" fill="#5ad7ff" opacity=".14" />
        <ellipse cx="98" cy="62" rx="18" ry="14" fill="#5ad7ff" opacity=".2" />
        <g fill="#fff" opacity=".85">
          {GALAXY_STARS.map(([x, y, r], i) => (
            <circle key={i} cx={x} cy={y} r={r} />
          ))}
        </g>
        <Spark x={102} y={178} s={0.9} fill="#fff6b8" motion={motion} />
        <Spark x={16} y={64} s={0.8} fill="#fff6b8" motion={motion} delay={0.5} />
        <Spark x={70} y={182} s={0.7} fill="#d9f4ff" motion={motion} delay={1} />
      </>
    ),
  },
  rainbow: {
    stops: [[0, '#fff8fb'], [1, '#f1ecff']],
    stroke: '#c9a0e0',
    Overlay: () => (
      <g transform="rotate(-24 60 113)" opacity=".85">
        {RAINBOW_BANDS.map((c, i) => (
          <rect key={c} x="-40" y={36 + i * 26} width="200" height="26" fill={c} />
        ))}
      </g>
    ),
  },
};

/* ───── 화면 ───── */

export interface ScreenArt {
  stops: Stops;
  /** 화면 안쪽으로 잘려서 그려지는 무늬 */
  Overlay: (p: { motion: boolean }) => ReactNode;
}

const STARRY_SPOTS: readonly (readonly [number, number, number])[] = [
  [30, 70, 0.75], [34, 96, 0.55], [88, 98, 0.6], [50, 62, 0.5], [72, 62, 0.45], [36, 131, 0.55], [82, 129, 0.6], [60, 132, 0.45],
];
const FIREFLIES: readonly (readonly [number, number])[] = [[32, 96], [88, 88], [46, 66], [76, 70], [92, 110], [28, 108]];
const BUBBLES: readonly (readonly [number, number, number])[] = [[34, 124, 2.4], [84, 128, 2], [92, 112, 1.6], [28, 108, 1.8]];
const CANDY_DOTS: readonly (readonly [number, number, number])[] = [[34, 72, 5], [88, 128, 4.2], [84, 66, 3], [30, 126, 3]];
const NIGHT_DOTS: readonly (readonly [number, number, number])[] = [[32, 72, 0.9], [88, 68, 1.1], [86, 100, 0.8], [34, 98, 0.8]];

function Tree({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-1.4" y="8" width="2.8" height="5" fill="#5a3b24" />
      <path d="M0 -16 L8 -2 L4 -2 L10 9 L-10 9 L-4 -2 L-8 -2Z" fill="#0f2f22" />
    </g>
  );
}

export const SCREENS: Record<ScreenId, ScreenArt> = {
  night: {
    stops: [[0, '#5a45a0'], [1, '#2f2358']],
    Overlay: () => (
      <g fill="#fff" opacity="0.7">
        {NIGHT_DOTS.map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} />
        ))}
      </g>
    ),
  },
  starry: {
    stops: [[0, '#1d2f7a'], [1, '#0d1340']],
    Overlay: ({ motion }) => (
      <>
        {STARRY_SPOTS.map(([x, y, s], i) => (
          <Spark key={i} x={x} y={y} s={s} fill={i % 3 === 0 ? '#fff3b0' : '#fff'} motion={motion} delay={(i % 5) * 0.3} />
        ))}
        <path d="M86 64 a8 8 0 1 0 6 13 a6.5 6.5 0 1 1 -6 -13Z" fill="#fff3b0" />
      </>
    ),
  },
  candy: {
    stops: [[0, '#ffc2e0'], [1, '#ffe39a']],
    Overlay: () => (
      <>
        <g transform="rotate(-30 60 96)" fill="#fff" opacity=".4">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <rect key={i} x={-14 + i * 22} y="20" width="11" height="150" />
          ))}
        </g>
        {CANDY_DOTS.map(([x, y, r], i) => (
          <g key={i}>
            <circle cx={x} cy={y} r={r} fill="#fff" opacity=".85" />
            <circle cx={x} cy={y} r={r * 0.62} fill="none" stroke="#ff6fa5" strokeWidth={Math.max(1, r * 0.3)} />
            <circle cx={x} cy={y} r={r * 0.22} fill="#ff6fa5" />
          </g>
        ))}
      </>
    ),
  },
  ocean: {
    stops: [[0, '#69d6f7'], [1, '#1b5fb3']],
    Overlay: ({ motion }) => (
      <>
        <path d="M15 100 C34 92 44 108 58 100 S80 92 105 102 L105 140 L15 140Z" fill="#2f8fe0" opacity=".55" {...move(motion, 'style-sway')} />
        <path d="M15 113 C36 105 46 121 60 113 S82 105 105 115 L105 140 L15 140Z" fill="#1f6fc4" opacity=".65" {...move(motion, 'style-sway', 0.8)} />
        <g transform="translate(86 70)">
          <ellipse cx="0" cy="0" rx="6.4" ry="3.8" fill="#ffb347" />
          <path d="M5 0 L11 -4 L11 4Z" fill="#ff8a3d" />
          <circle cx="-3" cy="-0.8" r="0.9" fill="#49354f" />
        </g>
        {BUBBLES.map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill="none" stroke="#fff" strokeWidth="1" opacity=".75" {...move(motion, 'style-rise', i * 0.7)} />
        ))}
      </>
    ),
  },
  forest: {
    stops: [[0, '#3d7a58'], [1, '#143a2a']],
    Overlay: ({ motion }) => (
      <>
        <circle cx="34" cy="68" r="6" fill="#f3f7c8" opacity=".9" />
        <rect x="23" y="132" width="74" height="6" fill="#0c261b" />
        <Tree x={32} y={124} s={0.85} />
        <Tree x={50} y={126} s={0.75} />
        <Tree x={70} y={125} s={0.8} />
        <Tree x={88} y={124} s={0.9} />
        {FIREFLIES.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="1.5" fill="#fff7a0" {...move(motion, 'style-twinkle', i * 0.45)} />
        ))}
      </>
    ),
  },
  aurora: {
    stops: [[0, '#0a1030'], [1, '#17284d']],
    Overlay: ({ motion }) => (
      <>
        <path d="M15 80 C40 60 55 90 75 66 S92 70 105 62 L105 76 C86 84 76 82 62 100 S34 96 15 104Z" fill="#53f0b0" opacity=".5" {...move(motion, 'style-sway')} />
        <path d="M15 94 C42 78 56 106 78 84 S92 86 105 80 L105 92 C88 102 74 100 60 116 S34 112 15 120Z" fill="#9b6cff" opacity=".45" {...move(motion, 'style-sway', 1.1)} />
        <path d="M15 66 C40 50 58 70 84 56 L105 52 L105 60 C84 68 60 82 15 76Z" fill="#7fffd4" opacity=".28" {...move(motion, 'style-sway', 0.6)} />
        <g fill="#fff" opacity=".8">
          <circle cx="32" cy="130" r="0.9" />
          <circle cx="84" cy="128" r="1" />
          <circle cx="92" cy="104" r="0.8" />
          <circle cx="28" cy="110" r="0.8" />
        </g>
      </>
    ),
  },
};

/* ───── 왕관 (가운데 하트 보석은 JewelstarPhone이 얹는다) ───── */

const PEARL = { fill: '#fff', stroke: '#e7c9a0', strokeWidth: 0.8 } as const;

export const CROWNS: Record<CrownId, (p: { gold: string }) => ReactNode> = {
  classic: ({ gold }) => (
    <>
      <path d="M30 46 L35 26 L48 36 L60 18 L72 36 L85 26 L90 46 Z" fill={gold} stroke="#c98a22" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="35" cy="25" r="3.2" {...PEARL} />
      <circle cx="85" cy="25" r="3.2" {...PEARL} />
      <circle cx="60" cy="17" r="2.6" {...PEARL} />
    </>
  ),
  tiara: () => (
    <>
      <path d="M27 46 L31 38 C38 36 42 32 46 26 C50 30 55 28 60 18 C65 28 70 30 74 26 C78 32 82 36 89 38 L93 46 Z" fill="#f4f1ff" stroke="#9a8fd8" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M33 44 C39 38 46 38 50 43 M70 43 C74 38 81 38 87 44" fill="none" stroke="#b9acf0" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="46" cy="25" r="2.7" fill="#ffd0e3" stroke="#d9a0c4" strokeWidth="0.8" />
      <circle cx="74" cy="25" r="2.7" fill="#ffd0e3" stroke="#d9a0c4" strokeWidth="0.8" />
      <circle cx="60" cy="16.5" r="3" fill="#d0ecff" stroke="#8fb8e0" strokeWidth="0.8" />
      <circle cx="33" cy="36" r="1.8" fill="#ffd0e3" />
      <circle cx="87" cy="36" r="1.8" fill="#ffd0e3" />
    </>
  ),
  flower: () => (
    <>
      <path d="M24 45 C34 38 44 41 50 36 C56 32 64 32 70 36 C76 41 86 38 96 45" fill="none" stroke="#5fae6a" strokeWidth="3.6" strokeLinecap="round" />
      <ellipse cx="41" cy="42" rx="5" ry="2.4" fill="#79c783" transform="rotate(-25 41 42)" />
      <ellipse cx="79" cy="42" rx="5" ry="2.4" fill="#79c783" transform="rotate(25 79 42)" />
      <ellipse cx="29" cy="40" rx="4.6" ry="2.2" fill="#79c783" transform="rotate(-50 29 40)" />
      <ellipse cx="91" cy="40" rx="4.6" ry="2.2" fill="#79c783" transform="rotate(50 91 40)" />
      <Flower x={33} y={37} r={6} color="#ff9ec4" />
      <Flower x={47} y={30} r={6.2} color="#fff" />
      <Flower x={73} y={30} r={6.2} color="#ffe08a" center="#ff9ec4" />
      <Flower x={87} y={37} r={6} color="#b9a2f0" />
      <Flower x={24} y={45} r={3.6} color="#ffe08a" center="#fff" />
      <Flower x={96} y={45} r={3.6} color="#ff9ec4" center="#fff" />
    </>
  ),
  cat: () => (
    <>
      <path d="M26 46 C30 35 90 35 94 46" fill="none" stroke="#a98be0" strokeWidth="5.4" strokeLinecap="round" />
      <path d="M26 46 C30 35 90 35 94 46" fill="none" stroke="#e6dcff" strokeWidth="2.6" strokeLinecap="round" />
      {[false, true].map((flip) => (
        <g key={String(flip)} transform={flip ? 'translate(120 0) scale(-1 1)' : undefined}>
          <path d="M31 41 L28 17 C28 14 31 14 33 16 L48 31 Z" fill="#f3c6e6" stroke="#a98be0" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M33 34 L31.5 22 L42 31 Z" fill="#ff9ec4" />
        </g>
      ))}
    </>
  ),
  star: ({ gold }) => (
    <>
      <rect x="30" y="38" width="60" height="9" rx="3.5" fill={gold} stroke="#c98a22" strokeWidth="1.5" />
      <path d="M36 38 V30 M84 38 V30 M60 38 V22" stroke="#c98a22" strokeWidth="2.4" strokeLinecap="round" />
      <polygon points={starPoints(36, 25, 8.5, 3.8)} fill={gold} stroke="#c98a22" strokeWidth="1.3" strokeLinejoin="round" />
      <polygon points={starPoints(84, 25, 8.5, 3.8)} fill={gold} stroke="#c98a22" strokeWidth="1.3" strokeLinejoin="round" />
      <polygon points={starPoints(60, 14, 11.5, 5)} fill={gold} stroke="#c98a22" strokeWidth="1.4" strokeLinejoin="round" />
    </>
  ),
};

/* ───── 폰줄: 본체 아래 오른쪽 고리에서 달랑거린다. 그림은 고리를 (0,0)으로 둔 좌표다 ───── */

/** 폰줄 고리 자리(폰 viewBox 좌표) */
export const CHARM_ANCHOR = { x: 96, y: 184 } as const;
/** 폰줄이 있으면 viewBox를 이만큼 아래로 늘린다 */
export const CHARM_EXTRA_H = 34;

const STRING = { fill: 'none', stroke: '#c98a22', strokeWidth: 1.3, strokeLinecap: 'round' } as const;

export const CHARMS: Record<CharmId, (() => ReactNode) | null> = {
  none: null,
  'heart-bead': () => (
    <>
      <path d="M0 0 L0 6" {...STRING} />
      <circle cx="0" cy="5.4" r="2.4" fill="#fff" stroke="#e8a0c0" strokeWidth="0.9" />
      <circle cx="0" cy="10.4" r="2.4" fill="#f58ab5" stroke="#d9628f" strokeWidth="0.9" />
      <circle cx="0" cy="15.4" r="2.4" fill="#fff" stroke="#e8a0c0" strokeWidth="0.9" />
      <g transform="translate(0 25) scale(1.5)">
        <path d={HEART} fill="#f58ab5" stroke="#d9628f" strokeWidth="0.8" strokeLinejoin="round" />
        <path d="M-3.8 -4 C-5 -3.2 -5.2 -1.6 -4.6 -0.6" fill="none" stroke="#fff" strokeOpacity=".85" strokeWidth="1" strokeLinecap="round" />
      </g>
    </>
  ),
  'star-dangle': () => (
    <>
      <path d="M0 0 L0 5" {...STRING} />
      <polygon points={starPoints(0, 14, 9.5, 4.2)} fill="#ffd75e" stroke="#c98a22" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M-3 22 L-8 26 M3 22 L8 25" {...STRING} />
      <polygon points={starPoints(-8, 30, 4.6, 2)} fill="#fff0b0" stroke="#c98a22" strokeWidth="0.9" strokeLinejoin="round" />
      <polygon points={starPoints(8, 29, 4.2, 1.8)} fill="#ffd0e3" stroke="#d9628f" strokeWidth="0.9" strokeLinejoin="round" />
    </>
  ),
  bunny: () => (
    <>
      <path d="M0 0 L0 6" {...STRING} />
      <ellipse cx="-4.6" cy="12" rx="3.2" ry="7" fill="#fff" stroke="#e0c3d2" strokeWidth="1" transform="rotate(-10 -4.6 12)" />
      <ellipse cx="4.6" cy="12" rx="3.2" ry="7" fill="#fff" stroke="#e0c3d2" strokeWidth="1" transform="rotate(10 4.6 12)" />
      <ellipse cx="-4.5" cy="12.5" rx="1.4" ry="4.6" fill="#ffc4da" transform="rotate(-10 -4.5 12.5)" />
      <ellipse cx="4.5" cy="12.5" rx="1.4" ry="4.6" fill="#ffc4da" transform="rotate(10 4.5 12.5)" />
      <circle cx="0" cy="23" r="9" fill="#fff" stroke="#e0c3d2" strokeWidth="1" />
      <circle cx="-3.2" cy="22" r="1.2" fill="#49354f" />
      <circle cx="3.2" cy="22" r="1.2" fill="#49354f" />
      <ellipse cx="0" cy="25" rx="1.3" ry="1" fill="#ff8fb5" />
      <circle cx="-6" cy="25.4" r="1.8" fill="#ffb8d0" opacity=".7" />
      <circle cx="6" cy="25.4" r="1.8" fill="#ffb8d0" opacity=".7" />
    </>
  ),
  cherry: () => (
    <>
      <path d="M0 0 L0 6" {...STRING} />
      <path d="M0 6 C-2 12 -5 16 -7 21 M0 6 C3 12 6 16 7 21" fill="none" stroke="#3f9d58" strokeWidth="1.5" strokeLinecap="round" />
      <ellipse cx="5.2" cy="6.4" rx="5.4" ry="2.6" fill="#5fc47a" stroke="#3f9d58" strokeWidth="0.8" transform="rotate(-28 5.2 6.4)" />
      <circle cx="-7" cy="27" r="6.2" fill="#e8365d" stroke="#b81f42" strokeWidth="1" />
      <circle cx="7" cy="27" r="6.2" fill="#e8365d" stroke="#b81f42" strokeWidth="1" />
      <path d="M-10.4 24.4 C-9.8 22.8 -8.6 22 -7.4 22.2 M3.6 24.4 C4.2 22.8 5.4 22 6.6 22.2" fill="none" stroke="#fff" strokeOpacity=".85" strokeWidth="1.3" strokeLinecap="round" />
    </>
  ),
  moon: () => (
    <>
      <path d="M0 0 L0 5" {...STRING} />
      <path d="M3 6.3 A11 11 0 1 0 3 27.7 A13 13 0 0 1 3 6.3Z" fill="#ffe27a" stroke="#c98a22" strokeWidth="1.2" strokeLinejoin="round" />
      <polygon points={starPoints(9, 11, 4.4, 1.9)} fill="#fff6b8" stroke="#c98a22" strokeWidth="0.9" strokeLinejoin="round" />
    </>
  ),
};

/* ───── 스티커: 본체의 빈 띠에 붙는다. 흰 테두리를 둘러 스티커처럼 보이게 한다 ───── */

/** x, y, 기울기, 크기 */
const STICKER_SPOTS: readonly (readonly [number, number, number, number])[] = [
  [24, 180, -12, 1.05], [42, 182, 10, 0.95], [60, 180, 0, 1.1], [79, 182, -8, 0.95], [96, 180, 14, 1.05],
  [14.5, 84, 0, 0.8], [105.5, 106, 0, 0.8], [18, 147, -10, 0.9], [102, 147, 12, 0.9],
];
const PALETTE = ['#ffd75e', '#ff9ec4', '#8fd9b6', '#8fcdf5', '#c3aff2'] as const;
const OUTLINE = { stroke: '#fff', strokeWidth: 2.6, paintOrder: 'stroke', strokeLinejoin: 'round' } as const;
const FLOWER_ANGLES = [0, 1, 2, 3, 4].map((k) => -Math.PI / 2 + (k * 2 * Math.PI) / 5);

const STICKER_PIECES: Record<StickerId, ((p: { i: number }) => ReactNode) | null> = {
  none: null,
  stars: ({ i }) => <polygon points={starPoints(0, 0.4, 6.6, 3)} fill={PALETTE[i % PALETTE.length]} {...OUTLINE} />,
  hearts: ({ i }) => <path d={HEART} transform="scale(0.95)" fill={['#ff7aa8', '#ff9ec4', '#e0507a'][i % 3]} {...OUTLINE} />,
  flowers: ({ i }) => (
    <g>
      {FLOWER_ANGLES.map((a, k) => (
        <circle key={k} cx={Math.cos(a) * 3.6} cy={Math.sin(a) * 3.6} r="3" fill={PALETTE[(i + 1) % PALETTE.length]} {...OUTLINE} />
      ))}
      <circle r="2.4" fill="#ffe49a" stroke="#e8b53a" strokeWidth="0.6" />
    </g>
  ),
  sparkle: ({ i }) => (
    <g>
      <path d={SPARK} transform="scale(1.35)" fill={['#fff6b8', '#e6dcff', '#d0ecff'][i % 3]} stroke="#b9a2f0" strokeWidth="0.6" />
      <circle cx="5.4" cy="-4.6" r="1" fill="#fff" />
      <circle cx="-5" cy="4.8" r="0.8" fill="#fff" />
    </g>
  ),
  rainbow: () => (
    <g fill="none" strokeLinecap="round">
      <path d="M-7 3.6 A7 7 0 0 1 7 3.6" stroke="#fff" strokeWidth="6.4" />
      <path d="M-5.6 3.6 A5.6 5.6 0 0 1 5.6 3.6" stroke="#ff7a8a" strokeWidth="1.5" />
      <path d="M-4 3.6 A4 4 0 0 1 4 3.6" stroke="#ffd75e" strokeWidth="1.5" />
      <path d="M-2.4 3.6 A2.4 2.4 0 0 1 2.4 3.6" stroke="#7fc6f2" strokeWidth="1.5" />
    </g>
  ),
};

/** 폰줄이 있는가: 있으면 viewBox 높이를 늘려야 한다 */
export const hasCharm = (id: CharmId): boolean => CHARMS[id] !== null;

export function Stickers({ id }: { id: StickerId }) {
  const Piece = STICKER_PIECES[id];
  if (!Piece) return null;
  return (
    <g data-testid="phone-sticker">
      {STICKER_SPOTS.map(([x, y, rot, s], i) => (
        <g key={i} transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
          <Piece i={i} />
        </g>
      ))}
    </g>
  );
}

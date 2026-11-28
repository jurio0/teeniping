import type { ReactElement } from 'react';

/**
 * 정원 풍경에 쓰는 작은 그림들. 색은 CSS 변수(garden.css)에서 받아서 시간대마다 달라지고,
 * 외곽선은 같은 계열의 짙은 색으로 둘러 동화책 느낌을 낸다.
 */

const svgProps = { 'aria-hidden': true, focusable: false } as const;

export function TreeArt({ tone }: { tone: 0 | 1 }): ReactElement {
  const canopy = tone === 0 ? 'g-leaf' : 'g-blossom';
  return (
    <svg viewBox="0 0 64 80" {...svgProps} className="g-art">
      <path d="M29 76 L30.5 46 L35.5 46 L37 76 Z" className="g-trunk" />
      <path d="M33 50 L40 42" className="g-trunk-line" />
      <circle cx="32" cy="30" r="22" className={`${canopy}-d`} />
      <circle cx="21" cy="36" r="14" className={canopy} />
      <circle cx="43" cy="33" r="13" className={canopy} />
      <circle cx="32" cy="22" r="14" className={canopy} />
      <ellipse cx="25" cy="17" rx="6" ry="3.6" className="g-shine" transform="rotate(-24 25 17)" />
      {tone === 1 ? (
        <g className="g-blossom-dots">
          <circle cx="20" cy="30" r="2.2" /><circle cx="40" cy="24" r="2.2" /><circle cx="33" cy="38" r="2.2" /><circle cx="46" cy="38" r="1.8" />
        </g>
      ) : (
        <g className="g-fruit">
          <circle cx="22" cy="32" r="2.6" /><circle cx="41" cy="26" r="2.6" /><circle cx="34" cy="40" r="2.6" />
        </g>
      )}
    </svg>
  );
}

export function BushArt(): ReactElement {
  return (
    <svg viewBox="0 0 64 40" {...svgProps} className="g-art">
      <circle cx="18" cy="26" r="12" className="g-leaf-d" />
      <circle cx="46" cy="26" r="12" className="g-leaf-d" />
      <circle cx="32" cy="20" r="16" className="g-leaf" />
      <ellipse cx="26" cy="13" rx="5" ry="3" className="g-shine" transform="rotate(-20 26 13)" />
      <g className="g-blossom-dots"><circle cx="38" cy="22" r="2.2" /><circle cx="24" cy="26" r="2" /><circle cx="46" cy="29" r="2" /></g>
    </svg>
  );
}

const PETAL_HUES = ['g-petal-pink', 'g-petal-yellow', 'g-petal-lav', 'g-petal-sky'] as const;

export function FlowerArt({ hue }: { hue: number }): ReactElement {
  const petal = PETAL_HUES[((hue % 4) + 4) % 4]!;
  return (
    <svg viewBox="0 0 32 44" {...svgProps} className="g-art">
      <path d="M16 42 C16 34 16 28 16 21" className="g-stem" />
      <path d="M16 36 C10 35 7 31 7 27 C12 27 15 31 16 36 Z" className="g-leaf" />
      <path d="M16 33 C22 32 25 28 25 24 C20 24 17 28 16 33 Z" className="g-leaf" />
      <g className={petal}>
        <circle cx="16" cy="9" r="6" /><circle cx="23" cy="14" r="6" /><circle cx="20.5" cy="22" r="6" /><circle cx="11.5" cy="22" r="6" /><circle cx="9" cy="14" r="6" />
      </g>
      <circle cx="16" cy="16.5" r="4.4" className="g-core" />
      <circle cx="14.6" cy="15.2" r="1.3" className="g-core-hi" />
    </svg>
  );
}

const WING_HUES = ['g-wing-pink', 'g-wing-sky', 'g-wing-yellow'] as const;

export function ButterflyArt({ hue }: { hue: number }): ReactElement {
  const wing = WING_HUES[((hue % 3) + 3) % 3]!;
  return (
    <svg viewBox="0 0 36 28" {...svgProps} className="g-art">
      <g className={`g-wings ${wing}`}>
        <path d="M18 14 C14 3 3 2 3 9 C3 15 10 17 18 14 Z" />
        <path d="M18 14 C14 22 6 26 6 20.5 C6 16.5 12 14.5 18 14 Z" className="g-wing-low" />
      </g>
      <g className={`g-wings g-wings-r ${wing}`}>
        <path d="M18 14 C22 3 33 2 33 9 C33 15 26 17 18 14 Z" />
        <path d="M18 14 C22 22 30 26 30 20.5 C30 16.5 24 14.5 18 14 Z" className="g-wing-low" />
      </g>
      <ellipse cx="18" cy="14.5" rx="1.6" ry="6" className="g-body" />
      <path d="M17.4 9 C15 4 13 3.5 12 4 M18.6 9 C21 4 23 3.5 24 4" className="g-feeler" />
    </svg>
  );
}

export function CloudArt(): ReactElement {
  return (
    <svg viewBox="0 0 120 56" {...svgProps} className="g-art">
      <path d="M14 48 C2 48 2 30 16 30 C16 16 36 12 44 24 C50 10 78 10 82 26 C98 18 114 30 106 42 C104 47 100 48 96 48 Z" className="g-cloud" />
      <path d="M16 44 C34 49 76 49 100 44" className="g-cloud-shade" />
    </svg>
  );
}

export function SunArt(): ReactElement {
  const rays = Array.from({ length: 12 }, (_, i) => i * 30);
  return (
    <svg viewBox="0 0 100 100" {...svgProps} className="g-art">
      <g className="g-sun-rays">
        {rays.map((a) => (
          <path key={a} d="M50 6 L54 18 L46 18 Z" transform={`rotate(${a} 50 50)`} />
        ))}
      </g>
      <circle cx="50" cy="50" r="27" className="g-sun-body" />
      <circle cx="41" cy="41" r="8" className="g-sun-hi" />
      <circle cx="42" cy="54" r="2.4" className="g-face-dot" /><circle cx="58" cy="54" r="2.4" className="g-face-dot" />
      <path d="M45 61 Q50 65.5 55 61" className="g-face-line" />
      <circle cx="37" cy="59" r="3.6" className="g-cheek" /><circle cx="63" cy="59" r="3.6" className="g-cheek" />
    </svg>
  );
}

export function MoonArt(): ReactElement {
  return (
    <svg viewBox="0 0 100 100" {...svgProps} className="g-art">
      <circle cx="50" cy="50" r="40" className="g-moon-glow" />
      <path d="M62 14 C36 14 18 32 18 54 C18 78 38 92 60 90 C42 80 38 56 48 38 C52 30 56 22 62 14 Z" className="g-moon-body" />
      <circle cx="33" cy="58" r="4.4" className="g-moon-crater" /><circle cx="42" cy="73" r="3" className="g-moon-crater" /><circle cx="37" cy="42" r="2.6" className="g-moon-crater" />
    </svg>
  );
}

export function StarArt(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" {...svgProps} className="g-art">
      <path d="M12 1 L14.2 9.8 L23 12 L14.2 14.2 L12 23 L9.8 14.2 L1 12 L9.8 9.8 Z" className="g-star" />
    </svg>
  );
}

export function RainbowArt(): ReactElement {
  const bands = ['#ff9a9a', '#ffc58a', '#ffe49a', '#a9e5c1', '#9fd8ff', '#c7b4f2'];
  return (
    <svg viewBox="0 0 200 104" {...svgProps} className="g-art" preserveAspectRatio="none">
      {bands.map((c, i) => (
        <path key={c} d={`M${6 + i * 7} 104 A${94 - i * 7} ${94 - i * 7} 0 0 1 ${194 - i * 7} 104`} fill="none" stroke={c} strokeWidth="8" />
      ))}
    </svg>
  );
}

export function PetalArt(): ReactElement {
  return (
    <svg viewBox="0 0 16 20" {...svgProps} className="g-art">
      <path d="M8 1 C14 5 14 14 8 19 C2 14 2 5 8 1 Z" className="g-drift-petal" />
      <path d="M8 4 L8 15" className="g-petal-vein" />
    </svg>
  );
}

export function PebbleMark(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" {...svgProps} className="g-art">
      <path d="M12 3 L13.6 9 L20 10.4 L14.8 14 L16 21 L12 17.4 L8 21 L9.2 14 L4 10.4 L10.4 9 Z" />
    </svg>
  );
}

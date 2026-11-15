import type { CSSProperties, ReactElement, ReactNode } from 'react';
import { HeartIcon } from './icons';

/**
 * 장식 12종 + 스티커 3종의 그림. 인라인 SVG(viewBox 0 0 64 64)라서 이미지 파일이 없다.
 * 정원 칸, 보관함, 선물 고르기 화면이 모두 이 한 컴포넌트로 그린다.
 * 그림은 id로 찾는다. 그림이 없는 id는 던지지 않고 하트로 대신하되 `data-deco-fallback`으로 표시한다(테스트가 잡는다).
 */

// 파스텔 팔레트(앱 토큰과 어울리는 색). 한 그림에 3~5가지 색을 쓴다.
const PINK = '#f58ab5', PINK_D = '#d9628f', PINK_L = '#fbc4da';
const MINT = '#8fd3b0', MINT_D = '#5fb58a';
const SKY = '#9fd8ff', SKY_D = '#6bb8ea';
const YEL = '#ffe49a', YEL_D = '#f2bf4a';
const LAV = '#dad0f6', LAV_D = '#b3a2e8';
const WOOD = '#c99a6b', WOOD_D = '#a47548';
const RED = '#ee6a6a', CREAM = '#fff6e8', WHITE = '#ffffff';

type Art = () => ReactNode;

const ART: Record<string, Art> = {
  // ───── 기존 6종 ─────
  'w1-flower-pot': () => (
    <>
      <path d="M32 40 C32 32 32 28 32 22" stroke={MINT_D} strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M32 36 C26 34 22 30 21 25" stroke={MINT_D} strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <path d="M32 33 C38 31 42 27 43 22" stroke={MINT_D} strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <g fill={PINK}><circle cx="32" cy="14" r="4.5" /><circle cx="37" cy="18" r="4.5" /><circle cx="27" cy="18" r="4.5" /><circle cx="35" cy="22" r="4.5" /><circle cx="29" cy="22" r="4.5" /></g>
      <circle cx="32" cy="18" r="3.2" fill={YEL} />
      <g fill={SKY}><circle cx="21" cy="19" r="3.2" /><circle cx="25" cy="22" r="3.2" /><circle cx="17" cy="22" r="3.2" /><circle cx="23" cy="26" r="3.2" /><circle cx="19" cy="26" r="3.2" /></g>
      <circle cx="21" cy="23" r="2.2" fill={YEL_D} />
      <g fill={LAV}><circle cx="43" cy="16" r="3.2" /><circle cx="47" cy="19" r="3.2" /><circle cx="39" cy="19" r="3.2" /><circle cx="45" cy="23" r="3.2" /><circle cx="41" cy="23" r="3.2" /></g>
      <circle cx="43" cy="20" r="2.2" fill={YEL_D} />
      <path d="M18 38 L46 38 L42 56 Q42 58 40 58 L24 58 Q22 58 22 56 Z" fill="#e9906b" />
      <rect x="15" y="34" width="34" height="7" rx="3" fill="#f0a47f" />
      <path d="M24 46 L40 46" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".6" />
    </>
  ),
  'w1-heart-bench': () => (
    <>
      <path d="M32 12 C28 5 17 7 17 16 C17 22 26 28 32 33 C38 28 47 22 47 16 C47 7 36 5 32 12 Z" fill={PINK} />
      <path d="M26 11 C23 11 21 13 21 16" stroke={WHITE} strokeWidth="2" fill="none" strokeLinecap="round" opacity=".7" />
      <rect x="8" y="36" width="48" height="8" rx="4" fill={WOOD} />
      <rect x="8" y="36" width="48" height="3" rx="1.5" fill="#dcae7e" />
      <rect x="12" y="44" width="5" height="14" rx="2" fill={WOOD_D} />
      <rect x="47" y="44" width="5" height="14" rx="2" fill={WOOD_D} />
      <rect x="14" y="31" width="4" height="8" rx="2" fill={WOOD_D} />
      <rect x="46" y="31" width="4" height="8" rx="2" fill={WOOD_D} />
    </>
  ),
  'w1-ribbon-tree': () => (
    <>
      <rect x="29" y="38" width="6" height="19" rx="2.5" fill={WOOD_D} />
      <circle cx="32" cy="24" r="17" fill={MINT} />
      <circle cx="22" cy="28" r="9" fill={MINT_D} opacity=".55" />
      <circle cx="42" cy="20" r="7" fill="#b6e6cc" opacity=".8" />
      <path d="M32 33 L23 27 C21 32 21 38 23 41 Z" fill={PINK} />
      <path d="M32 33 L41 27 C43 32 43 38 41 41 Z" fill={PINK} />
      <path d="M32 33 L26 29 L26 38 Z" fill={PINK_D} opacity=".5" />
      <circle cx="32" cy="33" r="3.6" fill={PINK_D} />
      <path d="M30 36 L27 47 L32 43 L37 47 L34 36 Z" fill={PINK} />
      <circle cx="26" cy="16" r="1.8" fill={YEL} /><circle cx="39" cy="14" r="1.8" fill={YEL} /><circle cx="44" cy="26" r="1.8" fill={YEL} />
    </>
  ),
  'w1-petal-lamp': () => (
    <>
      <rect x="29.5" y="30" width="5" height="26" rx="2" fill="#7c6a8a" />
      <path d="M22 56 L42 56 L39 52 L25 52 Z" fill="#7c6a8a" />
      <circle cx="32" cy="22" r="5" fill={YEL} />
      <g fill={PINK}>
        <ellipse cx="32" cy="9" rx="5" ry="8" />
        <ellipse cx="43" cy="16" rx="5" ry="8" transform="rotate(60 43 16)" />
        <ellipse cx="43" cy="29" rx="5" ry="8" transform="rotate(120 43 29)" />
        <ellipse cx="21" cy="29" rx="5" ry="8" transform="rotate(-120 21 29)" />
        <ellipse cx="21" cy="16" rx="5" ry="8" transform="rotate(-60 21 16)" />
      </g>
      <circle cx="32" cy="22" r="4" fill={YEL} stroke={YEL_D} strokeWidth="1.2" />
      <circle cx="32" cy="22" r="9.5" fill="none" stroke={YEL} strokeWidth="1.5" opacity=".6" />
    </>
  ),
  'w1-tiny-gate': () => (
    <>
      <path d="M12 58 L12 26 C12 12 52 12 52 26 L52 58 Z" fill={LAV} />
      <path d="M17 58 L17 28 C17 18 47 18 47 28 L47 58 Z" fill="#8f7fc4" />
      <path d="M17 58 L17 28 C17 18 47 18 47 28 L47 58 Z" fill={SKY} opacity=".35" />
      <path d="M12 58 L12 26 C12 12 52 12 52 26 L52 58" stroke={LAV_D} strokeWidth="2.5" fill="none" />
      <circle cx="41" cy="42" r="2.2" fill={YEL_D} />
      <g fill={PINK}><circle cx="14" cy="22" r="3.6" /><circle cx="22" cy="14" r="3.6" /><circle cx="32" cy="11" r="3.6" /><circle cx="42" cy="14" r="3.6" /><circle cx="50" cy="22" r="3.6" /></g>
      <g fill={YEL}><circle cx="14" cy="22" r="1.4" /><circle cx="22" cy="14" r="1.4" /><circle cx="32" cy="11" r="1.4" /><circle cx="42" cy="14" r="1.4" /><circle cx="50" cy="22" r="1.4" /></g>
      <path d="M8 58 L56 58" stroke={MINT_D} strokeWidth="3.5" strokeLinecap="round" />
    </>
  ),
  'w1-picnic-mat': () => (
    <>
      <path d="M10 40 L54 40 L60 56 L4 56 Z" fill={RED} />
      <path d="M10 40 L54 40 L60 56 L4 56 Z" fill={WHITE} opacity=".0" />
      <g fill={WHITE}>
        <path d="M17 40 L25 40 L22 56 L12 56 Z" opacity=".85" />
        <path d="M33 40 L41 40 L42 56 L32 56 Z" opacity=".85" />
        <path d="M49 40 L54 40 L60 56 L52 56 Z" opacity=".85" />
      </g>
      <path d="M4 48 L60 48" stroke={WHITE} strokeWidth="3" opacity=".85" />
      <path d="M20 31 C20 20 44 20 44 31 Z" fill={WOOD} />
      <path d="M22 30 C24 24 40 24 42 30" stroke={WOOD_D} strokeWidth="2" fill="none" />
      <rect x="19" y="30" width="26" height="9" rx="2.5" fill="#dcae7e" />
      <path d="M22 30 C24 14 40 14 42 30" stroke={WOOD_D} strokeWidth="2.4" fill="none" />
      <circle cx="49" cy="35" r="3.8" fill={RED} /><path d="M49 31 C50 29 52 29 53 30" stroke={MINT_D} strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </>
  ),

  // ───── 새 6종 ─────
  'w1-rainbow': () => (
    <>
      <path d="M6 48 A26 26 0 0 1 58 48" stroke="#ff8a8a" strokeWidth="5" fill="none" />
      <path d="M11 48 A21 21 0 0 1 53 48" stroke="#ffc27a" strokeWidth="5" fill="none" />
      <path d="M16 48 A16 16 0 0 1 48 48" stroke={YEL} strokeWidth="5" fill="none" />
      <path d="M21 48 A11 11 0 0 1 43 48" stroke={MINT} strokeWidth="5" fill="none" />
      <path d="M26 48 A6 6 0 0 1 38 48" stroke={SKY} strokeWidth="5" fill="none" />
      <g fill={WHITE}>
        <circle cx="10" cy="51" r="6" /><circle cx="17" cy="53" r="6.5" /><circle cx="5" cy="54" r="4.5" /><circle cx="23" cy="55" r="4" />
        <circle cx="54" cy="51" r="6" /><circle cx="47" cy="53" r="6.5" /><circle cx="59" cy="54" r="4.5" /><circle cx="41" cy="55" r="4" />
      </g>
      <path d="M8 56 L56 56" stroke={SKY} strokeWidth="1" opacity="0" />
    </>
  ),
  'w1-balloons': () => (
    <>
      <path d="M32 58 C30 50 22 46 20 36" stroke="#8a7a99" strokeWidth="1.6" fill="none" />
      <path d="M32 58 C32 50 32 44 32 31" stroke="#8a7a99" strokeWidth="1.6" fill="none" />
      <path d="M32 58 C34 50 42 46 44 34" stroke="#8a7a99" strokeWidth="1.6" fill="none" />
      <ellipse cx="19" cy="26" rx="10" ry="12.5" fill={PINK} />
      <path d="M17 38 L19 41 L22 38 Z" fill={PINK_D} />
      <ellipse cx="15" cy="21" rx="2.6" ry="4" fill={WHITE} opacity=".6" transform="rotate(-20 15 21)" />
      <ellipse cx="32" cy="20" rx="10" ry="12.5" fill={YEL} />
      <path d="M30 32 L32 35 L35 32 Z" fill={YEL_D} />
      <ellipse cx="28" cy="15" rx="2.6" ry="4" fill={WHITE} opacity=".6" transform="rotate(-20 28 15)" />
      <ellipse cx="45" cy="28" rx="10" ry="12.5" fill={SKY} />
      <path d="M43 40 L45 43 L48 40 Z" fill={SKY_D} />
      <ellipse cx="41" cy="23" rx="2.6" ry="4" fill={WHITE} opacity=".6" transform="rotate(-20 41 23)" />
      <circle cx="32" cy="58" r="2.2" fill="#8a7a99" />
    </>
  ),
  'w1-fountain': () => (
    <>
      <path d="M32 6 C30 12 28 14 28 18 C28 22 36 22 36 18 C36 14 34 12 32 6 Z" fill={SKY} />
      <path d="M20 22 C20 28 24 30 24 34" stroke={SKY} strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path d="M44 22 C44 28 40 30 40 34" stroke={SKY} strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <circle cx="18" cy="18" r="2" fill={SKY_D} /><circle cx="46" cy="18" r="2" fill={SKY_D} /><circle cx="14" cy="26" r="1.6" fill={SKY} /><circle cx="50" cy="26" r="1.6" fill={SKY} />
      <rect x="29" y="30" width="6" height="12" fill={LAV_D} />
      <path d="M14 34 L50 34 L46 42 L18 42 Z" fill={LAV} />
      <path d="M14 34 L50 34" stroke={LAV_D} strokeWidth="3" strokeLinecap="round" />
      <path d="M8 46 L56 46 L52 58 L12 58 Z" fill={LAV} />
      <path d="M8 46 L56 46" stroke={LAV_D} strokeWidth="3.5" strokeLinecap="round" />
      <path d="M13 50 L51 50 L50 54 L14 54 Z" fill={SKY} />
      <path d="M20 51.5 C24 50 26 53 30 51.5" stroke={WHITE} strokeWidth="1.4" fill="none" opacity=".8" />
    </>
  ),
  'w1-swing': () => (
    <>
      <path d="M8 58 L20 8" stroke={WOOD_D} strokeWidth="4.5" strokeLinecap="round" />
      <path d="M56 58 L44 8" stroke={WOOD_D} strokeWidth="4.5" strokeLinecap="round" />
      <rect x="15" y="5" width="34" height="5" rx="2.5" fill={WOOD} />
      <path d="M26 10 L23 41" stroke="#8a7a99" strokeWidth="1.8" />
      <path d="M38 10 L41 41" stroke="#8a7a99" strokeWidth="1.8" />
      <rect x="19" y="40" width="26" height="5.5" rx="2.5" fill={PINK} />
      <rect x="19" y="40" width="26" height="2" rx="1" fill={PINK_L} />
      <path d="M4 58 L60 58" stroke={MINT_D} strokeWidth="3.5" strokeLinecap="round" />
      <g fill={YEL}><circle cx="15" cy="50" r="2.2" /><circle cx="49" cy="52" r="2.2" /></g>
    </>
  ),
  'w1-star-lamp': () => (
    <>
      <path d="M32 2 L32 10" stroke="#8a7a99" strokeWidth="1.8" />
      <path d="M32 10 L37.5 22 L50 23.5 L40.8 32.2 L43.4 45 L32 38.8 L20.6 45 L23.2 32.2 L14 23.5 L26.5 22 Z" fill={YEL} stroke={YEL_D} strokeWidth="2" strokeLinejoin="round" />
      <path d="M32 18 L35 25 L42 26 L36.8 30.8 L38.2 38 L32 34.4 L25.8 38 L27.2 30.8 L22 26 L29 25 Z" fill="#fff6c4" />
      <circle cx="32" cy="29" r="4" fill={WHITE} opacity=".85" />
      <g fill={YEL}><circle cx="10" cy="12" r="2" /><circle cx="54" cy="14" r="2.4" /><circle cx="8" cy="42" r="1.6" /><circle cx="56" cy="44" r="1.8" /></g>
      <path d="M26 52 L32 47 L38 52 L38 56 L26 56 Z" fill={LAV} />
      <path d="M22 56 L42 56" stroke={LAV_D} strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  'w1-mushroom-house': () => (
    <>
      <path d="M14 56 L14 34 C14 28 50 28 50 34 L50 56 Z" fill={CREAM} />
      <path d="M2 34 C2 12 62 12 62 34 C62 38 58 40 54 38 C46 41 18 41 10 38 C6 40 2 38 2 34 Z" fill={RED} />
      <g fill={WHITE}><circle cx="16" cy="25" r="4.5" /><circle cx="32" cy="19" r="5.5" /><circle cx="48" cy="26" r="4.5" /><circle cx="25" cy="32" r="2.8" /><circle cx="41" cy="32" r="2.8" /></g>
      <path d="M26 56 L26 44 C26 38 38 38 38 44 L38 56 Z" fill={WOOD_D} />
      <circle cx="35" cy="49" r="1.4" fill={YEL} />
      <rect x="17" y="42" width="7" height="7" rx="1.5" fill={SKY} /><path d="M20.5 42 L20.5 49 M17 45.5 L24 45.5" stroke={WHITE} strokeWidth="1" />
      <rect x="40" y="42" width="7" height="7" rx="1.5" fill={SKY} /><path d="M43.5 42 L43.5 49 M40 45.5 L47 45.5" stroke={WHITE} strokeWidth="1" />
      <path d="M8 58 L56 58" stroke={MINT_D} strokeWidth="3.5" strokeLinecap="round" />
    </>
  ),

  // ───── 스티커 3종 (둥근 스티커 바탕 위에 그림) ─────
  'sticker-star': () => (
    <>
      <circle cx="32" cy="32" r="28" fill={YEL} stroke={WHITE} strokeWidth="4" />
      <circle cx="32" cy="32" r="22" fill="none" stroke={WHITE} strokeWidth="1.6" strokeDasharray="1 4" strokeLinecap="round" opacity=".9" />
      <path d="M32 12 L37.4 25 L51 26.2 L40.7 35.2 L43.9 49 L32 41.6 L20.1 49 L23.3 35.2 L13 26.2 L26.6 25 Z" fill={WHITE} stroke={YEL_D} strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M32 20 L35 28 L43 28.6 L37 33.6 L39 41.4 L32 37 L25 41.4 L27 33.6 L21 28.6 L29 28 Z" fill="#fff0b0" />
      <circle cx="32" cy="32" r="3.4" fill={YEL_D} />
      <g fill={WHITE}><circle cx="14" cy="14" r="2" /><circle cx="51" cy="13" r="1.6" /><circle cx="52" cy="50" r="2" /></g>
    </>
  ),
  'sticker-heart': () => (
    <>
      <circle cx="32" cy="32" r="28" fill={PINK_L} stroke={WHITE} strokeWidth="4" />
      <circle cx="32" cy="32" r="22" fill="none" stroke={WHITE} strokeWidth="1.6" strokeDasharray="1 4" strokeLinecap="round" opacity=".9" />
      <path d="M32 47 C17 36 14 27 18.5 22 C23 17 30 19 32 24.5 C34 19 41 17 45.5 22 C50 27 47 36 32 47 Z" fill={PINK} stroke={PINK_D} strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M32 40 C23 33 22 29 24.5 26.5 C27 24 30.5 25 32 28 C33.5 25 37 24 39.5 26.5 C42 29 41 33 32 40 Z" fill={PINK_L} opacity=".55" />
      <ellipse cx="25" cy="25.5" rx="2.6" ry="3.6" fill={WHITE} opacity=".75" transform="rotate(-30 25 25.5)" />
      <g fill={WHITE}><circle cx="14" cy="15" r="2" /><circle cx="51" cy="14" r="1.6" /><circle cx="50" cy="51" r="2" /></g>
    </>
  ),
  'sticker-flower': () => (
    <>
      <circle cx="32" cy="32" r="28" fill={LAV} stroke={WHITE} strokeWidth="4" />
      <circle cx="32" cy="32" r="22" fill="none" stroke={WHITE} strokeWidth="1.6" strokeDasharray="1 4" strokeLinecap="round" opacity=".9" />
      <g fill={PINK}><circle cx="32" cy="17" r="7.5" /><circle cx="46.5" cy="27.5" r="7.5" /><circle cx="41" cy="44.5" r="7.5" /><circle cx="23" cy="44.5" r="7.5" /><circle cx="17.5" cy="27.5" r="7.5" /></g>
      <g fill={PINK_L} opacity=".6"><circle cx="30" cy="15" r="2.4" /><circle cx="44.5" cy="25.5" r="2.4" /></g>
      <circle cx="32" cy="32" r="7.5" fill={YEL} stroke={YEL_D} strokeWidth="2" />
    </>
  ),
};

/** 그림이 있는 id. 테스트가 장식·스티커 id 전체와 같은 집합인지 비교한다 */
export const DECORATION_ART_IDS: readonly string[] = Object.keys(ART);

/** 반짝이는(깜빡이는) 그림. 나머지는 살짝 흔들린다 */
const TWINKLE = new Set(['w1-star-lamp', 'w1-fountain', 'w1-rainbow', 'sticker-star']);

export function DecorationArt({ id, size = 72, animate = false }: { id: string; size?: number; animate?: boolean }): ReactElement {
  const art = ART[id];
  const cls = `deco-svg${animate ? (TWINKLE.has(id) ? ' deco-twinkle' : ' deco-sway') : ''}`;
  const style: CSSProperties = { width: size, height: size };
  if (!art) {
    return (
      <span className={cls} style={style} data-deco={id} data-deco-fallback="true">
        <HeartIcon style={{ width: size * 0.6, height: size * 0.6, color: PINK }} />
      </span>
    );
  }
  return (
    <span className={cls} style={style} data-deco={id}>
      <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true" focusable="false">
        {art()}
      </svg>
    </span>
  );
}

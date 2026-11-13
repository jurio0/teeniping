import { HUNT_GEOMETRY, HUNT_LEVELS } from './config';
import type { HuntLevel } from './types';

export interface Visibility {
  visible: boolean;
  /** 0..1 크기 배율. 보이는 최대 거리에서 farScale, 친구 모습 거리(1.5m) 안에서 1 */
  scale: number;
  halo: boolean;
  haloOpacity: number;
  form: 'sparkle' | 'friend';
  /** 눌러서 "찾았다"가 되는가. 항상 visible의 부분집합 */
  tappable: boolean;
}

/** 도움 2회가 후광이 없는 단계에서도 멀리서 눈에 띄게 하는 값 */
const HELP_HALO_OPACITY = 0.7;
const BASE_HALO_OPACITY = 0.5;
const HELP_SCALE_BOOST = 0.25;

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

/**
 * 거리·시야·도움에 따른 보이는 방식. 순수 함수.
 * 도움(helped)은 *보이는 모양*만 바꾼다: 1회는 화살표/발자국(여기서는 변화 없음), 2회는 후광을 켜고 키운다.
 * 보이는 최대 거리와 탭 가능 거리는 도움으로 늘어나지 않는다(제자리에서 돌며 누르기 방지).
 */
export function visibilityAt(level: HuntLevel, distM: number, inView: boolean, helped: 0 | 1 | 2): Visibility {
  const def = HUNT_LEVELS[level];
  const finite = Number.isFinite(distM);
  const d = finite ? Math.max(0, distM) : Infinity;
  const visible = inView && finite && d <= def.visibleM + 1e-9;
  const tappable = visible && d <= def.tapM + 1e-9;

  const form: Visibility['form'] = d <= HUNT_GEOMETRY.friendFormM + 1e-9 ? 'friend' : 'sparkle';
  const span = Math.max(1e-6, def.visibleM - HUNT_GEOMETRY.friendFormM);
  const t = finite ? clamp01((def.visibleM - d) / span) : 0;
  let scale = HUNT_GEOMETRY.farScale + (1 - HUNT_GEOMETRY.farScale) * t;
  if (helped === 2) scale = Math.min(1, scale + HELP_SCALE_BOOST);

  const haloAllowed = def.haloScale > 0 || helped === 2;
  const halo = visible && form === 'sparkle' && haloAllowed;
  let haloOpacity = 0;
  if (halo) {
    haloOpacity = def.haloScale > 0 ? BASE_HALO_OPACITY * def.haloScale + (helped === 2 ? 0.2 : 0) : HELP_HALO_OPACITY;
  }
  return { visible, scale: clamp01(scale), halo, haloOpacity, form, tappable };
}

/** 탭했을 때의 반응. too-far는 벌이 아니라 "더 가까이 가 볼까?" 같은 부드러운 안내다. */
export function tapFeedback(level: HuntLevel, distM: number): 'found' | 'too-far' | 'not-visible' {
  const def = HUNT_LEVELS[level];
  if (!Number.isFinite(distM) || distM > def.visibleM + 1e-9) return 'not-visible';
  return distM <= def.tapM + 1e-9 ? 'found' : 'too-far';
}

import type { AppearanceDef } from '../core/types';

export const CHARACTER_HEIGHT_RANGE = { min: 120, max: 190 } as const;

/** 캐릭터는 화면 높이 약 120~190 CSS px로 보여 준다. 저해상도 이미지를 초상화로 늘리지 않는다. */
export function clampCharacterHeight(px: number): number {
  return Math.min(CHARACTER_HEIGHT_RANGE.max, Math.max(CHARACTER_HEIGHT_RANGE.min, px));
}

export interface CharacterLayout {
  /** 원본 종횡비를 보존한 이미지 표시 크기(CSS px) */
  w: number;
  h: number;
  /** 이미지 좌상단 기준 발 위치(CSS px). bottom-center pivot 정렬에 쓴다 */
  footX: number;
  footY: number;
}

/**
 * @param visibleHeightPx 그림에서 실제로 보이는(alpha bbox) 높이를 이 값으로 맞춘다
 */
export function characterLayout(
  a: Pick<AppearanceDef, 'width' | 'height' | 'alphaBounds' | 'footPivot'>,
  visibleHeightPx: number,
): CharacterLayout {
  const visibleFraction = a.alphaBounds?.[3] ?? 1;
  const h = visibleHeightPx / visibleFraction;
  const w = h * (a.width / a.height);
  return { w, h, footX: w * a.footPivot[0], footY: h * a.footPivot[1] };
}

import type { HuntLevel, HuntLevelDef } from './types';

export type { HuntLevel, HuntLevelDef } from './types';

/** 한 판에 숨기는 친구 수 */
export const HUNT_COUNT = 5;

/**
 * 설계서 6.4·7절의 단계 표. 수치는 기본값이며 폰에서 튜닝한다.
 * 보이는 거리와 눌러서 찾을 수 있는 거리는 다르다: 멀리서 보이는 것은 "어디 있는지 알려 주기"이고,
 * 찾았다고 인정하려면 걸어서 다가가야 한다(제자리에서 돌며 누르기만 해서 끝내지 못하게).
 */
export const HUNT_LEVELS: Record<HuntLevel, HuntLevelDef> = {
  1: { level: 1, visibleM: 8, tapM: 3.0, haloScale: 1.0, alwaysArrow: true, decoys: 0, hint: '바닥에 숨겨 주세요' },
  2: { level: 2, visibleM: 6, tapM: 2.5, haloScale: 0.5, alwaysArrow: false, decoys: 0, hint: '탁자나 낮은 선반에도 숨겨 보세요' },
  3: { level: 3, visibleM: 4, tapM: 2.0, haloScale: 0, alwaysArrow: false, decoys: 2, hint: '구석이나 가구 옆에도 숨겨 보세요' },
  4: { level: 4, visibleM: 3, tapM: 1.5, haloScale: 0, alwaysArrow: false, decoys: 4, hint: '아주 꼭꼭 숨겨 보세요' },
};

export const HUNT_GEOMETRY = {
  /** 이 거리 안에서는 반짝이가 아니라 친구 모습으로 보인다 (m) */
  friendFormM: 1.5,
  /** 가장 멀리 보일 때의 크기 배율 */
  farScale: 0.5,
  /** 숨는 자리 사이 최소 거리 (m) */
  minGapM: 0.3,
  /** 터치 영역 최소 한 변 (CSS px) */
  touchMinPx: 64,
  /** 숨길 수 있는 표면: 로컬 +Y의 월드 Y 성분이 이 값 이상 (≈ 기울기 25° 이하) */
  surfaceMinUpDot: Math.cos((25 * Math.PI) / 180),
} as const;

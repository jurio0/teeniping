export const GAME_CONFIG = {
  encounterCount: 3,
  stageDiameterM: 0.45,
  placementDistanceM: [0.6, 1.5],
  placementStableMs: 400,
  placementJitterM: 0.05,
  minTouchPx: 64,
  primaryButtonHeightPx: 72,
  captureHoldMs: 900,
  captureTapMinMs: 300,
  hintAtMs: [5000, 10000, 15000],
  inactivityPauseMs: 30000,
  trackingNoticeMs: 500,
  trackingRecoveryStableMs: 500,
  trackingFallbackOfferMs: 10000,
  defaultBreakMinutes: 8,
  friendshipThresholds: [1, 3, 6],
  petalsPerDecoration: 3,
  maxARCharacters: 2,
  maxParticles: 24,
  textureBudgetMiB: 32,
} as const;

/**
 * 마법 하트 그리기(설계서 2026-11-15 4절). 모두 기본값이며 아이가 해 보고 폰에서 조정한다.
 * 길이 단위는 하트 영역의 한 변을 1로 본 값이다.
 */
export const HEART_DRAW = {
  /** 하트 선에서 이 거리 안에 손가락이 있으면 "그리는 중"으로 인정 */
  toleranceRatio: 0.18,
  /** 진행이 이 비율 이상이면 완성(나머지는 자동으로 이어 준다) */
  completeRatio: 0.85,
  /** 하트 선을 나눈 점의 수(진행 단위) */
  samples: 96,
  /** 입력이 없으면 이 시간 뒤에 시범(손가락이 선을 따라 한 바퀴)을 보여 준다 */
  demoAfterMs: 15000,
  /** 도와줘 2회(자동 그리기)가 완성까지 걸리는 시간 */
  autoSecondsMs: 2000,
} as const;

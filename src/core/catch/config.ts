/**
 * 쥬얼스타폰으로 잡기(설계서 2026-11-21 5절). 모두 임의로 정한 기본값이며 폰에서 6살이 해 보고 조정한다.
 * 길이 단위는 m(월드), 속도는 m/s.
 */
export const CATCH = {
  /** 시도 설정. 0·1번째 시도(처음과 한 번 실패한 뒤)는 같고, 연속 두 번 실패하면 쉬워진다 */
  attempts: [
    { touches: 5, seconds: 10 },
    { touches: 5, seconds: 10 },
    { touches: 4, seconds: 13 },
    { touches: 3, seconds: 16 },
  ],
  /** 티니핑이 떠도는 반경(자리 기준) */
  wanderRadiusM: 0.25,
  /** 터치할 때 한 번에 뛰는 최대 거리 */
  hopM: 0.14,
  /** 이보다 빠른 연타는 진행은 세지만 다시 뛰지 않는다 */
  hopMinGapMs: 300,
  /** 한 프레임에 움직일 수 있는 최대 시간(ms). 긴 프레임에도 순간 이동하지 않는다 */
  maxStepMs: 50,
  /** 도와줘를 누르면 이 시간 동안 느려진다 */
  helpSlowMs: 3000,
  helpSlowFactor: 0.4,
  /** 감지 반경 = 단계의 visibleM + 이 값 (m) */
  ringExtraM: 2,
  /** 종이 울리는 빈도 범위 (Hz) */
  ringMinHz: 0.4,
  ringMaxHz: 4,
  /** 월드 티니핑을 누를 수 있는 화면 영역의 최소 한 변 (CSS px) */
  touchMinPx: 96,
  /** 등급별 떠도는 속도 (m/s) */
  speedMps: { 일반: 0.1, 로열: 0.16, 레전드: 0.22, '기타·미분류': 0.12 },
} as const;

export type CatchAttempt = { touches: number; seconds: number };

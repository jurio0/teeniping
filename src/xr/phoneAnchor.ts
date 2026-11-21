import type { V3 } from '../core/hunt/types';

/** 화면 아래 중앙에 있는 쥬얼스타폰이 월드에서 놓인 자리: 카메라 앞 0.45m, 아래 0.2m */
export const PHONE_ANCHOR = { forwardM: 0.45, downM: 0.2 } as const;

const FALLBACK: V3 = [0, -PHONE_ANCHOR.downM, -PHONE_ANCHOR.forwardM];

/**
 * 폰의 월드 좌표. `viewInverse`는 이 코드베이스 관례대로 world→view 행렬(열 우선 4x4)이다.
 * 카메라 공간의 (0, -0.2, -0.45)를 월드로 되돌린다: world = Rᵀ · (p − t) (강체 변환 가정).
 * 행렬이 망가졌으면(NaN·길이 부족) 항등 뷰로 본 값을 돌려 준다 — 어떤 입력에도 유한한 값.
 */
export function phoneAnchorWorld(viewInverse: ArrayLike<number>): V3 {
  const p: V3 = [0, -PHONE_ANCHOR.downM, -PHONE_ANCHOR.forwardM];
  const out: V3 = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    let sum = 0;
    for (let j = 0; j < 3; j++) sum += (viewInverse[i * 4 + j] ?? NaN) * (p[j]! - (viewInverse[12 + j] ?? NaN));
    out[i] = sum;
  }
  return out.every(Number.isFinite) ? out : [...FALLBACK];
}

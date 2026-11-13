/** 프레임 dt를 0..50ms로 제한해 복귀 직후 큰 점프를 막는다. 프레임 루프(호출자)가 적용한다. */
export function clampDt(dtMs: number): number {
  return Math.min(Math.max(dtMs, 0), 50);
}

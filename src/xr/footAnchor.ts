/**
 * 입간판(PlaneGeometry, 중심 기준)의 중심 좌표. 그림 속 '발' 위치(footPivot, 이미지 UV 0..1, y는 위→아래)가
 * 바닥에서 lift만큼 떠 있고 무대 중심선(+sideM)에 오도록 한다. bottom-center pivot 정렬이다.
 */
export function footAnchoredCenter(d: { w: number; h: number; footPivot: [number, number] }, liftM: number, sideM: number): { x: number; y: number } {
  return {
    x: sideM - (d.footPivot[0] - 0.5) * d.w,
    y: liftM + d.h / 2 - (1 - d.footPivot[1]) * d.h,
  };
}

export interface ArrowPlacement {
  show: boolean;
  xPx: number;
  yPx: number;
  /** 0° = 오른쪽, 90° = 아래, 180° = 왼쪽, 270° = 위 (CSS rotate와 같은 방향) */
  rotationDeg: number;
  distM: number;
}

const HIDDEN = (distM: number): ArrowPlacement => ({ show: false, xPx: 0, yPx: 0, rotationDeg: 0, distM });

/**
 * 시야 밖(또는 카메라 뒤)에 있는 친구의 방향을 화면 가장자리 화살표로 바꾼다. 순수 함수.
 *
 * ndc는 `Vector3.project(camera)` 결과(x 오른쪽 +, y 위쪽 +)를 그대로 받는다.
 * 카메라 뒤의 점은 투영 결과가 좌우·상하로 뒤집혀 나오므로, behind일 때는 x·y를 반전해
 * "몸을 돌려야 하는 쪽"을 가리키게 한다. 아래쪽에는 버튼 영역(reservedBottomPx)이 있어 그 위에서 멈춘다.
 */
export function arrowFor(args: {
  ndc: { x: number; y: number; z: number };
  behind: boolean;
  distM: number;
  viewport: { width: number; height: number };
  edgePx?: number;
  reservedBottomPx?: number;
}): ArrowPlacement {
  const { ndc, behind, distM, viewport } = args;
  const edge = args.edgePx ?? 56;
  const reserved = args.reservedBottomPx ?? 120;
  if (!Number.isFinite(ndc.x) || !Number.isFinite(ndc.y)) return HIDDEN(distM);

  const inView = !behind && Math.abs(ndc.x) <= 1 && Math.abs(ndc.y) <= 1;
  if (inView) return HIDDEN(distM);

  // 화면 좌표계의 방향 벡터 (y는 아래가 +)
  let dx = behind ? -ndc.x : ndc.x;
  let dy = behind ? ndc.y : -ndc.y;
  if (Math.hypot(dx, dy) < 1e-6) {
    // 정확히 뒤쪽 한가운데: 방향이 없으므로 아래쪽(몸을 돌리라는 뜻)으로 안내한다
    dx = 0;
    dy = 1;
  }
  const len = Math.hypot(dx, dy);
  dx /= len;
  dy /= len;

  const cx = viewport.width / 2;
  const halfW = Math.max(1, viewport.width / 2 - edge);
  const top = edge;
  const bottom = Math.max(top + 1, viewport.height - reserved);
  const halfH = (bottom - top) / 2;
  const midY = (top + bottom) / 2;

  // 중심에서 dx,dy 방향으로 가시 영역의 경계까지 간다
  const tx = Math.abs(dx) < 1e-9 ? Infinity : halfW / Math.abs(dx);
  const ty = Math.abs(dy) < 1e-9 ? Infinity : halfH / Math.abs(dy);
  const t = Math.min(tx, ty);
  const xPx = Math.min(viewport.width, Math.max(0, cx + dx * t));
  const yPx = Math.min(viewport.height, Math.max(0, midY + dy * t));
  const rotationDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  return { show: true, xPx, yPx, rotationDeg, distM };
}

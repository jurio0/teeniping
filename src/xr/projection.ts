import { GAME_CONFIG } from '../core/config';
import type { ScreenRect } from '../render/ScenePort';

export interface Projected {
  x: number;
  y: number;
  z: number;
  visible: boolean;
}

/**
 * 월드 점을 overlay의 CSS px 좌표로 투영한다. 열 우선 행렬.
 * viewInverse = view transform의 inverse, projection = projectionMatrix. 고정 FOV를 가정하지 않는다.
 * devicePixelRatio를 곱하지 않는다.
 */
export function projectPoint(world: [number, number, number], viewInverse: ArrayLike<number>, projection: ArrayLike<number>, viewport: { width: number; height: number }): Projected {
  const [x, y, z] = world;
  const v = viewInverse;
  const vx = v[0]! * x + v[4]! * y + v[8]! * z + v[12]!;
  const vy = v[1]! * x + v[5]! * y + v[9]! * z + v[13]!;
  const vz = v[2]! * x + v[6]! * y + v[10]! * z + v[14]!;
  const p = projection;
  const cx = p[0]! * vx + p[4]! * vy + p[8]! * vz + p[12]!;
  const cy = p[1]! * vx + p[5]! * vy + p[9]! * vz + p[13]!;
  const cz = p[2]! * vx + p[6]! * vy + p[10]! * vz + p[14]!;
  const cw = p[3]! * vx + p[7]! * vy + p[11]! * vz + p[15]!;

  if (!(cw > 0)) return { x: 0, y: 0, z: 1, visible: false }; // 카메라 뒤
  const nx = cx / cw, ny = cy / cw, nz = cz / cw;
  const inside = nx >= -1 && nx <= 1 && ny >= -1 && ny <= 1 && nz >= -1 && nz <= 1;
  return { x: ((nx + 1) / 2) * viewport.width, y: ((1 - ny) / 2) * viewport.height, z: nz, visible: inside };
}

/**
 * 화살표용: 월드 점의 NDC 좌표와 카메라 앞/뒤를 함께 돌려준다. 뒤쪽 점도 유한한 값으로 돌려주어
 * (좌우·상하가 뒤집힌 값) 호출자가 "어느 쪽으로 돌아야 하는지" 계산할 수 있게 한다.
 */
export function projectNdc(world: [number, number, number], viewInverse: ArrayLike<number>, projection: ArrayLike<number>): { x: number; y: number; z: number; behind: boolean } {
  const [x, y, z] = world;
  const v = viewInverse;
  const vx = v[0]! * x + v[4]! * y + v[8]! * z + v[12]!;
  const vy = v[1]! * x + v[5]! * y + v[9]! * z + v[13]!;
  const vz = v[2]! * x + v[6]! * y + v[10]! * z + v[14]!;
  const p = projection;
  const cx = p[0]! * vx + p[4]! * vy + p[8]! * vz + p[12]!;
  const cy = p[1]! * vx + p[5]! * vy + p[9]! * vz + p[13]!;
  const cz = p[2]! * vx + p[6]! * vy + p[10]! * vz + p[14]!;
  const cw = p[3]! * vx + p[7]! * vy + p[11]! * vz + p[15]!;
  const behind = !(cw > 0);
  const w = Math.abs(cw) < 1e-9 ? 1e-9 : Math.abs(cw);
  return { x: cx / w, y: cy / w, z: cz / w, behind };
}

/** 월드 물체의 투영 bounds를 최소 64×64px로 확장(중심 유지)해 탭 검사에 쓴다 */
export function expandToMinTouch(r: ScreenRect, minPx: number = GAME_CONFIG.minTouchPx): ScreenRect {
  const w = Math.max(r.w, minPx);
  const h = Math.max(r.h, minPx);
  return { x: r.x - (w - r.w) / 2, y: r.y - (h - r.h) / 2, w, h };
}

const contains = (r: ScreenRect, p: { x: number; y: number }): boolean => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

/**
 * 눌린 점에 겹친 대상 중 하나만 고른다: 점에서 중심까지의 거리 → 앞쪽(z 작음) 순.
 * HUD/선택지(blockers)에 가려진 점은 월드 대상이 받지 않는다.
 */
export function pickTarget(targets: { id: string; rect: ScreenRect; z: number }[], pt: { x: number; y: number }, blockers: ScreenRect[]): string | null {
  if (blockers.some((b) => contains(b, pt))) return null;
  const hits = targets.filter((t) => contains(expandToMinTouch(t.rect), pt));
  if (hits.length === 0) return null;
  const dist = (t: { rect: ScreenRect }): number => Math.hypot(t.rect.x + t.rect.w / 2 - pt.x, t.rect.y + t.rect.h / 2 - pt.y);
  hits.sort((a, b) => dist(a) - dist(b) || a.z - b.z);
  return hits[0]!.id;
}

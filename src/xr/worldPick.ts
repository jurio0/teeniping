import type { ScreenRect } from '../render/ScenePort';
import { expandToMinTouch, pickTarget, projectPoint } from './projection';

type V3 = [number, number, number];

export interface WorldFriendProbe {
  slot: number;
  pos: V3;
  found: boolean;
}

/** 친구의 가슴 높이: 발 위치에서 이만큼 위를 눌러야 하는 지점으로 본다 (m) */
const CHEST_OFFSET_M = 0.09;

const dist = (a: V3, b: V3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/**
 * 화면의 눌린 점에서 월드의 숨은 친구 하나를 고른다.
 * - 각 못 찾은 친구의 화면 사각형을 만든다: 가슴 높이를 투영한 점이 중심, 한 변은 baseSizePx(거리)
 * - 멀어서 아주 작게 보여도 **최소 64×64로 확장**해 누를 수 있게 한다 (기존 expandToMinTouch)
 * - HUD/선택지(blockers) 위의 탭은 월드 대상이 받지 않는다
 * - 카메라 뒤·시야 밖·이미 찾은·좌표가 유효하지 않은 친구는 제외한다
 * 눌러서 "찾았다"가 되는지(탭 가능 거리)는 여기서 판단하지 않는다: 호출자가 slot과 거리로 tapFriend에 넘긴다.
 * @returns 선택된 slot, 없으면 null
 */
export function pickWorldFriend(args: {
  friends: readonly WorldFriendProbe[];
  pointer: { x: number; y: number };
  viewInverse: ArrayLike<number>;
  projection: ArrayLike<number>;
  viewport: { width: number; height: number };
  blockers: readonly ScreenRect[];
  baseSizePx: (distM: number) => number;
  camPos: V3;
}): number | null {
  const targets: { id: string; rect: ScreenRect; z: number }[] = [];
  for (const f of args.friends) {
    if (f.found || f.pos.some((n) => !Number.isFinite(n))) continue;
    const chest: V3 = [f.pos[0], f.pos[1] + CHEST_OFFSET_M, f.pos[2]];
    const p = projectPoint(chest, args.viewInverse, args.projection, args.viewport);
    if (!p.visible) continue;
    const size = Math.max(1, args.baseSizePx(dist(f.pos, args.camPos)));
    targets.push({ id: String(f.slot), rect: { x: p.x - size / 2, y: p.y - size / 2, w: size, h: size }, z: p.z });
  }
  const picked = pickTarget(targets, args.pointer, [...args.blockers]);
  return picked === null ? null : Number(picked);
}

export { expandToMinTouch };

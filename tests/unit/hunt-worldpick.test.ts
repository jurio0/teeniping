import { describe, expect, test } from 'vitest';
import { pickWorldFriend, type WorldFriendProbe } from '../../src/xr/worldPick';

// 카메라 원점, -Z 방향 응시, 수직 FOV 90°, 정사각형 400×400 뷰포트
const f = 1, near = 0.01, far = 100;
const proj = [f, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const viewport = { width: 400, height: 400 };
const camPos: [number, number, number] = [0, 0, 0];

/** 친구 크기: 가까울수록 크게 (예: 1m에서 120px, 거리에 반비례) */
const baseSizePx = (d: number): number => Math.max(2, 120 / Math.max(d, 0.1));

const friend = (slot: number, pos: [number, number, number], found = false): WorldFriendProbe => ({ slot, pos, found });
const pick = (friends: WorldFriendProbe[], pointer: { x: number; y: number }, blockers: { x: number; y: number; w: number; h: number }[] = []) =>
  pickWorldFriend({ friends, pointer, viewInverse: identity, projection: proj, viewport, blockers, baseSizePx, camPos });

describe('pickWorldFriend', () => {
  test('카메라 정면 3m의 친구를 화면 중앙에서 누르면 그 slot', () => {
    expect(pick([friend(2, [0, 0, -3])], { x: 200, y: 200 })).toBe(2);
  });
  test('멀어서 화면에서 8px로 보여도 중심 주변 32px 안을 누르면 잡힌다 (최소 64×64)', () => {
    const far8 = [friend(1, [0, 0, -15])]; // 120/15 = 8px
    expect(pick(far8, { x: 200 + 30, y: 200 })).toBe(1);
    expect(pick(far8, { x: 200, y: 200 - 30 })).toBe(1);
  });
  test('최소 영역 밖은 잡히지 않는다', () => {
    const far8 = [friend(1, [0, 0, -15])];
    expect(pick(far8, { x: 200 + 40, y: 200 })).toBeNull();
  });
  test('카메라 뒤의 친구는 무시', () => {
    expect(pick([friend(0, [0, 0, 3])], { x: 200, y: 200 })).toBeNull();
  });
  test('시야 밖(옆으로 크게 벗어난) 친구는 무시', () => {
    expect(pick([friend(0, [50, 0, -3])], { x: 390, y: 200 })).toBeNull();
  });
  test('이미 찾은 친구는 무시', () => {
    expect(pick([friend(0, [0, 0, -3], true)], { x: 200, y: 200 })).toBeNull();
  });
  test('두 친구가 겹치면 눌린 점에서 중심이 가까운 쪽', () => {
    const fr = [friend(0, [-0.3, 0, -3]), friend(1, [0.3, 0, -3])];
    const left = pick(fr, { x: 200 - 18, y: 200 });
    const right = pick(fr, { x: 200 + 18, y: 200 });
    expect(left).toBe(0);
    expect(right).toBe(1);
  });
  test('멀리 있는 친구와 가까운 친구가 겹치면 눌린 점에 중심이 더 가까운 쪽이 선택된다 (거리가 아니라 화면상 근접도)', () => {
    // 가슴 중심의 화면 y: 먼 친구(z=-9) 198.0, 가까운 친구(z=-2) 191.0. 탭(200,200)에서 각각 2px, 9px.
    const fr = [friend(0, [0, 0, -9]), friend(1, [0, 0, -2])];
    expect(pick(fr, { x: 200, y: 200 })).toBe(0);
    // 가까운 친구의 중심 쪽을 누르면 가까운 친구가 선택된다
    expect(pick(fr, { x: 200, y: 191 })).toBe(1);
  });
  test('눌린 점에서 중심 거리가 같으면 앞쪽(카메라에 가까운) 친구', () => {
    // 같은 투영 위치(같은 방향의 반직선)에 있는 두 친구: 중심 거리 동률 → z가 작은(앞) 쪽
    const fr = [friend(0, [0, 0, -6]), friend(1, [0, 0, -3])];
    // 두 친구의 가슴 중심 화면 y는 다르지만, 정확히 가운데 두 지점에서 같은 거리가 되도록 탭을 둔다
    const y0 = (1 - 0.09 / 6) / 2 * 400;
    const y1 = (1 - 0.09 / 3) / 2 * 400;
    const mid = (y0 + y1) / 2;
    expect(pick(fr, { x: 200, y: mid })).toBe(1);
  });
  test('HUD(blockers) 위의 탭은 월드 대상이 받지 않는다', () => {
    const hud = [{ x: 0, y: 150, w: 400, h: 100 }];
    expect(pick([friend(0, [0, 0, -3])], { x: 200, y: 200 }, hud)).toBeNull();
  });
  test('HUD가 친구를 가려도 HUD 밖을 누르면 정상 선택', () => {
    const hud = [{ x: 0, y: 340, w: 400, h: 60 }];
    expect(pick([friend(0, [0, 0, -3])], { x: 200, y: 200 }, hud)).toBe(0);
  });
  test('빈 곳을 누르면 null', () => {
    expect(pick([friend(0, [0, 0, -3])], { x: 20, y: 20 })).toBeNull();
  });
  test('친구가 없어도 던지지 않는다', () => {
    expect(pick([], { x: 200, y: 200 })).toBeNull();
  });
  test('화면 가장자리에 걸친 친구도 중심이 화면 안이면 잡힌다', () => {
    // x=2.8m, z=-3 → ndc.x ≈ 0.93 → 화면 x ≈ 386
    expect(pick([friend(4, [2.8, 0, -3])], { x: 386, y: 200 })).toBe(4);
  });
  test('NaN 위치는 안전하게 무시', () => {
    expect(pick([friend(0, [NaN, 0, -3])], { x: 200, y: 200 })).toBeNull();
  });
  test('가슴 높이(+0.09m)를 기준으로 투영한다: 발 위치가 아니라 몸통을 누른다', () => {
    // 카메라가 바닥(y=-1)을 내려다보는 상황 대신: 친구 발 y=-0.5, 가슴은 y=-0.41. 가슴 위치를 누르면 잡힌다.
    const fr = [friend(3, [0, -0.5, -2])];
    // 가슴 y=-0.41 → ndc.y = -0.205 → 화면 y ≈ 200 + 0.205*200 = 241
    expect(pick(fr, { x: 200, y: 241 })).toBe(3);
  });
});

import { bellHitsShadow, worldFriendRect } from '../../src/xr/worldPick';

describe('worldFriendRect: 월드 친구의 화면 사각형 (눌림과 종 놓기가 같은 사각형을 쓴다)', () => {
  const rect = (pos: [number, number, number], found = false) =>
    worldFriendRect({ friend: { slot: 0, pos, found }, viewInverse: identity, projection: proj, viewport, baseSizePx, camPos });
  test('정면 3m의 친구는 화면 중앙에 있는 사각형이다', () => {
    const r = rect([0, 0, -3])!;
    expect(r.x + r.w / 2).toBeCloseTo(200, 0);
    expect(r.w).toBeGreaterThan(0);
  });
  test('카메라 뒤·시야 밖·이미 찾은·좌표가 이상한 친구는 null', () => {
    expect(rect([0, 0, 3])).toBeNull();
    expect(rect([50, 0, -3])).toBeNull();
    expect(rect([0, 0, -3], true)).toBeNull();
    expect(rect([NaN, 0, -3])).toBeNull();
  });
  test('pickWorldFriend와 같은 중심을 쓴다 (가슴 높이)', () => {
    const r = rect([0, 0, -3])!;
    // 가슴 높이(+0.09m)를 투영한 y는 발 위치(y=0 → 화면 중앙 200)보다 위(작은 값)에 있다
    expect(r.y + r.h / 2).toBeLessThan(200);
  });
});

describe('bellHitsShadow: 종을 그림자 위에 놓았는가', () => {
  const r = { x: 150, y: 150, w: 100, h: 100 };
  test('사각형 안이면 true', () => {
    expect(bellHitsShadow({ bell: { x: 200, y: 200 }, rect: r, slackPx: 0 })).toBe(true);
  });
  test('slack만큼 바깥까지 넉넉하게 인정한다', () => {
    expect(bellHitsShadow({ bell: { x: 255, y: 200 }, rect: r, slackPx: 0 })).toBe(false);
    expect(bellHitsShadow({ bell: { x: 255, y: 200 }, rect: r, slackPx: 10 })).toBe(true);
  });
  test('사각형이 없으면(보이지 않는 친구) 절대 맞지 않는다', () => {
    expect(bellHitsShadow({ bell: { x: 200, y: 200 }, rect: null, slackPx: 9999 })).toBe(false);
  });
  test('종 좌표가 NaN이면 맞지 않는다', () => {
    expect(bellHitsShadow({ bell: { x: NaN, y: 200 }, rect: r, slackPx: 10 })).toBe(false);
  });
  test('작은 사각형도 최소 터치 크기(64px)로 넓혀 판정한다 — 멀어서 작게 보여도 놓을 수 있다', () => {
    const tiny = { x: 195, y: 195, w: 10, h: 10 };
    expect(bellHitsShadow({ bell: { x: 225, y: 200 }, rect: tiny, slackPx: 0 })).toBe(true);
    expect(bellHitsShadow({ bell: { x: 245, y: 200 }, rect: tiny, slackPx: 0 })).toBe(false);
  });
});

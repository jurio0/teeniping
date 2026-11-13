import { describe, expect, test } from 'vitest';
import { HUNT_COUNT, HUNT_GEOMETRY, HUNT_LEVELS } from '../../src/core/hunt/config';

describe('사냥 단계 표 (설계서 6.4, 7)', () => {
  test('보이는 최대 거리는 8/6/4/3m', () => {
    expect([1, 2, 3, 4].map((l) => HUNT_LEVELS[l as 1 | 2 | 3 | 4].visibleM)).toEqual([8, 6, 4, 3]);
  });
  test('눌러서 찾을 수 있는 최대 거리는 3.0/2.5/2.0/1.5m', () => {
    expect([1, 2, 3, 4].map((l) => HUNT_LEVELS[l as 1 | 2 | 3 | 4].tapM)).toEqual([3.0, 2.5, 2.0, 1.5]);
  });
  test('탭 가능 거리는 항상 보이는 거리 이하다 (보이지 않는 것을 누를 수 없다)', () => {
    for (const l of [1, 2, 3, 4] as const) expect(HUNT_LEVELS[l].tapM).toBeLessThanOrEqual(HUNT_LEVELS[l].visibleM);
  });
  test('단계가 오를수록 보이는 거리와 탭 거리는 줄어든다 (어려워진다)', () => {
    for (const l of [2, 3, 4] as const) {
      expect(HUNT_LEVELS[l].visibleM).toBeLessThan(HUNT_LEVELS[(l - 1) as 1 | 2 | 3].visibleM);
      expect(HUNT_LEVELS[l].tapM).toBeLessThan(HUNT_LEVELS[(l - 1) as 1 | 2 | 3].tapM);
    }
  });
  test('후광은 단계가 오를수록 작아지고 3단계부터 없다', () => {
    const halos = [1, 2, 3, 4].map((l) => HUNT_LEVELS[l as 1 | 2 | 3 | 4].haloScale);
    expect(halos[0]).toBeGreaterThan(halos[1]!);
    expect(halos[1]).toBeGreaterThan(0);
    expect(halos[2]).toBe(0);
    expect(halos[3]).toBe(0);
  });
  test('화살표 상시 표시는 1단계만', () => {
    expect([1, 2, 3, 4].map((l) => HUNT_LEVELS[l as 1 | 2 | 3 | 4].alwaysArrow)).toEqual([true, false, false, false]);
  });
  test('가짜 반짝이: 1·2단계 없음, 3단계 있음, 4단계가 더 많음', () => {
    expect(HUNT_LEVELS[1].decoys).toBe(0);
    expect(HUNT_LEVELS[2].decoys).toBe(0);
    expect(HUNT_LEVELS[3].decoys).toBeGreaterThanOrEqual(1);
    expect(HUNT_LEVELS[4].decoys).toBeGreaterThan(HUNT_LEVELS[3].decoys);
  });
  test('각 단계는 숨기기 안내 문구(앱이 막지 않는 안내)를 가진다', () => {
    expect(HUNT_LEVELS[1].hint).toBe('바닥에 숨겨 주세요');
    expect(HUNT_LEVELS[2].hint).toBe('탁자나 낮은 선반에도 숨겨 보세요');
    for (const l of [1, 2, 3, 4] as const) expect(HUNT_LEVELS[l].hint.length).toBeGreaterThan(0);
  });
  test('단계 번호가 키와 같다', () => {
    for (const l of [1, 2, 3, 4] as const) expect(HUNT_LEVELS[l].level).toBe(l);
  });
});

describe('사냥 기하 상수', () => {
  test('한 판은 5마리', () => {
    expect(HUNT_COUNT).toBe(5);
  });
  test('친구 모습 전환 1.5m, 멀리서 크기 0.5, 겹침 금지 0.3m, 터치 최소 64px', () => {
    expect(HUNT_GEOMETRY.friendFormM).toBe(1.5);
    expect(HUNT_GEOMETRY.farScale).toBe(0.5);
    expect(HUNT_GEOMETRY.minGapM).toBe(0.3);
    expect(HUNT_GEOMETRY.touchMinPx).toBe(64);
  });
  test('숨길 수 있는 표면은 법선이 cos(25°) 이상 위를 향한 면', () => {
    expect(HUNT_GEOMETRY.surfaceMinUpDot).toBeCloseTo(Math.cos((25 * Math.PI) / 180), 8);
  });
});

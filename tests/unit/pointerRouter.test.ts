import { describe, expect, test } from 'vitest';
import { PressTracker, TAP_SLOP_PX, isTap } from '../../src/input/pointerRouter';

function make() {
  const log: string[] = [];
  const t = new PressTracker({ onPress: () => log.push('press'), onRelease: () => log.push('release'), onCancel: () => log.push('cancel') });
  return { t, log };
}

describe('isTap', () => {
  test('이동 18px 이하만 탭', () => {
    expect(TAP_SLOP_PX).toBe(18);
    expect(isTap({ x: 0, y: 0 }, { x: 18, y: 0 })).toBe(true);
    expect(isTap({ x: 0, y: 0 }, { x: 12, y: 12 })).toBe(true); // 거리 ≈16.97
    expect(isTap({ x: 0, y: 0 }, { x: 19, y: 0 })).toBe(false);
    expect(isTap({ x: 0, y: 0 }, { x: 13, y: 13 })).toBe(false); // 거리 ≈18.38
  });
});

describe('PressTracker', () => {
  test('down → up은 press, release 한 쌍', () => {
    const { t, log } = make();
    t.down(1);
    expect(t.pressed).toBe(true);
    t.up(1);
    expect(log).toEqual(['press', 'release']);
    expect(t.pressed).toBe(false);
  });
  test('cancel은 release 대신 cancel 하나만', () => {
    const { t, log } = make();
    t.down(1);
    t.cancel(1);
    t.up(1); // 늦게 도착한 pointerup은 무시
    expect(log).toEqual(['press', 'cancel']);
  });
  test('lostpointercapture 뒤 pointerup이 와도 release가 중복되지 않는다', () => {
    const { t, log } = make();
    t.down(3);
    t.cancel();
    t.up(3);
    t.cancel();
    expect(log).toEqual(['press', 'cancel']);
  });
  test('누르기 중 다른 손가락의 down은 무시, 다른 포인터의 up/cancel도 무시', () => {
    const { t, log } = make();
    t.down(1);
    t.down(2);
    t.up(2);
    t.cancel(2);
    expect(log).toEqual(['press']);
    expect(t.pressed).toBe(true);
    t.up(1);
    expect(log).toEqual(['press', 'release']);
  });
  test('누르지 않은 상태의 up/cancel은 아무 일도 하지 않는다', () => {
    const { t, log } = make();
    t.up(1);
    t.cancel();
    expect(log).toEqual([]);
  });
  test('cancel 뒤 새로 누를 수 있다', () => {
    const { t, log } = make();
    t.down(1);
    t.cancel();
    t.down(4);
    t.up(4);
    expect(log).toEqual(['press', 'cancel', 'press', 'release']);
  });
});

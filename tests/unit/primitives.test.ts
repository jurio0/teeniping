import { describe, expect, test } from 'vitest';
import { hashSeed, mulberry32, seededShuffle } from '../../src/core/rng';
import { clampDt } from '../../src/core/clock';
import { InactivityTracker } from '../../src/core/hints';
import { HoldAccumulator } from '../../src/input/holdAccumulator';

describe('rng', () => {
  test('mulberry32는 같은 seed에서 같은 열을 만든다', () => {
    const a = mulberry32(42), b = mulberry32(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(mulberry32(43)()).not.toBe(mulberry32(42)());
  });
  test('값은 [0,1)', () => {
    const r = mulberry32(7);
    for (let i = 0; i < 200; i++) { const v = r(); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); }
  });
  test('seededShuffle은 원본을 바꾸지 않고 같은 seed에서 같은 결과', () => {
    const src = [1, 2, 3, 4, 5, 6];
    const copy = [...src];
    const x = seededShuffle(src, mulberry32(9));
    expect(src).toEqual(copy);
    expect(seededShuffle(src, mulberry32(9))).toEqual(x);
    expect([...x].sort()).toEqual(copy);
  });
  test('hashSeed는 결정적이고 입력에 민감하다', () => {
    expect(hashSeed('a', 1)).toBe(hashSeed('a', 1));
    expect(hashSeed('a', 1)).not.toBe(hashSeed('a', 2));
    expect(hashSeed('ab', 'c')).not.toBe(hashSeed('a', 'bc'));
  });
});

describe('clampDt', () => {
  test('0..50ms로 제한', () => {
    expect(clampDt(16)).toBe(16);
    expect(clampDt(500)).toBe(50);
    expect(clampDt(-5)).toBe(0);
  });
});

describe('InactivityTracker', () => {
  test('임계값을 지날 때마다 stage가 오른다', () => {
    const t = new InactivityTracker([5000, 10000, 15000]);
    t.tick(4999); expect(t.stage).toBe(0);
    t.tick(1); expect(t.stage).toBe(1);
    t.tick(5000); expect(t.stage).toBe(2);
    t.tick(5000); expect(t.stage).toBe(3);
  });
  test('reset은 0으로 돌린다', () => {
    const t = new InactivityTracker([5000]);
    t.tick(6000); expect(t.stage).toBe(1);
    t.reset(); expect(t.stage).toBe(0);
  });
  test('setCounting(false) 동안은 누적하지 않는다', () => {
    const t = new InactivityTracker([5000, 10000, 15000]);
    t.setCounting(false);
    for (let i = 0; i < 400; i++) t.tick(50);
    expect(t.stage).toBe(0);
    t.setCounting(true);
    t.tick(5000); expect(t.stage).toBe(1);
  });
  test('큰 dt도 50ms로 제한되지 않고 그대로 누적(호출자가 clamp)', () => {
    const t = new InactivityTracker([5000]);
    t.tick(20000); expect(t.stage).toBe(1);
  });
});

describe('HoldAccumulator (capture: target 900, tapMin 300)', () => {
  const make = () => new HoldAccumulator({ targetMs: 900, tapMinMs: 300, maxPerPressMs: 900 });

  test('900ms 누르면 완료', () => {
    const h = make(); h.press(); h.tick(900);
    expect(h.done).toBe(true);
    expect(h.progressMs).toBe(900);
  });
  test('짧은 탭 1회는 최소 300ms', () => {
    const h = make(); h.press(); h.tick(100); h.release();
    expect(h.progressMs).toBe(300);
    expect(h.done).toBe(false);
  });
  test('짧은 탭 3회로 완료', () => {
    const h = make();
    for (let i = 0; i < 3; i++) { h.press(); h.tick(50); h.release(); }
    expect(h.done).toBe(true);
  });
  test('400ms 누른 뒤 떼면 400 (400+300 아님)', () => {
    const h = make(); h.press(); h.tick(400); h.release();
    expect(h.progressMs).toBe(400);
  });
  test('press 없이 tick해도 진행 0', () => {
    const h = make(); h.tick(5000);
    expect(h.progressMs).toBe(0);
  });
  test('cancel은 쌓인 hold만 보존하고 탭 보너스를 주지 않으며 이후 tick을 무시', () => {
    const h = make(); h.press(); h.tick(500); h.cancel();
    expect(h.progressMs).toBe(500);
    h.tick(1000);
    expect(h.progressMs).toBe(500);
    h.press(); h.tick(100); h.cancel();
    expect(h.progressMs).toBe(600);
  });
  test('짧게 누르다 cancel하면 탭 보너스 없음', () => {
    const h = make(); h.press(); h.tick(50); h.cancel();
    expect(h.progressMs).toBe(50);
  });
  test('한 번의 누름이 길어도 target으로 포화', () => {
    const g = make(); g.press(); for (let i = 0; i < 40; i++) g.tick(50);
    expect(g.progressMs).toBe(900);
  });
  test('maxPerPress를 넘는 단일 누름은 그 값에서 멈춘다', () => {
    const h = new HoldAccumulator({ targetMs: 1500, tapMinMs: 300, maxPerPressMs: 900 });
    h.press(); for (let i = 0; i < 40; i++) h.tick(50);
    expect(h.progressMs).toBe(900);
    expect(h.done).toBe(false);
    h.release(); h.press(); h.tick(50);
    expect(h.progressMs).toBe(950);
  });
  test('release/cancel 중복 호출은 안전', () => {
    const h = make(); h.press(); h.tick(100); h.release(); h.release(); h.cancel();
    expect(h.progressMs).toBe(300);
  });
  test('done 이후 추가 입력은 무시', () => {
    const h = make(); h.press(); h.tick(900); h.release();
    h.press(); h.tick(500); h.release();
    expect(h.progressMs).toBe(900);
    expect(h.done).toBe(true);
  });
  test('reset은 초기 상태로', () => {
    const h = make(); h.press(); h.tick(900); h.reset();
    expect(h.done).toBe(false); expect(h.progressMs).toBe(0);
  });
  test('bloom 값(target 700, tapMin 150)', () => {
    const h = new HoldAccumulator({ targetMs: 700, tapMinMs: 150, maxPerPressMs: 700 });
    h.press(); h.tick(50); h.release();
    expect(h.progressMs).toBe(150);
    for (let i = 0; i < 4; i++) { h.press(); h.tick(10); h.release(); }
    expect(h.progressMs).toBe(700); // 150×5=750이지만 target 700으로 포화
    expect(h.done).toBe(true);
  });
});

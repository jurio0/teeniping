import { describe, expect, test } from 'vitest';
import { createBloom } from '../../src/core/minigames/bloom';
import { createCapture } from '../../src/core/minigames/capture';
import type { Level } from '../../src/core/types';

const bloom = (level: Level) => createBloom({ level, seed: 1, shape: 'flower', demo: false });

function holdFlower(b: ReturnType<typeof bloom>, ms: number): void {
  b.act({ type: 'press' });
  for (let t = 0; t < ms; t += 50) b.tick(50);
  b.act({ type: 'release' });
}

describe('bloom', () => {
  test.each([[0, 1], [1, 1], [2, 2], [3, 3]] as const)('L%i: 꽃 %i송이', (level, n) => {
    expect(bloom(level).view().flowers).toBe(n);
  });

  test('L1: 꽃당 700ms를 누르면 완성, 한 송이면 done', () => {
    const b = bloom(1);
    b.act({ type: 'press' });
    b.tick(650);
    expect(b.done).toBe(false);
    expect(b.view().progress).toBeCloseTo(650 / 700, 2);
    b.tick(50);
    expect(b.done).toBe(true);
  });

  test('L0만 500ms', () => {
    const b = bloom(0);
    b.act({ type: 'press' });
    b.tick(500);
    expect(b.done).toBe(true);
  });

  test('중간에 떼어도 진행이 유지된다', () => {
    const b = bloom(1);
    holdFlower(b, 400);
    const p = b.view().progress;
    expect(p).toBeCloseTo(400 / 700, 1);
    b.tick(5000);
    expect(b.view().progress).toBeCloseTo(p, 5);
    b.act({ type: 'press' });
    b.tick(300);
    expect(b.done).toBe(true);
  });

  test('연타만으로도 완료 (짧은 탭은 150ms)', () => {
    const b = bloom(1);
    for (let i = 0; i < 4; i++) {
      b.act({ type: 'press' });
      b.tick(10);
      b.act({ type: 'release' });
    }
    expect(b.view().progress).toBeCloseTo(600 / 700, 2);
    b.act({ type: 'press' });
    b.tick(10);
    b.act({ type: 'release' });
    expect(b.done).toBe(true);
  });

  test('L2: 한 송이를 끝내면 다음 꽃으로 넘어가고 진행은 새로 시작', () => {
    const b = bloom(2);
    holdFlower(b, 700);
    expect(b.view().current).toBe(1);
    expect(b.view().progress).toBe(0);
    expect(b.done).toBe(false);
    holdFlower(b, 700);
    expect(b.done).toBe(true);
  });

  test('cancel 후 진행 보존, 이후 tick은 누적하지 않는다', () => {
    const b = bloom(1);
    b.act({ type: 'press' });
    b.tick(300);
    b.act({ type: 'cancel' });
    const p = b.view().progress;
    b.tick(2000);
    expect(b.view().progress).toBeCloseTo(p, 5);
    expect(b.done).toBe(false);
  });

  test('8초 무응답이면 hintStage 2(누르는 손가락 시범)', () => {
    const b = bloom(1);
    b.tick(8000);
    expect(b.view().hintStage).toBe(2);
    expect(b.result().hintUsed).toBe(true);
  });

  test('help는 현재 꽃을 즉시 완성하고 manualAssist (L2에서는 다음 꽃으로)', () => {
    const b = bloom(2);
    b.act({ type: 'help' });
    expect(b.view().current).toBe(1);
    expect(b.result().manualAssist).toBe(true);
    expect(b.done).toBe(false);
    b.act({ type: 'help' });
    expect(b.done).toBe(true);
  });

  test('보이지 않는 동안(hidden 등) cancel로 누르기가 누적되지 않는다', () => {
    const b = bloom(1);
    b.act({ type: 'press' });
    b.act({ type: 'cancel' });
    b.tick(5000);
    expect(b.done).toBe(false);
  });

  test('debugSolution을 실행하면 끝난다', () => {
    const b = bloom(3);
    let guard = 10;
    while (!b.done && guard-- > 0) for (const a of b.debugSolution()) b.act(a);
    expect(b.done).toBe(true);
  });
});

describe('capture', () => {
  test('900ms 누르면 완료', () => {
    const c = createCapture({ holdMs: 900 });
    c.act({ type: 'press' });
    c.tick(899);
    expect(c.done).toBe(false);
    c.tick(1);
    expect(c.done).toBe(true);
  });

  test('짧은 탭 3회로 완료 (한 번에 최소 300ms)', () => {
    const c = createCapture({ holdMs: 900 });
    for (let i = 0; i < 2; i++) {
      c.act({ type: 'press' });
      c.tick(20);
      c.act({ type: 'release' });
    }
    expect(c.done).toBe(false);
    c.act({ type: 'press' });
    c.tick(20);
    c.act({ type: 'release' });
    expect(c.done).toBe(true);
  });

  test('hold 액션(디버그)으로 완료', () => {
    const c = createCapture({ holdMs: 900 });
    c.act({ type: 'hold', ms: 900 });
    expect(c.done).toBe(true);
  });

  test('첫 생애 캐치는 700ms', () => {
    const c = createCapture({ holdMs: 700 });
    c.act({ type: 'press' });
    c.tick(700);
    expect(c.done).toBe(true);
  });

  test('중간에 떼어도 감소하지 않는다', () => {
    const c = createCapture({ holdMs: 900 });
    c.act({ type: 'press' });
    c.tick(500);
    c.act({ type: 'release' });
    expect(c.view().progress).toBeCloseTo(500 / 900, 2);
    c.tick(5000);
    expect(c.view().progress).toBeCloseTo(500 / 900, 2);
  });

  test('꽃잎 게이지는 진행 1/3, 2/3, 완료에 1·2·3', () => {
    const c = createCapture({ holdMs: 900 });
    expect(c.view().petals).toBe(0);
    c.act({ type: 'press' });
    c.tick(300);
    expect(c.view().petals).toBe(1);
    c.tick(300);
    expect(c.view().petals).toBe(2);
    c.tick(300);
    expect(c.view().petals).toBe(3);
  });

  test('done은 한 번만: 완료 후 입력을 반복해도 결과가 변하지 않는다', () => {
    const c = createCapture({ holdMs: 900 });
    c.act({ type: 'hold', ms: 900 });
    const snap = JSON.stringify([c.view(), c.result()]);
    for (let i = 0; i < 10; i++) {
      c.act({ type: 'press' });
      c.tick(100);
      c.act({ type: 'release' });
      c.act({ type: 'cancel' });
    }
    expect(JSON.stringify([c.view(), c.result()])).toBe(snap);
    expect(c.done).toBe(true);
  });

  test('cancel/release 이후 tick은 누적하지 않는다', () => {
    const c = createCapture({ holdMs: 900 });
    c.act({ type: 'press' });
    c.tick(200);
    c.act({ type: 'cancel' });
    c.tick(1000);
    expect(c.done).toBe(false);
    expect(c.view().pressed).toBe(false);
  });

  test('캐치 결과는 항상 오류 0 (도움 개념 없음)', () => {
    const c = createCapture({ holdMs: 900 });
    c.act({ type: 'hold', ms: 900 });
    expect(c.result()).toEqual({ errors: 0, hintUsed: false, manualAssist: false, autoAssist: false });
  });

  test('debugSolution을 실행하면 끝난다', () => {
    const c = createCapture({ holdMs: 900 });
    for (const a of c.debugSolution()) c.act(a);
    expect(c.done).toBe(true);
  });
});

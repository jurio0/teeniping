import { describe, expect, test } from 'vitest';
import { createBubbles } from '../../src/core/minigames/bubbles';
import type { Level } from '../../src/core/types';

const mk = (level: Level, extra: { maxVisible?: number; seed?: number } = {}) =>
  createBubbles({ level, seed: extra.seed ?? 1, shape: 'heart', demo: false, maxVisible: extra.maxVisible });

function popAll(b: ReturnType<typeof mk>): void {
  let guard = 20;
  while (!b.done && guard-- > 0) {
    const v = b.view();
    b.act({ type: 'tap', targetId: v.bubbles[0]!.id });
  }
}

describe('개수·동시 표시·크기', () => {
  test.each([
    [0, 2, 1, 88],
    [1, 3, 2, 88],
    [2, 3, 3, 80],
    [3, 4, 4, 72],
  ] as const)('L%i: 총 %i개, 동시 %i개, 지름 %ipx', (level, total, visible, diameter) => {
    const b = mk(level);
    const v = b.view();
    expect(v.remaining).toBe(total);
    expect(v.bubbles).toHaveLength(visible);
    for (const x of v.bubbles) expect(x.diameterPx).toBe(diameter);
  });

  test('maxVisible이 작으면 순차 표시되고 터뜨리면 다음이 나타난다', () => {
    const b = mk(3, { maxVisible: 1 });
    expect(b.view().bubbles).toHaveLength(1);
    const first = b.view().bubbles[0]!.id;
    b.act({ type: 'tap', targetId: first });
    expect(b.view().bubbles).toHaveLength(1);
    expect(b.view().bubbles[0]!.id).not.toBe(first);
    expect(b.view().remaining).toBe(3);
  });

  test('모두 터뜨리면 done', () => {
    const b = mk(2);
    popAll(b);
    expect(b.done).toBe(true);
    expect(b.view().remaining).toBe(0);
    expect(b.result().errors).toBe(0);
  });
});

describe('이동', () => {
  test.each([[0, 0], [1, 0], [2, 8], [3, 12]] as const)('L%i 최대 속도 %i px/s, 스폰점 ±16px 이내', (level, speed) => {
    const b = mk(level, { seed: 5 });
    let prev = b.view().bubbles.map((x) => ({ dx: x.dx, dy: x.dy }));
    let maxStep = 0;
    for (let t = 0; t < 120000; t += 50) {
      b.tick(50);
      const cur = b.view().bubbles;
      cur.forEach((x, i) => {
        expect(Math.abs(x.dx)).toBeLessThanOrEqual(16.0001);
        expect(Math.abs(x.dy)).toBeLessThanOrEqual(16.0001);
        const p = prev[i];
        if (p) maxStep = Math.max(maxStep, Math.hypot(x.dx - p.dx, x.dy - p.dy));
      });
      prev = cur.map((x) => ({ dx: x.dx, dy: x.dy }));
    }
    expect(maxStep / 0.05).toBeLessThanOrEqual(speed + 0.5);
    if (speed === 0) expect(maxStep).toBe(0);
  });
});

describe('누르는 방울은 도망가지 않는다', () => {
  test('down 즉시 frozen이고 이후 움직이지 않는다', () => {
    const b = mk(3, { seed: 2 });
    b.tick(1000);
    const target = b.view().bubbles[0]!;
    b.act({ type: 'down', targetId: target.id });
    const frozen = b.view().bubbles.find((x) => x.id === target.id)!;
    expect(frozen.frozen).toBe(true);
    b.tick(3000);
    const later = b.view().bubbles.find((x) => x.id === target.id)!;
    expect([later.dx, later.dy]).toEqual([frozen.dx, frozen.dy]);
  });

  test('다른 방울은 계속 움직이는 상태일 수 있다 (frozen은 눌린 것만)', () => {
    const b = mk(3, { seed: 2 });
    const [a, c] = b.view().bubbles;
    b.act({ type: 'down', targetId: a!.id });
    const views = b.view().bubbles;
    expect(views.find((x) => x.id === c!.id)!.frozen).toBe(false);
  });
});

describe('도움', () => {
  test('8초 무입력: 모두 정지하고 가장 가까운 방울을 강조', () => {
    const b = mk(2, { seed: 3 });
    b.tick(8000);
    const v = b.view();
    expect(v.bubbles.every((x) => x.frozen)).toBe(true);
    const hi = v.bubbles.filter((x) => x.highlight);
    expect(hi).toHaveLength(1);
    const dist = (x: { nx: number; ny: number }) => Math.hypot(x.nx - 0.5, x.ny - 0.5);
    expect(dist(hi[0]!)).toBe(Math.min(...v.bubbles.map(dist)));
    expect(b.result().hintUsed).toBe(true);
  });

  test('입력이 있으면 정지·강조가 풀린다', () => {
    const b = mk(2, { seed: 3 });
    b.tick(8000);
    b.act({ type: 'miss' });
    expect(b.view().bubbles.some((x) => x.highlight)).toBe(false);
  });

  test('빈 곳 miss 3회 → 히트 배율 1.25, 오류로는 세지 않는다', () => {
    const b = mk(1);
    expect(b.view().hitScale).toBe(1);
    b.act({ type: 'miss' });
    b.act({ type: 'miss' });
    expect(b.view().hitScale).toBe(1);
    b.act({ type: 'miss' });
    expect(b.view().hitScale).toBe(1.25);
    expect(b.result().errors).toBe(0);
  });

  test('help는 manualAssist를 기록하고 가장 가까운 방울을 강조', () => {
    const b = mk(2);
    b.act({ type: 'help' });
    expect(b.result().manualAssist).toBe(true);
    expect(b.view().bubbles.filter((x) => x.highlight)).toHaveLength(1);
  });

  test('15초 무입력이면 autoAssist', () => {
    const b = mk(1);
    b.tick(15000);
    expect(b.result().autoAssist).toBe(true);
  });

  test('없는 방울 id 탭은 무시', () => {
    const b = mk(0);
    b.act({ type: 'tap', targetId: 'nope' });
    expect(b.view().remaining).toBe(2);
  });

  test('debugSolution을 실행하면 끝난다', () => {
    const b = mk(3, { maxVisible: 2 });
    let guard = 10;
    while (!b.done && guard-- > 0) for (const a of b.debugSolution()) b.act(a);
    expect(b.done).toBe(true);
  });
});

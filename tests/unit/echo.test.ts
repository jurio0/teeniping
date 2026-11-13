import { describe, expect, test } from 'vitest';
import { createEcho } from '../../src/core/minigames/echo';
import { createMiniGame } from '../../src/core/minigames';
import type { EncounterPlan, Level, Shape } from '../../src/core/types';

const echo = (level: Level, seed = 1, shape: Shape = 'star') => createEcho({ level, seed, shape, demo: false });
type E = ReturnType<typeof echo>;

/** 시범이 끝나 입력 단계가 될 때까지 진행 */
function untilInput(e: E): void {
  let guard = 100;
  while (e.view().phase !== 'input' && !e.done && guard-- > 0) e.tick(100);
}
const shown = (e: E): Shape => e.view().shown!;
const wrongOf = (e: E): Shape => e.view().options.find((o) => o.id !== shown(e))!.id;

describe('단계 수 / 선택지 수', () => {
  test.each([
    [0, 1, 1],
    [1, 2, 2],
    [2, 3, 2],
    [3, 3, 3],
  ] as const)('L%i: 동작 %i개, 선택지 %i개', (level, steps, options) => {
    const e = echo(level);
    expect(e.view().steps).toBe(steps);
    untilInput(e);
    expect(e.view().options).toHaveLength(options);
  });
});

describe('흐름', () => {
  test('시범 900ms 뒤 입력 단계', () => {
    const e = echo(1);
    expect(e.view().phase).toBe('showing');
    e.tick(899);
    expect(e.view().phase).toBe('showing');
    e.tick(1);
    expect(e.view().phase).toBe('input');
  });

  test('정답 → 450ms 반응 → 다음 동작 시범', () => {
    const e = echo(1);
    untilInput(e);
    e.act({ type: 'choose', optionId: shown(e) });
    expect(e.view().phase).toBe('reacting');
    e.tick(449);
    expect(e.view().phase).toBe('reacting');
    e.tick(1);
    expect(e.view().step).toBe(1);
    expect(e.view().phase).toBe('showing');
  });

  test('마지막 동작의 정답은 반응 뒤 done', () => {
    const e = echo(0);
    untilInput(e);
    e.act({ type: 'choose', optionId: shown(e) });
    expect(e.done).toBe(false);
    e.tick(450);
    expect(e.done).toBe(true);
    expect(e.result().errors).toBe(0);
  });

  test('입력 대기는 무제한: 오래 기다려도 오답이 생기지 않는다', () => {
    const e = echo(2);
    untilInput(e);
    for (let i = 0; i < 100; i++) e.tick(50);
    expect(e.result().errors).toBe(0);
    expect(e.view().phase).toBe('input');
  });

  test('입력 외 단계(시범/반응)의 선택은 무시된다', () => {
    const e = echo(1);
    e.act({ type: 'choose', optionId: 'star' });
    expect(e.view().phase).toBe('showing');
    expect(e.result().errors).toBe(0);
  });
});

describe('오답', () => {
  test('오답이면 시범을 다시 1회 보여준다', () => {
    const e = echo(1);
    untilInput(e);
    e.act({ type: 'choose', optionId: wrongOf(e) });
    expect(e.result().errors).toBe(1);
    expect(e.view().phase).toBe('showing');
    untilInput(e);
    expect(e.view().step).toBe(0);
  });

  test('같은 동작에 오답 2회면 정답 판이 커진다', () => {
    const e = echo(3, 2);
    untilInput(e);
    e.act({ type: 'choose', optionId: wrongOf(e) });
    untilInput(e);
    e.act({ type: 'choose', optionId: wrongOf(e) });
    untilInput(e);
    const o = e.view().options;
    expect(o.find((x) => x.id === shown(e))!.enlarged).toBe(true);
    expect(o.filter((x) => x.enlarged)).toHaveLength(1);
  });

  test('3회면 정답 하나만 남는다', () => {
    const e = echo(3, 2);
    for (let i = 0; i < 3; i++) {
      untilInput(e);
      e.act({ type: 'choose', optionId: wrongOf(e) });
    }
    untilInput(e);
    expect(e.view().options.map((o) => o.id)).toEqual([shown(e)]);
  });

  test('다음 동작으로 넘어가면 오답 카운트가 새로 시작', () => {
    const e = echo(3, 2);
    untilInput(e);
    e.act({ type: 'choose', optionId: wrongOf(e) });
    untilInput(e);
    e.act({ type: 'choose', optionId: shown(e) });
    e.tick(450);
    untilInput(e);
    expect(e.view().options).toHaveLength(3);
    expect(e.view().options.every((o) => !o.enlarged)).toBe(true);
  });
});

describe('도움', () => {
  test('help는 남은 동작의 선택지를 정답 하나로 만들고 manualAssist', () => {
    const e = echo(3, 3);
    untilInput(e);
    e.act({ type: 'help' });
    expect(e.view().options.map((o) => o.id)).toEqual([shown(e)]);
    expect(e.result().manualAssist).toBe(true);
    e.act({ type: 'choose', optionId: shown(e) });
    e.tick(450);
    untilInput(e);
    expect(e.view().options).toHaveLength(1);
  });

  test('입력 단계의 무응답은 5초 hintStage 1, 15초 autoAssist', () => {
    const e = echo(2, 4);
    untilInput(e);
    e.tick(5000);
    expect(e.view().hintStage).toBe(1);
    expect(e.result().hintUsed).toBe(true);
    e.tick(10000);
    expect(e.result().autoAssist).toBe(true);
    expect(e.view().options).toHaveLength(1);
  });

  test('시범 중 시간은 무응답으로 세지 않는다', () => {
    const e = echo(1);
    e.tick(850);
    expect(e.view().hintStage).toBe(0);
  });

  test('같은 한 개 모양 의미는 한 encounter 안에서 변하지 않는다 (첫 동작은 지정 모양)', () => {
    const e = echo(2, 9, 'star');
    expect(shown(e)).toBe('star');
  });

  test('debugSolution을 실행하면 끝난다', () => {
    const e = echo(3, 5);
    let guard = 60;
    while (!e.done && guard-- > 0) {
      untilInput(e);
      if (e.view().phase === 'input') for (const a of e.debugSolution()) e.act(a);
      e.tick(450);
    }
    expect(e.done).toBe(true);
  });
});

describe('createMiniGame 팩토리', () => {
  const plan = (g: EncounterPlan['miniGameId']): EncounterPlan => ({
    miniGameId: g,
    level: 1,
    demo: false,
    seed: 3,
    variantId: 'flower-garden',
    shape: 'heart',
    captureHoldMs: 900,
    peekRevealed: false,
    peekPropCount: 2,
  });
  test.each(['gift', 'bubbles', 'bloom', 'echo'] as const)('%s 세션을 만든다', (g) => {
    expect(createMiniGame(plan(g)).kind).toBe(g);
  });
  test('memory는 단계 3에서 구현되므로 명확히 거부한다', () => {
    expect(() => createMiniGame(plan('memory'))).toThrow(/memory/);
  });
});

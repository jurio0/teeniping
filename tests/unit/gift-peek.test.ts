import { describe, expect, test } from 'vitest';
import { createGift } from '../../src/core/minigames/gift';
import { createPeek } from '../../src/core/minigames/peek';
import type { Level, Shape } from '../../src/core/types';

const gift = (level: Level, seed = 1, shape: Shape = 'heart', demo = false) =>
  createGift({ level, seed, shape, demo });

const correctOf = (g: ReturnType<typeof gift>): string => {
  const v = g.view();
  return v.requests[v.index]!;
};
const wrongOf = (g: ReturnType<typeof gift>): string => {
  const v = g.view();
  return v.options.find((o) => o.id !== v.requests[v.index])!.id;
};

describe('gift 규칙 수', () => {
  test.each([
    [0, 1, 1],
    [1, 1, 2],
    [2, 2, 2],
    [3, 3, 3],
  ] as const)('L%i: 요청 %i개, 선택지 %i개', (level, requests, options) => {
    const g = gift(level);
    expect(g.view().requests).toHaveLength(requests);
    expect(g.view().options).toHaveLength(options);
  });

  test('첫 요청은 지정한 모양', () => {
    expect(gift(1, 5, 'star').view().requests[0]).toBe('star');
  });

  test('L3 요청은 서로 다른 모양', () => {
    const r = gift(3, 11).view().requests;
    expect(new Set(r).size).toBe(3);
  });

  test('정답 위치가 seed마다 항상 같은 인덱스는 아니다', () => {
    const idx = new Set<number>();
    for (let s = 0; s < 20; s++) {
      const v = gift(1, s).view();
      idx.add(v.options.findIndex((o) => o.id === v.requests[0]));
    }
    expect(idx.size).toBe(2);
  });
});

describe('gift 오답 처리', () => {
  test('오답 1회: 문구와 pulse, 이후 pulse는 꺼진다', () => {
    const g = gift(1);
    g.act({ type: 'choose', optionId: wrongOf(g) });
    expect(g.view().prompt).toBe('이 그림을 찾아볼까?');
    expect(g.view().pulse).toBe(true);
    g.tick(1000);
    expect(g.view().pulse).toBe(false);
    expect(g.result().errors).toBe(1);
    expect(g.done).toBe(false);
  });

  test('L3: 오답 2회에 오답 선택지 1개 제거, 3회에 정답만 남는다', () => {
    const g = gift(3, 4);
    expect(g.view().options).toHaveLength(3);
    g.act({ type: 'choose', optionId: wrongOf(g) });
    expect(g.view().options).toHaveLength(3);
    g.act({ type: 'choose', optionId: wrongOf(g) });
    expect(g.view().options).toHaveLength(2);
    g.act({ type: 'choose', optionId: wrongOf(g) });
    expect(g.view().options.map((o) => o.id)).toEqual([correctOf(g)]);
    expect(g.result().errors).toBe(3);
  });

  test('이미 맞힌 요청은 오답으로 리셋되지 않는다 (L2)', () => {
    const g = gift(2, 3);
    g.act({ type: 'choose', optionId: correctOf(g) });
    expect(g.view().index).toBe(1);
    g.act({ type: 'choose', optionId: wrongOf(g) });
    expect(g.view().index).toBe(1);
    g.act({ type: 'choose', optionId: correctOf(g) });
    expect(g.done).toBe(true);
  });

  test('다음 요청으로 넘어가면 문구는 사라지고 오답 카운트는 새로 센다', () => {
    const g = gift(2, 3);
    g.act({ type: 'choose', optionId: wrongOf(g) });
    g.act({ type: 'choose', optionId: correctOf(g) });
    expect(g.view().prompt).toBeNull();
    expect(g.view().options).toHaveLength(2);
  });

  test('마지막 정답에서 done, 정답은 errors를 올리지 않는다', () => {
    const g = gift(0);
    g.act({ type: 'choose', optionId: correctOf(g) });
    expect(g.done).toBe(true);
    expect(g.result()).toEqual({ errors: 0, hintUsed: false, manualAssist: false, autoAssist: false });
  });

  test('done 이후 입력은 무시', () => {
    const g = gift(0);
    g.act({ type: 'choose', optionId: 'heart' });
    g.act({ type: 'choose', optionId: 'star' });
    expect(g.result().errors).toBe(0);
  });
});

describe('gift 도움', () => {
  test('help는 오답을 모두 제거하고 manualAssist를 기록', () => {
    const g = gift(3, 2);
    g.act({ type: 'help' });
    expect(g.view().options.map((o) => o.id)).toEqual([correctOf(g)]);
    expect(g.result().manualAssist).toBe(true);
    expect(g.done).toBe(false);
  });

  test('5초 무응답: hintStage 1, hintUsed. 입력하면 stage 0으로 돌아가되 기록은 남는다', () => {
    const g = gift(1);
    g.tick(5000);
    expect(g.view().hintStage).toBe(1);
    expect(g.result().hintUsed).toBe(true);
    g.act({ type: 'choose', optionId: wrongOf(g) });
    expect(g.view().hintStage).toBe(0);
    expect(g.result().hintUsed).toBe(true);
  });

  test('10초: hintStage 2에서 정답을 가리킨다', () => {
    const g = gift(1);
    expect(g.view().hintTarget).toBeNull();
    g.tick(10000);
    expect(g.view().hintStage).toBe(2);
    expect(g.view().hintTarget).toBe(correctOf(g));
  });

  test('15초: hintStage 3, autoAssist, 오답 제거', () => {
    const g = gift(3, 2);
    g.tick(15000);
    expect(g.view().hintStage).toBe(3);
    expect(g.result().autoAssist).toBe(true);
    expect(g.view().options.map((o) => o.id)).toEqual([correctOf(g)]);
  });
});

describe('gift 시범', () => {
  test('시범 중 입력은 무시되고 errors에 잡히지 않는다. 시범이 끝나면 입력 가능', () => {
    const g = gift(0, 1, 'heart', true);
    expect(g.view().demoing).toBe(true);
    g.act({ type: 'choose', optionId: 'star' });
    g.act({ type: 'choose', optionId: 'heart' });
    expect(g.done).toBe(false);
    expect(g.result().errors).toBe(0);
    g.tick(2000);
    expect(g.view().demoing).toBe(false);
    g.act({ type: 'choose', optionId: 'heart' });
    expect(g.done).toBe(true);
  });

  test('시범 시간은 무응답 힌트로 세지 않는다', () => {
    const g = gift(1, 1, 'heart', true);
    g.tick(1400);
    expect(g.view().hintStage).toBe(0);
    g.tick(600);
    g.tick(4000);
    expect(g.view().hintStage).toBe(0);
  });
});

describe('gift 디버그', () => {
  test('debugSolution을 실행하면 끝난다', () => {
    const g = gift(3, 8);
    for (const a of g.debugSolution()) g.act(a);
    expect(g.done).toBe(true);
    expect(g.result().errors).toBe(0);
  });
});

describe('peek', () => {
  const peek = (propCount = 3, revealed = false, seed = 1) => createPeek({ seed, propCount, revealed });
  const correctId = (p: ReturnType<typeof peek>): string => {
    const sol = p.debugSolution();
    return (sol[0] as { targetId: string }).targetId;
  };

  test('소품 수만큼 나오고 정답 위치는 seed로 정해진다', () => {
    expect(peek(3).view().props).toHaveLength(3);
    const ids = new Set<string>();
    for (let s = 0; s < 30; s++) ids.add(correctId(peek(3, false, s)));
    expect(ids.size).toBeGreaterThan(1);
  });

  test('정답 소품을 누르면 500ms 열림 뒤 done', () => {
    const p = peek();
    const id = correctId(p);
    p.act({ type: 'tap', targetId: id });
    expect(p.view().opening).toBe(id);
    expect(p.done).toBe(false);
    p.tick(499);
    expect(p.done).toBe(false);
    p.tick(1);
    expect(p.done).toBe(true);
  });

  test('오답 소품은 처벌 없이 무반응이고 오류로 세지 않는다', () => {
    const p = peek();
    const wrong = p.view().props.find((x) => x.id !== correctId(p))!.id;
    p.act({ type: 'tap', targetId: wrong });
    expect(p.view().opening).toBeNull();
    expect(p.done).toBe(false);
    expect(p.result().errors).toBe(0);
  });

  test('5초 반짝임 → 10초 흔들림+60% 노출 → 15초 드러남', () => {
    const p = peek();
    const id = correctId(p);
    expect(p.view().sparkleId).toBeNull();
    p.tick(5000);
    expect(p.view().sparkleId).toBe(id);
    p.tick(5000);
    expect(p.view().shakeId).toBe(id);
    expect(p.view().friendExposure).toBeCloseTo(0.6, 2);
    p.tick(5000);
    expect(p.view().revealed).toBe(true);
    expect(p.view().friendExposure).toBe(1);
    expect(p.done).toBe(false);
    p.act({ type: 'tap', targetId: 'friend' });
    expect(p.done).toBe(true);
  });

  test('친구가 숨은 소품(hiddenId)은 처음부터 정답 소품이다', () => {
    const p = peek();
    expect(p.view().hiddenId).toBe(correctId(p));
    expect(peek(0, true).view().hiddenId).toBeNull();
  });

  test('첫 친구(revealed)는 친구를 누르면 바로 done', () => {
    const p = peek(0, true);
    expect(p.view().revealed).toBe(true);
    p.act({ type: 'tap', targetId: 'friend' });
    expect(p.done).toBe(true);
  });

  test('숨은 친구는 드러나기 전에는 friend 탭이 통하지 않는다', () => {
    const p = peek();
    p.act({ type: 'tap', targetId: 'friend' });
    expect(p.done).toBe(false);
  });

  test('help는 친구를 드러내고 manualAssist', () => {
    const p = peek();
    p.act({ type: 'help' });
    expect(p.view().revealed).toBe(true);
    expect(p.result().manualAssist).toBe(true);
  });

  test('입력하면 무응답 힌트가 처음부터 다시', () => {
    const p = peek();
    p.tick(6000);
    expect(p.view().sparkleId).not.toBeNull();
    const wrong = p.view().props.find((x) => x.id !== correctId(p))!.id;
    p.act({ type: 'tap', targetId: wrong });
    expect(p.view().sparkleId).toBeNull();
  });

  test('debugSolution을 실행하고 tick하면 끝난다', () => {
    const p = peek();
    for (const a of p.debugSolution()) p.act(a);
    p.tick(600);
    expect(p.done).toBe(true);
  });
});

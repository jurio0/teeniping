import { describe, expect, test } from 'vitest';
import {
  BUTTERFLY_SPOTS,
  DECO_ANCHORS,
  FLOWER_SPOTS,
  FRIEND_ANCHORS,
  FRIEND_STROLL,
  PATH_STONES,
  TREE_SPOTS,
  depthZ,
  entityPct,
  gardenGrowth,
  pathCenterX,
  pathHalfWidth,
  skyPhase,
} from '../../src/core/gardenScene';

describe('skyPhase', () => {
  test('아침 6시부터 낮, 17시부터 저녁, 20시부터 밤', () => {
    expect(skyPhase(5)).toBe('night');
    expect(skyPhase(6)).toBe('day');
    expect(skyPhase(12)).toBe('day');
    expect(skyPhase(16)).toBe('day');
    expect(skyPhase(17)).toBe('dusk');
    expect(skyPhase(19)).toBe('dusk');
    expect(skyPhase(20)).toBe('night');
    expect(skyPhase(0)).toBe('night');
    expect(skyPhase(23)).toBe('night');
  });

  test('하루 24시간이 낮, 저녁, 밤 순서로 한 번씩만 바뀐다', () => {
    const seq = Array.from({ length: 24 }, (_, h) => skyPhase(h));
    expect(new Set(seq)).toEqual(new Set(['day', 'dusk', 'night']));
    expect(seq.filter((p, i) => i > 0 && p !== seq[i - 1])).toHaveLength(3);
  });

  test('범위 밖 시각도 하루 안으로 접어 읽는다', () => {
    expect(skyPhase(24)).toBe(skyPhase(0));
    expect(skyPhase(30)).toBe(skyPhase(6));
    expect(skyPhase(-1)).toBe(skyPhase(23));
  });
});

describe('앵커 표', () => {
  const inScene = (a: { xPct: number; yPct: number }) => a.xPct >= 0 && a.xPct <= 100 && a.yPct >= 0 && a.yPct <= 100;

  test('친구 자리 3개, 장식 자리 6개가 모두 풍경 안에 있다', () => {
    expect(FRIEND_ANCHORS).toHaveLength(3);
    expect(DECO_ANCHORS).toHaveLength(6);
    for (const a of [...FRIEND_ANCHORS, ...DECO_ANCHORS]) expect(inScene(a)).toBe(true);
  });

  test('앞쪽(y가 큰 쪽)일수록 크게 그린다', () => {
    const all = [...FRIEND_ANCHORS, ...DECO_ANCHORS];
    for (const a of all) for (const b of all) if (a.yPct < b.yPct) expect(a.scale).toBeLessThan(b.scale);
  });

  test('겹침 순서는 y에서만 정해진다: 앞쪽이 위에 그려진다', () => {
    const all = [...FRIEND_ANCHORS, ...DECO_ANCHORS];
    for (const a of all) for (const b of all) if (a.yPct < b.yPct) expect(depthZ(a.yPct)).toBeLessThan(depthZ(b.yPct));
  });

  test('장식은 멀리와 가까이가 섞여 있고, 친구는 앞쪽 잔디에 선다', () => {
    const decoYs = DECO_ANCHORS.map((a) => a.yPct);
    expect(Math.min(...decoYs)).toBeLessThan(60);
    expect(Math.max(...decoYs)).toBeGreaterThan(70);
    for (const f of FRIEND_ANCHORS) expect(f.yPct).toBeGreaterThan(75);
  });

  test('친구는 왼쪽에서 오른쪽 순서로 선다 (인접 친구 규칙이 눈에 보이는 이웃과 같다)', () => {
    const xs = FRIEND_ANCHORS.map((a) => a.xPct);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
  });

  test('친구마다 거니는 박자가 있고 서로 달라 한꺼번에 움직이지 않는다', () => {
    expect(FRIEND_STROLL).toHaveLength(FRIEND_ANCHORS.length);
    expect(new Set(FRIEND_STROLL.map((s) => s.delayS)).size).toBe(FRIEND_STROLL.length);
  });

  test('돌길 돌멩이는 길 가운데를 따라 앞으로 갈수록 커진다', () => {
    expect(PATH_STONES.length).toBeGreaterThanOrEqual(6);
    for (const s of PATH_STONES) expect(inScene(s)).toBe(true);
    for (let i = 1; i < PATH_STONES.length; i++) {
      expect(PATH_STONES[i]!.yPct).toBeGreaterThan(PATH_STONES[i - 1]!.yPct);
      expect(PATH_STONES[i]!.scale).toBeGreaterThan(PATH_STONES[i - 1]!.scale);
    }
    for (const s of PATH_STONES) expect(Math.abs(s.xPct - pathCenterX(s.yPct))).toBeLessThan(6);
  });

  test('꽃은 돌길 위에 피지 않는다', () => {
    for (const f of FLOWER_SPOTS) {
      expect(inScene(f)).toBe(true);
      expect(Math.abs(f.xPct - pathCenterX(f.yPct))).toBeGreaterThan(pathHalfWidth(f.yPct) + 1);
    }
  });

  test('돌길은 앞에서 넓고 멀수록 좁다', () => {
    expect(pathHalfWidth(98)).toBeGreaterThan(pathHalfWidth(70));
    expect(pathHalfWidth(70)).toBeGreaterThan(pathHalfWidth(50));
  });
});

describe('gardenGrowth', () => {
  const fields = ['tier', 'flowers', 'butterflies', 'trees', 'petals', 'fireflies', 'clouds'] as const;

  test('친구가 늘수록 정원은 줄지 않고 풍성해진다', () => {
    let prev = gardenGrowth(0);
    for (let n = 1; n <= 175; n++) {
      const cur = gardenGrowth(n);
      for (const f of fields) expect(cur[f]).toBeGreaterThanOrEqual(prev[f]);
      expect(Number(cur.rainbow)).toBeGreaterThanOrEqual(Number(prev.rainbow));
      prev = cur;
    }
  });

  test('처음과 끝은 분명히 다르다: 친구 0명보다 175명이 꽃도 나비도 나무도 많다', () => {
    const a = gardenGrowth(0);
    const b = gardenGrowth(175);
    expect(a.tier).toBe(0);
    expect(b.tier).toBe(5);
    expect(b.flowers).toBeGreaterThan(a.flowers);
    expect(b.butterflies).toBeGreaterThan(a.butterflies);
    expect(b.trees).toBeGreaterThan(a.trees);
  });

  test('단계는 0부터 5까지 모두 도달할 수 있다', () => {
    const tiers = new Set(Array.from({ length: 176 }, (_, n) => gardenGrowth(n).tier));
    expect([...tiers].sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  test('첫 친구를 만나면 바로 정원이 달라진다', () => {
    expect(gardenGrowth(1).tier).toBeGreaterThan(gardenGrowth(0).tier);
  });

  test('이상한 값(음수, 소수, NaN, 아주 큰 수)에도 안전하다', () => {
    expect(gardenGrowth(-5)).toEqual(gardenGrowth(0));
    expect(gardenGrowth(Number.NaN)).toEqual(gardenGrowth(0));
    expect(gardenGrowth(2.9)).toEqual(gardenGrowth(2));
    expect(gardenGrowth(10_000)).toEqual(gardenGrowth(175));
  });

  test('가장 풍성한 정원도 풍경에 준비된 자리 수를 넘지 않는다', () => {
    const max = gardenGrowth(175);
    expect(max.flowers).toBeLessThanOrEqual(FLOWER_SPOTS.length);
    expect(max.trees).toBeLessThanOrEqual(TREE_SPOTS.length);
    expect(max.butterflies).toBeLessThanOrEqual(BUTTERFLY_SPOTS.length);
  });
});

describe('그림 크기', () => {
  test('앞쪽(큰 scale)일수록 크고, 그림 종류마다 기준 크기가 있다', () => {
    expect(entityPct('friend', 1)).toBeGreaterThan(entityPct('friend', 0.6));
    expect(entityPct('tree', 1)).toBeGreaterThan(entityPct('flower', 1));
  });
});

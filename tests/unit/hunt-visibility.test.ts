import { describe, expect, test } from 'vitest';
import { HUNT_GEOMETRY, HUNT_LEVELS } from '../../src/core/hunt/config';
import { tapFeedback, visibilityAt } from '../../src/core/hunt/visibility';
import type { HuntLevel } from '../../src/core/hunt/types';

const LEVELS: HuntLevel[] = [1, 2, 3, 4];

describe('visibilityAt: 보이는지', () => {
  test('시야 밖이면 보이지 않는다', () => {
    expect(visibilityAt(1, 1, false, 0).visible).toBe(false);
  });
  test('보이는 최대 거리 경계: 1단계 8m까지 보이고 그 너머는 안 보인다', () => {
    expect(visibilityAt(1, 8, true, 0).visible).toBe(true);
    expect(visibilityAt(1, 8.01, true, 0).visible).toBe(false);
  });
  test('4단계는 3m 안에서만 보인다', () => {
    expect(visibilityAt(4, 3, true, 0).visible).toBe(true);
    expect(visibilityAt(4, 3.01, true, 0).visible).toBe(false);
  });
  test.each(LEVELS)('단계 %i: 보이는 최대 거리가 표와 같다', (l) => {
    const v = HUNT_LEVELS[l].visibleM;
    expect(visibilityAt(l, v, true, 0).visible).toBe(true);
    expect(visibilityAt(l, v + 0.01, true, 0).visible).toBe(false);
  });
});

describe('visibilityAt: 크기와 모습', () => {
  test('보이는 최대 거리에서 farScale(0.5), 1.5m 이내에서 1.0', () => {
    expect(visibilityAt(1, 8, true, 0).scale).toBeCloseTo(HUNT_GEOMETRY.farScale, 6);
    expect(visibilityAt(1, 1.5, true, 0).scale).toBeCloseTo(1, 6);
    expect(visibilityAt(1, 0.3, true, 0).scale).toBeCloseTo(1, 6);
  });
  test('멀수록 작다 (단조 증가: 가까워지면 커진다)', () => {
    for (const l of LEVELS) {
      let prev = 0;
      for (let d = HUNT_LEVELS[l].visibleM; d >= 0.2; d -= 0.1) {
        const s = visibilityAt(l, d, true, 0).scale;
        expect(s).toBeGreaterThanOrEqual(prev - 1e-9);
        prev = s;
      }
    }
  });
  test('1.5m 이내에서만 친구 모습, 그 밖은 반짝이', () => {
    expect(visibilityAt(1, 1.5, true, 0).form).toBe('friend');
    expect(visibilityAt(1, 1.51, true, 0).form).toBe('sparkle');
  });
  test('후광은 반짝이일 때만, 그리고 단계가 허용할 때만 (3단계부터 후광 없음)', () => {
    expect(visibilityAt(1, 5, true, 0).halo).toBe(true);
    expect(visibilityAt(1, 1, true, 0).halo).toBe(false); // 친구 모습일 때는 후광 대신 모습
    expect(visibilityAt(2, 5, true, 0).halo).toBe(true);
    expect(visibilityAt(3, 3, true, 0).halo).toBe(false);
    expect(visibilityAt(4, 3, true, 0).halo).toBe(false);
  });
  test('후광 불투명도는 단계 값에 비례한다 (1단계 > 2단계 > 3단계=0)', () => {
    const o1 = visibilityAt(1, 5, true, 0).haloOpacity;
    const o2 = visibilityAt(2, 5, true, 0).haloOpacity;
    const o3 = visibilityAt(3, 3, true, 0).haloOpacity;
    expect(o1).toBeGreaterThan(o2);
    expect(o2).toBeGreaterThan(0);
    expect(o3).toBe(0);
  });
});

describe('visibilityAt: 도움 (보상에는 영향 없고 시각만 변한다)', () => {
  test('도움 2회는 도움 0회보다 후광이 진하고 크기도 크다', () => {
    const a = visibilityAt(3, 3, true, 0);
    const b = visibilityAt(3, 3, true, 2);
    expect(b.haloOpacity).toBeGreaterThan(a.haloOpacity);
    expect(b.scale).toBeGreaterThan(a.scale);
  });
  test('도움 2회는 후광이 없는 단계(3·4)에서도 멀리서 눈에 띄게 한다', () => {
    expect(visibilityAt(4, 3, true, 2).halo).toBe(true);
    expect(visibilityAt(4, 3, true, 0).halo).toBe(false);
  });
  test('도움 1회는 크기·후광을 바꾸지 않는다 (1회는 화살표/발자국용)', () => {
    expect(visibilityAt(2, 5, true, 1)).toEqual(visibilityAt(2, 5, true, 0));
  });
  test('도움을 받아도 보이는 최대 거리는 늘어나지 않는다 (탭 가능 거리도 불변)', () => {
    expect(visibilityAt(4, 3.01, true, 2).visible).toBe(false);
    expect(visibilityAt(4, 1.51, true, 2).tappable).toBe(false);
  });
});

describe('visibilityAt: 탭 가능 거리 (Review Focus 2: 제자리에서 돌며 누르기 방지)', () => {
  test.each(LEVELS)('단계 %i: 탭 가능 거리 경계', (l) => {
    const t = HUNT_LEVELS[l].tapM;
    expect(visibilityAt(l, t, true, 0).tappable).toBe(true);
    expect(visibilityAt(l, t + 0.01, true, 0).tappable).toBe(false);
  });
  test('1단계 3.0m까지, 4단계 1.5m까지만 누를 수 있다', () => {
    expect(visibilityAt(1, 3.0, true, 0).tappable).toBe(true);
    expect(visibilityAt(1, 3.01, true, 0).tappable).toBe(false);
    expect(visibilityAt(4, 1.5, true, 0).tappable).toBe(true);
    expect(visibilityAt(4, 1.51, true, 0).tappable).toBe(false);
  });
  test('시야 밖이면 가까워도 누를 수 없다', () => {
    expect(visibilityAt(1, 0.5, false, 0).tappable).toBe(false);
  });
  test('속성: 모든 단계·거리·도움 조합에서 tappable이면 visible이다', () => {
    for (const l of LEVELS)
      for (const inView of [true, false])
        for (const help of [0, 1, 2] as const)
          for (let d = 0; d <= 12; d += 0.05) {
            const v = visibilityAt(l, d, inView, help);
            if (v.tappable) expect(v.visible).toBe(true);
          }
  });
  test('속성: scale은 항상 0..1 범위이고 NaN이 아니다', () => {
    for (const l of LEVELS)
      for (const help of [0, 1, 2] as const)
        for (let d = 0; d <= 12; d += 0.05) {
          const s = visibilityAt(l, d, true, help).scale;
          expect(Number.isFinite(s)).toBe(true);
          expect(s).toBeGreaterThanOrEqual(0);
          expect(s).toBeLessThanOrEqual(1);
        }
  });
  test('거리 0과 음수 같은 이상 값도 던지지 않는다', () => {
    expect(() => visibilityAt(1, 0, true, 0)).not.toThrow();
    expect(() => visibilityAt(1, -1, true, 0)).not.toThrow();
    expect(() => visibilityAt(1, NaN, true, 0)).not.toThrow();
    expect(visibilityAt(1, NaN, true, 0).visible).toBe(false);
  });
});

describe('tapFeedback', () => {
  test('탭 가능 거리 안이면 found', () => {
    expect(tapFeedback(1, 3.0)).toBe('found');
    expect(tapFeedback(4, 1.5)).toBe('found');
  });
  test('보이지만 멀면 too-far (벌이 아니라 "더 가까이")', () => {
    expect(tapFeedback(1, 3.01)).toBe('too-far');
    expect(tapFeedback(1, 8)).toBe('too-far');
    expect(tapFeedback(4, 2)).toBe('too-far');
  });
  test('보이는 거리 밖이면 not-visible', () => {
    expect(tapFeedback(1, 8.01)).toBe('not-visible');
    expect(tapFeedback(4, 3.01)).toBe('not-visible');
  });
  test('이상 값은 not-visible', () => {
    expect(tapFeedback(1, NaN)).toBe('not-visible');
  });
});

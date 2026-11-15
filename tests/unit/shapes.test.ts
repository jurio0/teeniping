import { describe, expect, test } from 'vitest';
import { createHeartDraw, heartPoints } from '../../src/core/minigames/heartDraw';
import { SHAPE_IDS, SHAPE_NAME_KO, shapePoints, type ShapeId } from '../../src/core/minigames/shapes';
import { HEART_DRAW } from '../../src/core/config';
import type { MiniAction } from '../../src/core/minigames/types';

const N = HEART_DRAW.samples;
type P = { x: number; y: number };
const range = (a: number, b: number): number[] => Array.from({ length: b - a }, (_, i) => a + i);

/** 점 목록을 그리기 입력으로 (start → move… → end) */
function strokeOf(points: P[]): MiniAction[] {
  return points.map((p, k) => ({ type: 'draw' as const, x: p.x, y: p.y, phase: k === 0 ? ('start' as const) : k === points.length - 1 ? ('end' as const) : ('move' as const) }));
}
/** 두 점 사이를 촘촘히 걷는 선 (손가락이 직선으로 쓱 지나가는 것) */
function segment(a: P, b: P, steps = 160): P[] {
  return Array.from({ length: steps + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps }));
}
const run = (s: ReturnType<typeof createHeartDraw>, acts: MiniAction[]): void => acts.forEach((a) => s.act(a));
function bounds(pts: P[]) {
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

/** 중심에서 선까지의 거리가 뚜렷하게 솟은 곳(봉우리)의 수. 별·꽃·해님·왕관이 "그 모양"인지 가르는 데 쓴다 */
function radialPeaks(pts: P[], prominence: number, win = 8): number {
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length, cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  const r = pts.map((p) => Math.hypot(p.x - cx, p.y - cy));
  const n = r.length;
  let peaks = 0;
  for (let i = 0; i < n; i++) {
    // 앞뒤 win칸 이웃 가운데 가장 큰 값이면서, 같은 구간의 가장 작은 값보다 prominence 이상 높으면 봉우리
    let isMax = true, lo = Infinity;
    for (let k = -win; k <= win; k++) {
      const v = r[(i + k + n) % n]!;
      if (v > r[i]!) isMax = false;
      lo = Math.min(lo, v);
    }
    if (isMax && r[i]! - lo >= prominence) peaks++;
  }
  return peaks;
}

describe('모양 정체성: 알아볼 수 있는 특징이 점열에 있다', () => {
  const pts = (id: ShapeId): P[] => shapePoints(id, N);
  test('별은 꼭짓점 5개', () => expect(radialPeaks(pts('star'), 0.1)).toBe(5));
  test('꽃은 꽃잎 5장', () => expect(radialPeaks(pts('flower'), 0.05)).toBe(5));
  test('해님은 빛살 12개', () => expect(radialPeaks(pts('sun'), 0.05, 3)).toBe(12));
  test('하트·물방울·풍선·사과는 별처럼 뾰족한 봉우리가 5개씩 있지 않다 (별/꽃과 구별)', () => {
    for (const id of ['heart', 'drop', 'balloon', 'apple'] as const) expect(radialPeaks(pts(id), 0.1)).toBeLessThan(5);
  });
  test('왕관은 위쪽에 뾰족한 봉우리 3개', () => {
    const p = pts('crown');
    const topPeaks = p.filter((q, i) => {
      const a = p[(i + 95) % 96]!, b = p[(i + 1) % 96]!;
      return q.y < a.y && q.y < b.y && q.y < 0.45; // 위로 솟은 국소 최댓값(화면은 y가 작을수록 위)
    }).length;
    expect(topPeaks).toBe(3);
  });
  test('초승달은 오목하다: 중심이 모양 바깥에 있다 (원이 아니다)', () => {
    const p = pts('moon');
    const cx = p.reduce((s, q) => s + q.x, 0) / p.length, cy = p.reduce((s, q) => s + q.y, 0) / p.length;
    const inside = (x: number, y: number) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i]!, b = p[j]!; if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c; } return c; };
    expect(inside(cx, cy)).toBe(false);
  });
  test('물고기는 한쪽 끝이 갈라진 꼬리를 가진다 (오른쪽 끝에 오목한 홈)', () => {
    const p = pts('fish');
    const rightMost = Math.max(...p.map((q) => q.x));
    const tail = p.filter((q) => q.x > rightMost - 0.12);
    expect(tail.length).toBeGreaterThan(4);
    // 꼬리 구간에서 y가 위·아래로 갈라져 있고(가운데 비어 있고), 가운데 높이의 점은 꼬리 끝보다 왼쪽에 있다
    const mid = p.filter((q) => Math.abs(q.y - 0.5) < 0.04);
    expect(Math.max(...mid.map((q) => q.x))).toBeLessThan(rightMost - 0.05);
  });
});

describe('shapePoints: 모양 16종 공통 검사', () => {
  test('모양은 정확히 16종이고 이름이 모두 다른 한국어다', () => {
    expect(SHAPE_IDS).toHaveLength(16);
    expect(new Set(SHAPE_IDS).size).toBe(16);
    const names = SHAPE_IDS.map((id) => SHAPE_NAME_KO[id]);
    expect(new Set(names).size).toBe(16);
    for (const n of names) expect(n).toMatch(/^[가-힣]+$/);
  });
  test('heartPoints는 shapePoints("heart")와 같다 (기존 호출부 호환)', () => {
    expect(heartPoints(N)).toEqual(shapePoints('heart', N));
  });
  test('16종의 점열은 서로 구별된다 (같은 모양이 복사되어 있지 않다)', () => {
    for (let i = 0; i < SHAPE_IDS.length; i++)
      for (let j = i + 1; j < SHAPE_IDS.length; j++) {
        const a = shapePoints(SHAPE_IDS[i]!, N), b = shapePoints(SHAPE_IDS[j]!, N);
        const mean = a.reduce((s, p, k) => s + Math.hypot(p.x - b[k]!.x, p.y - b[k]!.y), 0) / N;
        expect(mean, `${SHAPE_IDS[i]} vs ${SHAPE_IDS[j]}`).toBeGreaterThan(0.03);
      }
  });
  test('반환 배열을 바꿔도 다음 호출에 영향이 없다 (캐시 오염 방지)', () => {
    const a = shapePoints('star', N);
    const before = JSON.stringify(a);
    a[0]!.x = 99;
    a.length = 3;
    expect(JSON.stringify(shapePoints('star', N))).toBe(before);
  });

  describe.each(SHAPE_IDS)('%s', (id: ShapeId) => {
    const pts = shapePoints(id, N);
    const trace = (order: number[], wobble = 0): MiniAction[] =>
      strokeOf(order.map((i, k) => ({ x: pts[i]!.x + (k % 2 === 0 ? 1 : -1) * wobble, y: pts[i]!.y + (k % 3 === 0 ? 1 : -1) * wobble })));

    test('점 96개, 모두 0~1 안, 서로 다른 점', () => {
      expect(pts).toHaveLength(N);
      for (const p of pts) for (const v of [p.x, p.y]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
      expect(new Set(pts.map((p) => `${p.x.toFixed(4)},${p.y.toFixed(4)}`)).size).toBe(N);
    });
    test('점이 선 위에 균등하게 놓인다: 이웃 점 사이 직선 거리의 합이 둘레와 거의 같고, 꺾이는 곳 말고는 간격이 고르다', () => {
      // 꺾이는 꼭짓점(별·왕관·보석)에서는 이웃한 두 점의 직선 거리가 호 길이보다 짧아진다. 그래서 "모든 간격의 최대/최소"가 아니라
      // 간격이 중앙값의 절반 아래로 떨어지는 점이 몇 개뿐인지(꼭짓점 몇 곳)로 잰다.
      const d = pts.map((p, i) => Math.hypot(p.x - pts[(i + 1) % N]!.x, p.y - pts[(i + 1) % N]!.y));
      const sorted = [...d].sort((a, b) => a - b);
      const median = sorted[N >> 1]!;
      expect(Math.max(...d)).toBeLessThan(median * 1.6); // 늘어난 구간이 없다 (진행이 한 번에 크게 뛰지 않는다)
      expect(d.filter((v) => v < median * 0.5).length).toBeLessThanOrEqual(6); // 꺾임으로 짧아진 점은 꼭짓점 몇 곳뿐
      expect(Math.min(...d)).toBeGreaterThan(median * 0.25);
    });
    test('모양이 상자를 채운다 (큰 쪽 ≥ 0.8, 작은 쪽 ≥ 0.4)', () => {
      const b = bounds(pts);
      const w = b.maxX - b.minX, h = b.maxY - b.minY;
      expect(Math.max(w, h)).toBeGreaterThanOrEqual(0.8);
      expect(Math.min(w, h)).toBeGreaterThanOrEqual(0.4);
    });
    test.each([0, 24, 48, 71])('인덱스 %i에서 시작해 정방향으로 한 바퀴 그리면 완성', (start) => {
      const s = createHeartDraw({ shape: id });
      run(s, trace([...range(start, N), ...range(0, start)]));
      expect(s.done).toBe(true);
      expect(s.result().errors).toBe(0);
    });
    test.each([0, 24, 48, 71])('인덱스 %i에서 시작해 역방향으로 한 바퀴 그려도 완성', (start) => {
      const s = createHeartDraw({ shape: id });
      run(s, trace([...range(0, start + 1).reverse(), ...range(start + 1, N).reverse()]));
      expect(s.done).toBe(true);
    });
    test('손이 흔들려도(매번 ±0.05) 따라가면 완성', () => {
      const s = createHeartDraw({ shape: id });
      run(s, trace(range(0, N), 0.05));
      expect(s.done).toBe(true);
    });
    test('반경의 3배 밖에서 따라 그으면 진행되지 않는다', () => {
      const s = createHeartDraw({ shape: id });
      // 모양의 중심에서 바깥으로 밀어낸 점들
      const c = { x: (bounds(pts).minX + bounds(pts).maxX) / 2, y: (bounds(pts).minY + bounds(pts).maxY) / 2 };
      const far = pts.map((p) => {
        const dx = p.x - c.x, dy = p.y - c.y, len = Math.hypot(dx, dy) || 1;
        return { x: p.x + (dx / len) * HEART_DRAW.toleranceRatio * 3, y: p.y + (dy / len) * HEART_DRAW.toleranceRatio * 3 };
      });
      run(s, strokeOf(far));
      expect(s.view().progress).toBeLessThan(0.3);
    });
    test('지름길 금지: 모양을 가로지르는 직선(가로·세로·두 대각선)을 그어도 완성되지 않는다 (Review Focus 1)', () => {
      const b = bounds(pts);
      const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
      const lines: [string, P, P][] = [
        ['가로', { x: b.minX, y: cy }, { x: b.maxX, y: cy }],
        ['세로', { x: cx, y: b.minY }, { x: cx, y: b.maxY }],
        ['대각선1', { x: b.minX, y: b.minY }, { x: b.maxX, y: b.maxY }],
        ['대각선2', { x: b.maxX, y: b.minY }, { x: b.minX, y: b.maxY }],
      ];
      for (const [name, from, to] of lines) {
        const s = createHeartDraw({ shape: id });
        run(s, strokeOf(segment(from, to)));
        expect(s.done, `${id} ${name}`).toBe(false);
        expect(s.view().progress, `${id} ${name}`).toBeLessThan(HEART_DRAW.completeRatio);
      }
    });
    test('지름길 금지: 모양의 안쪽 절반을 지나는 지그재그 낙서로도 완성되지 않는다', () => {
      // 모양 안을 가로세로로 번갈아 오가며 칠하는 낙서. 선 가까이를 가끔 스치더라도 85%를 넘지 못해야 한다.
      const b = bounds(pts);
      const w = b.maxX - b.minX, h = b.maxY - b.minY;
      const inner: P[] = [];
      for (let r = 0; r < 6; r++) {
        const y = b.minY + h * (0.3 + 0.08 * r);
        const [x0, x1] = r % 2 === 0 ? [b.minX + w * 0.3, b.maxX - w * 0.3] : [b.maxX - w * 0.3, b.minX + w * 0.3];
        inner.push(...segment({ x: x0, y }, { x: x1, y }, 60));
      }
      const s = createHeartDraw({ shape: id });
      run(s, strokeOf(inner));
      expect(s.done).toBe(false);
      expect(s.view().progress).toBeLessThan(HEART_DRAW.completeRatio);
    });
    test('가운데를 지나는 곧은 선 하나(가로·세로)로는 완성 근처에도 못 간다 (진행 < 0.7)', () => {
      // 곧은 선이 모양의 한쪽 호와 나란히 달리는 모양(초승달의 세로선)은 그 호 하나를 따라가는 셈이라 절반을 넘을 수 있다.
      // 그래도 완성(0.85)에서는 멀어야 한다: 반대편 호까지 덮을 수는 없다.
      const b = bounds(pts);
      const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
      for (const [from, to] of [
        [{ x: b.minX, y: cy }, { x: b.maxX, y: cy }],
        [{ x: cx, y: b.minY }, { x: cx, y: b.maxY }],
      ] as [P, P][]) {
        const s = createHeartDraw({ shape: id });
        run(s, strokeOf(segment(from, to)));
        expect(s.view().progress).toBeLessThan(0.7);
      }
    });
    test('선이 서로 너무 가깝지 않다: 호로 12칸 이상 떨어진 선끼리는 허용 반경의 1.3배 이상 떨어져 있다 (가는 모양은 한 번에 두 쪽을 덮는다)', () => {
      const need = HEART_DRAW.toleranceRatio * 1.3;
      let close = 0;
      for (let i = 0; i < N; i++)
        for (let j = i + 1; j < N; j++) {
          const arc = Math.min(j - i, N - (j - i));
          if (arc < 12) continue;
          if (Math.hypot(pts[i]!.x - pts[j]!.x, pts[i]!.y - pts[j]!.y) < need) close++;
        }
      // 뾰족한 끝점(초승달 끝, 잎 끝, 하트 아래)에서 두 선이 만나는 곳은 예외다: 가까운 쌍이 전체의 4% 이하
      expect(close / ((N * (N - 1)) / 2)).toBeLessThan(0.04);
    });
    test('debugSolution을 그대로 넣으면 끝난다', () => {
      const s = createHeartDraw({ shape: id });
      run(s, s.debugSolution());
      expect(s.done).toBe(true);
    });
  });
});

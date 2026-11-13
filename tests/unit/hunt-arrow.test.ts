import { describe, expect, test } from 'vitest';
import { arrowFor } from '../../src/core/hunt/arrow';

const vp = { width: 390, height: 844 };
const base = { viewport: vp, distM: 4.2 };
/** NDC: x 오른쪽 +, y 위쪽 +. 시야 안은 |x|,|y| ≤ 1 */
const ndc = (x: number, y: number, z = 0.5) => ({ x, y, z });
const rot = (a: ReturnType<typeof arrowFor>): number => ((a.rotationDeg % 360) + 360) % 360;

describe('시야 안에서는 화살표가 없다', () => {
  test('화면 중앙·가장자리 안쪽', () => {
    expect(arrowFor({ ...base, ndc: ndc(0, 0), behind: false }).show).toBe(false);
    expect(arrowFor({ ...base, ndc: ndc(0.9, -0.9), behind: false }).show).toBe(false);
    expect(arrowFor({ ...base, ndc: ndc(1, 1), behind: false }).show).toBe(false);
  });
  test('시야 밖(|x|>1)이면 표시', () => {
    expect(arrowFor({ ...base, ndc: ndc(1.2, 0), behind: false }).show).toBe(true);
  });
});

describe('방향과 위치', () => {
  test('오른쪽 밖 → 화면 오른쪽 가장자리, 회전 0°에 가까움', () => {
    const a = arrowFor({ ...base, ndc: ndc(3, 0), behind: false });
    expect(a.xPx).toBeCloseTo(vp.width - 56, 0);
    expect(a.yPx).toBeGreaterThan(0);
    expect(rot(a)).toBeCloseTo(0, 0);
  });
  test('왼쪽 밖 → 왼쪽 가장자리, 회전 180°', () => {
    const a = arrowFor({ ...base, ndc: ndc(-3, 0), behind: false });
    expect(a.xPx).toBeCloseTo(56, 0);
    expect(rot(a)).toBeCloseTo(180, 0);
  });
  test('위쪽 밖 → 위 가장자리, 회전 270°(화면 위쪽)', () => {
    const a = arrowFor({ ...base, ndc: ndc(0, 3), behind: false });
    expect(a.yPx).toBeCloseTo(56, 0);
    expect(rot(a)).toBeCloseTo(270, 0);
  });
  test('아래쪽 밖 → 아래 버튼 영역(reservedBottomPx)을 가리지 않는다', () => {
    const a = arrowFor({ ...base, ndc: ndc(0, -3), behind: false });
    expect(a.yPx).toBeLessThanOrEqual(vp.height - 120);
    expect(rot(a)).toBeCloseTo(90, 0);
  });
  test('reservedBottomPx를 바꾸면 그만큼 위에서 멈춘다', () => {
    const a = arrowFor({ ...base, ndc: ndc(0, -3), behind: false, reservedBottomPx: 260 });
    expect(a.yPx).toBeLessThanOrEqual(vp.height - 260);
  });
  test('대각선(오른쪽 위)도 화면 안에 들어오고 회전은 위-오른쪽', () => {
    const a = arrowFor({ ...base, ndc: ndc(4, 4), behind: false });
    expect(a.xPx).toBeGreaterThanOrEqual(0);
    expect(a.xPx).toBeLessThanOrEqual(vp.width);
    expect(a.yPx).toBeGreaterThanOrEqual(0);
    expect(a.yPx).toBeLessThanOrEqual(vp.height);
    expect(rot(a)).toBeGreaterThan(270);
    expect(rot(a)).toBeLessThan(360);
  });
});

describe('뒤쪽 친구: 돌아야 할 쪽을 가리킨다', () => {
  test('뒤-오른쪽이면 오른쪽, 뒤-왼쪽이면 왼쪽', () => {
    // 카메라 뒤에서는 투영이 좌우 반전되므로, 컨트롤러가 준 ndc.x가 양수면 실제로는 왼쪽 뒤다.
    const right = arrowFor({ ...base, ndc: ndc(-0.4, 0.1, 1.2), behind: true });
    const left = arrowFor({ ...base, ndc: ndc(0.4, 0.1, 1.2), behind: true });
    expect(right.show).toBe(true);
    expect(right.xPx).toBeGreaterThan(vp.width / 2);
    expect(left.xPx).toBeLessThan(vp.width / 2);
  });
  test('바로 뒤(중앙 뒤)도 NaN 없이 표시되고 화면 안에 있다', () => {
    const a = arrowFor({ ...base, ndc: ndc(0, 0, 1.5), behind: true });
    expect(a.show).toBe(true);
    for (const v of [a.xPx, a.yPx, a.rotationDeg]) expect(Number.isFinite(v)).toBe(true);
    expect(a.xPx).toBeGreaterThanOrEqual(0);
    expect(a.xPx).toBeLessThanOrEqual(vp.width);
  });
  test('뒤쪽은 시야 안 좌표여도 항상 표시', () => {
    expect(arrowFor({ ...base, ndc: ndc(0.1, 0.1, 1.5), behind: true }).show).toBe(true);
  });
});

describe('안전성', () => {
  test('거리는 그대로 전달된다', () => {
    expect(arrowFor({ ...base, ndc: ndc(3, 0), behind: false }).distM).toBe(4.2);
  });
  test('작은 화면(360×740)에서도 항상 화면 안', () => {
    const small = { width: 360, height: 740 };
    for (let a = 0; a < 360; a += 15) {
      const x = Math.cos((a * Math.PI) / 180) * 5;
      const y = Math.sin((a * Math.PI) / 180) * 5;
      const r = arrowFor({ ndc: ndc(x, y), behind: false, distM: 2, viewport: small });
      expect(r.show).toBe(true);
      expect(r.xPx).toBeGreaterThanOrEqual(0);
      expect(r.xPx).toBeLessThanOrEqual(small.width);
      expect(r.yPx).toBeGreaterThanOrEqual(0);
      expect(r.yPx).toBeLessThanOrEqual(small.height - 120);
    }
  });
  test('속성: 모든 방향·앞뒤에서 좌표가 유한하고 화면 안이다', () => {
    for (const behind of [false, true])
      for (let a = 0; a < 360; a += 7)
        for (const mag of [0.001, 1.01, 2, 50]) {
          const r = arrowFor({ ...base, ndc: ndc(Math.cos((a * Math.PI) / 180) * mag, Math.sin((a * Math.PI) / 180) * mag, behind ? 1.4 : 0.5), behind });
          if (!r.show) continue;
          expect(Number.isFinite(r.xPx) && Number.isFinite(r.yPx) && Number.isFinite(r.rotationDeg)).toBe(true);
          expect(r.xPx).toBeGreaterThanOrEqual(0);
          expect(r.xPx).toBeLessThanOrEqual(vp.width);
          expect(r.yPx).toBeGreaterThanOrEqual(0);
          expect(r.yPx).toBeLessThanOrEqual(vp.height);
        }
  });
  test('NaN 입력은 표시하지 않는다', () => {
    expect(arrowFor({ ...base, ndc: ndc(NaN, 0), behind: false }).show).toBe(false);
  });
});

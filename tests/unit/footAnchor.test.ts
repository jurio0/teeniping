import { describe, expect, test } from 'vitest';
import { footAnchoredCenter } from '../../src/xr/footAnchor';

describe('footAnchoredCenter (발이 바닥 위 lift에 오는 평면 중심 좌표)', () => {
  test('발이 이미지 맨 아래(footPivot.y=1)면 중심은 lift + h/2', () => {
    const c = footAnchoredCenter({ w: 0.2, h: 0.2, footPivot: [0.5, 1] }, 0.01, 0);
    expect(c.y).toBeCloseTo(0.01 + 0.1, 8);
    expect(c.x).toBeCloseTo(0, 8);
  });
  test('발이 이미지 아래에서 10% 위(footPivot.y=0.9)면 그만큼 평면을 내린다', () => {
    const c = footAnchoredCenter({ w: 0.2, h: 0.2, footPivot: [0.5, 0.9] }, 0.01, 0);
    // 발의 월드 y = center.y - h/2 + (1-0.9)*h = lift  →  center.y = lift + h/2 - 0.1*h
    expect(c.y).toBeCloseTo(0.01 + 0.1 - 0.02, 8);
  });
  test('발이 이미지 중앙에서 벗어난 footPivot.x면 발이 무대 중심선(x)에 오도록 옮긴다', () => {
    const c = footAnchoredCenter({ w: 0.2, h: 0.2, footPivot: [0.7, 1] }, 0.01, 0);
    expect(c.x).toBeCloseTo(-(0.7 - 0.5) * 0.2, 8);
  });
  test('무대 가로 오프셋(sideM)을 더한다', () => {
    const c = footAnchoredCenter({ w: 0.2, h: 0.2, footPivot: [0.5, 1] }, 0.01, 0.1);
    expect(c.x).toBeCloseTo(0.1, 8);
  });
  test('발 위치를 다시 계산하면 항상 lift', () => {
    for (const fy of [0.6, 0.75, 0.89, 1]) {
      const d = { w: 0.15, h: 0.25, footPivot: [0.5, fy] as [number, number] };
      const c = footAnchoredCenter(d, 0.01, 0);
      const footY = c.y - d.h / 2 + (1 - fy) * d.h;
      expect(footY).toBeCloseTo(0.01, 8);
    }
  });
});

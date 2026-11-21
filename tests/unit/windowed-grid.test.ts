import { describe, expect, test } from 'vitest';
import { windowRows } from '../../src/ui/useWindowedGrid';

const base = { itemCount: 44, columns: 4, rowHeight: 112, gap: 8, viewportHeight: 500, overscanRows: 2 };

describe('windowRows — 스크롤 위치에서 그릴 행', () => {
  test('총 높이는 스크롤 위치와 상관없이 일정하다 (행 수 × (행 높이+간격) − 마지막 간격)', () => {
    const total = Math.ceil(44 / 4) * (112 + 8) - 8;
    for (const scrollTop of [0, 100, 777, 99999, -50]) expect(windowRows({ ...base, scrollTop }).totalHeight).toBe(total);
  });
  test('맨 위에서는 보이는 행 + 여유 행만 그린다', () => {
    const w = windowRows({ ...base, scrollTop: 0 });
    expect(w.firstRow).toBe(0);
    // 500px / 120 = 4.17 → 보이는 행 0..4, 여유 2행 → 마지막 6
    expect(w.lastRow).toBe(6);
    expect(w.firstIndex).toBe(0);
    expect(w.lastIndex).toBe(7 * 4 - 1);
    expect(w.offsetTop).toBe(0);
  });
  test('중간으로 스크롤하면 위아래 여유 2행을 두고 그리며 offsetTop이 첫 행의 위치다', () => {
    const w = windowRows({ ...base, scrollTop: 600 });
    // 600/120 = 5행째가 맨 위 → 여유 2 → 3행부터
    expect(w.firstRow).toBe(3);
    expect(w.offsetTop).toBe(3 * 120);
    expect(w.lastRow).toBeGreaterThanOrEqual(Math.floor((600 + 500) / 120));
  });
  test('맨 아래를 넘어 스크롤해도 마지막 행까지만 그린다', () => {
    const w = windowRows({ ...base, scrollTop: 1_000_000 });
    expect(w.lastRow).toBe(Math.ceil(44 / 4) - 1);
    expect(w.lastIndex).toBe(43);
    expect(w.firstRow).toBeLessThanOrEqual(w.lastRow);
  });
  test('그리는 칸 수는 항목이 아무리 많아도 상한이 있다 (한 화면 + 여유)', () => {
    const big = windowRows({ ...base, itemCount: 5000, scrollTop: 40_000 });
    expect(big.lastIndex - big.firstIndex + 1).toBeLessThanOrEqual((Math.ceil(500 / 120) + 1 + 2 * 2) * 4);
  });
  test('빈 목록은 아무것도 그리지 않고 높이 0이다', () => {
    const w = windowRows({ ...base, itemCount: 0, scrollTop: 0 });
    expect(w.totalHeight).toBe(0);
    expect(w.lastIndex).toBeLessThan(w.firstIndex);
  });
  test('보이는 영역 높이가 0이어도 던지지 않고 최소 여유 행은 그린다 (아직 크기를 못 잰 첫 렌더)', () => {
    const w = windowRows({ ...base, viewportHeight: 0, scrollTop: 0 });
    expect(w.lastIndex).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(w.totalHeight)).toBe(true);
  });
  test('이상한 입력(NaN, 음수, 열 0)에서도 던지지 않고 유한한 값을 돌려준다', () => {
    for (const bad of [{ scrollTop: NaN }, { viewportHeight: NaN }, { columns: 0 }, { rowHeight: 0 }, { itemCount: -5 }, { gap: -3 }, { overscanRows: -1 }]) {
      const w = windowRows({ ...base, scrollTop: 0, ...bad });
      for (const v of [w.firstIndex, w.lastIndex, w.firstRow, w.lastRow, w.offsetTop, w.totalHeight]) expect(Number.isFinite(v), JSON.stringify(bad)).toBe(true);
    }
  });
  test('마지막 행이 덜 찬 경우(44칸·4열은 딱 맞고, 43칸은 마지막 행 3칸) 인덱스가 항목 수를 넘지 않는다', () => {
    const w = windowRows({ ...base, itemCount: 43, scrollTop: 1_000_000 });
    expect(w.lastIndex).toBe(42);
  });
  test('칸이 한 행보다 적으면 한 행만이다', () => {
    const w = windowRows({ ...base, itemCount: 3, scrollTop: 0 });
    expect([w.firstIndex, w.lastIndex]).toEqual([0, 2]);
    expect(w.totalHeight).toBe(112);
  });
});

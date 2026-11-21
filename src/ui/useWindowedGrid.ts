import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

export interface WindowArgs {
  itemCount: number;
  columns: number;
  rowHeight: number;
  gap: number;
  scrollTop: number;
  viewportHeight: number;
  /** 보이는 행 위아래로 더 그리는 행 수 */
  overscanRows: number;
}
export interface WindowResult {
  firstRow: number;
  lastRow: number;
  /** 그릴 항목 범위 (둘 다 포함). 그릴 것이 없으면 lastIndex < firstIndex */
  firstIndex: number;
  lastIndex: number;
  /** 첫 그린 행의 위쪽 위치(px) */
  offsetTop: number;
  /** 전체 행을 모두 그렸을 때의 높이(px). 스크롤 위치와 무관하다 */
  totalHeight: number;
}

const num = (v: number, fallback: number): number => (Number.isFinite(v) ? v : fallback);

/** 스크롤 위치에서 그려야 할 행을 계산한다. 순수 함수. 이상한 입력에서도 유한한 값만 돌려준다 */
export function windowRows(a: WindowArgs): WindowResult {
  const count = Math.max(0, Math.floor(num(a.itemCount, 0)));
  const cols = Math.max(1, Math.floor(num(a.columns, 1)));
  const rowH = Math.max(1, num(a.rowHeight, 1));
  const gap = Math.max(0, num(a.gap, 0));
  const over = Math.max(0, Math.floor(num(a.overscanRows, 0)));
  const step = rowH + gap;
  const rows = Math.ceil(count / cols);
  const totalHeight = rows === 0 ? 0 : rows * step - gap;
  if (rows === 0) return { firstRow: 0, lastRow: -1, firstIndex: 0, lastIndex: -1, offsetTop: 0, totalHeight: 0 };

  const top = Math.max(0, num(a.scrollTop, 0));
  const view = Math.max(0, num(a.viewportHeight, 0));
  const firstVisible = Math.min(rows - 1, Math.floor(top / step));
  const lastVisible = Math.min(rows - 1, Math.floor((top + view) / step));
  const firstRow = Math.max(0, firstVisible - over);
  const lastRow = Math.min(rows - 1, Math.max(firstRow, lastVisible + over));
  return {
    firstRow,
    lastRow,
    firstIndex: firstRow * cols,
    lastIndex: Math.min(count - 1, (lastRow + 1) * cols - 1),
    offsetTop: firstRow * step,
    totalHeight,
  };
}

/**
 * 스크롤하는 한 컨테이너 안에서 보이는 행만 그리게 한다. 컨테이너 ref를 스크롤 요소에 달면 된다.
 * 요소 크기를 못 재는 환경(테스트)에서는 viewportFallback을 쓴다.
 */
export function useWindowedGrid(
  ref: RefObject<HTMLElement | null>,
  opts: { itemCount: number; columns: number; rowHeight: number; gap: number; overscanRows?: number; viewportFallback?: number },
): WindowResult {
  const [scrollTop, setScrollTop] = useState(0);
  const [viewport, setViewport] = useState(0);
  const frame = useRef<number | null>(null);

  const measure = useCallback((): void => {
    const el = ref.current;
    if (!el) return;
    setScrollTop(el.scrollTop);
    setViewport(el.clientHeight);
  }, [ref]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    measure();
    // 스크롤은 프레임마다 한 번만 반영한다
    const onScroll = (): void => {
      if (frame.current !== null) return;
      frame.current = requestAnimationFrame(() => {
        frame.current = null;
        measure();
      });
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => {
      el.removeEventListener('scroll', onScroll);
      ro?.disconnect();
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
  }, [ref, measure]);

  return windowRows({
    itemCount: opts.itemCount,
    columns: opts.columns,
    rowHeight: opts.rowHeight,
    gap: opts.gap,
    scrollTop,
    viewportHeight: viewport > 0 ? viewport : (opts.viewportFallback ?? 0),
    overscanRows: opts.overscanRows ?? 2,
  });
}

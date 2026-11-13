import { useEffect, useMemo, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { PressTracker } from '../input/pointerRouter';

/**
 * 모든 누르기 입력의 단일 경로. pointercancel / lostpointercapture / 탭 숨김 / 창 blur를 cancel로 모으고,
 * 모든 액션에는 현재 epoch를 붙여 화면이 바뀐 뒤 늦게 도착한 입력이 다음 게임으로 새지 않게 한다.
 */
export function usePress(epoch: number, actions: { press: (epoch: number) => void; release: (epoch: number) => void; cancel: () => void }) {
  const epochRef = useRef(epoch);
  epochRef.current = epoch;
  const actionsRef = useRef(actions);
  actionsRef.current = actions;

  const tracker = useMemo(
    () =>
      new PressTracker({
        onPress: () => actionsRef.current.press(epochRef.current),
        onRelease: () => actionsRef.current.release(epochRef.current),
        onCancel: () => actionsRef.current.cancel(),
      }),
    [],
  );

  useEffect(() => {
    const cancel = (): void => tracker.cancel();
    const onVis = (): void => {
      if (document.hidden) cancel();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', cancel);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', cancel);
      cancel();
    };
  }, [tracker]);

  // 단계가 바뀌면(epoch 변경) 누르고 있던 상태를 놓는다
  useEffect(() => {
    tracker.cancel();
  }, [epoch, tracker]);

  return {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* 일부 환경은 capture를 지원하지 않는다 */
      }
      tracker.down(e.pointerId);
    },
    onPointerUp: (e: ReactPointerEvent<HTMLElement>) => tracker.up(e.pointerId),
    onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => tracker.cancel(e.pointerId),
    onLostPointerCapture: (e: ReactPointerEvent<HTMLElement>) => tracker.cancel(e.pointerId),
    onContextMenu: (e: { preventDefault(): void }) => e.preventDefault(),
  };
}

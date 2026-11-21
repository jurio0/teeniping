import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useApp, useUi } from '../app/store';

/** 종 복제는 손가락 위쪽에 떠서 손가락이 종을 가리지 않는다 (px) */
export const BELL_LIFT_PX = 56;
/** 이만큼 안 움직이고 이 시간 안에 떼면 끌기가 아니라 짧은 탭이다 */
const TAP_MOVE_PX = 10;
const TAP_MS = 300;
/** 놓친 종이 폰으로 돌아가는 시간 */
export const BELL_RETURN_MS = 320;

export interface BellGhost {
  /** 종 복제의 중심 (화면 좌표) */
  x: number;
  y: number;
  /** 지금 놓으면 그림자가 드러나는 곳인가 */
  over: boolean;
  /** 폰으로 돌아가는 중 */
  returning: boolean;
}

interface Drag {
  pointerId: number;
  startX: number;
  startY: number;
  startAt: number;
  epoch: number;
  moved: boolean;
}

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * 종 끌기. 폰의 종을 누르면 손가락 위쪽에 종 복제가 생겨 따라오고, 그림자 위에서는 빛난다.
 * 놓으면 dropBell, 짧게 탭하면 assistBell(끌기 어려운 아이를 위한 길). 취소·일시정지·언마운트에서는 아무것도 부르지 않는다.
 * 이동·놓기는 window에서 듣는다(손가락이 폰 밖으로 나가도 끝까지 받는다).
 */
export function useBellDrag(): { ghost: BellGhost | null; dragging: boolean; onBellPointerDown: (e: ReactPointerEvent) => void } {
  const { controller } = useApp();
  const reduced = useUi().save.settings.reducedMotion;
  const [ghost, setGhost] = useState<BellGhost | null>(null);
  const drag = useRef<Drag | null>(null);
  const detach = useRef<(() => void) | null>(null);
  const returnTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;

  const clearTimer = (): void => {
    if (returnTimer.current !== null) clearTimeout(returnTimer.current);
    returnTimer.current = null;
  };
  const finish = useCallback((): void => {
    detach.current?.();
    detach.current = null;
    drag.current = null;
  }, []);

  useEffect(
    () => () => {
      detach.current?.();
      detach.current = null;
      drag.current = null;
      if (returnTimer.current !== null) clearTimeout(returnTimer.current);
    },
    [],
  );

  const onBellPointerDown = useCallback(
    (e: ReactPointerEvent): void => {
      if (drag.current) return;
      clearTimer();
      const d: Drag = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, startAt: now(), epoch: controller.getState().epoch, moved: false };
      drag.current = d;
      const at = (x: number, y: number): BellGhost => ({ x, y: y - BELL_LIFT_PX, over: controller.bellHover({ x, y: y - BELL_LIFT_PX }), returning: false });

      const move = (ev: PointerEvent): void => {
        if (!drag.current || ev.pointerId !== d.pointerId) return;
        if (Math.hypot(ev.clientX - d.startX, ev.clientY - d.startY) >= TAP_MOVE_PX) d.moved = true;
        setGhost(at(ev.clientX, ev.clientY));
      };
      const up = (ev: PointerEvent): void => {
        if (!drag.current || ev.pointerId !== d.pointerId) return;
        finish();
        const stale = controller.getState().epoch !== d.epoch;
        const tap = !d.moved && now() - d.startAt < TAP_MS;
        if (Math.hypot(ev.clientX - d.startX, ev.clientY - d.startY) >= TAP_MOVE_PX) d.moved = true;
        if (stale) {
          setGhost(null); // 일시정지 등으로 단계가 바뀌었다: 낡은 입력은 버린다
          return;
        }
        if (tap && !d.moved) {
          setGhost(null);
          controller.assistBell();
          return;
        }
        const drop = { x: ev.clientX, y: ev.clientY - BELL_LIFT_PX };
        const result = controller.dropBell(drop, d.epoch);
        if (result === 'revealed' || reducedRef.current) {
          setGhost(null);
          return;
        }
        // 놓친 종은 폰으로 돌아간다
        const hit = typeof document !== 'undefined' ? document.querySelector('[data-testid="phone-bell-hit"]')?.getBoundingClientRect() : undefined;
        setGhost({ x: hit ? hit.left + hit.width / 2 : drop.x, y: hit ? hit.top + hit.height / 2 : drop.y, over: false, returning: true });
        returnTimer.current = setTimeout(() => {
          returnTimer.current = null;
          setGhost(null);
        }, BELL_RETURN_MS);
      };
      const cancel = (ev: PointerEvent): void => {
        if (!drag.current || ev.pointerId !== d.pointerId) return;
        finish();
        setGhost(null);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', cancel);
      detach.current = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', cancel);
      };
      setGhost(at(e.clientX, e.clientY));
    },
    [controller, finish],
  );

  return { ghost, dragging: ghost !== null && !ghost.returning, onBellPointerDown };
}

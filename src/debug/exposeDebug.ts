import type { GameController } from '../app/GameController';

/**
 * 개발 서버에서만 e2e/수동 확인용 시임을 노출한다. 프로덕션 빌드에서는 호출되지 않는다.
 * autoSolve()는 현재 단계(발견/부탁/캐치)를 끝내는 행동을 실행한다.
 */
export function exposeDebug(controller: GameController): void {
  if (!import.meta.env.DEV) return;
  (window as unknown as { __tp: unknown }).__tp = {
    state: () => controller.getState(),
    autoSolve: () => controller.debugSolveStep(),
    flush: () => controller.flush(),
  };
}

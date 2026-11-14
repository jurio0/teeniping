import type { GameController } from '../app/GameController';
import type { FakeArHandle } from './fakeArRuntime';
import { heartPoints } from '../core/minigames/heartDraw';
import { HEART_DRAW } from '../core/config';

/**
 * 개발 서버에서만 e2e/수동 확인용 시임을 노출한다. 프로덕션 빌드에서는 호출되지 않는다.
 * - autoSolve(): 현재 부탁·캐치 단계를 끝내는 행동을 실행한다
 * - fakeAr: 데스크톱에서 숨바꼭질을 진행하기 위한 가짜 AR (?fakear=1 일 때만 주입)
 */
export function exposeDebug(controller: GameController, fakeAr?: FakeArHandle): void {
  if (!import.meta.env.DEV) return;
  (window as unknown as { __tp: unknown }).__tp = {
    state: () => controller.getState(),
    autoSolve: () => controller.debugSolveStep(),
    flush: () => controller.flush(),
    fakeAr,
    controller,
    /** E2E에서 실제 포인터로 하트를 그리기 위한 하트 선의 점들 (0~1) */
    heartPoints: () => heartPoints(HEART_DRAW.samples),
  };
}

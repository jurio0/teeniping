import type { Level, MiniGameId, MiniResult, Shape } from '../types';

export type { MiniResult };

export interface MiniParams {
  level: Level;
  seed: number;
  shape: Shape;
  /** 시범을 먼저 보여 준다. 시범 중 입력은 통계에 넣지 않는다. */
  demo: boolean;
  captureHoldMs?: number;
}

export type MiniAction =
  | { type: 'choose'; optionId: string }
  | { type: 'tap'; targetId: string }
  | { type: 'down'; targetId: string }
  | { type: 'miss' }
  | { type: 'press' }
  | { type: 'release' }
  | { type: 'cancel' }
  | { type: 'hold'; ms: number }
  /** 마법 하트 그리기. x·y는 하트 영역 안 0~1 정규화 좌표 */
  | { type: 'draw'; x: number; y: number; phase: 'start' | 'move' | 'end' }
  | { type: 'help' }
  | { type: 'replay' };

export interface MiniSession<V> {
  readonly kind: MiniGameId | 'peek' | 'capture' | 'heart-draw';
  view(): V;
  act(a: MiniAction): void;
  /** dt는 호출자가 clampDt로 제한해서 넘긴다. */
  tick(dtMs: number): void;
  readonly done: boolean;
  result(): MiniResult;
  /** e2e/디버그 시임: 남은 단계를 끝내는 행동 목록 */
  debugSolution(): MiniAction[];
}

export const emptyResult = (): MiniResult => ({ errors: 0, hintUsed: false, manualAssist: false, autoAssist: false });

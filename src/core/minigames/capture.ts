import { HoldAccumulator } from '../../input/holdAccumulator';
import type { MiniAction, MiniResult, MiniSession } from './types';

export interface CaptureView {
  progress: number;
  petals: 0 | 1 | 2 | 3;
  pressed: boolean;
  done: boolean;
}

const TAP_MIN_MS = 300;

/**
 * 하트 캐치. 완료 조건만 만족하면 100% 성공한다.
 * 모든 단계에서 길이는 같다(첫 생애 700ms, 그 외 900ms). 도움 개념이 없어 결과는 항상 오류 0.
 */
export function createCapture(p: { holdMs: number }): MiniSession<CaptureView> {
  const hold = new HoldAccumulator({ targetMs: p.holdMs, tapMinMs: TAP_MIN_MS, maxPerPressMs: p.holdMs });
  let pressed = false;
  const result: MiniResult = { errors: 0, hintUsed: false, manualAssist: false, autoAssist: false };

  const session: MiniSession<CaptureView> = {
    kind: 'capture',
    view: () => ({
      progress: hold.progressMs / p.holdMs,
      petals: Math.min(3, Math.floor(hold.progressMs / (p.holdMs / 3) + 1e-9)) as 0 | 1 | 2 | 3,
      pressed,
      done: hold.done,
    }),
    act(a: MiniAction) {
      if (hold.done) return;
      switch (a.type) {
        case 'press':
          if (pressed) return;
          pressed = true;
          hold.press();
          break;
        case 'release':
          if (!pressed) return;
          pressed = false;
          hold.release();
          break;
        case 'cancel':
          if (!pressed) return;
          pressed = false;
          hold.cancel();
          break;
        case 'hold':
          hold.press();
          hold.tick(a.ms);
          hold.release();
          pressed = false;
          break;
        default:
          break;
      }
      if (hold.done) pressed = false;
    },
    tick(dtMs: number) {
      if (hold.done || !pressed) return;
      hold.tick(dtMs);
      if (hold.done) pressed = false;
    },
    get done() {
      return hold.done;
    },
    result: () => ({ ...result }),
    debugSolution: () => [{ type: 'hold', ms: p.holdMs }],
  };
  return session;
}

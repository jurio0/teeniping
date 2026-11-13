import { InactivityTracker } from '../hints';
import { HoldAccumulator } from '../../input/holdAccumulator';
import type { MiniAction, MiniParams, MiniResult, MiniSession } from './types';

export interface BloomView {
  flowers: number;
  current: number;
  progress: number;
  pressed: boolean;
  hintStage: number;
  done: boolean;
}

const FLOWERS = [1, 1, 2, 3] as const;
const TAP_MIN_MS = 150;

const holdMsFor = (level: number): number => (level === 0 ? 500 : 700);

/** 물주기: 꽃마다 누적 hold. 떼어도 유지, 연타도 완료 가능, 속도 경쟁 없음. */
export function createBloom(p: MiniParams): MiniSession<BloomView> {
  const flowers = FLOWERS[p.level];
  const target = holdMsFor(p.level);
  const newHold = (): HoldAccumulator => new HoldAccumulator({ targetMs: target, tapMinMs: TAP_MIN_MS, maxPerPressMs: target });
  // 5초 시선 유도, 8초 누르는 손가락 시범, 15초 더 쉬운 입력(자동 도움)
  const tracker = new InactivityTracker([5000, 8000, 15000]);
  const result: MiniResult = { errors: 0, hintUsed: false, manualAssist: false, autoAssist: false };
  let hold = newHold();
  let current = 0;
  let pressed = false;
  let done = false;

  function finishFlower(): void {
    current++;
    pressed = false;
    if (current >= flowers) {
      done = true;
      return;
    }
    hold = newHold();
  }

  const session: MiniSession<BloomView> = {
    kind: 'bloom',
    view: () => ({
      flowers,
      current,
      progress: done ? 1 : hold.progressMs / target,
      pressed,
      hintStage: tracker.stage,
      done,
    }),
    act(a: MiniAction) {
      if (done) return;
      switch (a.type) {
        case 'press':
          tracker.reset();
          if (pressed) return;
          pressed = true;
          hold.press();
          break;
        case 'release':
          if (!pressed) return;
          pressed = false;
          hold.release();
          if (hold.done) finishFlower();
          break;
        case 'cancel':
          if (!pressed) return;
          pressed = false;
          hold.cancel();
          if (hold.done) finishFlower();
          break;
        case 'hold':
          tracker.reset();
          hold.press();
          hold.tick(a.ms);
          hold.release();
          pressed = false;
          if (hold.done) finishFlower();
          break;
        case 'help':
          result.manualAssist = true;
          tracker.reset();
          finishFlower();
          break;
        default:
          break;
      }
    },
    tick(dtMs: number) {
      if (done) return;
      tracker.setCounting(!pressed);
      tracker.tick(dtMs);
      if (tracker.stage >= 1) result.hintUsed = true;
      if (tracker.stage >= 3) {
        result.autoAssist = true;
        finishFlower();
        tracker.reset();
        return;
      }
      if (pressed) {
        hold.tick(dtMs);
        if (hold.done) finishFlower();
      }
    },
    get done() {
      return done;
    },
    result: () => ({ ...result }),
    debugSolution: () => Array.from({ length: flowers - current }, () => ({ type: 'hold', ms: target }) as MiniAction),
  };
  return session;
}

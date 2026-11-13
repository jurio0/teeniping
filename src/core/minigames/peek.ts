import { InactivityTracker } from '../hints';
import { mulberry32 } from '../rng';
import type { MiniAction, MiniResult, MiniSession } from './types';

export interface PeekView {
  props: { id: string }[];
  /** 친구가 숨어 있는 소품. 이미 드러난 친구(첫 친구)는 null */
  hiddenId: string | null;
  friendExposure: number;
  sparkleId: string | null;
  shakeId: string | null;
  opening: string | null;
  revealed: boolean;
  done: boolean;
}

const OPEN_MS = 500;
const EAR_EXPOSURE = 0.2;
const HALF_EXPOSURE = 0.6;

/** 가상 소품 뒤에 숨은 친구 찾기. 처벌 없음, 현실 공간을 인식한 척하지 않는다. */
export function createPeek(p: { seed: number; propCount: number; revealed: boolean }): MiniSession<PeekView> {
  const props = Array.from({ length: p.propCount }, (_, i) => ({ id: `prop-${i}` }));
  const correctId = props.length > 0 ? props[Math.floor(mulberry32(p.seed)() * props.length)]!.id : null;
  const tracker = new InactivityTracker([5000, 10000, 15000]);
  const result: MiniResult = { errors: 0, hintUsed: false, manualAssist: false, autoAssist: false };
  let revealed = p.revealed || props.length === 0;
  let opening: string | null = null;
  let openLeft = 0;
  let done = false;

  const session: MiniSession<PeekView> = {
    kind: 'peek',
    view: () => {
      const stage = tracker.stage;
      return {
        props: props.map((x) => ({ ...x })),
        hiddenId: p.revealed ? null : correctId,
        friendExposure: revealed ? 1 : stage >= 2 ? HALF_EXPOSURE : EAR_EXPOSURE,
        sparkleId: !revealed && stage >= 1 ? correctId : null,
        shakeId: !revealed && stage >= 2 ? correctId : null,
        opening,
        revealed,
        done,
      };
    },
    act(a: MiniAction) {
      if (done || opening) return;
      tracker.reset();
      if (a.type === 'help') {
        result.manualAssist = true;
        revealed = true;
        return;
      }
      if (a.type !== 'tap') return;
      if (a.targetId === 'friend') {
        if (revealed) done = true;
        return;
      }
      if (a.targetId === correctId && !revealed) {
        opening = correctId;
        openLeft = OPEN_MS;
      }
    },
    tick(dtMs: number) {
      if (done) return;
      if (opening) {
        openLeft -= dtMs;
        if (openLeft <= 0) {
          opening = null;
          revealed = true;
          done = true;
        }
        return;
      }
      tracker.tick(dtMs);
      const stage = tracker.stage;
      if (stage >= 1) result.hintUsed = true;
      if (stage >= 3) {
        result.autoAssist = true;
        revealed = true;
      }
    },
    get done() {
      return done;
    },
    result: () => ({ ...result }),
    debugSolution: () =>
      revealed || correctId === null
        ? [{ type: 'tap', targetId: 'friend' }]
        : [{ type: 'tap', targetId: correctId }],
  };
  return session;
}

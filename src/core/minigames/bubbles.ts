import { InactivityTracker } from '../hints';
import { mulberry32 } from '../rng';
import type { MiniAction, MiniParams, MiniResult, MiniSession } from './types';

export interface BubbleView {
  id: string;
  /** 무대 영역 0..1 스폰점 */
  nx: number;
  ny: number;
  /** 스폰점 기준 CSS px 오프셋 */
  dx: number;
  dy: number;
  diameterPx: number;
  frozen: boolean;
  highlight: boolean;
}

export interface BubblesView {
  bubbles: BubbleView[];
  remaining: number;
  hitScale: number;
  hintStage: number;
  done: boolean;
}

const TOTAL = [2, 3, 3, 4] as const;
const VISIBLE = [1, 2, 3, 4] as const;
const SPEED = [0, 0, 8, 12] as const;
const DIAMETER = [88, 88, 80, 72] as const;
const RANGE_PX = 16;
const MISS_FOR_ENLARGE = 3;
const HIT_SCALE_ENLARGED = 1.25;

interface Bubble {
  id: string;
  nx: number;
  ny: number;
  phase: number;
  freq: number;
  phaseY: number;
  t: number;
  pressed: boolean;
}

/** 위치 오프셋: 진폭 16px의 합성 사인. 최대 속도가 정확히 speed가 되도록 진폭×각속도로 계산한다. */
function offset(b: Bubble, speed: number): { dx: number; dy: number } {
  if (speed === 0) return { dx: 0, dy: 0 };
  return {
    dx: RANGE_PX * Math.sin(b.phase + b.freq * b.t),
    dy: RANGE_PX * Math.sin(b.phaseY + b.freq * 0.83 * b.t),
  };
}

export function createBubbles(p: MiniParams & { maxVisible?: number }): MiniSession<BubblesView> {
  const rng = mulberry32(p.seed);
  const total = TOTAL[p.level];
  const speed = SPEED[p.level];
  const diameter = DIAMETER[p.level];
  const visibleCap = Math.min(p.maxVisible ?? VISIBLE[p.level], VISIBLE[p.level]);
  // 각속도: 두 축 합성 속도의 상한이 speed가 되도록 한다 (|v| ≤ A·ω·√(1+0.83²) ≤ speed)
  const omega = speed === 0 ? 0 : speed / (RANGE_PX * Math.hypot(1, 0.83));

  const make = (i: number): Bubble => ({
    id: `bubble-${i}`,
    nx: 0.2 + rng() * 0.6,
    ny: 0.25 + rng() * 0.5,
    phase: rng() * Math.PI * 2,
    phaseY: rng() * Math.PI * 2,
    freq: omega,
    t: 0,
    pressed: false,
  });

  const queue: Bubble[] = Array.from({ length: total }, (_, i) => make(i));
  // 8초: 모두 정지 + 가까운 방울 강조(설계서 4.3), 15초: 자동 도움 기록(5.3)
  const tracker = new InactivityTracker([8000, 15000]);
  const result: MiniResult = { errors: 0, hintUsed: false, manualAssist: false, autoAssist: false };
  let poppedCount = 0;
  let misses = 0;
  let hitScale = 1;
  let assistFrozen = false;
  let highlightId: string | null = null;
  let done = false;

  const visible = (): Bubble[] => queue.slice(poppedCount, poppedCount + visibleCap);
  const nearest = (): Bubble | undefined => {
    const list = visible();
    return list.reduce<Bubble | undefined>(
      (best, b) => (!best || Math.hypot(b.nx - 0.5, b.ny - 0.5) < Math.hypot(best.nx - 0.5, best.ny - 0.5) ? b : best),
      undefined,
    );
  };
  const assist = (): void => {
    assistFrozen = true;
    highlightId = nearest()?.id ?? null;
  };
  const clearAssist = (): void => {
    assistFrozen = false;
    highlightId = null;
  };
  const touch = (): void => {
    tracker.reset();
    clearAssist();
  };

  const session: MiniSession<BubblesView> = {
    kind: 'bubbles',
    view: () => ({
      bubbles: visible().map((b) => {
        const o = offset(b, speed);
        return {
          id: b.id,
          nx: b.nx,
          ny: b.ny,
          dx: o.dx,
          dy: o.dy,
          diameterPx: diameter,
          frozen: b.pressed || assistFrozen,
          highlight: b.id === highlightId,
        };
      }),
      remaining: total - poppedCount,
      hitScale,
      hintStage: tracker.stage,
      done,
    }),
    act(a: MiniAction) {
      if (done) return;
      if (a.type === 'help') {
        result.manualAssist = true;
        tracker.reset();
        assist();
        return;
      }
      if (a.type === 'miss') {
        touch();
        misses++;
        if (misses >= MISS_FOR_ENLARGE) hitScale = HIT_SCALE_ENLARGED;
        return;
      }
      if (a.type !== 'down' && a.type !== 'tap') return;
      const b = visible().find((x) => x.id === a.targetId);
      if (!b) return;
      touch();
      if (a.type === 'down') {
        b.pressed = true;
        return;
      }
      poppedCount++;
      if (poppedCount >= total) done = true;
    },
    tick(dtMs: number) {
      if (done) return;
      const dt = dtMs / 1000;
      if (!assistFrozen) for (const b of visible()) if (!b.pressed) b.t += dt;
      tracker.tick(dtMs);
      if (tracker.stage >= 1) {
        result.hintUsed = true;
        if (!assistFrozen) assist();
      }
      if (tracker.stage >= 2) result.autoAssist = true;
    },
    get done() {
      return done;
    },
    result: () => ({ ...result }),
    debugSolution: () => visible().map((b) => ({ type: 'tap', targetId: b.id }) as MiniAction),
  };

  return session;
}

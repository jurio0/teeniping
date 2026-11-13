export interface FrameLoopDeps {
  /** 경과 시간(ms). 첫 프레임과 숨김에서 돌아온 첫 프레임은 0 */
  tick: (dtMs: number) => void;
  raf?: (cb: (t: number) => void) => number;
  caf?: (id: number) => void;
  doc?: { hidden: boolean };
  onError?: (e: unknown) => void;
}

/**
 * requestAnimationFrame 기반 게임 시계. 탭이 숨겨진 동안은 tick하지 않고,
 * 돌아왔을 때 숨겨진 시간을 한꺼번에 흘려보내지 않는다 (hold·무응답 누적 방지).
 * dt의 상한(50ms)은 GameController.tick이 적용한다.
 */
export function createFrameLoop(deps: FrameLoopDeps) {
  const raf = deps.raf ?? ((cb) => requestAnimationFrame(cb));
  const caf = deps.caf ?? ((id) => cancelAnimationFrame(id));
  const doc = deps.doc ?? document;
  let handle: number | null = null;
  let last: number | null = null;
  let running = false;

  const frame = (t: number): void => {
    if (!running) return;
    handle = raf(frame);
    if (doc.hidden) {
      last = null;
      return;
    }
    const dt = last === null ? 0 : t - last;
    last = t;
    try {
      deps.tick(dt);
    } catch (e) {
      deps.onError?.(e);
    }
  };

  return {
    start(): void {
      if (running) return;
      running = true;
      last = null;
      handle = raf(frame);
    },
    stop(): void {
      running = false;
      if (handle !== null) caf(handle);
      handle = null;
      last = null;
    },
  };
}

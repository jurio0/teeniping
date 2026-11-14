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

  /** 시계 한 번: 마지막으로 본 시각과의 차이를 tick에 넘긴다. 창 rAF와 XR 프레임이 모두 여기를 거쳐 시간이 두 번 쌓이지 않는다 */
  const advance = (t: number): void => {
    if (doc.hidden) {
      last = null;
      return;
    }
    // 같거나 거꾸로 온 시각(두 시계의 눈금 차이, 같은 프레임의 중복 호출)은 시간으로 치지 않는다
    if (last !== null && t <= last) return;
    const dt = last === null ? 0 : t - last;
    last = t;
    try {
      deps.tick(dt);
    } catch (e) {
      deps.onError?.(e);
    }
  };

  const frame = (t: number): void => {
    if (!running) return;
    handle = raf(frame);
    advance(t);
  };

  return {
    start(): void {
      if (running) return;
      running = true;
      last = null;
      handle = raf(frame);
    },
    /**
     * 다른 시계(XR 세션의 프레임)가 같은 시계를 굴린다. AR 세션 중에는 Chrome이 창의 rAF를 멈추거나 줄일 수 있어서
     * 하트 꾹 누르기·무입력 정지 같은 시간이 흐르지 않는 일을 막는다. 두 시계가 모두 불려도 경과 시간은 한 번만 쌓인다.
     * 시각은 두 시계 모두 performance.now() 기준(DOMHighResTimeStamp)이다.
     */
    pulse(t: number): void {
      if (!running) return;
      advance(t);
    },
    stop(): void {
      running = false;
      if (handle !== null) caf(handle);
      handle = null;
      last = null;
    },
  };
}

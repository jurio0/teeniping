import { describe, expect, test, vi } from 'vitest';
import { createFrameLoop } from '../../src/app/frameLoop';

function fakeEnv() {
  let cb: ((t: number) => void) | null = null;
  let next = 1;
  const doc = { hidden: false };
  return {
    doc,
    raf: (f: (t: number) => void) => ((cb = f), next++),
    caf: vi.fn(),
    fire: (t: number) => {
      const f = cb;
      cb = null;
      f?.(t);
    },
    pending: () => cb !== null,
  };
}

describe('frameLoop', () => {
  test('프레임마다 경과 시간을 tick으로 넘긴다 (첫 프레임은 0)', () => {
    const env = fakeEnv();
    const tick = vi.fn();
    const loop = createFrameLoop({ tick, raf: env.raf, caf: env.caf, doc: env.doc });
    loop.start();
    env.fire(1000);
    env.fire(1016);
    env.fire(1050);
    expect(tick.mock.calls.map((c) => c[0])).toEqual([0, 16, 34]);
  });

  test('탭이 숨겨져 있으면 tick하지 않고, 돌아오면 숨겨진 시간을 한 번에 넘기지 않는다', () => {
    const env = fakeEnv();
    const tick = vi.fn();
    const loop = createFrameLoop({ tick, raf: env.raf, caf: env.caf, doc: env.doc });
    loop.start();
    env.fire(1000);
    env.doc.hidden = true;
    env.fire(61000); // 60초 동안 숨겨짐
    expect(tick).toHaveBeenCalledTimes(1);
    env.doc.hidden = false;
    env.fire(61016);
    expect(tick.mock.calls.at(-1)![0]).toBe(0); // 숨은 시간은 건너뛰고 기준을 다시 잡는다
    env.fire(61032);
    expect(tick.mock.calls.at(-1)![0]).toBe(16);
  });

  test('stop 이후에는 예약을 취소하고 tick하지 않는다', () => {
    const env = fakeEnv();
    const tick = vi.fn();
    const loop = createFrameLoop({ tick, raf: env.raf, caf: env.caf, doc: env.doc });
    loop.start();
    loop.stop();
    expect(env.caf).toHaveBeenCalled();
    env.fire(1000);
    expect(tick).not.toHaveBeenCalled();
  });

  test('start를 두 번 불러도 루프는 하나', () => {
    const env = fakeEnv();
    const tick = vi.fn();
    const loop = createFrameLoop({ tick, raf: env.raf, caf: env.caf, doc: env.doc });
    loop.start();
    loop.start();
    env.fire(1000);
    expect(tick).toHaveBeenCalledTimes(1);
  });

  test('tick이 throw해도 루프는 계속 돈다', () => {
    const env = fakeEnv();
    let n = 0;
    const loop = createFrameLoop({ tick: () => { if (n++ === 0) throw new Error('boom'); }, raf: env.raf, caf: env.caf, doc: env.doc, onError: () => {} });
    loop.start();
    env.fire(1000);
    expect(env.pending()).toBe(true);
  });

  test('pulse: 창 rAF가 멈춰도 XR 프레임이 시계를 굴린다', () => {
    const env = fakeEnv();
    const tick = vi.fn();
    const loop = createFrameLoop({ tick, raf: env.raf, caf: env.caf, doc: env.doc });
    loop.start();
    loop.pulse(1000);
    loop.pulse(1016);
    loop.pulse(1050);
    expect(tick.mock.calls.map((c) => c[0])).toEqual([0, 16, 34]);
  });

  test('pulse와 창 rAF가 번갈아 불려도 시간은 두 번 쌓이지 않는다 (합이 실제 경과 시간)', () => {
    const env = fakeEnv();
    const tick = vi.fn();
    const loop = createFrameLoop({ tick, raf: env.raf, caf: env.caf, doc: env.doc });
    loop.start();
    env.fire(1000);
    loop.pulse(1008);
    env.fire(1016);
    loop.pulse(1024);
    env.fire(1032);
    const total = tick.mock.calls.reduce((a, c) => a + c[0], 0);
    expect(total).toBe(32);
  });

  test('pulse: 시간이 거꾸로 온 프레임은 건너뛰고 음수를 넘기지 않는다', () => {
    const env = fakeEnv();
    const tick = vi.fn();
    const loop = createFrameLoop({ tick, raf: env.raf, caf: env.caf, doc: env.doc });
    loop.start();
    loop.pulse(1000);
    loop.pulse(1016);
    loop.pulse(1010);
    loop.pulse(1032);
    expect(tick.mock.calls.every((c) => c[0] >= 0)).toBe(true);
    expect(tick.mock.calls.reduce((a, c) => a + c[0], 0)).toBe(32);
  });

  test('pulse: 멈춘 루프나 숨겨진 탭에서는 tick하지 않는다', () => {
    const env = fakeEnv();
    const tick = vi.fn();
    const loop = createFrameLoop({ tick, raf: env.raf, caf: env.caf, doc: env.doc });
    loop.pulse(1000);
    expect(tick).not.toHaveBeenCalled();
    loop.start();
    env.doc.hidden = true;
    loop.pulse(1016);
    expect(tick).not.toHaveBeenCalled();
  });
});

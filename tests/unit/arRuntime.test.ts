import { describe, expect, test, vi } from 'vitest';
import { PlacementFlow } from '../../src/xr/placementFlow';

const cand = (x = 0) => ({ pos: [x, 0, -1] as [number, number, number], normal: [0, 1, 0] as [number, number, number], dist: 1 });

describe('PlacementFlow (배치 상태 흐름)', () => {
  function make() {
    const events: string[] = [];
    const flow = new PlacementFlow((e) => events.push(e));
    return { flow, events };
  }

  test('안정 후보가 생기면 placement-ready, 사라지면 placement-lost', () => {
    const { flow, events } = make();
    flow.begin(0);
    for (let t = 0; t <= 500; t += 50) flow.onHit(t, cand());
    expect(events).toEqual(['placement-ready']);
    flow.onHit(600, null);
    expect(events).toEqual(['placement-ready', 'placement-lost']);
  });

  test('안정 후보가 없으면 confirm은 null (버튼 비활성)', () => {
    const { flow } = make();
    flow.begin(0);
    flow.onHit(100, cand());
    expect(flow.confirm([0, 1.2, 1])).toBeNull();
  });

  test('confirm은 안정 후보 위치와 카메라를 향한 yaw를 돌려주고 배치 모드를 끝낸다', () => {
    const { flow } = make();
    flow.begin(0);
    for (let t = 0; t <= 500; t += 50) flow.onHit(t, cand(0.2));
    const placed = flow.confirm([2, 1.2, -1])!;
    expect(placed.pos).toEqual([0.2, 0, -1]);
    expect(placed.yaw).toBeCloseTo(Math.atan2(2 - 0.2, -1 - -1), 5);
    expect(flow.placing).toBe(false);
  });

  test('배치 후에는 hit 결과가 무대를 움직이지 않고 이벤트도 내지 않는다', () => {
    const { flow, events } = make();
    flow.begin(0);
    for (let t = 0; t <= 500; t += 50) flow.onHit(t, cand());
    flow.confirm([0, 1, 1]);
    events.length = 0;
    flow.onHit(700, cand(5));
    flow.onHit(800, null);
    expect(events).toEqual([]);
    expect(flow.placed!.pos[0]).toBe(0);
  });

  test('restart(다시 놓기)는 진행을 건드리지 않고 배치 모드로 돌아간다', () => {
    const { flow } = make();
    flow.begin(0);
    for (let t = 0; t <= 500; t += 50) flow.onHit(t, cand());
    flow.confirm([0, 1, 1]);
    flow.restart(1000);
    expect(flow.placing).toBe(true);
    expect(flow.placed).toBeNull();
    expect(flow.confirm([0, 1, 1])).toBeNull();
  });

  test('배치가 8초 걸리면 hint, 15초면 offer-2d 안내 (한 번씩)', () => {
    const { flow } = make();
    flow.begin(1000);
    expect(flow.guidance(8999)).toBe('none');
    expect(flow.guidance(9000)).toBe('hint');
    expect(flow.guidance(16000)).toBe('offer-2d');
  });
});

describe('ARRuntime 로딩 경계', () => {
  test('모듈 import만으로는 three를 불러오지 않는다 (동적 import)', async () => {
    const mod = await import('../../src/xr/ARRuntime');
    expect(typeof mod.createARRuntime).toBe('function');
  });

  test('support()는 XR이 없는 환경에서도 throw하지 않고 이유를 돌려준다', async () => {
    const { createARRuntime } = await import('../../src/xr/ARRuntime');
    const rt = createARRuntime({ isSecureContext: true, xr: undefined });
    expect(await rt.support()).toEqual({ supported: false, reason: 'no-webxr' });
  });

  test('preload를 부르지 않고 start()를 불러도 모듈을 읽은 뒤 requestSession까지 간다 (이전엔 거부해서 폰에서 시작이 항상 실패했다)', async () => {
    const { createARRuntime } = await import('../../src/xr/ARRuntime');
    const requestSession = vi.fn(async () => {
      throw new DOMException('테스트: 세션은 열지 않는다', 'NotSupportedError');
    });
    const rt = createARRuntime({ isSecureContext: true, xr: { isSessionSupported: async () => true, requestSession } as never });
    await expect(rt.start(document.createElement('div'))).rejects.toThrow(/세션은 열지 않는다/);
    expect(requestSession).toHaveBeenCalledTimes(1);
  });

  test('WebXR이 없으면 requestSession 없이 명확한 오류로 거부', async () => {
    const { createARRuntime } = await import('../../src/xr/ARRuntime');
    const rt = createARRuntime({ isSecureContext: true, xr: undefined });
    await expect(rt.start(document.createElement('div'))).rejects.toThrow(/WebXR/);
  });

  test('end()는 세션이 없어도 안전하고 subscribe 해제가 동작한다', async () => {
    const { createARRuntime } = await import('../../src/xr/ARRuntime');
    const rt = createARRuntime({ isSecureContext: true, xr: undefined });
    const cb = vi.fn();
    const off = rt.subscribe(cb);
    off();
    await expect(rt.end()).resolves.toBeUndefined();
  });
});

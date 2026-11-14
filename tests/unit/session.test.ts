import { describe, expect, test, vi } from 'vitest';
import { ARSessionController, type RendererLike, type XRSystemLike } from '../../src/xr/sessionLifecycle';

type Listener = () => void;

function fakeSession(opts: { domOverlay?: boolean; hitSource?: boolean } = {}) {
  const listeners = new Map<string, Set<Listener>>();
  const cancel = vi.fn();
  const session: any = {
    domOverlayState: opts.domOverlay === false ? undefined : { type: 'screen' },
    addEventListener: (type: string, l: Listener) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(l);
    },
    removeEventListener: (type: string, l: Listener) => void listeners.get(type)?.delete(l),
    end: vi.fn(async () => {
      listeners.get('end')?.forEach((l) => l());
    }),
    requestReferenceSpace: vi.fn(async (kind: string) => ({ kind })),
    requestHitTestSource: vi.fn(async () => (opts.hitSource === false ? undefined : { cancel })),
  };
  return { session, cancel, fire: (t: string) => listeners.get(t)?.forEach((l) => l()), listenerCount: (t: string) => listeners.get(t)?.size ?? 0 };
}

function fakeRenderer() {
  const r = {
    xr: { enabled: false, setReferenceSpaceType: vi.fn(), setSession: vi.fn(async () => {}), getReferenceSpace: vi.fn(() => ({ kind: 'local' })) },
    setAnimationLoop: vi.fn(),
  };
  return r as RendererLike & typeof r;
}

function setup(opts: Parameters<typeof fakeSession>[0] = {}, rendererOver?: (r: ReturnType<typeof fakeRenderer>) => void) {
  const s = fakeSession(opts);
  const xr: XRSystemLike = { requestSession: vi.fn(async () => s.session) } as unknown as XRSystemLike;
  const renderer = fakeRenderer();
  rendererOver?.(renderer);
  const overlayRoot = document.createElement('div');
  const onEnd = vi.fn();
  const ctl = new ARSessionController({ xr, createRenderer: () => renderer, overlayRoot, onEnd });
  return { s, xr, renderer, overlayRoot, onEnd, ctl };
}

describe('ARSessionController.start', () => {
  test('immersive-ar를 hit-test·dom-overlay 필수 feature와 overlay 루트로 정확히 1회 요청한다', async () => {
    const { xr, ctl, overlayRoot } = setup();
    await ctl.start();
    expect(xr.requestSession).toHaveBeenCalledTimes(1);
    expect(xr.requestSession).toHaveBeenCalledWith('immersive-ar', { requiredFeatures: ['hit-test', 'dom-overlay'], domOverlay: { root: overlayRoot } });
  });

  test('local reference space로 렌더러를 설정하고 viewer 공간에서 hit source를 얻는다', async () => {
    const { s, renderer, ctl } = setup();
    const res = await ctl.start();
    expect(renderer.xr.enabled).toBe(true);
    expect(renderer.xr.setReferenceSpaceType).toHaveBeenCalledWith('local');
    expect(renderer.xr.setSession).toHaveBeenCalledWith(s.session);
    expect(s.session.requestReferenceSpace).toHaveBeenCalledWith('viewer');
    expect(s.session.requestHitTestSource).toHaveBeenCalledWith({ space: { kind: 'viewer' } });
    expect(res.localSpace).toEqual({ kind: 'local' }); // 렌더러가 쓰는 바로 그 공간
    expect(res.hitSource).toBeDefined();
  });

  test('시작 중에 다시 start를 부르면 무시된다 (중복 세션 요청 없음)', async () => {
    const { xr, ctl } = setup();
    const a = ctl.start();
    const b = ctl.start();
    await Promise.allSettled([a, b]);
    expect(xr.requestSession).toHaveBeenCalledTimes(1);
  });

  test('활성 세션이 있는데 다시 start하면 거부된다', async () => {
    const { xr, ctl } = setup();
    await ctl.start();
    await expect(ctl.start()).rejects.toThrow();
    expect(xr.requestSession).toHaveBeenCalledTimes(1);
  });

  test('DOM Overlay가 없으면 세션을 끝내고 정리한 뒤 reject (보이지 않는 UI로 계속하지 않는다)', async () => {
    const { s, ctl, onEnd } = setup({ domOverlay: false });
    await expect(ctl.start()).rejects.toThrow(/overlay/i);
    expect(s.session.end).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(ctl.active).toBe(false);
  });

  test('hit source를 얻지 못해도 동일하게 정리된다', async () => {
    const { s, ctl, onEnd, renderer } = setup({ hitSource: false });
    await expect(ctl.start()).rejects.toThrow(/hit/i);
    expect(s.session.end).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(renderer.setAnimationLoop).toHaveBeenLastCalledWith(null);
  });

  test('렌더러에 reference space가 없으면 정리 후 reject', async () => {
    const { ctl, onEnd } = setup({}, (r) => ((r.xr.getReferenceSpace as any) = vi.fn(() => null)));
    await expect(ctl.start()).rejects.toThrow(/reference/i);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  test('requestSession 자체가 거부돼도(권한 거부) 정리되고 starting 상태가 풀린다', async () => {
    const s = fakeSession();
    let calls = 0;
    const xr = { requestSession: vi.fn(async () => { if (calls++ === 0) throw new DOMException('denied', 'NotAllowedError'); return s.session; }) } as unknown as XRSystemLike;
    const ctl = new ARSessionController({ xr, createRenderer: () => fakeRenderer(), overlayRoot: document.createElement('div'), onEnd: vi.fn() });
    await expect(ctl.start()).rejects.toThrow();
    await expect(ctl.start()).resolves.toBeDefined(); // 다시 시도할 수 있다
  });
});

describe('requestSession이 거부되면(권한 거부) 호출자가 만든 자원을 정리할 수 있다', () => {
  test('세션을 얻지 못한 시작 실패에서도 onEnd가 정확히 1번 호출된다', async () => {
    const xr = { requestSession: vi.fn(async () => { throw new DOMException('denied', 'NotAllowedError'); }) } as unknown as XRSystemLike;
    const onEnd = vi.fn();
    const ctl = new ARSessionController({ xr, createRenderer: () => fakeRenderer(), overlayRoot: document.createElement('div'), onEnd });
    await expect(ctl.start()).rejects.toThrow();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
  test('거부를 10번 반복해도 매번 정리된다 (자원이 누적되지 않는다)', async () => {
    const xr = { requestSession: vi.fn(async () => { throw new DOMException('denied', 'NotAllowedError'); }) } as unknown as XRSystemLike;
    const onEnd = vi.fn();
    const ctl = new ARSessionController({ xr, createRenderer: () => fakeRenderer(), overlayRoot: document.createElement('div'), onEnd });
    for (let i = 0; i < 10; i++) await expect(ctl.start()).rejects.toThrow();
    expect(onEnd).toHaveBeenCalledTimes(10);
  });
  test('start 호출 전에 막힌 경우(이미 활성)에는 onEnd를 부르지 않는다', async () => {
    const { ctl, onEnd } = setup();
    await ctl.start();
    await expect(ctl.start()).rejects.toThrow();
    expect(onEnd).not.toHaveBeenCalled();
  });
});

describe('정리는 멱등적이고 한 번만 실행된다', () => {
  test('사용자 end()와 세션 end 이벤트가 겹쳐도 cleanup은 정확히 1번', async () => {
    const { s, ctl, onEnd, renderer } = setup();
    await ctl.start();
    const hitCancel = s.cancel;
    await Promise.all([ctl.end(), ctl.end()]);
    s.fire('end');
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(hitCancel).toHaveBeenCalledTimes(1);
    expect(renderer.setAnimationLoop).toHaveBeenLastCalledWith(null);
    expect(s.listenerCount('end')).toBe(0);
    expect(ctl.active).toBe(false);
  });

  test('OS가 세션을 끝내면(end 이벤트만) 같은 정리가 수행된다', async () => {
    const { s, ctl, onEnd } = setup();
    await ctl.start();
    s.fire('end');
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(s.cancel).toHaveBeenCalledTimes(1);
    expect(ctl.active).toBe(false);
  });

  test('end 이벤트 리스너가 정리 후 남지 않는다', async () => {
    const { s, ctl } = setup();
    await ctl.start();
    expect(s.listenerCount('end')).toBe(1);
    await ctl.end();
    expect(s.listenerCount('end')).toBe(0);
  });

  test('세션이 없을 때 end()는 아무 일도 하지 않는다', async () => {
    const { ctl, onEnd } = setup();
    await ctl.end();
    expect(onEnd).not.toHaveBeenCalled();
  });

  test('정리 후 다시 시작할 수 있다 (재진입)', async () => {
    const s1 = fakeSession();
    const s2 = fakeSession();
    const queue = [s1, s2];
    const xr = { requestSession: vi.fn(async () => queue.shift()!.session) } as unknown as XRSystemLike;
    const onEnd = vi.fn();
    const ctl = new ARSessionController({ xr, createRenderer: () => fakeRenderer(), overlayRoot: document.createElement('div'), onEnd });
    await ctl.start();
    await ctl.end();
    await ctl.start();
    expect(ctl.active).toBe(true);
    await ctl.end();
    expect(onEnd).toHaveBeenCalledTimes(2);
    expect(s1.cancel).toHaveBeenCalledTimes(1);
    expect(s2.cancel).toHaveBeenCalledTimes(1);
  });

  test('10회 진입/종료 후에도 리스너·hit source가 누적되지 않는다', async () => {
    const sessions = Array.from({ length: 10 }, () => fakeSession());
    const xr = { requestSession: vi.fn(async () => sessions.shift()!.session) } as unknown as XRSystemLike;
    const all = [...sessions];
    const ctl = new ARSessionController({ xr, createRenderer: () => fakeRenderer(), overlayRoot: document.createElement('div'), onEnd: vi.fn() });
    for (let i = 0; i < 10; i++) {
      await ctl.start();
      await ctl.end();
    }
    for (const s of all) {
      expect(s.listenerCount('end')).toBe(0);
      expect(s.cancel).toHaveBeenCalledTimes(1);
    }
  });
});

describe('렌더러(WebGL 컨텍스트)는 requestSession 이후에만 만든다 (사용자 제스처와 폰에서 WebGL 생성 실패 대응)', () => {
  function ordered() {
    const order: string[] = [];
    const s = fakeSession();
    const xr: XRSystemLike = { requestSession: vi.fn(async () => (order.push('requestSession'), s.session)) } as unknown as XRSystemLike;
    const renderer = fakeRenderer();
    const createRenderer = vi.fn(() => (order.push('createRenderer'), renderer));
    const onEnd = vi.fn();
    const ctl = new ARSessionController({ xr, createRenderer, overlayRoot: document.createElement('div'), onEnd });
    return { order, ctl, createRenderer, onEnd, renderer, s };
  }
  test('requestSession → createRenderer 순서다', async () => {
    const { order, ctl } = ordered();
    await ctl.start();
    expect(order).toEqual(['requestSession', 'createRenderer']);
  });
  test('requestSession이 동기적으로 먼저 호출된다 (렌더러 생성을 기다리지 않는다)', async () => {
    const { order, ctl } = ordered();
    const p = ctl.start();
    expect(order).toEqual(['requestSession']); // start를 부른 같은 호출 스택에서 이미 요청했다
    await p;
  });
  test('세션 요청이 거부되면 렌더러는 아예 만들지 않는다 (WebGL 컨텍스트를 낭비하지 않는다)', async () => {
    const xr = { requestSession: vi.fn(async () => { throw new DOMException('denied', 'NotAllowedError'); }) } as unknown as XRSystemLike;
    const createRenderer = vi.fn(() => fakeRenderer());
    const onEnd = vi.fn();
    const ctl = new ARSessionController({ xr, createRenderer, overlayRoot: document.createElement('div'), onEnd });
    await expect(ctl.start()).rejects.toThrow();
    expect(createRenderer).not.toHaveBeenCalled();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
  test('렌더러 생성이 실패하면(WebGL 컨텍스트 오류) 세션을 닫고 정리한 뒤 reject한다', async () => {
    const s = fakeSession();
    const xr = { requestSession: vi.fn(async () => s.session) } as unknown as XRSystemLike;
    const onEnd = vi.fn();
    const ctl = new ARSessionController({
      xr,
      createRenderer: () => {
        throw new Error('THREE.WebGLRenderer: Error creating WebGL context.');
      },
      overlayRoot: document.createElement('div'),
      onEnd,
    });
    await expect(ctl.start()).rejects.toThrow(/WebGL/);
    expect(s.session.end).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(ctl.active).toBe(false);
  });
});

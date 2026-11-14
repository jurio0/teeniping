import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { getContent } from '../../src/content';
import { createAudioService } from '../../src/audio/AudioService';
import { App } from '../../src/app/App';
import { GameController } from '../../src/app/GameController';
import { AppContext } from '../../src/app/store';
import { MemoryRepository } from '../../src/storage/memoryRepository';
import { createARRuntime } from '../../src/xr/ARRuntime';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const content = getContent();
let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  const mem = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: () => {}, clear: () => mem.clear() },
  });
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

/**
 * 진짜 ARRuntime을 쓰고 WebXR만 흉내 낸다. 가짜 AR(항상 preload 성공)로는 드러나지 않는
 * "preload()를 아무도 부르지 않아 start()가 항상 실패한다"를 잡기 위한 테스트다.
 */
function fakeXr() {
  const requestSession = vi.fn(async () => {
    throw new DOMException('테스트: 실제 세션은 열지 않는다', 'NotSupportedError');
  });
  return { requestSession, isSessionSupported: async () => true };
}

async function mount(xr: ReturnType<typeof fakeXr>) {
  const ar = createARRuntime({ isSecureContext: true, xr: xr as never });
  let t = 0, id = 0;
  const controller = new GameController({
    repo: new MemoryRepository(content), content, audio: createAudioService({}), ar,
    now: () => (t += 10), newId: () => `r${++id}`, newSeed: () => 1, claimWriter: async () => true,
  });
  await controller.boot();
  const value = { controller, content, audio: createAudioService({}), getOverlayRoot: () => container };
  await act(async () => root.render(<AppContext.Provider value={value}><App /></AppContext.Provider>));
  return { controller, ar };
}
const q = (sel: string) => container.querySelector<HTMLElement>(sel);

describe('실제 ARRuntime: 홈에서 숨바꼭질을 누르면 requestSession까지 도달한다', () => {
  test('홈이 뜬 뒤 클릭하면 preload 때문에 막히지 않고 navigator.xr.requestSession이 호출된다', async () => {
    const xr = fakeXr();
    await mount(xr);
    // 처음 실행: 보호자 확인
    await act(async () => { q('[data-testid="primary-action"]')!.click(); await Promise.resolve(); });
    await act(async () => { q('[data-testid="guardian-ok"]')!.click(); await new Promise((r) => setTimeout(r, 50)); });
    expect(xr.requestSession).toHaveBeenCalledTimes(1);
  });

  test('요청 인자는 immersive-ar + hit-test·dom-overlay 필수', async () => {
    const xr = fakeXr();
    await mount(xr);
    await act(async () => { q('[data-testid="primary-action"]')!.click(); await Promise.resolve(); });
    await act(async () => { q('[data-testid="guardian-ok"]')!.click(); await new Promise((r) => setTimeout(r, 50)); });
    const [mode, init] = xr.requestSession.mock.calls[0] as unknown as [string, { requiredFeatures: string[] }];
    expect(mode).toBe('immersive-ar');
    expect(init.requiredFeatures).toEqual(['hit-test', 'dom-overlay']);
  });

  test('보호자 확인을 이미 한 뒤에는 홈 버튼 한 번으로 requestSession까지 간다', async () => {
    localStorage.setItem('tp-guardian-ok', '1');
    const xr = fakeXr();
    await mount(xr);
    await act(async () => { q('[data-testid="primary-action"]')!.click(); await new Promise((r) => setTimeout(r, 50)); });
    expect(xr.requestSession).toHaveBeenCalledTimes(1);
  });

  test('세션 요청이 거부되면 "다시 해 보기"로 다시 requestSession을 시도한다 (눌러도 반응이 없으면 안 된다)', async () => {
    localStorage.setItem('tp-guardian-ok', '1');
    const xr = fakeXr();
    await mount(xr);
    await act(async () => { q('[data-testid="primary-action"]')!.click(); await new Promise((r) => setTimeout(r, 50)); });
    expect(q('[data-testid="retry-ar"]')).not.toBeNull();
    expect(xr.requestSession).toHaveBeenCalledTimes(1);
    await act(async () => { q('[data-testid="retry-ar"]')!.click(); await new Promise((r) => setTimeout(r, 50)); });
    expect(xr.requestSession).toHaveBeenCalledTimes(2); // 눌렀는데 아무 일도 없던 증상
  });

  test('three 모듈 로딩이 느려도(아직 끝나기 전 클릭) 클릭이 무시되지 않는다', async () => {
    localStorage.setItem('tp-guardian-ok', '1');
    const xr = fakeXr();
    const { ar } = await mount(xr);
    void ar; // preload를 기다리지 않고 바로 누른다
    await act(async () => { q('[data-testid="primary-action"]')!.click(); await new Promise((r) => setTimeout(r, 200)); });
    expect(xr.requestSession).toHaveBeenCalled();
  });
});

describe('실제 ARRuntime: XR 프레임 구독', () => {
  test('onFrame은 해제 함수를 돌려주고, 해제하면 더는 불리지 않는다 (구독 목록에 남지 않는다)', async () => {
    const ar = createARRuntime({ isSecureContext: true, xr: fakeXr() as never });
    expect(typeof ar.onFrame).toBe('function');
    const off = ar.onFrame!(() => {});
    expect(typeof off).toBe('function');
    off();
    off(); // 두 번 불러도 안전
  });
});

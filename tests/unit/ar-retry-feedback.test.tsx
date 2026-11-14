import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { createAudioService } from '../../src/audio/AudioService';
import { App } from '../../src/app/App';
import { GameController } from '../../src/app/GameController';
import { AppContext } from '../../src/app/store';
import { MemoryRepository } from '../../src/storage/memoryRepository';
import { makeFakeAR } from '../helpers/fakeAR';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const content = getContent();
let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  const mem = new Map<string, string>([['tp-guardian-ok', '1']]);
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: () => {}, clear: () => mem.clear() },
  });
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const q = (sel: string) => container.querySelector<HTMLElement>(sel);
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

async function mount(ar: ReturnType<typeof makeFakeAR>) {
  let t = 0, id = 0;
  const controller = new GameController({ repo: new MemoryRepository(content), content, audio: createAudioService({}), ar, now: () => (t += 10), newId: () => `r${++id}`, newSeed: () => 1, claimWriter: async () => true });
  await controller.boot();
  const value = { controller, content, audio: createAudioService({}), getOverlayRoot: () => container };
  await act(async () => root.render(<AppContext.Provider value={value}><App /></AppContext.Provider>));
  return controller;
}

describe('"다시 해 보기"를 누르면 반응이 있어야 한다 (폰에서 눌러도 반응이 없던 증상)', () => {
  test('재시도하는 동안 "AR을 여는 중이에요"가 보이고 버튼은 중복으로 눌리지 않는다', async () => {
    const ar = makeFakeAR({ startRejects: true });
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await mount(ar);
    await act(async () => { q('[data-testid="primary-action"]')!.click(); await tick(); });
    expect(q('[data-testid="retry-ar"]')).not.toBeNull();

    ar.start = async () => {
      await gate; // 시작이 오래 걸리는 상황
      throw new Error('denied again');
    };
    await act(async () => { q('[data-testid="retry-ar"]')!.click(); await tick(); });
    expect(q('[data-testid="ar-opening"]')).not.toBeNull(); // 누른 즉시 눈에 보이는 반응
    expect(container.textContent).toContain('AR을 여는 중이에요');
    expect(q('[data-testid="retry-ar"]')).toBeNull(); // 연타로 세션을 여러 번 요청하지 않는다
    release();
    await act(async () => { await tick(); });
    expect(q('[data-testid="ar-opening"]')).toBeNull();
    expect(q('[data-testid="retry-ar"]')).not.toBeNull(); // 실패하면 다시 해 볼 수 있다
  });

  test('재시도가 성공하면 숨기기 화면으로 간다', async () => {
    const ar = makeFakeAR({ startRejects: true });
    await mount(ar);
    await act(async () => { q('[data-testid="primary-action"]')!.click(); await tick(); });
    ar.start = async () => (await import('../helpers/fakeAR')).fakeScene();
    await act(async () => { q('[data-testid="retry-ar"]')!.click(); await tick(50); });
    expect(container.querySelector('.app')!.getAttribute('data-phase')).toBe('HUNT_HIDING');
  });

  test('시작 버튼도 누르는 즉시 "여는 중" 표시가 나온다 (처음 시도에서도 반응이 보인다)', async () => {
    const ar = makeFakeAR();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const orig = ar.start;
    ar.start = async (r) => { await gate; return orig(r); };
    await mount(ar);
    await act(async () => { q('[data-testid="primary-action"]')!.click(); await tick(); });
    expect(q('[data-testid="ar-opening"]')).not.toBeNull();
    release();
    await act(async () => { await tick(50); });
    expect(container.querySelector('.app')!.getAttribute('data-phase')).toBe('HUNT_HIDING');
  });

  test('실패 사유는 아이 화면에 나오지 않는다', async () => {
    const ar = makeFakeAR();
    ar.start = async () => { throw Object.assign(new Error('secret technical detail'), { name: 'SecurityError' }); };
    await mount(ar);
    await act(async () => { q('[data-testid="primary-action"]')!.click(); await tick(); });
    expect(container.textContent).not.toContain('secret technical detail');
    expect(container.textContent).not.toContain('SecurityError');
  });
});

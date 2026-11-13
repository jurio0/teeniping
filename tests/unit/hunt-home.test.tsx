import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { createAudioService } from '../../src/audio/AudioService';
import { App } from '../../src/app/App';
import { GameController } from '../../src/app/GameController';
import { AppContext } from '../../src/app/store';
import { MemoryRepository } from '../../src/storage/memoryRepository';
import { makeFakeAR, type FakeAR } from '../helpers/fakeAR';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const content = getContent();
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  // happy-dom의 localStorage는 setItem이 없다. 실제 브라우저와 같은 동작의 메모리 저장소를 쓴다.
  const mem = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, String(v)),
      removeItem: (k: string) => void mem.delete(k),
      clear: () => mem.clear(),
    },
  });
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function mount(ar: FakeAR | null, repo = new MemoryRepository(content)) {
  let t = 0, id = 0;
  const controller = new GameController({
    repo, content, audio: createAudioService({}), ar,
    now: () => (t += 10), newId: () => `r${++id}`, newSeed: () => 1, claimWriter: async () => true,
  });
  await controller.boot();
  const value = { controller, content, audio: createAudioService({}), getOverlayRoot: () => container };
  await act(async () => root.render(<AppContext.Provider value={value}><App /></AppContext.Provider>));
  return { controller, ar };
}
const q = (sel: string) => container.querySelector<HTMLElement>(sel);
const click = async (sel: string) => {
  const el = q(sel);
  if (!el) throw new Error(`없음: ${sel}`);
  await act(async () => { el.click(); await Promise.resolve(); });
};
const phase = () => q('.app')!.getAttribute('data-phase');

describe('홈의 시작 버튼', () => {
  test('첫 실행의 주 버튼은 "숨바꼭질 하자"', async () => {
    await mount(makeFakeAR());
    expect(q('[data-testid="primary-action"]')!.textContent).toBe('숨바꼭질 하자');
  });
  test('옛 흐름(모험 선택·모드 선택)으로 가는 버튼이 홈에 없다', async () => {
    await mount(makeFakeAR());
    expect(container.textContent).not.toContain('모험 가자');
    expect(container.textContent).not.toContain('같이 놀자');
    expect(q('[data-testid="mode-flat"]')).toBeNull();
  });
  test('처음에는 보호자 확인을 거친다: "주변이 비어 있는 자리를 골랐어요"', async () => {
    await mount(makeFakeAR());
    await click('[data-testid="primary-action"]');
    expect(q('[data-testid="guardian-confirm"]')).not.toBeNull();
    expect(container.textContent).toContain('주변이 비어 있는 자리를 골랐어요');
    expect(phase()).toBe('HOME');
  });
  test('보호자 확인을 누르면 숨기기 단계가 시작된다', async () => {
    const { controller } = await mount(makeFakeAR());
    await click('[data-testid="primary-action"]');
    await click('[data-testid="guardian-ok"]');
    expect(phase()).toBe('HUNT_HIDING');
    expect(controller.getState().save.activeRun!.kind).toBe('hunt');
  });
  test('보호자 확인은 처음 한 번만 (다음부터는 바로 시작)', async () => {
    await mount(makeFakeAR());
    await click('[data-testid="primary-action"]');
    await click('[data-testid="guardian-ok"]');
    // 홈으로 돌아와 다시 누르면 확인 없이 시작
    await act(async () => { q('[data-testid="rest"]')!.click(); await Promise.resolve(); });
    expect(phase()).toBe('HOME');
    expect(q('[data-testid="primary-action"]')!.textContent).toBe('이어서 놀기');
    await click('[data-testid="primary-action"]');
    expect(q('[data-testid="guardian-confirm"]')).toBeNull();
    expect(phase()).toBe('HUNT_HIDING');
  });
  test('뒤로를 누르면 확인 화면에서 홈으로 돌아간다', async () => {
    await mount(makeFakeAR());
    await click('[data-testid="primary-action"]');
    await click('[data-testid="guardian-back"]');
    expect(q('[data-testid="guardian-confirm"]')).toBeNull();
    expect(q('[data-testid="primary-action"]')).not.toBeNull();
  });
});

describe('AR을 쓸 수 없을 때 (Review Focus 5)', () => {
  test('AR 미지원 기기에서는 놀이를 시작하지 않고 안내가 나온다', async () => {
    await mount(makeFakeAR({ support: { supported: false, reason: 'unsupported' } }));
    await click('[data-testid="primary-action"]');
    expect(q('[data-testid="ar-required"]')).not.toBeNull();
    expect(container.textContent).toContain('AR이 되는 기기에서 열어 주세요');
    expect(phase()).toBe('HOME');
  });
  test('AR 미지원이어도 정원 꾸미기는 열린다 (막다른 화면이 아니다)', async () => {
    await mount(makeFakeAR({ support: { supported: false, reason: 'no-webxr' } }));
    await click('[data-testid="primary-action"]');
    await click('[data-testid="open-garden"]');
    expect(phase()).toBe('GARDEN');
  });
  test('AR 클래스 자체가 없는 환경(ar=null)에서도 안내가 나온다', async () => {
    await mount(null);
    await click('[data-testid="primary-action"]');
    expect(q('[data-testid="ar-required"]')).not.toBeNull();
  });
  test('권한 거부(ar.start 실패) 뒤에는 "다시 해 보기"가 있고 누르면 다시 시도한다', async () => {
    const ar = makeFakeAR({ startRejects: true });
    await mount(ar);
    await click('[data-testid="primary-action"]');
    await click('[data-testid="guardian-ok"]');
    expect(q('[data-testid="ar-required"]')).not.toBeNull();
    expect(q('[data-testid="retry-ar"]')).not.toBeNull();
    const before = ar.started;
    await click('[data-testid="retry-ar"]');
    expect(ar.started).toBe(before + 1);
  });
  test('아이 화면에는 기술 용어가 나오지 않는다', async () => {
    await mount(makeFakeAR({ support: { supported: false, reason: 'insecure' } }));
    await click('[data-testid="primary-action"]');
    for (const tech of ['HTTPS', 'ARCore', 'WebXR', 'insecure', 'unsupported']) expect(container.textContent).not.toContain(tech);
  });
});

describe('이어하기와 받지 않은 선물', () => {
  test('진행 중인 판이 있으면 주 버튼이 "이어서 놀기"', async () => {
    const repo = new MemoryRepository(content);
    const a = await mount(makeFakeAR(), repo);
    await click('[data-testid="primary-action"]');
    await click('[data-testid="guardian-ok"]');
    expect(a.controller.getState().canResume).toBe(true);
    act(() => root.unmount());
    root = createRoot(container);
    await mount(makeFakeAR(), repo);
    expect(q('[data-testid="primary-action"]')!.textContent).toBe('이어서 놀기');
  });
  test('받지 않은 선물이 있으면 부팅 후 곧바로 선물 선택이다', async () => {
    const repo = new MemoryRepository(content);
    const { createDefaultSave } = await import('../../src/core/saveSchema');
    const s = { ...createDefaultSave('T0', content), revision: 1, pendingReward: { id: 'x', kind: 'story-decoration' as const, candidateIds: ['w1-flower-pot', 'w1-heart-bench'] } };
    await repo.commit(s);
    await mount(makeFakeAR(), repo);
    expect(phase()).toBe('REWARD_CHOICE');
  });
});

describe('localStorage가 막힌 환경 (시크릿 창·사이트 데이터 차단)', () => {
  test('보호자 확인 값을 저장하지 못해도 던지지 않고, 매번 확인을 묻는다', async () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } },
    });
    await mount(makeFakeAR());
    await click('[data-testid="primary-action"]');
    expect(q('[data-testid="guardian-confirm"]')).not.toBeNull();
    await click('[data-testid="guardian-ok"]');
    expect(phase()).toBe('HUNT_HIDING'); // 저장 실패에도 놀이는 시작된다
  });
});

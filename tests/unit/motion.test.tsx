import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { createAudioService } from '../../src/audio/AudioService';
import { App } from '../../src/app/App';
import { GameController } from '../../src/app/GameController';
import { AppContext } from '../../src/app/store';
import { MemoryRepository } from '../../src/storage/memoryRepository';
import { createDefaultSave } from '../../src/core/saveSchema';
import { fakeCamera, makeFakeAR } from '../helpers/fakeAR';
import { HuntComplete } from '../../src/ui/HuntComplete';
import { HuntEncounter } from '../../src/ui/HuntEncounter';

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
    value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear() },
  });
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});
const q = (sel: string) => container.querySelector<HTMLElement>(sel);

async function boot(reducedMotion: boolean) {
  const repo = new MemoryRepository(content);
  const s = createDefaultSave('T', content);
  s.settings.reducedMotion = reducedMotion;
  await repo.commit({ ...s, revision: 1 });
  const ar = makeFakeAR();
  let t = 0, id = 0;
  const controller = new GameController({ repo, content, audio: createAudioService({}), ar, now: () => (t += 10), newId: () => `r${++id}`, newSeed: () => 1, claimWriter: async () => true });
  await controller.boot();
  const value = { controller, content, audio: createAudioService({}), getOverlayRoot: () => container };
  return { controller, ar, value };
}
async function toEncounter(controller: GameController, ar: ReturnType<typeof makeFakeAR>) {
  await controller.startHuntRound(container);
  for (let i = 0; i < 5; i++) { ar.surface = [i * 1.2, 0, -3]; controller.hideHere(); }
  controller.beginSeeking();
  ar.camera = fakeCamera([0, 0, -1]);
  controller.tapWorld({ x: 200, y: 200 }, controller.getState().epoch);
}

describe('움직임 줄이기가 앱 전체에 전달된다', () => {
  test('설정이 켜져 있으면 앱 루트에 data-reduced-motion="true"', async () => {
    const { value } = await boot(true);
    await act(async () => root.render(<AppContext.Provider value={value}><App /></AppContext.Provider>));
    expect(q('.app')!.getAttribute('data-reduced-motion')).toBe('true');
  });
  test('설정이 꺼져 있으면 "false"', async () => {
    const { value } = await boot(false);
    await act(async () => root.render(<AppContext.Provider value={value}><App /></AppContext.Provider>));
    expect(q('.app')!.getAttribute('data-reduced-motion')).toBe('false');
  });
});

describe('초상 등장 연출', () => {
  test('움직임 줄이기가 꺼져 있으면 초상에 등장 애니메이션 클래스가 붙는다', async () => {
    const { controller, ar, value } = await boot(false);
    await toEncounter(controller, ar);
    act(() => root.render(<AppContext.Provider value={value}><HuntEncounter /></AppContext.Provider>));
    expect(q('[data-testid="hunt-portrait"]')!.classList.contains('pop-in')).toBe(true);
  });
  test('움직임 줄이기가 켜져 있으면 붙지 않는다', async () => {
    const { controller, ar, value } = await boot(true);
    await toEncounter(controller, ar);
    act(() => root.render(<AppContext.Provider value={value}><HuntEncounter /></AppContext.Provider>));
    expect(q('[data-testid="hunt-portrait"]')!.classList.contains('pop-in')).toBe(false);
  });
});

describe('색종이 연출 (캐치 확정)', () => {
  const finishDrawing = async (controller: GameController) => {
    controller.debugSolveStep(); // 부탁
    controller.debugSolveStep(); // 그리기
    await controller.flush();
  };
  test('색종이 스타일은 입력을 막지 않는다 (pointer-events: none이 레이어와 조각 모두에 있다)', () => {
    const css = readFileSync(join(process.cwd(), 'src/styles/screens.css'), 'utf8');
    expect(css).toMatch(/\.confetti-layer\s*\{[^}]*pointer-events:\s*none/);
    expect(css).toMatch(/\.confetti\s*\{[^}]*pointer-events:\s*none/);
  });
  test('움직임 줄이기가 꺼져 있으면 캐치 직후 색종이가 12개 보인다', async () => {
    const { controller, ar, value } = await boot(false);
    await act(async () => root.render(<AppContext.Provider value={value}><App /></AppContext.Provider>));
    await toEncounter(controller, ar);
    await act(async () => { await finishDrawing(controller); });
    const conf = [...container.querySelectorAll('.confetti')];
    expect(conf).toHaveLength(12);
  });
  test('움직임 줄이기가 켜져 있으면 색종이가 없다', async () => {
    const { controller, ar, value } = await boot(true);
    await act(async () => root.render(<AppContext.Provider value={value}><App /></AppContext.Provider>));
    await toEncounter(controller, ar);
    await act(async () => { await finishDrawing(controller); });
    expect(container.querySelectorAll('.confetti')).toHaveLength(0);
  });
  test('색종이는 몇 초 뒤 사라진다 (화면에 계속 남지 않는다)', async () => {
    const { controller, ar, value } = await boot(false);
    await act(async () => root.render(<AppContext.Provider value={value}><App /></AppContext.Provider>));
    await toEncounter(controller, ar);
    await act(async () => { await finishDrawing(controller); });
    expect(container.querySelectorAll('.confetti').length).toBeGreaterThan(0);
    for (let i = 0; i < 40; i++) await act(async () => controller.tick(50));
    expect(container.querySelectorAll('.confetti')).toHaveLength(0);
  });
});

describe('완료 화면 순차 등장', () => {
  test('친구마다 등장 지연이 0.12초씩 늘어난다', async () => {
    const { controller, ar, value } = await boot(false);
    await act(async () => root.render(<AppContext.Provider value={value}><App /></AppContext.Provider>));
    await controller.startHuntRound(container);
    act(() => root.render(<AppContext.Provider value={value}><HuntComplete /></AppContext.Provider>));
    const kids = [...container.querySelectorAll<HTMLElement>('.friends-row > *')];
    expect(kids.length).toBe(5);
    expect(kids.map((k) => k.style.animationDelay)).toEqual(['0s', '0.12s', '0.24s', '0.36s', '0.48s']);
    void ar;
  });
  test('움직임 줄이기가 켜져 있으면 등장 지연이 없다', async () => {
    const { controller, value } = await boot(true);
    await act(async () => root.render(<AppContext.Provider value={value}><App /></AppContext.Provider>));
    await controller.startHuntRound(container);
    act(() => root.render(<AppContext.Provider value={value}><HuntComplete /></AppContext.Provider>));
    const kids = [...container.querySelectorAll<HTMLElement>('.friends-row > *')];
    expect(kids.every((k) => !k.style.animationDelay)).toBe(true);
  });
});

import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { createAudioService } from '../../src/audio/AudioService';
import { App } from '../../src/app/App';
import { GameController } from '../../src/app/GameController';
import { AppContext } from '../../src/app/store';
import { MemoryRepository } from '../../src/storage/memoryRepository';
import { createDefaultSave } from '../../src/core/saveSchema';
import { makeFakeAR } from '../helpers/fakeAR';
import type { SaveV1 } from '../../src/core/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// 실제 앱처럼 모습(이미지)이 있는 콘텐츠: 실루엣 칸에 <img>가 그려지는 경로를 시험하려면 필요하다
const base = getContent();
const content = {
  ...base,
  appearances: base.characters.map((c) => ({
    id: c.primaryAppearanceId, characterId: c.id, sourcePath: 'x', assetUrl: `/assets/characters/${c.primaryAppearanceId}.webp`, sourceSha256: 'x',
    seasonKey: 's7', grade: '일반' as const, classificationStatus: 'x', notes: [], width: 200, height: 200, renderStyle: 'cutout' as const,
    alphaBounds: [0, 0, 1, 1] as [number, number, number, number], footPivot: [0.5, 1] as [number, number],
  })),
};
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

const withFriends = (ids: string[]): SaveV1 => {
  const s = createDefaultSave('T', content);
  for (const id of ids) {
    const ch = content.characters.find((c) => c.id === id)!;
    s.friends[id] = { firstCaughtAt: 'T', friendshipPoints: 1, unlockedAppearanceIds: [ch.primaryAppearanceId], activeAppearanceId: ch.primaryAppearanceId };
  }
  return s;
};
async function mount(friendIds: string[]) {
  const repo = new MemoryRepository(content);
  if (friendIds.length > 0) await repo.commit({ ...withFriends(friendIds), revision: 1 });
  let t = 0, id = 0;
  const controller = new GameController({ repo, content, audio: createAudioService({}), ar: makeFakeAR(), now: () => (t += 10), newId: () => `r${++id}`, newSeed: () => 1, claimWriter: async () => true });
  await controller.boot();
  const value = { controller, content, audio: createAudioService({}), getOverlayRoot: () => container };
  await act(async () => root.render(<AppContext.Provider value={value}><App /></AppContext.Provider>));
  return controller;
}
const q = (sel: string) => container.querySelector<HTMLElement>(sel);
const all = (sel: string) => [...container.querySelectorAll<HTMLElement>(sel)];

describe('도감 화면', () => {
  test('홈에 도감 버튼이 있고 누르면 도감이 열린다. 닫으면 홈으로 돌아온다', async () => {
    const c = await mount(['limeping']);
    expect(q('[data-testid="open-collection"]')).not.toBeNull();
    await act(async () => q('[data-testid="open-collection"]')!.click());
    expect(c.getState().app.phase).toBe('COLLECTION');
    expect(q('[data-testid="collection"]')).not.toBeNull();
    await act(async () => q('[data-testid="close-collection"]')!.click());
    expect(c.getState().app.phase).toBe('HOME');
    expect(q('[data-testid="home"]')).not.toBeNull();
  });

  test('처음 실행(친구가 한 명도 없음)에는 홈에 도감 버튼이 없다', async () => {
    await mount([]);
    expect(q('[data-testid="open-collection"]')).toBeNull();
  });

  test('친구 3마리면 3/전체이고, 시즌 탭을 돌며 보면 만난 칸은 정확히 그 3칸뿐이다', async () => {
    await mount(['limeping', 'museping', 'poljjakping']);
    await act(async () => q('[data-testid="open-collection"]')!.click());
    expect(q('[data-testid="collection-count"]')!.textContent).toContain(`3/${content.characters.length}`);
    // 칸은 시즌 탭마다 따로 그려진다(많은 칸을 한꺼번에 그리지 않는다). 모든 탭을 돌아 만난 칸을 모은다
    const metIds: string[] = [];
    let seen = 0;
    for (const s of ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 'movie1', 'movie2', 'misc']) {
      await act(async () => q(`[data-testid="season-tab-${s}"]`)!.click());
      const scroller = q('[data-testid="collection-grid"]')!;
      Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 100000 }); // 한 번에 다 보이게 크게
      await act(async () => { scroller.dispatchEvent(new Event('scroll')); await new Promise((r) => setTimeout(r, 40)); });
      const cells = all('[data-testid^="dex-"]').filter((c) => c.hasAttribute('data-met'));
      seen += cells.length;
      metIds.push(...cells.filter((c) => c.getAttribute('data-met') === 'true').map((c) => c.getAttribute('data-testid')!));
    }
    expect(seen).toBe(content.characters.length);
    expect(metIds.sort()).toEqual(['dex-limeping', 'dex-museping', 'dex-poljjakping']);
  });

  test('만난 칸은 이름이 보이고, 못 만난 칸은 이름 대신 ?이며 이름이 새지 않는다', async () => {
    await mount(['limeping']);
    await act(async () => q('[data-testid="open-collection"]')!.click());
    expect(q('[data-testid="dex-limeping"]')!.textContent).toContain('라임핑');
    const hidden = q('[data-testid="dex-museping"]')!;
    expect(hidden.getAttribute('data-met')).toBe('false');
    expect(hidden.textContent).toContain('?');
    expect(hidden.textContent).not.toContain('뮤즈핑');
    const img = hidden.querySelector('img');
    expect(img).not.toBeNull(); // 실루엣은 그림을 가려서 보이는 것이지 그림이 없는 것이 아니다
    expect(img!.getAttribute('alt') ?? '').not.toContain('뮤즈핑');
    expect(img!.getAttribute('alt')).toBe(''); // 장식용: 스크린리더가 이름을 읽지 않는다
    expect(hidden.getAttribute('aria-label') ?? '').not.toContain('뮤즈핑');
  });

  test('못 만난 칸의 그림은 실루엣으로 가려져 있다', async () => {
    await mount(['limeping']);
    await act(async () => q('[data-testid="open-collection"]')!.click());
    expect(q('[data-testid="dex-museping"]')!.classList.contains('silhouette')).toBe(true);
    expect(q('[data-testid="dex-limeping"]')!.classList.contains('silhouette')).toBe(false);
  });

  test('전체를 모두 만나면 "도감 완성!"이 보인다. 아니면 안 보인다', async () => {
    await mount(['limeping']);
    await act(async () => q('[data-testid="open-collection"]')!.click());
    expect(q('[data-testid="collection-complete"]')).toBeNull();
    await act(async () => q('[data-testid="close-collection"]')!.click());
    act(() => root.unmount());
    root = createRoot(container);
    await mount(content.characters.map((c) => c.id));
    await act(async () => q('[data-testid="open-collection"]')!.click());
    expect(q('[data-testid="collection-count"]')!.textContent).toContain(`${content.characters.length}/${content.characters.length}`);
    expect(q('[data-testid="collection-complete"]')!.textContent).toContain('도감 완성');
  });

  test('도감 칸은 4열 그리드로 줄 바꿈한다 (칸 너비가 스타일로 정해진다)', async () => {
    await mount(['limeping']);
    await act(async () => q('[data-testid="open-collection"]')!.click());
    expect(q('[data-testid="collection-grid"] .dex-grid')).not.toBeNull();
    const css = readFileSync(join(process.cwd(), 'src/styles/screens.css'), 'utf8');
    expect(css).toMatch(/\.dex-grid\s*\{[^}]*repeat\(4,/);
  });
});

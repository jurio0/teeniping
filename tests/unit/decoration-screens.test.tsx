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
import { makeFakeAR } from '../helpers/fakeAR';
import type { SaveV1 } from '../../src/core/types';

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
const all = (sel: string) => [...container.querySelectorAll<HTMLElement>(sel)];

async function boot(patch: (s: SaveV1) => void) {
  const s = createDefaultSave('T', content);
  const ch = content.characters[0]!;
  s.friends[ch.id] = { firstCaughtAt: 'T', friendshipPoints: 1, unlockedAppearanceIds: [ch.primaryAppearanceId], activeAppearanceId: ch.primaryAppearanceId };
  patch(s);
  const repo = new MemoryRepository(content);
  await repo.commit({ ...s, revision: 1 });
  let t = 0, id = 0;
  const controller = new GameController({ repo, content, audio: createAudioService({}), ar: makeFakeAR(), now: () => (t += 10), newId: () => `r${++id}`, newSeed: () => 1, claimWriter: async () => true });
  await controller.boot();
  const value = { controller, content, audio: createAudioService({}), getOverlayRoot: () => container };
  await act(async () => root.render(<AppContext.Provider value={value}><App /></AppContext.Provider>));
  return controller;
}
const openGarden = async () => act(async () => q('[data-testid="open-garden"]')!.click());

describe('정원: 장식마다 자기 그림이 보인다', () => {
  test('정원 칸에 놓인 장식은 각자의 그림(data-deco)이다 — 모두 같은 꽃이 아니다', async () => {
    const ids = ['w1-flower-pot', 'w1-rainbow', 'w1-mushroom-house', 'w1-swing', 'w1-star-lamp', 'w1-balloons'];
    await boot((s) => { s.ownedDecorationIds = ids; s.garden.decorationSlots = ids; });
    await openGarden();
    const placed = all('[data-testid^="deco-slot-"] [data-deco]').map((e) => e.getAttribute('data-deco'));
    expect(placed).toEqual(ids);
    expect(new Set(placed).size).toBe(6);
  });

  test('보관함 버튼에도 그림과 이름이 함께 있다 (예전엔 글자뿐)', async () => {
    await boot((s) => { s.ownedDecorationIds = ['w1-fountain', 'w1-picnic-mat']; });
    await openGarden();
    const fountain = q('[data-testid="inv-w1-fountain"]')!;
    expect(fountain.querySelector('[data-deco="w1-fountain"]')).not.toBeNull();
    expect(fountain.textContent).toContain('분수');
    const mat = q('[data-testid="inv-w1-picnic-mat"]')!;
    expect(mat.querySelector('[data-deco="w1-picnic-mat"]')).not.toBeNull();
    expect(mat.textContent).toContain('돗자리');
  });

  test('12개를 모두 가져도 정원 칸은 6개이고, 나머지 6개는 보관함에 있다', async () => {
    const all12 = content.decorations.map((d) => d.id);
    await boot((s) => { s.ownedDecorationIds = all12; s.garden.decorationSlots = all12.slice(0, 6); });
    await openGarden();
    expect(all('[data-testid^="deco-slot-"]')).toHaveLength(6);
    expect(all('[data-testid^="inv-w1-"]')).toHaveLength(6);
    expect(all('[data-testid^="inv-w1-"]').map((e) => e.getAttribute('data-testid'))).toEqual(all12.slice(6).map((id) => `inv-${id}`));
  });

  test('보관함 장식을 골라 빈 자리에 놓으면 그 그림이 칸에 나타난다', async () => {
    await boot((s) => { s.ownedDecorationIds = ['w1-swing']; });
    await openGarden();
    await act(async () => q('[data-testid="inv-w1-swing"]')!.click());
    await act(async () => q('[data-testid="deco-slot-2"]')!.click());
    await act(async () => { await Promise.resolve(); });
    expect(q('[data-testid="deco-slot-2"] [data-deco="w1-swing"]')).not.toBeNull();
    expect(q('[data-testid="inv-w1-swing"]')).toBeNull(); // 놓은 장식은 보관함에서 빠진다
  });

  test('움직임 줄이기가 꺼져 있으면 칸의 그림이 살짝 움직이고, 켜져 있으면 움직이지 않는다', async () => {
    await boot((s) => { s.ownedDecorationIds = ['w1-balloons']; s.garden.decorationSlots[0] = 'w1-balloons'; s.settings.reducedMotion = false; });
    await openGarden();
    expect(q('[data-testid="deco-slot-0"] .deco-sway, [data-testid="deco-slot-0"] .deco-twinkle')).not.toBeNull();
    act(() => root.unmount()); root = createRoot(container);
    await boot((s) => { s.ownedDecorationIds = ['w1-balloons']; s.garden.decorationSlots[0] = 'w1-balloons'; s.settings.reducedMotion = true; });
    await openGarden();
    expect(q('[data-testid="deco-slot-0"] [data-deco]')).not.toBeNull();
    expect(q('[data-testid="deco-slot-0"] .deco-sway')).toBeNull();
    expect(q('[data-testid="deco-slot-0"] .deco-twinkle')).toBeNull();
  });

  test('옛 저장(꽃화분 1개를 정원에 놓은 상태)이 그대로 열리고 자리가 유지된다 (Review Focus 3)', async () => {
    await boot((s) => { s.ownedDecorationIds = ['w1-flower-pot']; s.garden.decorationSlots[0] = 'w1-flower-pot'; s.offeredDecorationIds = ['w1-flower-pot', 'w1-heart-bench']; });
    await openGarden();
    expect(q('[data-testid="deco-slot-0"] [data-deco="w1-flower-pot"]')).not.toBeNull();
    expect(all('[data-testid^="deco-slot-"]')).toHaveLength(6);
  });
});

describe('선물 고르기: 후보마다 자기 그림이 보인다', () => {
  const withReward = (candidates: string[], kind: SaveV1['pendingReward'] extends infer P ? (P extends { kind: infer K } ? K : never) : never) => (s: SaveV1) => {
    s.pendingReward = { id: 'reward-x', kind, candidateIds: candidates };
  };
  test('장식 후보 두 개는 서로 다른 그림이다 (예전엔 둘 다 꽃)', async () => {
    await boot(withReward(['w1-flower-pot', 'w1-heart-bench'], 'story-decoration'));
    const shown = all('[data-testid^="reward-option-"] [data-deco]').map((e) => e.getAttribute('data-deco'));
    expect(shown).toEqual(['w1-flower-pot', 'w1-heart-bench']);
  });
  test('꽃잎 교환 후보 11개(새 장식 포함)도 각자 그림이 있다', async () => {
    const ids = content.decorations.map((d) => d.id).filter((id) => id !== 'w1-flower-pot');
    await boot((s) => { s.petals = 3; s.ownedDecorationIds = ['w1-flower-pot']; withReward(ids, 'petal-redemption')(s); });
    const shown = all('[data-testid^="reward-option-"] [data-deco]').map((e) => e.getAttribute('data-deco'));
    expect(shown).toEqual(ids);
    expect(all('[data-deco-fallback]')).toHaveLength(0);
  });
  test('스티커 후보 세 개도 각자의 그림이다', async () => {
    await boot(withReward(['sticker-star', 'sticker-heart', 'sticker-flower'], 'sticker'));
    const shown = all('[data-testid^="reward-option-"] [data-deco]').map((e) => e.getAttribute('data-deco'));
    expect(shown).toEqual(['sticker-star', 'sticker-heart', 'sticker-flower']);
    expect(container.textContent).toContain('별 스티커');
  });
  test('후보 이름이 그림 아래 글자로도 보인다', async () => {
    await boot(withReward(['w1-rainbow', 'w1-swing'], 'story-decoration'));
    expect(q('[data-testid="reward-option-w1-rainbow"]')!.textContent).toContain('무지개');
    expect(q('[data-testid="reward-option-w1-swing"]')!.textContent).toContain('그네');
  });
});

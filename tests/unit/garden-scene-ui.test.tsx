import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { createAudioService, type AudioService } from '../../src/audio/AudioService';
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
let cues: string[];

beforeEach(() => {
  cues = [];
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
const click = (sel: string) => act(async () => q(sel)!.click());

const FRIENDS = ['hachuping', 'limeping', 'museping'];
const friendRecord = (id: string, points = 1) => {
  const ch = content.characters.find((c) => c.id === id)!;
  return { firstCaughtAt: 'T', friendshipPoints: points, unlockedAppearanceIds: [ch.primaryAppearanceId], activeAppearanceId: ch.primaryAppearanceId };
};

async function boot(patch: (s: SaveV1) => void) {
  const s = createDefaultSave('T', content);
  patch(s);
  const repo = new MemoryRepository(content);
  await repo.commit({ ...s, revision: 1 });
  let t = 0, id = 0;
  const base = createAudioService({});
  const audio: AudioService = { ...base, playCue: async (cue: string) => void cues.push(cue) };
  const controller = new GameController({ repo, content, audio, ar: makeFakeAR(), now: () => (t += 10), newId: () => `r${++id}`, newSeed: () => 1, claimWriter: async () => true });
  await controller.boot();
  const value = { controller, content, audio, getOverlayRoot: () => container };
  await act(async () => root.render(<AppContext.Provider value={value}><App /></AppContext.Provider>));
  return controller;
}
const openGarden = () => click('[data-testid="open-garden"]');

const withFriends = (ids: string[], points = 1) => (s: SaveV1) => {
  for (const id of ids) s.friends[id] = friendRecord(id, points);
  s.garden.friendSlots = [ids[0] ?? null, ids[1] ?? null, ids[2] ?? null];
};

describe('정원 풍경: 친구', () => {
  test('친구 3칸과 장식 6칸이 모두 풍경 안의 누를 수 있는 자리로 있다', async () => {
    await boot(withFriends(FRIENDS));
    await openGarden();
    expect(all('[data-testid^="friend-slot-"]')).toHaveLength(3);
    expect(all('[data-testid^="deco-slot-"]')).toHaveLength(6);
    expect(q('[data-testid="garden-stage"] [data-testid="friend-slot-0"]')).not.toBeNull();
  });

  test('친구를 누르면 인사 말풍선이 뜨고 그 친구의 이름 소리가 난다', async () => {
    await boot(withFriends(FRIENDS, 3));
    await openGarden();
    await click('[data-testid="friend-slot-0"]');
    const g = q('[data-testid="greeting"]')!;
    expect(g.textContent).toBe('안녕! 반가워!');
    expect(cues).toEqual([content.characters.find((c) => c.id === 'hachuping')!.nameCueId]);
  });

  test('친밀도가 높을수록 인사가 길어진다', async () => {
    await boot(withFriends(FRIENDS, 6));
    await openGarden();
    await click('[data-testid="friend-slot-1"]');
    expect(q('[data-testid="greeting"]')!.textContent).toBe('우리 최고의 친구야!');
  });

  test('이웃한 두 친구를 연달아 누르면 함께 흔들리고, 떨어진 두 친구는 그렇지 않다', async () => {
    await boot(withFriends(FRIENDS));
    await openGarden();
    await click('[data-testid="friend-slot-0"]');
    await click('[data-testid="friend-slot-2"]');
    expect(all('.g-hop.wiggle')).toHaveLength(0);
    await click('[data-testid="friend-slot-1"]');
    expect(all('.g-hop.wiggle')).toHaveLength(2);
  });

  test('친구를 누르면 하트가 떠오른다', async () => {
    await boot(withFriends(FRIENDS));
    await openGarden();
    expect(all('.g-hearts')).toHaveLength(0);
    await click('[data-testid="friend-slot-0"]');
    expect(all('.g-hearts svg').length).toBeGreaterThan(0);
  });

  test('보관함의 친구는 글자 대신 얼굴 그림이고, 골라서 빈 자리에 세우면 풍경에 나타난다', async () => {
    await boot((s) => {
      for (const id of FRIENDS) s.friends[id] = friendRecord(id);
      s.garden.friendSlots = ['hachuping', null, null];
    });
    await openGarden();
    const inv = q('[data-testid="inv-friend-limeping"]')!;
    expect(inv.querySelector('.g-inv-face img, .g-inv-face .magic-card')).not.toBeNull();
    expect(inv.querySelector(':scope > span:not(.g-inv-face)')).toBeNull();
    expect(inv.getAttribute('aria-label')).toBe('라임핑');
    await click('[data-testid="inv-friend-limeping"]');
    await click('[data-testid="friend-slot-1"]');
    await act(async () => { await Promise.resolve(); });
    expect(q('[data-testid="friend-slot-1"] img, [data-testid="friend-slot-1"] [data-testid="magic-card"]')).not.toBeNull();
    expect(q('[data-testid="inv-friend-limeping"]')).toBeNull();
  });

  test('되돌리기는 방금 한 배치를 되돌린다', async () => {
    await boot((s) => {
      for (const id of FRIENDS) s.friends[id] = friendRecord(id);
      s.garden.friendSlots = ['hachuping', null, null];
    });
    await openGarden();
    expect(q('[data-testid="undo"]')!.hasAttribute('disabled')).toBe(true);
    await click('[data-testid="inv-friend-limeping"]');
    await click('[data-testid="friend-slot-2"]');
    await act(async () => { await Promise.resolve(); });
    expect(q('[data-testid="inv-friend-limeping"]')).toBeNull();
    await click('[data-testid="undo"]');
    await act(async () => { await Promise.resolve(); });
    expect(q('[data-testid="inv-friend-limeping"]')).not.toBeNull();
  });
});

describe('정원 풍경: 장식과 빈 잔디', () => {
  const decoSave = (s: SaveV1) => {
    withFriends(FRIENDS)(s);
    s.ownedDecorationIds = ['w1-flower-pot', 'w1-swing'];
    s.garden.decorationSlots = ['w1-flower-pot', null, null, null, null, null];
  };

  test('놓은 장식을 누르면 이름이 뜨며 반응하고, 빈 자리를 누르면 아무 일도 없다', async () => {
    await boot(decoSave);
    await openGarden();
    await click('[data-testid="deco-slot-1"]');
    expect(q('[data-testid="deco-label"]')).toBeNull();
    await click('[data-testid="deco-slot-0"]');
    expect(q('[data-testid="deco-label"]')!.textContent).toBe('꽃화분');
  });

  test('보관함에서 장식을 골라 빈 자리에 놓으면 그 장식이 그 자리에 나타난다', async () => {
    await boot(decoSave);
    await openGarden();
    await click('[data-testid="inv-w1-swing"]');
    expect(q('[data-testid="cancel-select"]')).not.toBeNull();
    expect(q('[data-testid="garden-stage"]')!.classList.contains('editing')).toBe(true);
    await click('[data-testid="deco-slot-3"]');
    await act(async () => { await Promise.resolve(); });
    expect(q('[data-testid="deco-slot-3"] [data-deco="w1-swing"]')).not.toBeNull();
    expect(q('[data-testid="cancel-select"]')).toBeNull();
  });

  test('취소를 누르면 고르기가 풀리고 풍경은 그대로다', async () => {
    await boot(decoSave);
    await openGarden();
    await click('[data-testid="inv-w1-swing"]');
    await click('[data-testid="cancel-select"]');
    expect(q('[data-testid="garden-stage"]')!.classList.contains('editing')).toBe(false);
    expect(q('[data-testid="deco-slot-3"] [data-deco]')).toBeNull();
  });

  test('빈 잔디를 누르면 작은 반짝임이 뜬다', async () => {
    await boot(decoSave);
    await openGarden();
    expect(all('[data-testid="lawn-spark"]')).toHaveLength(0);
    await act(async () => { q('[data-testid="garden-stage"]')!.click(); });
    expect(all('[data-testid="lawn-spark"]')).toHaveLength(1);
  });

  test('친구를 눌렀을 때는 빈 잔디 반짝임이 따로 뜨지 않는다', async () => {
    await boot(decoSave);
    await openGarden();
    await click('[data-testid="friend-slot-0"]');
    expect(all('[data-testid="lawn-spark"]')).toHaveLength(0);
  });
});

describe('정원 풍경: 시간대와 성장과 움직임 줄이기', () => {
  test('풍경은 하늘 시간대와 풍성함 단계를 표시한다', async () => {
    await boot(withFriends(FRIENDS));
    await openGarden();
    const stage = q('[data-testid="garden-stage"]')!;
    expect(['day', 'dusk', 'night']).toContain(stage.getAttribute('data-sky'));
    expect(Number(stage.getAttribute('data-tier'))).toBeGreaterThanOrEqual(1);
  });

  test('친구를 더 많이 만난 정원이 더 풍성하다 (꽃이 더 많다)', async () => {
    await boot(withFriends(FRIENDS));
    await openGarden();
    const few = all('.g-flower').length;
    act(() => root.unmount());
    root = createRoot(container);
    const many = content.characters.slice(0, 41).map((c) => c.id);
    await boot((s) => {
      for (const id of many) s.friends[id] = friendRecord(id);
      s.garden.friendSlots = [many[0]!, many[1]!, many[2]!];
    });
    await openGarden();
    expect(all('.g-flower').length).toBeGreaterThan(few);
  });

  test('움직임 줄이기가 켜져 있으면 풍경이 calm이 되고 나풀거리는 장식 움직임이 없다', async () => {
    await boot((s) => { withFriends(FRIENDS)(s); s.ownedDecorationIds = ['w1-balloons']; s.garden.decorationSlots[0] = 'w1-balloons'; s.settings.reducedMotion = true; });
    await openGarden();
    const stage = q('[data-testid="garden-stage"]')!;
    expect(stage.classList.contains('calm')).toBe(true);
    expect(stage.querySelector('.deco-sway, .deco-twinkle')).toBeNull();
  });

  test('움직임 줄이기가 꺼져 있으면 calm이 아니다', async () => {
    await boot((s) => { withFriends(FRIENDS)(s); s.settings.reducedMotion = false; });
    await openGarden();
    expect(q('[data-testid="garden-stage"]')!.classList.contains('calm')).toBe(false);
  });
});

describe('홈의 정원 미리보기', () => {
  test('친구가 있으면 같은 풍경이 읽기 전용으로 보인다 (누르는 자리가 없다)', async () => {
    await boot(withFriends(FRIENDS));
    const preview = q('[data-testid="garden-preview"]')!;
    expect(preview.querySelector('.g-scene.readonly')).not.toBeNull();
    expect(preview.querySelectorAll('button')).toHaveLength(0);
    expect(preview.querySelectorAll('img, [data-testid="magic-card"]').length).toBeGreaterThanOrEqual(3);
  });

  test('친구가 없으면 안내 문구가 풍경 위에 나온다', async () => {
    await boot((s) => { s.friends['hachuping'] = friendRecord('hachuping'); s.garden.friendSlots = [null, null, null]; });
    expect(q('[data-testid="garden-preview"]')!.textContent).toContain('정원에서 친구를 기다려요');
  });
});

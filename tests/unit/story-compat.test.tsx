import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { createAudioService } from '../../src/audio/AudioService';
import { App } from '../../src/app/App';
import { GameController } from '../../src/app/GameController';
import { AppContext } from '../../src/app/store';
import { applyCatch, startRun } from '../../src/core/progression';
import { createDefaultSave } from '../../src/core/saveSchema';
import { MemoryRepository } from '../../src/storage/memoryRepository';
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
    value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: () => {}, clear: () => mem.clear() },
  });
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

/** 숨바꼭질 이전 버전이 저장했을 법한 데이터. huntLevel·huntRoundsCompleted가 없다 */
async function legacyRepo(stage: 'none' | 'story-2of3' | 'story-3of3' | 'story-done-with-reward'): Promise<MemoryRepository> {
  const repo = new MemoryRepository(content);
  let s: SaveV1 = { ...createDefaultSave('T0', content), revision: 1 };
  await repo.commit(s);
  const writeLegacy = async (next: SaveV1) => {
    s = next;
    // 옛 버전의 저장에는 새 필드가 없었다
    const copy: Record<string, unknown> = JSON.parse(JSON.stringify(s));
    delete copy.huntLevel;
    delete copy.huntRoundsCompleted;
    (repo as unknown as { main: string }).main = JSON.stringify(copy);
  };
  if (stage === 'none') {
    await writeLegacy(s);
    return repo;
  }
  s = startRun(s, { kind: 'story', episodeId: 'w1-e1', seed: 1, runId: 'old', nowIso: 'T1' }, content);
  await repo.commit(s);
  const slots = stage === 'story-2of3' ? [0, 1] : [0, 1, 2];
  for (const i of slots) {
    s = applyCatch(s, { runId: 'old', slotIndex: i, result: null, nowIso: `T${i + 2}` }, content);
    await repo.commit(s);
  }
  await writeLegacy(s);
  return repo;
}

async function boot(repo: MemoryRepository) {
  let t = 0, id = 0;
  const controller = new GameController({
    repo, content, audio: createAudioService({}), ar: makeFakeAR(),
    now: () => (t += 10), newId: () => `n${++id}`, newSeed: () => 1, claimWriter: async () => true,
  });
  await controller.boot();
  const value = { controller, content, audio: createAudioService({}), getOverlayRoot: () => container };
  await act(async () => root.render(<AppContext.Provider value={value}><App /></AppContext.Provider>));
  return controller;
}
const phase = () => container.querySelector('.app')!.getAttribute('data-phase');

describe('숨바꼭질 이전 버전의 저장 (Review Focus 4)', () => {
  test('아무 진행도 없는 옛 저장은 기본값이 채워져 홈이 열린다', async () => {
    const c = await boot(await legacyRepo('none'));
    expect(phase()).toBe('HOME');
    expect(c.getState().save.huntLevel).toBe(1);
    expect(c.getState().save.huntRoundsCompleted).toBe(0);
    expect(c.getState().storageIssue).not.toBe('corrupt'); // 손상으로 오인하지 않는다
  });
  test('이야기 3/3인 옛 저장은 부팅에서 마무리되어 선물을 먼저 고른다 (중복 지급 없음)', async () => {
    const c = await boot(await legacyRepo('story-3of3'));
    expect(phase()).toBe('REWARD_CHOICE');
    expect(c.getState().save.pendingReward!.candidateIds).toEqual(['w1-flower-pot', 'w1-heart-bench']);
    expect(c.getState().save.completedEpisodeIds).toEqual(['w1-e1']);
    expect(c.getState().save.activeRun).toBeNull();
    expect(c.getState().save.petals).toBe(0);
    expect(Object.keys(c.getState().save.friends)).toHaveLength(3);
  });
  test('이야기 3/3 옛 저장의 선물을 고르면 정원으로 가고 다시 부팅해도 중복 지급이 없다', async () => {
    const repo = await legacyRepo('story-3of3');
    const c = await boot(repo);
    await act(async () => { await c.pickReward('w1-heart-bench'); });
    expect(phase()).toBe('GARDEN');
    act(() => root.unmount());
    root = createRoot(container);
    const c2 = await boot(repo);
    expect(c2.getState().save.ownedDecorationIds).toEqual(['w1-heart-bench']);
    expect(c2.getState().save.pendingReward).toBeNull();
    expect(phase()).toBe('HOME');
  });
  test('이야기 2/3로 남은 옛 저장도 열리고 홈에서 숨바꼭질을 시작할 수 있다. 친구는 보존된다', async () => {
    const c = await boot(await legacyRepo('story-2of3'));
    expect(phase()).toBe('HOME');
    expect(Object.keys(c.getState().save.friends).sort()).toEqual(['chachaping', 'hachuping']);
    // 옛 이야기를 이어서 하는 화면은 없다. 주 버튼은 숨바꼭질이다.
    expect(container.textContent).not.toContain('모험 가자');
    await act(async () => { await c.startHuntRound(container); });
    expect(phase()).toBe('HUNT_HIDING');
    expect(Object.keys(c.getState().save.friends).sort()).toEqual(['chachaping', 'hachuping']);
  });
  test('새 흐름에는 이야기 모험을 새로 만드는 진입점이 없다', async () => {
    const c = await boot(await legacyRepo('none'));
    expect((c as unknown as Record<string, unknown>).confirmAdventure).toBeUndefined();
    expect((c as unknown as Record<string, unknown>).chooseMode).toBeUndefined();
    expect((c as unknown as Record<string, unknown>).startTap).toBeUndefined();
    expect((c as unknown as Record<string, unknown>).openAdventures).toBeUndefined();
  });
});

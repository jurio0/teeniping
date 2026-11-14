import { describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { createAudioService } from '../../src/audio/AudioService';
import { GameController, type ControllerDeps } from '../../src/app/GameController';
import { MemoryRepository } from '../../src/storage/memoryRepository';
import { fakeCamera, makeFakeAR, type FakeAR } from '../helpers/fakeAR';
import { SaveFailedError, type LoadResult, type SaveRepository } from '../../src/storage/SaveRepository';
import { createDefaultSave, validateSave, SaveValidationError } from '../../src/core/saveSchema';
import type { SaveV1 } from '../../src/core/types';

const content = getContent();
let n = 0;
const base = (repo: SaveRepository, over: Partial<ControllerDeps> = {}): ControllerDeps => {
  let t = 1_000_000;
  let seed = 0;
  return { repo, content, audio: createAudioService({}), ar: null, now: () => (t += 10), newId: () => `id-${++n}`, newSeed: () => ++seed, claimWriter: async () => true, ...over };
};
const mk = async (repo: SaveRepository = new MemoryRepository(content), over: Partial<ControllerDeps> = {}) => {
  const c = new GameController(base(repo, over));
  await c.boot();
  return c;
};
const root = () => document.createElement('div');
/** 숨바꼭질을 시작하고 5마리를 숨겨 찾기 단계까지 간다 */
async function seekingRound(c: GameController, ar: FakeAR): Promise<void> {
  await c.startHuntRound(root());
  for (let i = 0; i < 5; i++) {
    ar.surface = [i * 1.2, 0, -3];
    c.hideHere();
  }
  c.beginSeeking();
}
/** slot 하나를 찾아 부탁과 캐치를 끝낸다 */
async function findSlot(c: GameController, ar: FakeAR, slot: number): Promise<void> {
  ar.camera = fakeCamera([slot * 1.2, 0, -1]);
  c.tapWorld({ x: 200, y: 200 }, c.getState().epoch);
  for (let k = 0; k < 2; k++) c.debugSolveStep();
  await c.flush();
}

class CorruptRepo extends MemoryRepository {
  async load(): Promise<LoadResult> {
    return { kind: 'corrupt', backup: null };
  }
  async commit(): Promise<void> {
    throw new SaveFailedError('corrupt');
  }
}

describe('리뷰 #1 손상된 저장: 복구 선택이 사라지지 않는다', () => {
  test('손상 상태에서 아이가 눌러도 corrupt 안내와 복구 수단이 유지된다', async () => {
    const ar = makeFakeAR();
    const c = await mk(new CorruptRepo(content), { ar });
    expect(c.getState().storageIssue).toBe('corrupt');
    await c.startHuntRound(root());
    await c.flush();
    expect(c.getState().storageIssue).toBe('corrupt'); // 저장 실패 안내가 덮어쓰지 않는다
  });
  test('손상 상태에서도 숨바꼭질은 메모리로 계속할 수 있고 멈춰 보이지 않는다', async () => {
    const ar = makeFakeAR();
    const c = await mk(new CorruptRepo(content), { ar });
    await seekingRound(c, ar);
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
    ar.camera = fakeCamera([0, 0, -1]);
    c.tapWorld({ x: 200, y: 200 }, c.getState().epoch);
    expect(c.getState().app.phase).toBe('HUNT_ENCOUNTER');
    for (let k = 0; k < 2; k++) c.debugSolveStep();
    await c.flush();
    expect(c.getState().app.phase).toBe('HUNT_SEEKING'); // 저장은 못 하지만 아이는 멈추지 않는다
    expect(Object.keys(c.getState().save.friends)).toHaveLength(1);
    expect(c.getState().storageIssue).toBe('corrupt');
  });
  test('손상된 저장은 보호자가 resetAll을 해도 백업이 있으면 복구하고, 없으면 새로 시작한다', async () => {
    const repo = new (class extends CorruptRepo {
      resetTried = false;
      async restoreBackup(): Promise<SaveV1> {
        throw new SaveFailedError('no backup');
      }
    })(content);
    const c = await mk(repo);
    await expect(c.resetAll()).resolves.toBeUndefined();
    // 쓸 수 없는 저장소라도 메모리에서 새로 시작하고, 손상 안내는 해결된다(기존 기록은 건드리지 않았다)
    expect(c.getState().storageIssue).not.toBe('corrupt');
  });
});

describe('리뷰 #5 boot는 저장소 오류에도 reject하지 않는다', () => {
  test('load가 throw해도 메모리로 시작한다', async () => {
    const repo = new (class extends MemoryRepository {
      async load(): Promise<LoadResult> { throw new Error('idb exploded'); }
    })(content);
    const c = new GameController(base(repo));
    await expect(c.boot()).resolves.toBeUndefined();
    expect(c.getState().app.phase).toBe('HOME');
    expect(c.getState().storageIssue).not.toBeNull();
  });
  test('읽기 전용 탭에서 미완료 3/3 run이 있어도 boot가 실패하지 않는다', async () => {
    const seed = new MemoryRepository(content);
    const ar = makeFakeAR();
    const a = await mk(seed, { ar });
    await seekingRound(a, ar);
    for (let i = 0; i < 5; i++) await findSlot(a, ar, i);
    const b = new GameController(base(seed, { claimWriter: async () => false }));
    await expect(b.boot()).resolves.toBeUndefined();
    expect(b.getState().storageIssue).toBe('read-only');
  });
});

describe('리뷰 #12 가져오기·검증의 경계', () => {
  const full = (): any => JSON.parse(JSON.stringify(createDefaultSave('T', content)));
  // 로스터가 바뀌어도 옛 저장이 열리도록, 알 수 없는 친구는 거부가 아니라 읽을 때 걷어낸다(설계서 3.2).
  // 그래도 Object.prototype 키가 친구로 *인정*되면 안 된다: 걷어낸 결과에 남아 있지 않아야 한다.
  test("friendSlots에 'constructor' 같은 Object.prototype 키는 친구로 인정되지 않고 비워진다", () => {
    const s = full();
    s.garden.friendSlots = ['constructor', null, null];
    const out = validateSave(s, content);
    expect(out.garden.friendSlots).toEqual([null, null, null]);
  });
  test("friends의 키로 '__proto__'/'constructor'는 알 수 없는 친구로 걷어낸다", () => {
    const s = full();
    s.friends = JSON.parse('{"constructor":{"firstCaughtAt":"t","friendshipPoints":1,"unlockedAppearanceIds":[],"activeAppearanceId":"x"},"__proto__":{"firstCaughtAt":"t","friendshipPoints":1,"unlockedAppearanceIds":[],"activeAppearanceId":"x"}}');
    const out = validateSave(s, content);
    expect(Object.keys(out.friends)).toEqual([]);
    expect(Object.hasOwn(out.friends, 'constructor')).toBe(false);
  });
  test('activeSlotIndex가 완료되지 않은 첫 슬롯과 다르면 거부한다', () => {
    const s = full();
    s.activeRun = { id: 'r', kind: 'story', episodeId: 'w1-e1', worldId: 'w1', seed: 1, slots: content.episodes[0]!.encounterSlots, completedSlots: [], activeSlotIndex: 3, modePreference: 'flat' };
    expect(() => validateSave(s, content)).toThrow(SaveValidationError);
    s.activeRun.activeSlotIndex = 0;
    expect(() => validateSave(s, content)).not.toThrow();
    s.activeRun.completedSlots = [0, 1];
    s.activeRun.activeSlotIndex = 2;
    expect(() => validateSave(s, content)).not.toThrow();
    s.activeRun.completedSlots = [0, 1, 2];
    s.activeRun.activeSlotIndex = 3;
    expect(() => validateSave(s, content)).not.toThrow();
  });
  test('appliedEventIds는 오래된 것부터 잘라 상한을 넘지 않는다', async () => {
    const { applyCatch, startRun } = await import('../../src/core/progression');
    let s = createDefaultSave('T', content);
    s = { ...s, appliedEventIds: Array.from({ length: 1990 }, (_, i) => `old-${i}`) };
    s = startRun(s, { kind: 'story', episodeId: 'w1-e1', seed: 1, runId: 'r', nowIso: 'T' }, content);
    for (let i = 0; i < 3; i++) s = applyCatch(s, { runId: 'r', slotIndex: i, result: null, nowIso: 'T' }, content);
    expect(s.appliedEventIds.length).toBeLessThanOrEqual(1000);
    expect(s.appliedEventIds).toContain('catch:r:2');
    expect(() => validateSave(s, content)).not.toThrow();
  });
});

describe('리뷰 #15 resetAll은 손상된 저장 위에서 보호자 의도를 따른다', () => {
  test('실제 저장소가 손상 상태여도 초기화하면 새 기록으로 교체되고 손상은 해결된다', async () => {
    const repo = new MemoryRepository(content);
    const ar = makeFakeAR();
    const seeded = await mk(repo, { ar });
    await seeded.startHuntRound(root());
    await seeded.flush();
    // 저장 레코드를 직접 손상시킨다
    (repo as unknown as { main: string }).main = '{not json';
    const c = await mk(repo);
    expect(c.getState().storageIssue).toBe('corrupt');
    await c.resetAll();
    expect(c.getState().storageIssue).toBe("unavailable");
    const r = await repo.load();
    expect(r.kind).toBe('ok');
    if (r.kind === 'ok') expect(Object.keys(r.save.friends)).toHaveLength(0);
    expect(c.getState().app.phase).toBe('HOME');
  });
  test('읽기 전용 창에서는 초기화·가져오기를 하지 않는다', async () => {
    const repo = new MemoryRepository(content);
    const c = await mk(repo, { claimWriter: async () => false });
    await c.resetAll();
    expect((await repo.load()).kind).toBe('empty');
    await expect(c.importJson(JSON.stringify(createDefaultSave('T', content)))).rejects.toThrow();
    expect((await repo.load()).kind).toBe('empty');
  });
});


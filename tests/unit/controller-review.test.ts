import { describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { createAudioService } from '../../src/audio/AudioService';
import { GameController, type ControllerDeps } from '../../src/app/GameController';
import type { ARRuntime, ARRuntimeEvent } from '../../src/app/ports';
import { FlatScene } from '../../src/render/FlatScene';
import { MemoryRepository } from '../../src/storage/memoryRepository';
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
const solve = (c: GameController) => expect(c.debugSolveStep()).toBe(true);
async function toRequest(c: GameController) {
  await c.confirmAdventure();
  await c.chooseMode('flat');
  c.startTap();
}
async function catchOne(c: GameController) {
  solve(c); solve(c); solve(c);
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
    const c = await mk(new CorruptRepo(content));
    expect(c.getState().storageIssue).toBe('corrupt');
    await c.confirmAdventure().catch(() => {});
    await c.flush();
    expect(c.getState().storageIssue).toBe('corrupt'); // 저장 실패 안내가 덮어쓰지 않는다
  });
  test('손상 상태에서도 그림 정원 놀이는 메모리로 계속할 수 있고 멈춰 보이지 않는다', async () => {
    const c = await mk(new CorruptRepo(content));
    await c.confirmAdventure();
    expect(c.getState().app.phase).toBe('MODE_SELECT');
    await c.chooseMode('flat');
    c.startTap();
    solve(c);
    expect(c.getState().app.phase).toBe('REQUEST');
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

describe('리뷰 #2 이어하기 중 AR에서 2D로 바꾸면 화면이 비지 않는다', () => {
  test('switchTo2D 뒤 FIND에 plan/peek이 준비된다', async () => {
    const repo = new MemoryRepository(content);
    const a = await mk(repo);
    await toRequest(a);
    await catchOne(a);
    const ar: ARRuntime & { fire: (e: ARRuntimeEvent) => void } = (() => {
      const ls: ((e: ARRuntimeEvent) => void)[] = [];
      return {
        support: async () => ({ supported: true, reason: 'ok' as const }),
        preload: async () => {},
        start: async () => new FlatScene(),
        confirmPlacement: () => true, restartPlacement() {}, end: async () => {},
        subscribe: (cb) => (ls.push(cb), () => void ls.splice(ls.indexOf(cb), 1)),
        fire: (e) => ls.forEach((l) => l(e)),
      };
    })();
    const b = await mk(repo, { ar });
    await b.confirmAdventure();
    await b.chooseMode('ar', document.createElement('div'));
    expect(b.getState().app.phase).toBe('AR_PLACEMENT');
    await b.switchTo2D();
    expect(b.getState().app.phase).toBe('FIND');
    expect(b.getState().plan).not.toBeNull();
    expect(b.getState().stage).not.toBeNull();
    expect(b.peekView()).not.toBeNull();
  });
});

describe('리뷰 #3 저장 실패 후 다시 저장해도 캐치가 없는데 친구 카드로 가지 않는다', () => {
  test('CAPTURE 중 설정 저장이 실패한 뒤 다시 저장해도 빈 친구 카드가 되지 않는다', async () => {
    class Flaky extends MemoryRepository {
      fail = 0;
      async commit(next: SaveV1) {
        if (this.fail > 0) { this.fail--; throw new SaveFailedError('quota'); }
        return super.commit(next);
      }
    }
    const repo = new Flaky(content);
    const c = await mk(repo);
    await toRequest(c);
    solve(c); solve(c); // CAPTURE
    expect(c.getState().app.phase).toBe('CAPTURE');
    repo.fail = 1;
    await c.saveSettings({ sound: false });
    expect(c.getState().app.phase).toBe('PAUSED');
    await c.retrySave();
    expect(c.getState().app.phase).toBe('CAPTURE'); // 캐치는 아직 안 했으므로 캐치 화면으로
    expect(c.getState().capture).not.toBeNull();
    expect(Object.keys(c.getState().save.friends)).toHaveLength(0);
  });
});

describe('리뷰 #4 세 번째 캐치 후 나가도 모험이 마무리되고 다시 시작할 수 있다', () => {
  test('3/3 상태로 quit하면 finish가 적용되어 선물 선택으로 이어지고 confirmAdventure가 던지지 않는다', async () => {
    const c = await mk();
    await toRequest(c);
    for (let i = 0; i < 3; i++) {
      await catchOne(c);
      if (i < 2) await c.nextFriend();
    }
    expect(c.getState().save.activeRun!.completedSlots).toHaveLength(3);
    await c.quit();
    expect(c.getState().save.activeRun).toBeNull();
    expect(c.getState().save.pendingReward).not.toBeNull();
    expect(c.getState().app.phase).toBe('REWARD_CHOICE');
    await expect(c.confirmAdventure()).resolves.toBeUndefined();
  });
  test('confirmAdventure는 시작 실패를 던지지 않는다 (unhandled rejection 방지)', async () => {
    const c = await mk();
    await c.confirmAdventure();
    await expect(c.confirmAdventure()).resolves.toBeUndefined();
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
    const a = await mk(seed);
    await toRequest(a);
    for (let i = 0; i < 3; i++) { await catchOne(a); if (i < 2) await a.nextFriend(); }
    const b = new GameController(base(seed, { claimWriter: async () => false }));
    await expect(b.boot()).resolves.toBeUndefined();
    expect(b.getState().storageIssue).toBe('read-only');
  });
});

describe('리뷰 #8 AR 불연속 뒤 다시 놓기는 배치 모드를 다시 연다', () => {
  test('needsPlacement 재개 시 ar.restartPlacement가 호출된다', async () => {
    let restarted = 0;
    const ls: ((e: ARRuntimeEvent) => void)[] = [];
    const ar: ARRuntime = {
      support: async () => ({ supported: true, reason: 'ok' }), preload: async () => {}, start: async () => new FlatScene(),
      confirmPlacement: () => true, restartPlacement: () => void restarted++, end: async () => {},
      subscribe: (cb) => (ls.push(cb), () => void 0),
    };
    const c = await mk(new MemoryRepository(content), { ar });
    await c.confirmAdventure();
    await c.chooseMode('ar', document.createElement('div'));
    c.confirmPlacement();
    c.startTap();
    ls.forEach((l) => l({ type: 'discontinuity' }));
    c.resume();
    expect(c.getState().app.phase).toBe('AR_PLACEMENT');
    expect(restarted).toBe(1);
  });
});

describe('리뷰 #9 일시정지가 겹쳐도 다른 친구의 캐치가 확정되지 않는다', () => {
  test('캐치 저장 중 pause → resume 해도 slot 1이 끼어들지 않는다', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    class Slow extends MemoryRepository {
      slow = false;
      async commit(next: SaveV1) {
        if (this.slow && next.friends.hachuping) await gate;
        return super.commit(next);
      }
    }
    const repo = new Slow(content);
    const c = await mk(repo);
    await toRequest(c);
    solve(c); solve(c);
    repo.slow = true;
    c.debugSolveStep(); // 캐치 시작(저장 대기)
    c.pause('tracking');
    c.resume();
    release();
    await c.flush();
    for (let i = 0; i < 5; i++) c.tick(50);
    await c.flush();
    expect(Object.keys(c.getState().save.friends)).toEqual(['hachuping']);
    expect(c.getState().save.activeRun!.completedSlots).toEqual([0]);
  });
});

describe('리뷰 #10 겹친 저장이 서로를 깨뜨리지 않는다', () => {
  test('finishAdventure를 두 번 연달아 눌러도 save-failed가 되지 않는다', async () => {
    const c = await mk();
    await toRequest(c);
    for (let i = 0; i < 3; i++) { await catchOne(c); if (i < 2) await c.nextFriend(); }
    await Promise.all([c.finishAdventure(), c.finishAdventure()]);
    expect(c.getState().notice).not.toBe('save-failed');
    expect(c.getState().storageIssue).not.toBe('save-failed');
    expect(c.getState().save.pendingReward).not.toBeNull();
  });
  test('정원 편집 두 개를 동시에 해도 둘 다 반영된다', async () => {
    const c = await mk();
    await toRequest(c);
    for (let i = 0; i < 3; i++) { await catchOne(c); if (i < 2) await c.nextFriend(); }
    await c.finishAdventure();
    await c.pickReward('w1-flower-pot');
    await Promise.all([c.garden.placeDecoration(0, 'w1-flower-pot'), c.setFavorite('chachaping')]);
    expect(c.getState().save.garden.decorationSlots[0]).toBe('w1-flower-pot');
    expect(c.getState().save.favoriteCharacterId).toBe('chachaping');
  });
  test('설정 저장이 캐치 저장과 겹쳐도 캐치가 유실되지 않는다', async () => {
    const c = await mk();
    await toRequest(c);
    solve(c); solve(c);
    const p = c.saveSettings({ sound: false });
    solve(c);
    await p;
    await c.flush();
    expect(Object.keys(c.getState().save.friends)).toEqual(['hachuping']);
    expect(c.getState().save.settings.sound).toBe(false);
  });
});

describe('리뷰 #12 가져오기·검증의 경계', () => {
  const full = (): any => JSON.parse(JSON.stringify(createDefaultSave('T', content)));
  test("friendSlots에 'constructor' 같은 Object.prototype 키를 허용하지 않는다", () => {
    const s = full();
    s.garden.friendSlots = ['constructor', null, null];
    expect(() => validateSave(s, content)).toThrow(SaveValidationError);
  });
  test("friends의 키로 '__proto__'/'constructor'도 알 수 없는 친구로 거부한다", () => {
    const s = full();
    s.friends = JSON.parse('{"constructor":{"firstCaughtAt":"t","friendshipPoints":1,"unlockedAppearanceIds":[],"activeAppearanceId":"x"}}');
    expect(() => validateSave(s, content)).toThrow(SaveValidationError);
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
    const seeded = await mk(repo);
    await seeded.confirmAdventure();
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

describe('리뷰 #18 쉬기 안내는 어떤 선택을 해도 지워진다', () => {
  test('nextFriend/quit 뒤에는 rest 안내가 남지 않는다', async () => {
    const c = await mk();
    await c.saveSettings({ breakMinutes: 5 });
    await toRequest(c);
    for (let k = 0; k < 6100; k++) { c.tick(50); if (k % 400 === 0) { c.press(c.getState().epoch); c.release(c.getState().epoch); } }
    await catchOne(c);
    expect(c.getState().notice).toBe('rest');
    await c.nextFriend();
    expect(c.getState().notice).toBeNull();
  });
  test('quit도 rest 안내를 지운다', async () => {
    const c = await mk();
    await c.saveSettings({ breakMinutes: 5 });
    await toRequest(c);
    for (let k = 0; k < 6100; k++) { c.tick(50); if (k % 400 === 0) { c.press(c.getState().epoch); c.release(c.getState().epoch); } }
    await catchOne(c);
    expect(c.getState().notice).toBe('rest');
    await c.quit();
    expect(c.getState().notice).toBeNull();
  });
});

describe('리뷰 #16 방울: 빈 곳 탭 3회면 방울이 커진다 (UI가 빈 곳 탭을 전달한다)', () => {
  test('bubbles 놀이에서 controller.missTap 3회 → hitScale 1.25', async () => {
    // w1-e1의 세 번째 친구(바로핑)가 bubbles다. 앞의 두 친구를 건너뛰어 도달한다.
    const c = await mk();
    await toRequest(c);
    for (let i = 0; i < 2; i++) { await catchOne(c); await c.nextFriend(); }
    solve(c); // 발견 → REQUEST (bubbles)
    expect(c.getState().plan!.miniGameId).toBe('bubbles');
    const ep = c.getState().epoch;
    expect((c.getState().mini as { hitScale: number }).hitScale).toBe(1);
    c.missTap(ep); c.missTap(ep);
    expect((c.getState().mini as { hitScale: number }).hitScale).toBe(1);
    c.missTap(ep);
    expect((c.getState().mini as { hitScale: number }).hitScale).toBe(1.25);
    expect(c.getState().mini && (c.getState().plan!.miniGameId)).toBe('bubbles');
  });
  test('낡은 epoch의 빈 곳 탭은 무시된다', async () => {
    const c = await mk();
    await toRequest(c);
    for (let i = 0; i < 2; i++) { await catchOne(c); await c.nextFriend(); }
    solve(c);
    const stale = c.getState().epoch - 1;
    c.missTap(stale); c.missTap(stale); c.missTap(stale);
    expect((c.getState().mini as { hitScale: number }).hitScale).toBe(1);
  });
});

describe('리뷰 #17 탭이 숨겨지면 즉시 일시정지한다 (설계서 9.6)', () => {
  test('hidden이 되면 PAUSED(hidden), 돌아와도 자동 재개하지 않는다', async () => {
    const c = await mk();
    await toRequest(c);
    c.setDocumentHidden(true);
    expect(c.getState().app).toMatchObject({ phase: 'PAUSED', pauseReason: 'hidden' });
    c.setDocumentHidden(false);
    expect(c.getState().app.phase).toBe('PAUSED');
    c.resume();
    expect(c.getState().app.phase).toBe('FIND');
  });
  test('놀이 중이 아니면 hidden이 정원 같은 화면을 멈추지 않는다', async () => {
    const c = await mk();
    c.setDocumentHidden(true);
    expect(c.getState().app.phase).toBe('HOME');
  });
});

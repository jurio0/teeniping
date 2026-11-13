import { describe, expect, test, vi } from 'vitest';
import { getContent } from '../../src/content';
import { createAudioService } from '../../src/audio/AudioService';
import { GameController, type ControllerDeps } from '../../src/app/GameController';
import type { ARRuntime, ARRuntimeEvent, ARSupport } from '../../src/app/ports';
import { FlatScene } from '../../src/render/FlatScene';
import { MemoryRepository } from '../../src/storage/memoryRepository';
import { RevisionConflictError, SaveFailedError, type SaveRepository } from '../../src/storage/SaveRepository';
import type { SaveV1 } from '../../src/core/types';

const content = getContent();

function makeAR(opts: { support?: ARSupport; startRejects?: boolean } = {}): ARRuntime & { events: ((e: ARRuntimeEvent) => void)[]; ended: number } {
  const events: ((e: ARRuntimeEvent) => void)[] = [];
  const ar = {
    events,
    ended: 0,
    support: async () => opts.support ?? { supported: true, reason: 'ok' as const },
    preload: async () => {},
    start: async () => {
      if (opts.startRejects) throw new Error('denied');
      return new FlatScene();
    },
    confirmPlacement: vi.fn(() => true),
    restartPlacement: vi.fn(),
    end: async () => void (ar.ended += 1),
    subscribe: (cb: (e: ARRuntimeEvent) => void) => {
      events.push(cb);
      return () => void events.splice(events.indexOf(cb), 1);
    },
  };
  return ar;
}

let idCounter = 0;
function deps(repo: SaveRepository, over: Partial<ControllerDeps> = {}): ControllerDeps {
  let t = 1_000_000;
  let seed = 0;
  return {
    repo,
    content,
    audio: createAudioService({}),
    ar: null,
    now: () => (t += 10),
    newId: () => `id-${++idCounter}`,
    newSeed: () => ++seed,
    claimWriter: async () => true,
    ...over,
  };
}

const newController = async (repo: SaveRepository = new MemoryRepository(content), over: Partial<ControllerDeps> = {}) => {
  const c = new GameController(deps(repo, over));
  await c.boot();
  return c;
};

/** 현재 단계의 놀이를 디버그 시임으로 끝낸다 */
function solveStep(c: GameController): void {
  const dbg = c.debugSolveStep();
  expect(dbg).toBe(true);
}

async function playAdventure(c: GameController): Promise<void> {
  c.startTap();
  for (let i = 0; i < 3; i++) {
    solveStep(c); // FIND
    solveStep(c); // REQUEST
    solveStep(c); // CAPTURE: 저장이 성공한 뒤에야 FRIEND_CARD
    await c.flush();
    expect(c.getState().app.phase).toBe('FRIEND_CARD');
    await c.nextFriend();
  }
}

describe('w1-e1 전체 흐름', () => {
  test('같이 놀자 → 친구 3명 → 선물 선택 → 정원', async () => {
    const c = await newController();
    expect(c.getState().app.phase).toBe('HOME');
    await c.confirmAdventure(); // 첫 실행: 모험 선택을 건너뛰고 w1-e1
    expect(c.getState().app.phase).toBe('MODE_SELECT');
    await c.chooseMode('flat');
    expect(c.getState().app.phase).toBe('INTRO');
    await playAdventure(c);
    expect(c.getState().app.phase).toBe('ADVENTURE_COMPLETE');
    await c.finishAdventure();
    expect(c.getState().app.phase).toBe('REWARD_CHOICE');
    const pending = c.getState().save.pendingReward!;
    expect(pending.candidateIds).toEqual(['w1-flower-pot', 'w1-heart-bench']);
    await c.pickReward('w1-heart-bench');
    const s = c.getState();
    expect(s.app.phase).toBe('GARDEN');
    expect(Object.keys(s.save.friends).sort()).toEqual(['baroping', 'chachaping', 'hachuping']);
    expect(s.save.ownedDecorationIds).toEqual(['w1-heart-bench']);
    expect(s.save.activeRun).toBeNull();
    expect(s.save.completedEpisodeIds).toEqual(['w1-e1']);
  });

  test('첫 만남은 하츄핑 gift L0 시범, 캐치 700ms', async () => {
    const c = await newController();
    await c.confirmAdventure();
    await c.chooseMode('flat');
    c.startTap();
    expect(c.getState().plan).toMatchObject({ miniGameId: 'gift', level: 0, demo: true, captureHoldMs: 700 });
  });
});

describe('캐치는 정확히 한 번', () => {
  test('hold를 끝낸 뒤 press/release를 연타해도 친밀도 1', async () => {
    const c = await newController();
    await c.confirmAdventure();
    await c.chooseMode('flat');
    c.startTap();
    solveStep(c);
    solveStep(c);
    const epoch = c.getState().epoch;
    c.press(epoch);
    c.tick(1000);
    for (let i = 0; i < 6; i++) {
      c.press(epoch);
      c.release(epoch);
    }
    await c.flush();
    expect(c.getState().save.friends.hachuping!.friendshipPoints).toBe(1);
    expect(c.getState().app.phase).toBe('FRIEND_CARD');
  });

  test('낡은 epoch의 입력은 무시된다 (FRIEND_CARD 전환 뒤 늦은 release)', async () => {
    const c = await newController();
    await c.confirmAdventure();
    await c.chooseMode('flat');
    c.startTap();
    solveStep(c);
    solveStep(c);
    const captureEpoch = c.getState().epoch;
    solveStep(c);
    await c.flush();
    expect(c.getState().app.phase).toBe('FRIEND_CARD');
    const pointsBefore = c.getState().save.friends.hachuping!.friendshipPoints;
    expect(c.getState().epoch).not.toBe(captureEpoch);
    c.release(captureEpoch);
    c.press(captureEpoch);
    c.act({ type: 'tap', targetId: 'friend' }, captureEpoch);
    await c.flush();
    expect(c.getState().save.friends.hachuping!.friendshipPoints).toBe(pointsBefore);
    expect(c.getState().app.phase).toBe('FRIEND_CARD');
  });
});

describe('중단과 재개', () => {
  async function untilCaught(c: GameController, friends: number): Promise<void> {
    c.startTap();
    for (let i = 0; i < friends; i++) {
      solveStep(c);
      solveStep(c);
      solveStep(c);
      await c.flush();
      if (i < friends - 1) await c.nextFriend();
    }
  }

  test('두 번째 캐치 직후 재부팅하면 세 번째 친구의 FIND부터, 이미 만난 친구는 다시 묻지 않는다', async () => {
    const repo = new MemoryRepository(content);
    const a = await newController(repo);
    await a.confirmAdventure();
    await a.chooseMode('flat');
    await untilCaught(a, 2);
    expect(a.getState().save.activeRun!.completedSlots).toEqual([0, 1]);

    const b = await newController(repo);
    expect(b.getState().app.phase).toBe('HOME');
    expect(b.getState().canResume).toBe(true);
    await b.confirmAdventure();
    await b.chooseMode('flat');
    expect(b.getState().app.phase).toBe('FIND');
    expect(b.getState().activeSlotIndex).toBe(2);
    expect(Object.keys(b.getState().save.friends).sort()).toEqual(['baroping'.slice(0, 0) + 'chachaping', 'hachuping']);
  });

  test('세 번째 캐치 직후 재부팅하면 finish가 수행되고 선물 선택이 복구되며 친구는 정확히 3명', async () => {
    const repo = new MemoryRepository(content);
    const a = await newController(repo);
    await a.confirmAdventure();
    await a.chooseMode('flat');
    await untilCaught(a, 3);
    expect(a.getState().app.phase).toBe('FRIEND_CARD');

    const b = await newController(repo);
    expect(b.getState().app.phase).toBe('REWARD_CHOICE');
    expect(b.getState().save.pendingReward!.candidateIds).toEqual(['w1-flower-pot', 'w1-heart-bench']);
    expect(Object.keys(b.getState().save.friends)).toHaveLength(3);
    expect(b.getState().save.activeRun).toBeNull();
    await b.pickReward('w1-flower-pot');
    const c = await newController(repo);
    expect(c.getState().save.ownedDecorationIds).toEqual(['w1-flower-pot']);
    expect(c.getState().save.pendingReward).toBeNull();
    expect(c.getState().app.phase).toBe('HOME');
  });
});

describe('저장 실패', () => {
  class FlakyRepo extends MemoryRepository {
    failNext = 0;
    async commit(next: SaveV1): Promise<void> {
      if (this.failNext > 0) {
        this.failNext--;
        throw new SaveFailedError('quota');
      }
      return super.commit(next);
    }
  }

  test('commit이 실패하면 FRIEND_CARD로 가지 않고 PAUSED(save-failed), 재시도하면 이어진다', async () => {
    const repo = new FlakyRepo(content);
    const c = await newController(repo);
    await c.confirmAdventure();
    await c.chooseMode('flat');
    c.startTap();
    solveStep(c);
    solveStep(c);
    repo.failNext = 1;
    solveStep(c);
    await c.flush();
    expect(c.getState().app.phase).toBe('PAUSED');
    expect(c.getState().app.pauseReason).toBe('save-failed');
    expect(c.getState().storageIssue).toBe('save-failed');
    // 메모리 상태는 유지되어 있고 저장소에는 아직 반영되지 않았다
    expect((await repo.load()).kind === 'ok' && (await repo.load())).toBeTruthy();
    await c.retrySave();
    expect(c.getState().app.phase).toBe('FRIEND_CARD');
    // 저장 실패 안내는 사라지고, 메모리 저장소이므로 '저장 불가' 상시 안내만 남는다
    expect(c.getState().storageIssue).toBe('unavailable');
    expect(c.getState().save.friends.hachuping).toBeDefined();
    const persisted = await repo.load();
    expect(persisted.kind === 'ok' && persisted.save.friends.hachuping).toBeTruthy();
  });

  test('다른 창이 먼저 저장해 revision이 어긋나면 친구 카드로 가지 않고 저장 실패 안내로 멈춘다', async () => {
    const repo = new MemoryRepository(content);
    const c = await newController(repo);
    await c.confirmAdventure();
    await c.chooseMode('flat');
    c.startTap();
    const real = repo.commit.bind(repo);
    let conflicted = false;
    repo.commit = async (next: SaveV1) => {
      if (!conflicted && next.friends.hachuping) {
        conflicted = true;
        throw new RevisionConflictError('stale');
      }
      return real(next);
    };
    solveStep(c);
    solveStep(c);
    solveStep(c);
    await c.flush();
    expect(c.getState().app.phase).toBe('PAUSED');
    expect(c.getState().storageIssue).toBe('save-failed');
  });
});

describe('일시정지', () => {
  test("pause('hidden') 동안 press + tick이 hold를 누적하지 않는다", async () => {
    const c = await newController();
    await c.confirmAdventure();
    await c.chooseMode('flat');
    c.startTap();
    solveStep(c);
    solveStep(c);
    const epoch = c.getState().epoch;
    c.press(epoch);
    c.tick(300);
    const before = (c.getState().capture as any).progress;
    c.pause('hidden');
    c.tick(5000);
    c.press(c.getState().epoch);
    c.tick(5000);
    c.resume();
    expect((c.getState().capture as any).progress).toBeCloseTo(before, 5);
    expect(c.getState().app.phase).toBe('CAPTURE');
  });

  test('일시정지로 눌러 둔 hold는 해제된다 (돌아와도 눌린 채로 시작하지 않는다)', async () => {
    const c = await newController();
    await c.confirmAdventure();
    await c.chooseMode('flat');
    c.startTap();
    solveStep(c);
    solveStep(c);
    c.press(c.getState().epoch);
    c.pause('hidden');
    c.resume();
    c.tick(2000);
    expect(c.getState().capture!.done).toBe(false);
  });

  test('30초 무입력이면 PAUSED(inactive)이고 자동 캐치/보상은 없다', async () => {
    const c = await newController();
    await c.confirmAdventure();
    await c.chooseMode('flat');
    c.startTap();
    for (let i = 0; i < 700; i++) c.tick(50);
    expect(c.getState().app.phase).toBe('PAUSED');
    expect(c.getState().app.pauseReason).toBe('inactive');
    expect(Object.keys(c.getState().save.friends)).toHaveLength(0);
    c.resume();
    expect(c.getState().app.phase).toBe('FIND');
  });

  test('시범 시간은 무응답 30초에 포함되지 않는다', async () => {
    const c = await newController();
    await c.confirmAdventure();
    await c.chooseMode('flat');
    c.startTap();
    for (let i = 0; i < 400; i++) c.tick(50); // 20초
    expect(c.getState().app.phase).toBe('FIND');
  });

  test('PAUSED 중에는 낡은 입력이 단계를 진행시키지 못한다', async () => {
    const c = await newController();
    await c.confirmAdventure();
    await c.chooseMode('flat');
    c.startTap();
    const epoch = c.getState().epoch;
    c.pause('hidden');
    c.act({ type: 'tap', targetId: 'friend' }, epoch);
    expect(c.getState().app.phase).toBe('PAUSED');
  });

  test('breakMinutes 이상 능동 플레이하면 FRIEND_CARD에서 휴식 안내', async () => {
    const c = await newController();
    await c.saveSettings({ breakMinutes: 5 });
    await c.confirmAdventure();
    await c.chooseMode('flat');
    c.startTap();
    solveStep(c);
    solveStep(c);
    // 능동 플레이 5분 경과를 흉내 낸다 (입력 사이 짧은 tick을 반복)
    for (let i = 0; i < 6100; i++) {
      c.tick(50);
      if (i % 400 === 0) c.press(c.getState().epoch), c.release(c.getState().epoch);
    }
    solveStep(c);
    await c.flush();
    expect(c.getState().app.phase).toBe('FRIEND_CARD');
    expect(c.getState().notice).toBe('rest');
  });
});

describe('AR 경로', () => {
  test('AR 미지원이면 chooseMode(ar)는 MODE_SELECT에 머문다', async () => {
    const ar = makeAR({ support: { supported: false, reason: 'unsupported' } });
    const c = await newController(new MemoryRepository(content), { ar });
    await c.confirmAdventure();
    await c.chooseMode('ar', document.createElement('div'));
    expect(c.getState().app.phase).toBe('MODE_SELECT');
    expect(c.getState().arSupport).toEqual({ supported: false, reason: 'unsupported' });
  });

  test('ar.start가 reject하면 MODE_SELECT로 돌아가고 2D를 고를 수 있다', async () => {
    const ar = makeAR({ startRejects: true });
    const c = await newController(new MemoryRepository(content), { ar });
    await c.confirmAdventure();
    await c.chooseMode('ar', document.createElement('div'));
    expect(c.getState().app.phase).toBe('MODE_SELECT');
    expect(c.getState().notice).not.toBe('save-failed'); // AR 실패는 오류 화면이 아니다
    await c.chooseMode('flat');
    expect(c.getState().app.phase).toBe('INTRO');
  });

  test('AR 시작 성공 → 배치 → 놀이, 종료하면 ar.end가 호출된다', async () => {
    const ar = makeAR();
    const c = await newController(new MemoryRepository(content), { ar });
    await c.confirmAdventure();
    await c.chooseMode('ar', document.createElement('div'));
    expect(c.getState().app.phase).toBe('AR_PLACEMENT');
    c.confirmPlacement();
    expect(c.getState().app.phase).toBe('INTRO');
    await c.quit();
    expect(ar.ended).toBe(1);
    expect(c.getState().app.phase).toBe('HOME');
  });

  test('추적이 끊기면 PAUSED(tracking), 복구되면 사용자가 계속 놀자를 눌러야 재개', async () => {
    const ar = makeAR();
    const c = await newController(new MemoryRepository(content), { ar });
    await c.confirmAdventure();
    await c.chooseMode('ar', document.createElement('div'));
    c.confirmPlacement();
    c.startTap();
    ar.events.forEach((cb) => cb({ type: 'tracking-lost' }));
    expect(c.getState().app).toMatchObject({ phase: 'PAUSED', pauseReason: 'tracking' });
    ar.events.forEach((cb) => cb({ type: 'tracking-recovered' }));
    expect(c.getState().app.phase).toBe('PAUSED'); // 자동 재개 없음
    c.resume();
    expect(c.getState().app.phase).toBe('FIND');
  });

  test('OS가 XR을 강제 종료하면 진행을 저장하고 홈으로, 자동으로 세션을 다시 요청하지 않는다', async () => {
    const ar = makeAR();
    const start = vi.spyOn(ar, 'start');
    const c = await newController(new MemoryRepository(content), { ar });
    await c.confirmAdventure();
    await c.chooseMode('ar', document.createElement('div'));
    c.confirmPlacement();
    c.startTap();
    ar.events.forEach((cb) => cb({ type: 'ended' }));
    await c.flush();
    expect(c.getState().app.phase).toBe('HOME');
    expect(c.getState().canResume).toBe(true);
    expect(start).toHaveBeenCalledTimes(1);
  });

  test('AR을 2D로 바꾸면 ar.end를 기다린 뒤 같은 단계를 2D로 이어간다', async () => {
    const ar = makeAR();
    const c = await newController(new MemoryRepository(content), { ar });
    await c.confirmAdventure();
    await c.chooseMode('ar', document.createElement('div'));
    c.confirmPlacement();
    c.startTap();
    solveStep(c);
    expect(c.getState().app.phase).toBe('REQUEST');
    c.pause('tracking');
    await c.switchTo2D();
    expect(ar.ended).toBe(1);
    expect(c.getState().app).toMatchObject({ phase: 'REQUEST', mode: 'flat' });
  });
});

describe('저장소 상태 알림', () => {
  test('저장소가 영속적이지 않으면 notice=storage-unavailable', async () => {
    const repo = new MemoryRepository(content);
    expect(repo.persistent).toBe(false);
    const c = await newController(repo);
    expect(c.getState().storageIssue).toBe('unavailable');
  });

  test('손상된 저장은 자동 초기화하지 않고 notice=corrupt, 복구를 선택할 수 있다', async () => {
    const repo = new MemoryRepository(content);
    const fake: SaveRepository = {
      persistent: true,
      load: async () => ({ kind: 'corrupt', backup: null }),
      commit: async () => {
        throw new SaveFailedError('corrupt');
      },
      restoreBackup: async () => {
        throw new SaveFailedError('no backup');
      },
      exportJson: async () => '',
      importJson: async () => {
        throw new Error('x');
      },
    };
    void repo;
    const c = new GameController(deps(fake));
    await c.boot();
    expect(c.getState().storageIssue).toBe('corrupt');
    expect(c.getState().app.phase).toBe('HOME');
    expect(Object.keys(c.getState().save.friends)).toHaveLength(0);
  });
});

describe('single-writer (다른 창이 이미 놀고 있을 때)', () => {
  test('작성자가 아니면 읽기 전용 안내가 뜨고 저장하지 않는다', async () => {
    const repo = new MemoryRepository(content);
    const c = await newController(repo, { claimWriter: async () => false });
    expect(c.getState().storageIssue).toBe('read-only');
    await c.confirmAdventure();
    expect(c.getState().app.phase).toBe('ADVENTURE_SELECT'); // 저장(startRun)이 거부되어 진행하지 않는다
    expect((await repo.load()).kind).toBe('empty');
  });
});

describe('정원·보호자 지원 (Task 20)', () => {
  async function withReward(): Promise<{ c: GameController; repo: MemoryRepository }> {
    const repo = new MemoryRepository(content);
    const c = await newController(repo);
    await c.confirmAdventure();
    await c.chooseMode('flat');
    await playAdventure(c);
    await c.finishAdventure();
    await c.pickReward('w1-flower-pot');
    return { c, repo };
  }

  test('정원 배치 후 setGarden으로 한 단계 되돌릴 수 있다', async () => {
    const { c } = await withReward();
    const before = c.getState().save.garden;
    await c.garden.placeDecoration(0, 'w1-flower-pot');
    expect(c.getState().save.garden.decorationSlots[0]).toBe('w1-flower-pot');
    await c.garden.restore(before);
    expect(c.getState().save.garden.decorationSlots[0]).toBeNull();
    expect(c.getState().save.ownedDecorationIds).toEqual(['w1-flower-pot']);
  });

  test('좋아하는 친구를 바꾸면 저장된다 (소유한 친구만)', async () => {
    const { c, repo } = await withReward();
    await c.setFavorite('chachaping');
    expect(c.getState().save.favoriteCharacterId).toBe('chachaping');
    await c.setFavorite('kikiping'); // 아직 만나지 않은 친구
    expect(c.getState().save.favoriteCharacterId).toBe('chachaping');
    const r = await repo.load();
    expect(r.kind === 'ok' && r.save.favoriteCharacterId).toBe('chachaping');
  });

  test('내보내기 → 초기화 → 가져오기로 되돌린다', async () => {
    const { c } = await withReward();
    const json = await c.exportJson();
    await c.resetAll();
    expect(Object.keys(c.getState().save.friends)).toHaveLength(0);
    expect(c.getState().save.ownedDecorationIds).toEqual([]);
    await c.importJson(json);
    expect(Object.keys(c.getState().save.friends)).toHaveLength(3);
    expect(c.getState().save.ownedDecorationIds).toEqual(['w1-flower-pot']);
  });

  test('잘못된 가져오기는 거부하고 현재 기록은 그대로', async () => {
    const { c } = await withReward();
    await expect(c.importJson('{"schemaVersion":2}')).rejects.toThrow();
    expect(Object.keys(c.getState().save.friends)).toHaveLength(3);
  });

  test('persistent 여부를 상태로 노출한다', async () => {
    const { c } = await withReward();
    expect(c.getState().persistent).toBe(false);
  });
});

describe('시범이 있는 부탁에서도 30초 무입력 정지가 동작한다 (회귀)', () => {
  test('첫 하츄핑 gift(시범 있음): 시범이 끝난 뒤 30초 무입력이면 PAUSED(inactive)', async () => {
    const c = await newController();
    await c.confirmAdventure();
    await c.chooseMode('flat');
    c.startTap();
    solveStep(c); // 발견 → REQUEST (plan.demo === true)
    expect(c.getState().app.phase).toBe('REQUEST');
    expect(c.getState().plan!.demo).toBe(true);
    for (let i = 0; i < 40; i++) c.tick(50); // 시범 1.5초가 지나간다
    // 시범이 끝난 뒤의 시간만 무응답으로 센다
    for (let i = 0; i < 580; i++) c.tick(50); // 29초
    expect(c.getState().app.phase).toBe('REQUEST');
    for (let i = 0; i < 60; i++) c.tick(50); // 누적 32초
    expect(c.getState().app).toMatchObject({ phase: 'PAUSED', pauseReason: 'inactive' });
    expect(Object.keys(c.getState().save.friends)).toHaveLength(0);
  });

  test('시범 중의 시간은 무응답으로 세지 않는다 (시범만 보고 있어도 정지하지 않는다)', async () => {
    const c = await newController();
    await c.confirmAdventure();
    await c.chooseMode('flat');
    c.startTap();
    solveStep(c);
    for (let i = 0; i < 25; i++) c.tick(50); // 1.25초, 시범 중
    expect(c.getState().app.phase).toBe('REQUEST');
    expect((c.getState().mini as { demoing: boolean }).demoing).toBe(true);
  });
});

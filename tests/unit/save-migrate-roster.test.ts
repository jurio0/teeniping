import { describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { createDefaultSave, migrateSave, validateSave } from '../../src/core/saveSchema';
import { MemoryRepository } from '../../src/storage/memoryRepository';
import { GameController } from '../../src/app/GameController';
import { createAudioService } from '../../src/audio/AudioService';

const content = getContent();
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const friend = (appearance: string) => ({ firstCaughtAt: 'T', friendshipPoints: 2, unlockedAppearanceIds: [appearance], activeAppearanceId: appearance });

/** 로스터가 바뀌기 전에 만들어진 저장: 지금 콘텐츠에 없는 친구(chachaping)와, 지금 목록에 없는 모습(hachuping-gone)을 가진 하츄핑이 있다 */
function oldSave(): any {
  const s: any = clone(createDefaultSave('T', content));
  s.friends = { chachaping: friend('chachaping-main'), hachuping: friend('hachuping-gone') };
  s.garden.friendSlots = ['chachaping', 'hachuping', null];
  s.favoriteCharacterId = 'chachaping';
  s.recentEncounters = [{ characterId: 'chachaping', miniGameId: 'bloom' }, { characterId: 'hachuping', miniGameId: 'gift' }];
  s.petals = 2;
  s.ownedDecorationIds = ['w1-flower-pot'];
  s.offeredDecorationIds = ['w1-flower-pot', 'w1-heart-bench'];
  s.garden.decorationSlots = ['w1-flower-pot', null, null, null, null, null];
  s.huntLevel = 3;
  s.huntRoundsCompleted = 7;
  s.settings.reducedMotion = true;
  return s;
}

describe('옛 로스터의 저장을 읽는다 (Review Focus 1)', () => {
  test('옛 친구(콘텐츠에 없는 id, 콘텐츠에 없는 모습)가 있어도 손상이 아니라 정상으로 읽힌다', () => {
    expect(() => validateSave(oldSave(), content)).not.toThrow();
  });

  test('옛 친구는 friends·정원 칸·좋아하는 친구·최근 만남에서 모두 사라진다', () => {
    const s = validateSave(oldSave(), content);
    expect(s.friends).toEqual({});
    expect(s.garden.friendSlots).toEqual([null, null, null]);
    expect(s.favoriteCharacterId).toBeNull();
    expect(s.recentEncounters).toEqual([]);
  });

  test('꽃잎·장식·설정·단계·판 수는 그대로 보존된다', () => {
    const s = validateSave(oldSave(), content);
    expect(s.petals).toBe(2);
    expect(s.ownedDecorationIds).toEqual(['w1-flower-pot']);
    expect(s.offeredDecorationIds).toEqual(['w1-flower-pot', 'w1-heart-bench']);
    expect(s.garden.decorationSlots[0]).toBe('w1-flower-pot');
    expect(s.huntLevel).toBe(3);
    expect(s.huntRoundsCompleted).toBe(7);
    expect(s.settings.reducedMotion).toBe(true);
  });

  test('7기 친구와 옛 친구가 섞여 있으면 7기 친구만 남고, 그 정원 칸·최근 만남도 남는다', () => {
    const raw = oldSave();
    raw.friends.limeping = friend('limeping-main');
    raw.garden.friendSlots = ['chachaping', 'limeping', null];
    raw.recentEncounters = [{ characterId: 'chachaping', miniGameId: 'bloom' }, { characterId: 'limeping', miniGameId: 'gift' }];
    raw.favoriteCharacterId = 'limeping';
    const s = validateSave(raw, content);
    expect(Object.keys(s.friends)).toEqual(['limeping']);
    expect(s.garden.friendSlots).toEqual([null, 'limeping', null]);
    expect(s.favoriteCharacterId).toBe('limeping');
    expect(s.recentEncounters).toEqual([{ characterId: 'limeping', miniGameId: 'gift' }]);
  });

  test('진행 중이던 판에 옛 친구가 있으면 그 판은 버리고, 그 판이 낳은 보상 대기도 버린다', () => {
    const raw = oldSave();
    raw.activeRun = {
      id: 'run-old', kind: 'hunt', worldId: 'w1', seed: 1, modePreference: 'ar', completedSlots: [], activeSlotIndex: 0,
      slots: [{ characterId: 'chachaping', miniGameId: 'bloom', variantId: 'hunt' }],
    };
    raw.pendingReward = { id: 'reward-run-old', kind: 'story-decoration', candidateIds: ['w1-flower-pot'], originatingRunId: 'run-old' };
    const s = validateSave(raw, content);
    expect(s.activeRun).toBeNull();
    expect(s.pendingReward).toBeNull();
  });

  test('다른 판의 보상 대기는 남긴다', () => {
    const raw = oldSave();
    raw.activeRun = {
      id: 'run-old', kind: 'hunt', worldId: 'w1', seed: 1, modePreference: 'ar', completedSlots: [], activeSlotIndex: 0,
      slots: [{ characterId: 'chachaping', miniGameId: 'bloom', variantId: 'hunt' }],
    };
    raw.pendingReward = { id: 'reward-x', kind: 'story-decoration', candidateIds: ['w1-flower-pot'], originatingRunId: 'some-other-run' };
    const s = validateSave(raw, content);
    expect(s.activeRun).toBeNull();
    expect(s.pendingReward).not.toBeNull();
  });

  test('7기 친구만 있는 진행 중인 판은 건드리지 않는다', () => {
    const raw: any = clone(createDefaultSave('T', content));
    raw.activeRun = {
      id: 'run-new', kind: 'hunt', worldId: 'w1', seed: 1, modePreference: 'ar', completedSlots: [], activeSlotIndex: 0,
      slots: [{ characterId: 'limeping', miniGameId: 'gift', variantId: 'hunt' }],
    };
    const s = validateSave(raw, content);
    expect(s.activeRun).not.toBeNull();
    expect(s.activeRun!.id).toBe('run-new');
  });

  test('migrateSave는 원본 객체를 바꾸지 않는다', () => {
    const raw = oldSave();
    const before = JSON.stringify(raw);
    migrateSave(raw, content);
    expect(JSON.stringify(raw)).toBe(before);
  });

  test('이미 정상인 최신 저장은 내용이 그대로다', () => {
    const raw: any = clone(createDefaultSave('T', content));
    raw.friends.limeping = friend('limeping-main');
    raw.garden.friendSlots = ['limeping', null, null];
    const s = validateSave(raw, content);
    expect(s).toEqual(raw);
  });

  test('프로토타입 키(constructor)는 여전히 친구로 인정하지 않는다 (엄격함 유지)', () => {
    const raw: any = clone(createDefaultSave('T', content));
    raw.friends = JSON.parse('{"constructor":' + JSON.stringify(friend('x')) + '}');
    const s = validateSave(raw, content);
    expect(Object.hasOwn(s.friends, 'constructor')).toBe(false);
  });

  test('알 수 없는 친구 ID는 거부가 아니라 걷어낸다 (옛 계약 "거부"를 대체)', () => {
    const raw: any = clone(createDefaultSave('T', content));
    raw.friends = { nobody: { firstCaughtAt: 't', friendshipPoints: 1, unlockedAppearanceIds: [], activeAppearanceId: 'x' } };
    expect(validateSave(raw, content).friends).toEqual({});
  });

  test('콘텐츠에 있는 친구에 대한 이상한 상태는 여전히 거부한다 (소유하지 않은 친구를 정원에 배치)', () => {
    const raw: any = clone(createDefaultSave('T', content));
    raw.garden.friendSlots = ['limeping', null, null]; // limeping은 콘텐츠에 있지만 friends에 없다
    expect(() => validateSave(raw, content)).toThrow();
  });

  test('콘텐츠에 있는 친구의 친밀도가 범위를 벗어나면 여전히 거부한다', () => {
    const raw: any = clone(createDefaultSave('T', content));
    raw.friends.limeping = { ...friend('limeping-main'), friendshipPoints: 7 };
    expect(() => validateSave(raw, content)).toThrow();
  });

  test('저장소 load: 옛 저장이 든 저장소도 ok로 열린다', async () => {
    const repo = new MemoryRepository(content);
    (repo as unknown as { main: string }).main = JSON.stringify(oldSave());
    const r = await repo.load();
    expect(r.kind).toBe('ok');
    if (r.kind === 'ok') {
      expect(r.save.friends).toEqual({});
      expect(r.save.petals).toBe(2);
    }
  });

  test('가져오기: 옛 저장 파일도 가져올 수 있다 (옛 친구만 걷어낸다)', async () => {
    const repo = new MemoryRepository(content);
    const next = await repo.importJson(JSON.stringify(oldSave()));
    expect(next.friends).toEqual({});
    expect(next.petals).toBe(2);
  });

  test('앱 부팅: 옛 저장이 있어도 손상 안내 없이 홈이 뜨고 꽃잎은 그대로다', async () => {
    const repo = new MemoryRepository(content);
    (repo as unknown as { main: string }).main = JSON.stringify(oldSave());
    let t = 0;
    const c = new GameController({ repo, content, audio: createAudioService({}), ar: null, now: () => (t += 10), newId: () => 'id', newSeed: () => 1, claimWriter: async () => true });
    await c.boot();
    const st = c.getState();
    expect(st.storageIssue).not.toBe('corrupt');
    expect(st.app.phase).toBe('HOME');
    expect(st.save.petals).toBe(2);
    expect(Object.keys(st.save.friends)).toEqual([]);
  });
});

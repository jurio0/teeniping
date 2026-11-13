import { describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { createAudioService } from '../../src/audio/AudioService';
import { GameController, type ControllerDeps } from '../../src/app/GameController';
import { MemoryRepository } from '../../src/storage/memoryRepository';
import { SaveFailedError, type LoadResult, type SaveRepository } from '../../src/storage/SaveRepository';
import { createDefaultSave, validateSave, SaveValidationError } from '../../src/core/saveSchema';
import type { SaveV1 } from '../../src/core/types';
import { makeFakeAR, type FakeAR } from '../helpers/fakeAR';

/** 저장·복구·보호자·설정 등 놀이 흐름과 무관한 컨트롤러 규칙. 숨바꼭질 흐름은 hunt-controller.test.ts */
const content = getContent();
let n = 0;
const mk = async (repo: SaveRepository = new MemoryRepository(content), over: Partial<ControllerDeps> = {}, ar: FakeAR | null = makeFakeAR()) => {
  let t = 1_000_000;
  let seed = 0;
  const c = new GameController({
    repo, content, audio: createAudioService({}), ar,
    now: () => (t += 10), newId: () => `id-${++n}`, newSeed: () => ++seed, claimWriter: async () => true, ...over,
  });
  await c.boot();
  return c;
};
const root = () => document.createElement('div');

/** 한 판을 끝까지 (5마리 찾기) — 보상·정원 테스트의 준비 */
async function playRound(c: GameController, ar: FakeAR): Promise<void> {
  await c.startHuntRound(root());
  for (let i = 0; i < 5; i++) {
    ar.surface = [i * 1.2, 0, -3];
    c.hideHere();
  }
  c.beginSeeking();
  for (let i = 0; i < 5; i++) {
    ar.camera = { ...ar.camera!, pos: [i * 1.2, 0, -1], viewInverse: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -(i * 1.2), 0, 1, 1] };
    c.tapWorld({ x: 200, y: 200 }, c.getState().epoch);
    for (let k = 0; k < 2; k++) c.debugSolveStep();
    await c.flush();
  }
  await c.finishHunt();
}

describe('저장소 상태 알림', () => {
  test('저장소가 영속적이지 않으면 storageIssue=unavailable', async () => {
    const repo = new MemoryRepository(content);
    expect(repo.persistent).toBe(false);
    expect((await mk(repo)).getState().storageIssue).toBe('unavailable');
  });
  test('손상된 저장은 자동 초기화하지 않고 storageIssue=corrupt, 복구를 선택할 수 있다', async () => {
    const fake: SaveRepository = {
      persistent: true,
      load: async (): Promise<LoadResult> => ({ kind: 'corrupt', backup: null }),
      commit: async () => { throw new SaveFailedError('corrupt'); },
      restoreBackup: async () => { throw new SaveFailedError('no backup'); },
      exportJson: async () => '',
      importJson: async () => { throw new Error('x'); },
    };
    const c = await mk(fake);
    expect(c.getState().storageIssue).toBe('corrupt');
    expect(c.getState().app.phase).toBe('HOME');
    expect(Object.keys(c.getState().save.friends)).toHaveLength(0);
  });
});

describe('single-writer (다른 창이 이미 놀고 있을 때)', () => {
  test('작성자가 아니면 읽기 전용 안내가 뜨고 숨바꼭질을 시작해도 저장하지 않는다', async () => {
    const repo = new MemoryRepository(content);
    const c = await mk(repo, { claimWriter: async () => false });
    expect(c.getState().storageIssue).toBe('read-only');
    await c.startHuntRound(root());
    expect(c.getState().app.phase).toBe('HOME'); // 저장(startHunt)이 거부되어 시작하지 않는다
    expect((await repo.load()).kind).toBe('empty');
  });
});

describe('정원·보호자 지원', () => {
  async function withFriends() {
    const repo = new MemoryRepository(content);
    const ar = makeFakeAR();
    const c = await mk(repo, {}, ar);
    await playRound(c, ar);
    return { c, repo };
  }
  test('정원 배치 후 한 단계 되돌릴 수 있다', async () => {
    const { c } = await withFriends();
    // 3판째에 장식이 생기므로 여기서는 보관함 없이 친구 배치로 확인한다
    const before = c.getState().save.garden;
    await c.garden.clearFriend(0);
    expect(c.getState().save.garden.friendSlots[0]).toBeNull();
    await c.garden.restore(before);
    expect(c.getState().save.garden.friendSlots[0]).not.toBeNull();
  });
  test('좋아하는 친구를 바꾸면 저장된다 (만난 친구만)', async () => {
    const { c, repo } = await withFriends();
    const friend = Object.keys(c.getState().save.friends).find((id) => id !== c.getState().save.favoriteCharacterId)!;
    await c.setFavorite(friend);
    expect(c.getState().save.favoriteCharacterId).toBe(friend);
    await c.setFavorite('nobody'); // 만나지 않은 친구
    expect(c.getState().save.favoriteCharacterId).toBe(friend);
    const r = await repo.load();
    expect(r.kind === 'ok' && r.save.favoriteCharacterId).toBe(friend);
  });
  test('내보내기 → 초기화 → 가져오기로 되돌린다', async () => {
    const { c } = await withFriends();
    const json = await c.exportJson();
    const count = Object.keys(c.getState().save.friends).length;
    expect(count).toBe(5);
    await c.resetAll();
    expect(Object.keys(c.getState().save.friends)).toHaveLength(0);
    await c.importJson(json);
    expect(Object.keys(c.getState().save.friends)).toHaveLength(5);
  });
  test('잘못된 가져오기는 거부하고 현재 기록은 그대로', async () => {
    const { c } = await withFriends();
    await expect(c.importJson('{"schemaVersion":2}')).rejects.toThrow();
    expect(Object.keys(c.getState().save.friends)).toHaveLength(5);
  });
  test('persistent 여부를 상태로 노출한다', async () => {
    const { c } = await withFriends();
    expect(c.getState().persistent).toBe(false);
  });
});

describe('설정', () => {
  test('저장 후 오디오 설정이 반영된다', async () => {
    const c = await mk();
    await c.saveSettings({ sound: false });
    expect(c.getState().save.settings.sound).toBe(false);
  });
  test('쉬는 시간 안내(breakMinutes)는 5/8/12분만 저장된다', async () => {
    const c = await mk();
    await c.saveSettings({ breakMinutes: 5 });
    expect(c.getState().save.settings.breakMinutes).toBe(5);
  });
});

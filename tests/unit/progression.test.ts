import { describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { applyCatch, applyFinish, beginPetalRedemption, cancelPendingReward, choosePendingReward, nextStoryEpisodeId, reactionLevel, recoverOnBoot, startRun } from '../../src/core/progression';
import { decorationCandidates, unlockedWorldIds } from '../../src/core/rewards';
import { createDefaultSave, validateSave } from '../../src/core/saveSchema';
import type { MiniResult, SaveV1 } from '../../src/core/types';

const content = getContent();
const clean: MiniResult = { errors: 0, hintUsed: false, manualAssist: false, autoAssist: false };
const fresh = (): SaveV1 => createDefaultSave('T0', content);
/** 저장소 왕복(직렬화)을 흉내 낸다 */
const persist = (s: SaveV1): SaveV1 => JSON.parse(JSON.stringify(s));

function start(s: SaveV1, episodeId: string, runId: string, kind: 'story' | 'replay' = 'story'): SaveV1 {
  return startRun(s, { kind, episodeId, seed: 11, runId, nowIso: 'T1' }, content);
}
function catchAll(s: SaveV1, runId: string, slots = [0, 1, 2]): SaveV1 {
  return slots.reduce((acc, i) => applyCatch(acc, { runId, slotIndex: i, result: clean, nowIso: `T${i + 2}` }, content), s);
}
/** 모험 하나를 끝까지(캐치 3 + finish) */
function playEpisode(s: SaveV1, episodeId: string, runId: string, kind: 'story' | 'replay' = 'story'): SaveV1 {
  return applyFinish(catchAll(start(s, episodeId, runId, kind), runId), runId, 'T9', content);
}

describe('startRun', () => {
  test('에피소드 슬롯을 복사해 activeRun을 만든다', () => {
    const s = start(fresh(), 'w1-e1', 'run-1');
    const r = s.activeRun!;
    expect(r).toMatchObject({ id: 'run-1', kind: 'story', episodeId: 'w1-e1', worldId: 'w1', seed: 11, completedSlots: [], activeSlotIndex: 0, modePreference: 'flat' });
    expect(r.slots.map((x) => x.characterId)).toEqual(['hachuping', 'limeping', 'lemonping']);
    expect(s.revision).toBe(1);
    expect(() => validateSave(s, content)).not.toThrow();
  });
  test('이미 진행 중인 run을 덮어쓰지 않는다', () => {
    expect(() => start(start(fresh(), 'w1-e1', 'a'), 'w1-e2', 'b')).toThrow();
  });
  test('받지 않은 선물이 있으면 새 모험을 시작하지 않는다', () => {
    const s = playEpisode(fresh(), 'w1-e1', 'a');
    expect(s.pendingReward).not.toBeNull();
    expect(() => start(s, 'w1-e2', 'b')).toThrow();
  });
  test('알 수 없는 에피소드는 거부', () => {
    expect(() => start(fresh(), 'w9-e1', 'a')).toThrow();
  });
});

describe('applyCatch', () => {
  test('새 친구 등록, 친밀도 1, 슬롯 완료, 최근 기록, 스킬 결과, 정원 자동 배치', () => {
    const s0 = start(fresh(), 'w1-e1', 'run-1');
    const s = applyCatch(s0, { runId: 'run-1', slotIndex: 0, result: clean, nowIso: 'T5' }, content);
    expect(s.friends.hachuping).toEqual({ firstCaughtAt: 'T5', friendshipPoints: 1, unlockedAppearanceIds: ['hachuping-s7'], activeAppearanceId: 'hachuping-s7' });
    expect(s.activeRun).toMatchObject({ completedSlots: [0], activeSlotIndex: 1 });
    expect(s.recentEncounters).toEqual([{ characterId: 'hachuping', miniGameId: 'gift' }]);
    expect(s.skills.gift.completedCount).toBe(1);
    expect(s.garden.friendSlots).toEqual(['hachuping', null, null]);
    expect(s.appliedEventIds).toContain('catch:run-1:0');
    expect(s.revision).toBe(s0.revision + 1);
    expect(s.updatedAt).toBe('T5');
    expect(() => validateSave(s, content)).not.toThrow();
  });

  test('같은 이벤트를 다시 적용하면 입력 객체 그대로 (친밀도 불변)', () => {
    const s = start(fresh(), 'w1-e1', 'run-1');
    const c = { runId: 'run-1', slotIndex: 0, result: clean, nowIso: 'T5' };
    const once = applyCatch(s, c, content);
    const twice = applyCatch(once, c, content);
    expect(twice).toBe(once);
    expect(twice.friends.hachuping!.friendshipPoints).toBe(1);
    expect(twice.skills.gift.completedCount).toBe(1);
  });

  test('이미 친구인 캐릭터를 다른 만남에서 다시 잡으면 친밀도 +1, 새 친구로 세지 않는다', () => {
    const afterE1 = playEpisode(fresh(), 'w1-e1', 'run-1');
    const chosen = choosePendingReward(afterE1, afterE1.pendingReward!.id, 'w1-flower-pot', content);
    const afterE2 = playEpisode(chosen, 'w1-e2', 'run-2');
    expect(Object.keys(afterE2.friends).sort()).toEqual(['cherryping', 'hachuping', 'lemonping', 'limeping', 'museping']);
    expect(afterE2.friends.hachuping!.friendshipPoints).toBe(2);
    expect(afterE2.friends.hachuping!.firstCaughtAt).toBe('T2');
  });

  test('친밀도는 최대 6', () => {
    const s0 = start(fresh(), 'w1-e1', 'run-1');
    const s1 = applyCatch(s0, { runId: 'run-1', slotIndex: 0, result: clean, nowIso: 'T5' }, content);
    const maxed = { ...s1, friends: { hachuping: { ...s1.friends.hachuping!, friendshipPoints: 6 } } };
    // 슬롯 1을 하츄핑으로 바꿔 이미 6점인 친구를 한 번 더 잡는다
    const s3 = applyCatch({ ...maxed, appliedEventIds: [], activeRun: { ...maxed.activeRun!, slots: [maxed.activeRun!.slots[0]!, maxed.activeRun!.slots[0]!, maxed.activeRun!.slots[2]!], completedSlots: [] } }, { runId: 'run-1', slotIndex: 1, result: clean, nowIso: 'T6' }, content);
    expect(s3.friends.hachuping!.friendshipPoints).toBe(6);
  });

  test('최근 만남은 최대 6개', () => {
    let s = playEpisode(fresh(), 'w1-e1', 'a');
    s = choosePendingReward(s, s.pendingReward!.id, 'w1-flower-pot', content);
    s = playEpisode(s, 'w1-e2', 'b');
    s = choosePendingReward(s, s.pendingReward!.id, 'w1-ribbon-tree', content);
    s = catchAll(start(s, 'w1-e3', 'c'), 'c');
    expect(s.recentEncounters).toHaveLength(6);
    expect(s.recentEncounters.at(-1)).toEqual({ characterId: 'ppabamping', miniGameId: 'bubbles' });
    expect(() => validateSave(s, content)).not.toThrow();
  });

  test('result가 null(기술 중단)이면 스킬 통계에 넣지 않는다', () => {
    const s = applyCatch(start(fresh(), 'w1-e1', 'run-1'), { runId: 'run-1', slotIndex: 0, result: null, nowIso: 'T5' }, content);
    expect(s.skills.gift.completedCount).toBe(0);
    expect(s.friends.hachuping).toBeDefined();
  });

  test('이미 정원에 배치된 친구는 다시 배치하지 않는다', () => {
    let s = playEpisode(fresh(), 'w1-e1', 'a');
    s = choosePendingReward(s, s.pendingReward!.id, 'w1-flower-pot', content);
    s = playEpisode(s, 'w1-e2', 'b');
    const placed = s.garden.friendSlots.filter(Boolean) as string[];
    expect(new Set(placed).size).toBe(placed.length);
    expect(placed).toHaveLength(3);
  });

  test('잘못된 입력은 거부', () => {
    const s = start(fresh(), 'w1-e1', 'run-1');
    expect(() => applyCatch(s, { runId: 'other', slotIndex: 0, result: clean, nowIso: 'T' }, content)).toThrow();
    expect(() => applyCatch(s, { runId: 'run-1', slotIndex: 3, result: clean, nowIso: 'T' }, content)).toThrow();
    expect(() => applyCatch(fresh(), { runId: 'run-1', slotIndex: 0, result: clean, nowIso: 'T' }, content)).toThrow();
  });
});

describe('applyFinish', () => {
  test('슬롯 3개를 마치지 않으면 거부', () => {
    const s = catchAll(start(fresh(), 'w1-e1', 'run-1'), 'run-1', [0, 1]);
    expect(() => applyFinish(s, 'run-1', 'T9', content)).toThrow();
  });
  test('story 최초 완료: 에피소드 완료, 장식 후보 2개, activeRun 정리', () => {
    const s = playEpisode(fresh(), 'w1-e1', 'run-1');
    expect(s.completedEpisodeIds).toEqual(['w1-e1']);
    expect(s.pendingReward).toEqual({ id: 'reward-run-1', kind: 'story-decoration', candidateIds: ['w1-flower-pot', 'w1-heart-bench'], originatingRunId: 'run-1' });
    expect(s.activeRun).toBeNull();
    expect(s.petals).toBe(0);
    expect(s.offeredDecorationIds).toEqual(['w1-flower-pot', 'w1-heart-bench']);
    expect(() => validateSave(s, content)).not.toThrow();
  });
  test('replay 완료: 꽃잎 +1, 선물 선택 없음, 에피소드 중복 없음', () => {
    const first = playEpisode(fresh(), 'w1-e1', 'run-1');
    const picked = choosePendingReward(first, first.pendingReward!.id, 'w1-flower-pot', content);
    const s = playEpisode(picked, 'w1-e1', 'run-2', 'replay');
    expect(s.petals).toBe(1);
    expect(s.pendingReward).toBeNull();
    expect(s.completedEpisodeIds).toEqual(['w1-e1']);
    expect(s.friends.hachuping!.friendshipPoints).toBe(2);
  });
  test('이미 완료한 이야기를 story로 다시 해도 꽃잎만', () => {
    const first = playEpisode(fresh(), 'w1-e1', 'run-1');
    const picked = choosePendingReward(first, first.pendingReward!.id, 'w1-flower-pot', content);
    const s = playEpisode(picked, 'w1-e1', 'run-2', 'story');
    expect(s.petals).toBe(1);
    expect(s.pendingReward).toBeNull();
  });
  test('finish를 다시 호출해도 변화 없음', () => {
    const s = playEpisode(fresh(), 'w1-e1', 'run-1');
    expect(applyFinish(s, 'run-1', 'T10', content)).toBe(s);
  });
  test('다른 runId는 거부', () => {
    const s = catchAll(start(fresh(), 'w1-e1', 'run-1'), 'run-1');
    expect(() => applyFinish(s, 'nope', 'T9', content)).toThrow();
  });
});

describe('decorationCandidates', () => {
  const owned = (ids: string[], offered: string[] = ids): SaveV1 => ({ ...fresh(), ownedDecorationIds: ids, offeredDecorationIds: offered });
  test('처음엔 고정 순서의 앞 2개', () => {
    expect(decorationCandidates(fresh(), 'w1', content)).toEqual(['w1-flower-pot', 'w1-heart-bench']);
  });
  test('제시한 적 없는 것을 우선 (고정 ID 순서)', () => {
    expect(decorationCandidates(owned(['w1-flower-pot'], ['w1-flower-pot', 'w1-heart-bench']), 'w1', content)).toEqual(['w1-ribbon-tree', 'w1-petal-lamp']);
    expect(decorationCandidates(owned(['w1-flower-pot', 'w1-ribbon-tree'], ['w1-flower-pot', 'w1-heart-bench', 'w1-ribbon-tree', 'w1-petal-lamp']), 'w1', content)).toEqual(['w1-tiny-gate', 'w1-picnic-mat']);
  });
  test('미제시가 모자라면 가장 오래전에 제시한 순으로 채운다', () => {
    // 미제시가 하나도 남지 않은 상태를 만든다: 12개 중 가진 4개를 뺀 나머지 8개를 모두 이미 제시한 것으로 두고 picnic-mat를 가장 먼저 제시했다고 한다
    const have = ['w1-flower-pot', 'w1-heart-bench', 'w1-ribbon-tree', 'w1-petal-lamp'];
    const rest = content.decorations.map((d) => d.id).filter((id) => !have.includes(id));
    const offered = [...have, 'w1-picnic-mat', ...rest.filter((id) => id !== 'w1-picnic-mat')];
    expect(decorationCandidates(owned(have, offered), 'w1', content)).toEqual(['w1-picnic-mat', rest.filter((id) => id !== 'w1-picnic-mat')[0]]);
  });
  test('모두 제시한 적 있으면 가장 오래전에 제시한 순', () => {
    const all = content.decorations.map((d) => d.id);
    expect(decorationCandidates(owned([], ['w1-heart-bench', 'w1-flower-pot', ...all.slice(2)]), 'w1', content)).toEqual(['w1-heart-bench', 'w1-flower-pot']);
  });
  test('마지막 하나만 남으면 후보 1개, 전부 가졌으면 빈 목록', () => {
    const all = content.decorations.map((d) => d.id);
    expect(decorationCandidates(owned(all.slice(0, 11)), 'w1', content)).toEqual([all[11]]);
    expect(decorationCandidates(owned(all), 'w1', content)).toEqual([]);
  });
  test('12개를 모두 모을 때까지 후보가 2개씩 줄어들며 이어지고(12→…→1), 한 번도 같은 것을 두 번 소유하지 않는다', () => {
    const all = content.decorations.map((d) => d.id);
    let have: string[] = [];
    let offered: string[] = [];
    const rounds: number[] = [];
    while (have.length < 12) {
      const cand = decorationCandidates(owned(have, offered), 'w1', content);
      expect(cand.length).toBeGreaterThanOrEqual(1);
      expect(cand.length).toBeLessThanOrEqual(2);
      for (const c of cand) expect(have).not.toContain(c);
      rounds.push(cand.length);
      offered = [...offered.filter((id) => !cand.includes(id)), ...cand];
      have = [...have, cand[0]!]; // 아이가 첫째를 고른다
      expect(rounds.length).toBeLessThan(40);
    }
    expect(new Set(have).size).toBe(12);
    expect(have.sort()).toEqual([...all].sort());
    expect(rounds.at(-1)).toBe(1); // 마지막 선택지는 후보 1개
  });
});

describe('choosePendingReward', () => {
  const afterE1 = (): SaveV1 => playEpisode(fresh(), 'w1-e1', 'run-1');
  test('후보 밖의 ID는 거부', () => {
    const s = afterE1();
    expect(() => choosePendingReward(s, s.pendingReward!.id, 'w1-tiny-gate', content)).toThrow();
  });
  test('선택하면 소유하고 pending이 해제된다', () => {
    const s = afterE1();
    const r = choosePendingReward(s, s.pendingReward!.id, 'w1-heart-bench', content);
    expect(r.ownedDecorationIds).toEqual(['w1-heart-bench']);
    expect(r.pendingReward).toBeNull();
    expect(r.appliedEventIds).toContain('reward:reward-run-1');
    expect(() => validateSave(r, content)).not.toThrow();
  });
  test('같은 보상을 다시 선택해도 중복 지급되지 않는다', () => {
    const s = afterE1();
    const r = choosePendingReward(s, 'reward-run-1', 'w1-flower-pot', content);
    expect(choosePendingReward(r, 'reward-run-1', 'w1-flower-pot', content)).toBe(r);
    expect(choosePendingReward(r, 'reward-run-1', 'w1-heart-bench', content)).toBe(r);
  });
  test('없는 보상 id는 거부', () => {
    expect(() => choosePendingReward(afterE1(), 'nope', 'w1-flower-pot', content)).toThrow();
  });
});

describe('꽃잎 교환', () => {
  const withPetals = (n: number, extra: Partial<SaveV1> = {}): SaveV1 => ({ ...fresh(), petals: n, ...extra });
  test('꽃잎 3개 미만이면 시작할 수 없다', () => {
    expect(() => beginPetalRedemption(withPetals(2), content)).toThrow();
  });
  test('후보는 해금된 정원의 미소유 장식 전체', () => {
    const s = beginPetalRedemption(withPetals(3, { ownedDecorationIds: ['w1-flower-pot'] }), content);
    expect(s.pendingReward!.kind).toBe('petal-redemption');
    // 12개 중 이미 가진 꽃화분을 뺀 11개가 고정 id 순서로 모두 나온다 (새 장식 6개 포함)
    expect(s.pendingReward!.candidateIds).toEqual(content.decorations.map((d) => d.id).filter((id) => id !== 'w1-flower-pot'));
    expect(s.pendingReward!.candidateIds).toHaveLength(11);
    expect(s.petals).toBe(3);
  });
  test('선택하면 정확히 꽃잎 3개를 차감하고 그 장식을 얻는다', () => {
    const s = beginPetalRedemption(withPetals(4), content);
    const r = choosePendingReward(s, s.pendingReward!.id, 'w1-tiny-gate', content);
    expect(r.petals).toBe(1);
    expect(r.ownedDecorationIds).toEqual(['w1-tiny-gate']);
    expect(r.pendingReward).toBeNull();
    expect(choosePendingReward(r, s.pendingReward!.id, 'w1-tiny-gate', content)).toBe(r);
  });
  test('나중에 고르기(cancel)는 꽃잎을 유지하고 pending만 해제', () => {
    const s = beginPetalRedemption(withPetals(3), content);
    const c = cancelPendingReward(s);
    expect(c.pendingReward).toBeNull();
    expect(c.petals).toBe(3);
  });
  test('이야기 선물은 취소할 수 없다', () => {
    const s = playEpisode(fresh(), 'w1-e1', 'run-1');
    expect(cancelPendingReward(s)).toBe(s);
  });
  test('받지 않은 보상이 있으면 새 교환을 시작할 수 없다', () => {
    expect(() => beginPetalRedemption(beginPetalRedemption(withPetals(3), content), content)).toThrow();
  });
  test('모든 장식을 가졌으면 꽃잎은 3개까지만 유지하고 기념 스티커를 고른다', () => {
    const all = content.decorations.map((d) => d.id);
    const s = beginPetalRedemption(withPetals(3, { ownedDecorationIds: all }), content);
    expect(s.pendingReward!.kind).toBe('sticker');
    expect(s.pendingReward!.candidateIds).toEqual(['sticker-star', 'sticker-heart', 'sticker-flower']);
    const r = choosePendingReward(s, s.pendingReward!.id, 'sticker-heart', content);
    expect(r.petals).toBe(3);
    expect(r.pendingReward).toBeNull();
    const done = playEpisode(withPetals(3, { ownedDecorationIds: all, completedEpisodeIds: ['w1-e1'] }), 'w1-e1', 'run-9', 'replay');
    expect(done.petals).toBe(3);
  });
  test('해금된 월드: w1은 항상, 다음 월드는 이전 월드 3개 완료 후', () => {
    expect(unlockedWorldIds(fresh(), content)).toEqual(['w1']);
  });
});

describe('복구와 중복 방지 (16.1 #3, #4)', () => {
  test('마지막 캐치 직후 종료 → 재시작 시 finish가 수행되고 친구는 정확히 3명', () => {
    const beforeClose = persist(catchAll(start(fresh(), 'w1-e1', 'run-1'), 'run-1'));
    expect(beforeClose.activeRun!.completedSlots).toEqual([0, 1, 2]);
    const reopened = recoverOnBoot(beforeClose, content);
    expect(Object.keys(reopened.friends).sort()).toEqual(['hachuping', 'lemonping', 'limeping']);
    expect(reopened.pendingReward).toMatchObject({ kind: 'story-decoration', candidateIds: ['w1-flower-pot', 'w1-heart-bench'] });
    expect(reopened.activeRun).toBeNull();
    expect(reopened.completedEpisodeIds).toEqual(['w1-e1']);
    expect(recoverOnBoot(persist(reopened), content)).toEqual(reopened);
  });
  test('선물 선택 직전에 종료해도 같은 후보를 다시 보여 준다 (다시 뽑지 않음)', () => {
    const closed = persist(playEpisode(fresh(), 'w1-e1', 'run-1'));
    const reopened = recoverOnBoot(closed, content);
    expect(reopened).toBe(closed);
    expect(reopened.pendingReward!.candidateIds).toEqual(['w1-flower-pot', 'w1-heart-bench']);
  });
  test('선물 선택 직후에 종료해도 중복 지급이 없다', () => {
    const s = playEpisode(fresh(), 'w1-e1', 'run-1');
    const chosen = persist(choosePendingReward(s, s.pendingReward!.id, 'w1-flower-pot', content));
    const reopened = recoverOnBoot(chosen, content);
    expect(reopened.ownedDecorationIds).toEqual(['w1-flower-pot']);
    expect(reopened.pendingReward).toBeNull();
    expect(choosePendingReward(reopened, 'reward-run-1', 'w1-heart-bench', content)).toBe(reopened);
  });
  test('미완료 run은 건드리지 않는다', () => {
    const mid = persist(catchAll(start(fresh(), 'w1-e1', 'run-1'), 'run-1', [0, 1]));
    expect(recoverOnBoot(mid, content)).toBe(mid);
  });
  test('activeRun이 없으면 그대로', () => {
    const s = fresh();
    expect(recoverOnBoot(s, content)).toBe(s);
  });
});

describe('nextStoryEpisodeId / reactionLevel', () => {
  test('새 저장은 w1-e1, 완료마다 다음, 모두 끝나면 null', () => {
    expect(nextStoryEpisodeId(fresh(), content)).toBe('w1-e1');
    expect(nextStoryEpisodeId({ ...fresh(), completedEpisodeIds: ['w1-e1'] }, content)).toBe('w1-e2');
    expect(nextStoryEpisodeId({ ...fresh(), completedEpisodeIds: ['w1-e1', 'w1-e2', 'w1-e3'] }, content)).toBeNull();
  });
  test.each([[0, 0], [1, 1], [2, 1], [3, 2], [5, 2], [6, 3]] as const)('친밀도 %i → 반응 %i', (points, level) => {
    expect(reactionLevel(points)).toBe(level);
  });
});

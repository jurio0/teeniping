import { GAME_CONFIG } from './config';
import { HUNT_COUNT } from './hunt/config';
import type { HuntLevel } from './hunt/types';
import { MAX_APPLIED_EVENTS } from './saveSchema';
import { recordResult } from './difficulty';
import { isSeasonComplete } from './collection';
import { unlockSeasonReward } from './phoneStyle';
import { STICKER_IDS, allDecorationsOwned, decorationCandidates, petalsPerDecoration, redemptionCandidates, unlockedWorldIds } from './rewards';
import type { GameContent, MiniResult, SaveV1 } from './types';

/**
 * 모든 함수는 순수하다. 새 SaveV1을 돌려주고 revision을 1 올린다.
 * 이미 적용된 이벤트(appliedEventIds)는 입력 객체를 그대로 돌려줘 중복 지급을 막는다.
 */

const MAX_FRIENDSHIP = 6;
const RECENT_LIMIT = 6;
const MAX_PETALS = 99;

const bump = (s: SaveV1, nowIso: string): SaveV1 => ({ ...s, revision: s.revision + 1, updatedAt: nowIso });
const applied = (s: SaveV1, eventId: string): boolean => s.appliedEventIds.includes(eventId);
const withEvent = (s: SaveV1, eventId: string): string[] => [...s.appliedEventIds, eventId].slice(-MAX_APPLIED_EVENTS);

export function startRun(
  save: SaveV1,
  req: { kind: 'story' | 'replay'; episodeId: string; seed: number; runId: string; nowIso: string },
  content: GameContent,
): SaveV1 {
  if (save.activeRun) throw new Error('이미 진행 중인 모험이 있어요');
  if (save.pendingReward) throw new Error('받지 않은 선물을 먼저 골라야 해요');
  const ep = content.episodes.find((e) => e.id === req.episodeId);
  if (!ep) throw new Error(`unknown episode ${req.episodeId}`);
  return {
    ...bump(save, req.nowIso),
    activeRun: {
      id: req.runId,
      kind: req.kind,
      episodeId: ep.id,
      worldId: ep.worldId,
      seed: req.seed,
      slots: ep.encounterSlots.map((s) => ({ ...s })),
      completedSlots: [],
      activeSlotIndex: 0,
      modePreference: save.settings.preferredMode,
    },
  };
}

/** 보호자가 5마리를 숨기는 판을 시작한다. 이어하기는 못 찾은 친구만(1..5마리) 넘긴다. */
export function startHunt(
  save: SaveV1,
  req: { seed: number; runId: string; nowIso: string; characterIds: readonly string[] },
  content: GameContent,
): SaveV1 {
  if (save.activeRun) throw new Error('이미 진행 중인 모험이 있어요');
  if (save.pendingReward) throw new Error('받지 않은 선물을 먼저 골라야 해요');
  if (req.characterIds.length < 1 || req.characterIds.length > HUNT_COUNT) throw new Error(`숨길 친구는 1..${HUNT_COUNT}마리여야 해요`);
  const slots = req.characterIds.map((id) => {
    const ch = content.characters.find((c) => c.id === id);
    if (!ch) throw new Error(`unknown character ${id}`);
    return { characterId: ch.id, miniGameId: ch.defaultMiniGame, variantId: 'hunt' };
  });
  return {
    ...bump(save, req.nowIso),
    activeRun: {
      id: req.runId,
      kind: 'hunt',
      worldId: content.characters.find((c) => c.id === slots[0]!.characterId)!.worldId,
      seed: req.seed,
      slots,
      completedSlots: [],
      activeSlotIndex: 0,
      modePreference: 'ar',
    },
  };
}

export function setHuntLevel(save: SaveV1, level: HuntLevel, nowIso: string): SaveV1 {
  if (!Number.isInteger(level) || level < 1 || level > 4) throw new Error(`huntLevel ${String(level)} out of range`);
  if (save.huntLevel === level) return save;
  return { ...bump(save, nowIso), huntLevel: level };
}

/** 몇 판마다 장식 선택이 열리는가 */
const HUNT_ROUNDS_PER_DECORATION = 3;

export function applyCatch(
  save: SaveV1,
  c: { runId: string; slotIndex: number; result: MiniResult | null; nowIso: string },
  content: GameContent,
): SaveV1 {
  const eventId = `catch:${c.runId}:${c.slotIndex}`;
  if (applied(save, eventId)) return save;
  const run = save.activeRun;
  if (!run || run.id !== c.runId) throw new Error(`no active run ${c.runId}`);
  const slot = run.slots[c.slotIndex];
  if (!slot) throw new Error(`slot ${c.slotIndex} out of range`);
  if (run.completedSlots.includes(c.slotIndex)) throw new Error(`slot ${c.slotIndex} already completed`);
  const character = content.characters.find((x) => x.id === slot.characterId);
  if (!character) throw new Error(`unknown character ${slot.characterId}`);

  const existing = save.friends[slot.characterId];
  const friends = {
    ...save.friends,
    [slot.characterId]: existing
      ? {
          ...existing,
          friendshipPoints: Math.min(MAX_FRIENDSHIP, existing.friendshipPoints + 1),
          // 다시 만나면 아직 못 연 다른 모습이 하나 열린다 (활성 모습은 아이가 고르기 전까지 바꾸지 않는다)
          unlockedAppearanceIds: unlockNextAppearance(existing.unlockedAppearanceIds, character.appearanceIds),
        }
      : {
          firstCaughtAt: c.nowIso,
          friendshipPoints: 1,
          unlockedAppearanceIds: [character.primaryAppearanceId],
          activeAppearanceId: character.primaryAppearanceId,
        },
  };

  // 새 친구만 정원의 빈 자리에 자동 배치한다 (이미 있던 친구를 다시 놓지 않는다).
  const friendSlots = [...save.garden.friendSlots];
  if (!existing) {
    const empty = friendSlots.indexOf(null);
    if (empty >= 0) friendSlots[empty] = slot.characterId;
  }

  const completedSlots = [...run.completedSlots, c.slotIndex].sort((a, b) => a - b);
  let next = 0;
  while (completedSlots.includes(next)) next++;

  const cap = content.worlds.find((w) => w.id === run.worldId)?.levelCap ?? 1;
  const skills = c.result
    ? { ...save.skills, [slot.miniGameId]: recordResult(save.skills[slot.miniGameId], c.result, cap) }
    : save.skills;

  // 한 시즌의 모든 캐릭터를 만났으면 그 시즌 전용 꾸미기가 열린다. 이미 열렸으면 그대로(멱등).
  // 보상이 빠진 옛 저장도 이 캐치에서 바로잡힌다: 이번 친구의 시즌이 완성이면 늘 확인한다.
  const metNow = { ...save, friends };
  const phone = isSeasonComplete(content, metNow, character.seasonId) ? unlockSeasonReward(save.phone, character.seasonId) : save.phone;

  return {
    ...bump(save, c.nowIso),
    friends,
    phone,
    garden: { ...save.garden, friendSlots },
    skills,
    recentEncounters: [...save.recentEncounters, { characterId: slot.characterId, miniGameId: slot.miniGameId }].slice(-RECENT_LIMIT),
    activeRun: { ...run, completedSlots, activeSlotIndex: next },
    appliedEventIds: withEvent(save, eventId),
  };
}

/** 아직 열지 못한 모습 하나를 앞에서부터 연다. 다 열었거나 모습이 하나뿐이면 그대로 */
function unlockNextAppearance(owned: readonly string[], all: readonly string[]): string[] {
  const next = all.find((a) => !owned.includes(a));
  return next === undefined ? [...owned] : [...owned, next];
}

export function applyFinish(save: SaveV1, runId: string, nowIso: string, content: GameContent): SaveV1 {
  const eventId = `finish:${runId}`;
  if (applied(save, eventId)) return save;
  const run = save.activeRun;
  if (!run || run.id !== runId) throw new Error(`no active run ${runId}`);
  if (run.completedSlots.length !== run.slots.length) throw new Error('모든 친구를 만나기 전에는 끝낼 수 없어요');

  const base = { ...bump(save, nowIso), activeRun: null, appliedEventIds: withEvent(save, eventId) };
  if (run.kind === 'hunt') return finishHunt(save, base, run, content);
  const firstStoryClear = run.kind === 'story' && run.episodeId !== undefined && !save.completedEpisodeIds.includes(run.episodeId);

  if (!firstStoryClear) {
    // 재플레이/자유 모험: 꽃잎 1개. 모든 장식을 가졌다면 3개까지만 유지한다.
    const petals = allDecorationsOwned(save, content) ? Math.min(petalsPerDecoration, save.petals + 1) : Math.min(MAX_PETALS, save.petals + 1);
    return { ...base, petals };
  }

  const candidates = decorationCandidates(save, run.worldId, content);
  const completedEpisodeIds = [...save.completedEpisodeIds, run.episodeId!];
  if (candidates.length === 0) {
    return { ...base, completedEpisodeIds, pendingReward: { id: `reward-${runId}`, kind: 'sticker', candidateIds: [...STICKER_IDS], originatingRunId: runId } };
  }
  return {
    ...base,
    completedEpisodeIds,
    // 제시한 순서가 곧 '오래전에 제시한 순'이 되도록, 다시 제시하면 맨 뒤로 보낸다.
    offeredDecorationIds: [...save.offeredDecorationIds.filter((id) => !candidates.includes(id)), ...candidates],
    pendingReward: { id: `reward-${runId}`, kind: 'story-decoration', candidateIds: candidates, originatingRunId: runId },
  };
}

/** 숨바꼭질 판 완료: 꽃잎 +1, 3판마다 장식 선택(이야기 보상과 같은 후보 규칙) */
function finishHunt(save: SaveV1, base: SaveV1, run: NonNullable<SaveV1['activeRun']>, content: GameContent): SaveV1 {
  const rounds = save.huntRoundsCompleted + 1;
  const petals = allDecorationsOwned(save, content) ? Math.min(petalsPerDecoration, save.petals + 1) : Math.min(MAX_PETALS, save.petals + 1);
  const done = { ...base, petals, huntRoundsCompleted: rounds };
  if (rounds % HUNT_ROUNDS_PER_DECORATION !== 0) return done;

  const candidates = decorationCandidates(save, run.worldId, content);
  if (candidates.length === 0) {
    return { ...done, pendingReward: { id: `reward-${run.id}`, kind: 'sticker', candidateIds: [...STICKER_IDS], originatingRunId: run.id } };
  }
  return {
    ...done,
    offeredDecorationIds: [...save.offeredDecorationIds.filter((id) => !candidates.includes(id)), ...candidates],
    pendingReward: { id: `reward-${run.id}`, kind: 'story-decoration', candidateIds: candidates, originatingRunId: run.id },
  };
}

export function choosePendingReward(save: SaveV1, rewardId: string, chosenId: string, _content: GameContent): SaveV1 {
  const eventId = `reward:${rewardId}`;
  if (applied(save, eventId)) return save;
  const p = save.pendingReward;
  if (!p || p.id !== rewardId) throw new Error(`no pending reward ${rewardId}`);
  if (!p.candidateIds.includes(chosenId)) throw new Error(`${chosenId} is not a candidate`);

  const base = { ...bump(save, save.updatedAt), pendingReward: null, appliedEventIds: withEvent(save, eventId) };
  if (p.kind === 'sticker') return base; // 스티커는 꾸미기 선택일 뿐 수집 카운트에 포함하지 않는다.
  if (p.kind === 'petal-redemption') {
    if (save.petals < petalsPerDecoration) throw new Error('꽃잎이 모자라요');
    return { ...base, petals: save.petals - petalsPerDecoration, ownedDecorationIds: [...save.ownedDecorationIds, chosenId] };
  }
  return { ...base, ownedDecorationIds: [...save.ownedDecorationIds, chosenId] };
}

/** 꽃잎 3개 이상일 때 아이가 `장식 고르기`를 누르면 호출. 차감은 선택을 확정할 때 한다. */
export function beginPetalRedemption(save: SaveV1, content: GameContent): SaveV1 {
  if (save.pendingReward) throw new Error('받지 않은 선물을 먼저 골라야 해요');
  if (save.petals < petalsPerDecoration) throw new Error('꽃잎이 모자라요');
  const id = `petal-${save.revision}`;
  const candidates = redemptionCandidates(save, content);
  if (candidates.length > 0) {
    return { ...bump(save, save.updatedAt), pendingReward: { id, kind: 'petal-redemption', candidateIds: candidates } };
  }
  if (allDecorationsOwned(save, content)) {
    return { ...bump(save, save.updatedAt), pendingReward: { id, kind: 'sticker', candidateIds: [...STICKER_IDS] } };
  }
  throw new Error('지금 고를 수 있는 장식이 없어요');
}

/** `나중에 고르기`. 꽃잎은 그대로 둔다. 이야기 선물은 취소할 수 없다. */
export function cancelPendingReward(save: SaveV1): SaveV1 {
  if (!save.pendingReward || save.pendingReward.kind === 'story-decoration') return save;
  return { ...bump(save, save.updatedAt), pendingReward: null };
}

/** 마지막 캐치 직후 종료된 run을 시작 시 멱등적으로 마무리하고 선물 선택을 복구한다. */
export function recoverOnBoot(save: SaveV1, content: GameContent): SaveV1 {
  const run = save.activeRun;
  if (run && run.completedSlots.length === run.slots.length) return applyFinish(save, run.id, save.updatedAt, content);
  return save;
}

export function nextStoryEpisodeId(save: SaveV1, content: GameContent): string | null {
  const unlocked = new Set(unlockedWorldIds(save, content));
  const next = content.episodes
    .filter((e) => unlocked.has(e.worldId))
    .sort((a, b) => content.worlds.findIndex((w) => w.id === a.worldId) - content.worlds.findIndex((w) => w.id === b.worldId) || a.order - b.order)
    .find((e) => !save.completedEpisodeIds.includes(e.id));
  return next?.id ?? null;
}

/** 친밀도 포인트 → 정원 반응 단계 (임계값 1/3/6) */
export function reactionLevel(points: number): 0 | 1 | 2 | 3 {
  return GAME_CONFIG.friendshipThresholds.filter((t) => points >= t).length as 0 | 1 | 2 | 3;
}

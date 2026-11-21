import { describe, expect, test } from 'vitest';
import { defaultPhoneSave } from '../../src/core/phoneStyle';
import { acceptLevelOffer, initialSkillState, recordResult, resolveLevel } from '../../src/core/difficulty';
import { planEncounter } from '../../src/core/encounterPlanner';
import { hashSeed } from '../../src/core/rng';
import type { MiniGameId, MiniResult, RunSave, SaveV1, SkillState } from '../../src/core/types';

const clean: MiniResult = { errors: 0, hintUsed: false, manualAssist: false, autoAssist: false };
const assisted: MiniResult = { errors: 0, hintUsed: true, manualAssist: true, autoAssist: false };
const sloppy: MiniResult = { errors: 2, hintUsed: false, manualAssist: false, autoAssist: false };
const hinted: MiniResult = { errors: 0, hintUsed: true, manualAssist: false, autoAssist: false };

function repeat(s: SkillState, r: MiniResult, n: number, cap: 0 | 1 | 2 | 3 = 3): SkillState {
  let cur = s;
  for (let i = 0; i < n; i++) cur = recordResult(cur, r, cap);
  return cur;
}

describe('recordResult (5.2)', () => {
  test('초기 상태는 L1', () => {
    expect(initialSkillState()).toEqual({ level: 1, completedCount: 0, cleanStreak: 0, assistedStreak: 0, offerCooldown: 0, pendingLevelOffer: false });
  });

  test('독립 성공 3회 → 레벨업 제안 (level < cap)', () => {
    const s = repeat(initialSkillState(), clean, 3);
    expect(s.cleanStreak).toBe(3);
    expect(s.pendingLevelOffer).toBe(true);
    expect(s.level).toBe(1);
  });

  test('2회까지는 제안 없음', () => {
    expect(repeat(initialSkillState(), clean, 2).pendingLevelOffer).toBe(false);
  });

  test('cap에 닿은 레벨(w1 cap=1, L1)에서는 제안하지 않는다', () => {
    expect(repeat(initialSkillState(), clean, 5, 1).pendingLevelOffer).toBe(false);
  });

  test('힌트만 써도 독립이 아니며 streak이 끊긴다', () => {
    const s = repeat(initialSkillState(), clean, 2);
    const after = recordResult(s, hinted, 3);
    expect(after.cleanStreak).toBe(0);
    expect(after.assistedStreak).toBe(0); // 힌트/오류 1회는 '도움 받음' 기준이 아니다
  });

  test('수락하면 level+1, streak 초기화, 제안 해제', () => {
    const s = acceptLevelOffer(repeat(initialSkillState(), clean, 3), true);
    expect(s.level).toBe(2);
    expect(s.cleanStreak).toBe(0);
    expect(s.pendingLevelOffer).toBe(false);
  });

  test('최대 레벨은 3', () => {
    const top: SkillState = { ...initialSkillState(), level: 3, cleanStreak: 3, pendingLevelOffer: true };
    expect(acceptLevelOffer(top, true).level).toBe(3);
  });

  test('거절하면 레벨 유지, 다음 3회 완료 동안 재제안하지 않는다', () => {
    let s = acceptLevelOffer(repeat(initialSkillState(), clean, 3), false);
    expect(s.level).toBe(1);
    expect(s.offerCooldown).toBe(3);
    expect(s.pendingLevelOffer).toBe(false);
    for (let i = 0; i < 3; i++) {
      s = recordResult(s, clean, 3);
      expect(s.pendingLevelOffer).toBe(false);
    }
    expect(s.offerCooldown).toBe(0);
    s = repeat(s, clean, 0);
    expect(s.cleanStreak).toBe(3);
    s = recordResult(s, clean, 3);
    expect(s.pendingLevelOffer).toBe(true);
  });

  test('제안이 없을 때 accept는 변화 없음', () => {
    const s = initialSkillState();
    expect(acceptLevelOffer(s, true)).toEqual(s);
  });

  test('도움 2회 연속(assistedStreak ≥ 2) → level-1, streak 초기화', () => {
    const s0: SkillState = { ...initialSkillState(), level: 2 };
    const s1 = recordResult(s0, assisted, 3);
    expect(s1.level).toBe(2);
    expect(s1.assistedStreak).toBe(1);
    const s2 = recordResult(s1, assisted, 3);
    expect(s2.level).toBe(1);
    expect(s2.assistedStreak).toBe(0);
    expect(s2.cleanStreak).toBe(0);
  });

  test('오류 2회 이상도 도움으로 센다', () => {
    const s = repeat({ ...initialSkillState(), level: 2 }, sloppy, 2);
    expect(s.level).toBe(1);
  });

  test('autoAssist도 도움으로 센다', () => {
    const auto: MiniResult = { errors: 0, hintUsed: true, manualAssist: false, autoAssist: true };
    expect(repeat({ ...initialSkillState(), level: 3 }, auto, 2).level).toBe(2);
  });

  test('최소 레벨은 0', () => {
    expect(repeat({ ...initialSkillState(), level: 0 }, assisted, 4).level).toBe(0);
  });

  test('중간에 독립 성공이 끼면 assistedStreak이 끊긴다', () => {
    const s = repeat({ ...initialSkillState(), level: 2 }, assisted, 1);
    const s2 = recordResult(s, clean, 3);
    expect(s2.assistedStreak).toBe(0);
    expect(recordResult(s2, assisted, 3).level).toBe(2);
  });

  test('기술/추적 문제로 중단한 encounter는 통계에 넣지 않는다', () => {
    const s = initialSkillState();
    expect(recordResult(s, assisted, 3, { interrupted: true })).toEqual(s);
  });

  test('완료마다 completedCount 증가', () => {
    expect(repeat(initialSkillState(), clean, 4).completedCount).toBe(4);
  });
});

describe('resolveLevel', () => {
  const lv = (level: 0 | 1 | 2 | 3): SkillState => ({ ...initialSkillState(), level });
  test('min(저장 level, 이야기 cap)', () => {
    expect(resolveLevel(lv(3), 1, false)).toBe(1);
    expect(resolveLevel(lv(2), 3, false)).toBe(2);
    expect(resolveLevel(lv(0), 3, false)).toBe(0);
  });
  test('편안하게(comfortMode)는 cap=1', () => {
    expect(resolveLevel(lv(3), 3, true)).toBe(1);
    expect(resolveLevel(lv(0), 3, true)).toBe(0);
  });
});

function blankSave(overrides: Partial<SaveV1> = {}): SaveV1 {
  const skills = Object.fromEntries(
    (['gift', 'bubbles', 'memory', 'bloom', 'echo'] as MiniGameId[]).map((g) => [g, initialSkillState()]),
  ) as SaveV1['skills'];
  return {
    schemaVersion: 1, huntLevel: 1, huntRoundsCompleted: 0, contentVersion: 't', revision: 0, createdAt: 't', updatedAt: 't',
    settings: { sound: true, voice: true, music: true, reducedMotion: false, comfortMode: false, breakMinutes: 8, preferredMode: 'flat' },
    friends: {}, completedEpisodeIds: [], ownedDecorationIds: [], offeredDecorationIds: [], petals: 0,
    favoriteCharacterId: 'hachuping',
    garden: { backgroundWorldId: 'w1', decorationSlots: Array(6).fill(null), friendSlots: Array(3).fill(null) },
    skills, recentEncounters: [], activeRun: null, phone: defaultPhoneSave(), pendingReward: null, appliedEventIds: [], ...overrides,
  };
}
const runOf = (seed = 77): RunSave => ({
  id: 'r1', kind: 'story', episodeId: 'w1-e1', worldId: 'w1', seed, slots: [], completedSlots: [], activeSlotIndex: 0, modePreference: 'flat',
});

describe('planEncounter', () => {
  const hachuFirst = { characterId: 'hachuping', miniGameId: 'gift' as const, variantId: 'heart-first' };

  test('첫 생애 하츄핑: gift L0, 시범, 캐치 700ms, 숨지 않음, 하트', () => {
    const plan = planEncounter({ slot: hachuFirst, slotIndex: 0, save: blankSave(), run: runOf(), worldCap: 1 });
    expect(plan).toMatchObject({ miniGameId: 'gift', level: 0, demo: true, captureHoldMs: 700, peekRevealed: true, shape: 'heart' });
  });

  test('하츄핑을 이미 만났다면 heart-first도 일반 gift 규칙으로 돌아온다', () => {
    const save = blankSave({
      friends: { hachuping: { firstCaughtAt: 't', friendshipPoints: 1, unlockedAppearanceIds: ['hachuping-s7'], activeAppearanceId: 'hachuping-s7' } },
      skills: { ...blankSave().skills, gift: { ...initialSkillState(), completedCount: 3 } },
    });
    const plan = planEncounter({ slot: hachuFirst, slotIndex: 0, save, run: runOf(), worldCap: 1 });
    expect(plan.captureHoldMs).toBe(900);
    expect(plan.peekRevealed).toBe(false);
    expect(plan.demo).toBe(false);
    expect(plan.level).toBe(1);
  });

  test('처음 소개하는 놀이는 L0 + 시범, 두 번째부터 저장 level', () => {
    const slot = { characterId: 'limeping', miniGameId: 'bloom' as const, variantId: 'flower-garden' };
    const first = planEncounter({ slot, slotIndex: 1, save: blankSave(), run: runOf(), worldCap: 1 });
    expect(first).toMatchObject({ miniGameId: 'bloom', level: 0, demo: true, shape: 'flower', captureHoldMs: 900 });
    const save = blankSave({ skills: { ...blankSave().skills, bloom: { ...initialSkillState(), completedCount: 1, level: 1 } } });
    const second = planEncounter({ slot, slotIndex: 1, save, run: runOf(), worldCap: 1 });
    expect(second).toMatchObject({ level: 1, demo: false });
  });

  test('이야기 cap과 편안하게 설정을 지킨다', () => {
    const slot = { characterId: 'lemonping', miniGameId: 'bubbles' as const, variantId: 'flower-garden' };
    const skills = { ...blankSave().skills, bubbles: { ...initialSkillState(), completedCount: 5, level: 3 as const } };
    expect(planEncounter({ slot, slotIndex: 2, save: blankSave({ skills }), run: runOf(), worldCap: 1 }).level).toBe(1);
    expect(planEncounter({ slot, slotIndex: 2, save: blankSave({ skills }), run: runOf(), worldCap: 3 }).level).toBe(3);
    const comfy = blankSave({ skills, settings: { ...blankSave().settings, comfortMode: true } });
    expect(planEncounter({ slot, slotIndex: 2, save: comfy, run: runOf(), worldCap: 3 }).level).toBe(1);
  });

  test('seed는 run.seed와 slotIndex로 결정된다', () => {
    const slot = { characterId: 'lemonping', miniGameId: 'bubbles' as const, variantId: 'flower-garden' };
    const a = planEncounter({ slot, slotIndex: 2, save: blankSave(), run: runOf(5), worldCap: 1 });
    const b = planEncounter({ slot, slotIndex: 2, save: blankSave(), run: runOf(5), worldCap: 1 });
    expect(a.seed).toBe(hashSeed(5, 2));
    expect(b).toEqual(a);
    expect(planEncounter({ slot, slotIndex: 1, save: blankSave(), run: runOf(5), worldCap: 1 }).seed).not.toBe(a.seed);
  });

  test('flower-gift variant는 꽃 모양 선물', () => {
    const slot = { characterId: 'museping', miniGameId: 'gift' as const, variantId: 'flower-gift' };
    expect(planEncounter({ slot, slotIndex: 1, save: blankSave(), run: runOf(), worldCap: 1 }).shape).toBe('flower');
  });

  test('echo의 첫 모양은 별/하트 중 하나 (꽃은 echo 판이 아니다)', () => {
    const slot = { characterId: 'cherryping', miniGameId: 'echo' as const, variantId: 'flower-garden' };
    for (let s = 0; s < 10; s++) {
      const shape = planEncounter({ slot, slotIndex: 0, save: blankSave(), run: runOf(s), worldCap: 1 }).shape;
      expect(['star', 'heart']).toContain(shape);
    }
  });

  test('숨바꼭질 소품 수는 1~3개 (첫 친구는 0)', () => {
    const slot = { characterId: 'divaping', miniGameId: 'bubbles' as const, variantId: 'flower-garden' };
    const n = planEncounter({ slot, slotIndex: 2, save: blankSave(), run: runOf(), worldCap: 1 }).peekPropCount;
    expect(n).toBeGreaterThanOrEqual(1);
    expect(n).toBeLessThanOrEqual(3);
    expect(planEncounter({ slot: hachuFirst, slotIndex: 0, save: blankSave(), run: runOf(), worldCap: 1 }).peekPropCount).toBe(0);
  });
});

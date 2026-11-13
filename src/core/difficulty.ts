import type { Level, MiniResult, SkillState } from './types';

const OFFER_AFTER_CLEAN = 3;
const DOWN_AFTER_ASSISTED = 2;
const COOLDOWN_COMPLETIONS = 3;

export function initialSkillState(): SkillState {
  return { level: 1, completedCount: 0, cleanStreak: 0, assistedStreak: 0, offerCooldown: 0, pendingLevelOffer: false };
}

const clampLevel = (n: number): Level => Math.min(3, Math.max(0, n)) as Level;

/**
 * 설계서 5.2. 속도만으로는 올리지 않는다.
 * @param cap 이 encounter가 속한 이야기의 level 상한. 이 상한 위로는 제안하지 않는다.
 */
export function recordResult(s: SkillState, r: MiniResult, cap: Level, opts: { interrupted?: boolean } = {}): SkillState {
  if (opts.interrupted) return s;

  const independent = r.errors === 0 && !r.hintUsed && !r.manualAssist && !r.autoAssist;
  const assistedNow = r.autoAssist || r.manualAssist || r.errors >= 2;

  let cleanStreak = independent ? s.cleanStreak + 1 : 0;
  let assistedStreak = independent ? 0 : assistedNow ? s.assistedStreak + 1 : 0;
  let level = s.level;
  let pendingLevelOffer = s.pendingLevelOffer;
  const cooldownWasActive = s.offerCooldown > 0;
  const offerCooldown = Math.max(0, s.offerCooldown - 1);

  if (assistedStreak >= DOWN_AFTER_ASSISTED) {
    level = clampLevel(level - 1);
    cleanStreak = 0;
    assistedStreak = 0;
    pendingLevelOffer = false;
  } else if (cleanStreak >= OFFER_AFTER_CLEAN && level < cap && !cooldownWasActive) {
    pendingLevelOffer = true;
  }

  return { level, completedCount: s.completedCount + 1, cleanStreak, assistedStreak, offerCooldown, pendingLevelOffer };
}

/** 아이가 `한 단계 바꿔볼까?`에 답했을 때. 제안이 없으면 변화 없음. */
export function acceptLevelOffer(s: SkillState, accept: boolean): SkillState {
  if (!s.pendingLevelOffer) return s;
  if (accept) return { ...s, level: clampLevel(s.level + 1), cleanStreak: 0, assistedStreak: 0, pendingLevelOffer: false };
  return { ...s, cleanStreak: 0, offerCooldown: COOLDOWN_COMPLETIONS, pendingLevelOffer: false };
}

/** 실제 encounter level = min(저장 level, 이야기 cap), 편안하게 설정이면 cap=1. */
export function resolveLevel(s: SkillState, cap: Level, comfortMode: boolean): Level {
  return clampLevel(Math.min(s.level, cap, comfortMode ? 1 : 3));
}

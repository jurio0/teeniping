import { HUNT_COUNT } from './config';
import { canStartSeeking, hideHere, type HideResult } from './hiding';
import type { HiddenFriend, HuntLevel, V3 } from './types';
import { tapFeedback } from './visibility';

export type HuntPhase = 'HIDING' | 'SEEKING' | 'ENCOUNTER' | 'DONE';
export type TapFeedback = 'found' | 'too-far' | 'not-visible';

export interface HuntSession {
  readonly phase: HuntPhase;
  readonly level: HuntLevel;
  /** 이번에 숨기는 친구들. slot은 목록 안의 번호(0부터) */
  readonly friends: readonly HiddenFriend[];
  /** 이번에 숨길 친구 id (이어하기는 남은 친구만) */
  readonly roster: readonly string[];
  /** 이어하기 때 이미 찾아 둔 이전 slot들 (상단 5칸 표시용) */
  readonly alreadyFound: readonly number[];
  readonly activeSlot: number | null;
  readonly helpLevel: Readonly<Record<number, 0 | 1 | 2>>;
  /** 멀리서 눌렀을 때 친구가 몸을 흔들며 "더 가까이"를 보여 주는 짧은 상태 */
  readonly nudge: { slot: number; ms: number } | null;
}

const NUDGE_MS = 1200;

export function createHunt(level: HuntLevel, characterIds: readonly string[], alreadyFound: readonly number[] = []): HuntSession {
  return { phase: 'HIDING', level, friends: [], roster: [...characterIds], alreadyFound: [...alreadyFound], activeSlot: null, helpLevel: {}, nudge: null };
}

export function hide(s: HuntSession, pos: V3 | null): { session: HuntSession; result: HideResult } {
  if (s.phase !== 'HIDING') return { session: s, result: { ok: false, reason: 'full' } };
  const result = hideHere(s.friends, pos, s.roster);
  if (!result.ok) return { session: s, result };
  return { session: { ...s, friends: result.friends }, result };
}

/** 숨겨야 할 수만큼 숨겼을 때만 찾기가 시작된다 */
export function startSeeking(s: HuntSession): HuntSession {
  if (s.phase !== 'HIDING' || !canStartSeeking(s.friends, Math.min(HUNT_COUNT, s.roster.length))) return s;
  return { ...s, phase: 'SEEKING' };
}

/**
 * 월드의 친구를 눌렀을 때. 탭 가능 거리 안이면 찾은 것이고, 멀면 벌 없이 nudge만 남긴다.
 * 이미 찾은 친구·놀이 중·숨기는 중의 탭은 무시한다.
 */
export function tapFriend(s: HuntSession, slot: number, camDist: number): { session: HuntSession; feedback: TapFeedback } {
  const target = s.friends.find((f) => f.slot === slot);
  if (s.phase !== 'SEEKING' || !target || target.found) return { session: s, feedback: 'not-visible' };
  const feedback = tapFeedback(s.level, camDist);
  if (feedback === 'found') return { session: { ...s, phase: 'ENCOUNTER', activeSlot: slot, nudge: null }, feedback };
  if (feedback === 'too-far') return { session: { ...s, nudge: { slot, ms: NUDGE_MS } }, feedback };
  return { session: s.nudge ? { ...s, nudge: null } : s, feedback };
}

/** 부탁 놀이와 하트 캐치가 끝났을 때. 모두 찾았으면 DONE */
export function finishEncounter(s: HuntSession): HuntSession {
  if (s.phase !== 'ENCOUNTER' || s.activeSlot === null) return s;
  const friends = s.friends.map((f) => (f.slot === s.activeSlot ? { ...f, found: true } : f));
  const all = friends.every((f) => f.found);
  return { ...s, friends, activeSlot: null, phase: all ? 'DONE' : 'SEEKING' };
}

/** 도움: 같은 친구에 1회 = 화살표·발자국, 2회 = 후광 최대. 보상에는 영향 없다 */
export function help(s: HuntSession, nearestSlot: number | null): HuntSession {
  if (s.phase !== 'SEEKING' || nearestSlot === null) return s;
  const target = s.friends.find((f) => f.slot === nearestSlot);
  if (!target || target.found) return s;
  const cur = s.helpLevel[nearestSlot] ?? 0;
  if (cur >= 2) return s;
  return { ...s, helpLevel: { ...s.helpLevel, [nearestSlot]: (cur + 1) as 1 | 2 } };
}

export function tick(s: HuntSession, dtMs: number): HuntSession {
  if (!s.nudge || !(dtMs > 0)) return s;
  const ms = s.nudge.ms - dtMs;
  return { ...s, nudge: ms > 0 ? { slot: s.nudge.slot, ms } : null };
}

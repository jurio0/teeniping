import { mulberry32, seededShuffle } from '../rng';
import { HUNT_COUNT, HUNT_GEOMETRY } from './config';
import type { HiddenFriend, V3 } from './types';

export type HideResult = { ok: true; friends: HiddenFriend[] } | { ok: false; reason: 'full' | 'too-close' | 'no-surface' };

const dist = (a: V3, b: V3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export const emptyHiding = (): HiddenFriend[] => [];

/**
 * 보호자가 분홍 고리가 가리키는 표면에 친구 한 마리를 숨긴다.
 * - 표면이 없으면(pos=null) no-surface
 * - 숨길 친구가 남지 않았으면 full (characterIds 길이가 한도다. 이어하기는 남은 친구만 넘긴다)
 * - 이미 숨긴 자리와 0.3m 이내(3D 거리)면 too-close
 * 입력 목록은 바꾸지 않는다. 숨는 높이는 검사하지 않는다(hit-test는 바닥 기준을 주지 않는다).
 */
export function hideHere(cur: readonly HiddenFriend[], pos: V3 | null, characterIds: readonly string[]): HideResult {
  if (!pos) return { ok: false, reason: 'no-surface' };
  const limit = Math.min(HUNT_COUNT, characterIds.length);
  if (cur.length >= limit) return { ok: false, reason: 'full' };
  if (cur.some((f) => dist(f.pos, pos) < HUNT_GEOMETRY.minGapM - 1e-9)) return { ok: false, reason: 'too-close' };
  const slot = cur.length;
  return { ok: true, friends: [...cur, { slot, characterId: characterIds[slot]!, pos: [...pos], found: false }] };
}

/** 찾기를 시작할 수 있는가: 숨겨야 할 수(기본 5, 이어하기는 남은 수)만큼 숨겼을 때만 */
export function canStartSeeking(cur: readonly HiddenFriend[], expected: number = HUNT_COUNT): boolean {
  return cur.length === expected;
}

export function undoLastHide(cur: readonly HiddenFriend[]): HiddenFriend[] {
  return cur.slice(0, -1);
}

/**
 * 한 판에 숨길 친구를 뽑는다. 이어하기(resumeFoundIds)는 이미 찾은 친구를 제외하고 남은 수(5 - 찾은 수)만 뽑는다.
 * 도감을 채우도록 **아직 못 만난 친구(metIds에 없는 친구)를 먼저** 뽑고, 모자라면 이미 만난 친구로 채운다.
 * 두 무리 안의 순서는 seed로 섞는다(같은 입력 → 같은 결과). 후보 전체가 모자라면 던진다.
 */
export function pickFriendsForRound(
  roster: readonly string[],
  seed: number,
  resumeFoundIds: readonly string[] = [],
  metIds: ReadonlySet<string> = new Set(),
): string[] {
  const need = HUNT_COUNT - resumeFoundIds.length;
  const pool = roster.filter((id) => !resumeFoundIds.includes(id));
  if (pool.length < need) throw new Error(`not enough friends: need ${need}, have ${pool.length}`);
  const rng = mulberry32(seed);
  const unmet = seededShuffle(pool.filter((id) => !metIds.has(id)), rng);
  const met = seededShuffle(pool.filter((id) => metIds.has(id)), rng);
  return [...unmet, ...met].slice(0, need);
}

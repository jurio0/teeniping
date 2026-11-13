import { unlockedWorldIds } from './rewards';
import type { GameContent, SaveV1 } from './types';

/**
 * 정원 편집(설계서 7.4). 아이템은 삭제·소멸하지 않는다:
 * 교체되거나 치워진 물건은 보관함(소유 − 배치)으로 돌아간다.
 */

const DECORATION_SLOTS = 6;
const FRIEND_SLOTS = 3;
const PAIR_TAP_WINDOW_MS = 3000;

const touch = (s: SaveV1, garden: SaveV1['garden']): SaveV1 => ({ ...s, revision: s.revision + 1, garden });

function checkSlot(slot: number, size: number, what: string): void {
  if (!Number.isInteger(slot) || slot < 0 || slot >= size) throw new Error(`${what} slot ${slot} out of range`);
}

export function placeDecoration(save: SaveV1, slot: number, decorationId: string, _content: GameContent): SaveV1 {
  checkSlot(slot, DECORATION_SLOTS, 'decoration');
  if (!save.ownedDecorationIds.includes(decorationId)) throw new Error(`${decorationId} is not owned`);
  // 다른 슬롯에 있던 같은 물건은 이동한다(복제하지 않는다).
  const slots = save.garden.decorationSlots.map((d) => (d === decorationId ? null : d));
  slots[slot] = decorationId;
  return touch(save, { ...save.garden, decorationSlots: slots });
}

export function clearDecoration(save: SaveV1, slot: number): SaveV1 {
  checkSlot(slot, DECORATION_SLOTS, 'decoration');
  if (save.garden.decorationSlots[slot] === null) return save;
  const slots = [...save.garden.decorationSlots];
  slots[slot] = null;
  return touch(save, { ...save.garden, decorationSlots: slots });
}

export function placeFriend(save: SaveV1, slot: number, characterId: string): SaveV1 {
  checkSlot(slot, FRIEND_SLOTS, 'friend');
  if (!(characterId in save.friends)) throw new Error(`${characterId} is not a friend yet`);
  const slots = save.garden.friendSlots.map((f) => (f === characterId ? null : f));
  slots[slot] = characterId;
  return touch(save, { ...save.garden, friendSlots: slots });
}

export function clearFriend(save: SaveV1, slot: number): SaveV1 {
  checkSlot(slot, FRIEND_SLOTS, 'friend');
  if (save.garden.friendSlots[slot] === null) return save;
  const slots = [...save.garden.friendSlots];
  slots[slot] = null;
  return touch(save, { ...save.garden, friendSlots: slots });
}

export function setBackground(save: SaveV1, worldId: string, content: GameContent): SaveV1 {
  if (!unlockedWorldIds(save, content).includes(worldId)) throw new Error(`world ${worldId} is not unlocked`);
  return touch(save, { ...save.garden, backgroundWorldId: worldId });
}

/** 보관함: 소유하고 있지만 배치하지 않은 장식 */
export function storage(save: Pick<SaveV1, 'ownedDecorationIds' | 'garden'>): string[] {
  return save.ownedDecorationIds.filter((id) => !save.garden.decorationSlots.includes(id));
}

/** 인접한 두 친구를 3초 이내에 연달아 탭했는지 (함께 흔들리는 작은 발견 요소, 점수 없음) */
export function isAdjacentPairTap(prev: { slot: number; at: number } | null, cur: { slot: number; at: number }): boolean {
  if (!prev) return false;
  return Math.abs(prev.slot - cur.slot) === 1 && cur.at - prev.at <= PAIR_TAP_WINDOW_MS;
}

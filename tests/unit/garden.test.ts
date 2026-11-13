import { describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { clearDecoration, clearFriend, isAdjacentPairTap, placeDecoration, placeFriend, setBackground, storage } from '../../src/core/garden';
import { createDefaultSave, validateSave } from '../../src/core/saveSchema';
import type { SaveV1 } from '../../src/core/types';

const content = getContent();
const fresh = (): SaveV1 => createDefaultSave('T0', content);
const friend = { firstCaughtAt: 'T', friendshipPoints: 1, unlockedAppearanceIds: ['x'], activeAppearanceId: 'x' };
const withOwned = (): SaveV1 => ({
  ...fresh(),
  ownedDecorationIds: ['w1-flower-pot', 'w1-heart-bench', 'w1-ribbon-tree'],
  friends: {
    hachuping: { ...friend, unlockedAppearanceIds: ['hachuping-s1'], activeAppearanceId: 'hachuping-s1' },
    chachaping: { ...friend, unlockedAppearanceIds: ['chachaping-main'], activeAppearanceId: 'chachaping-main' },
  },
});

describe('placeDecoration', () => {
  test('소유한 장식을 슬롯에 놓는다', () => {
    const s = placeDecoration(withOwned(), 2, 'w1-flower-pot', content);
    expect(s.garden.decorationSlots[2]).toBe('w1-flower-pot');
    expect(s.revision).toBe(withOwned().revision + 1);
    expect(() => validateSave(s, content)).not.toThrow();
  });
  test('소유하지 않은 장식은 거부', () => {
    expect(() => placeDecoration(withOwned(), 0, 'w1-tiny-gate', content)).toThrow();
  });
  test('슬롯 범위(0..5) 밖은 거부', () => {
    expect(() => placeDecoration(withOwned(), 6, 'w1-flower-pot', content)).toThrow();
    expect(() => placeDecoration(withOwned(), -1, 'w1-flower-pot', content)).toThrow();
  });
  test('점유된 슬롯에 놓으면 교체되고 이전 물건은 보관함으로 돌아간다 (소멸 없음)', () => {
    let s = placeDecoration(withOwned(), 0, 'w1-flower-pot', content);
    expect(storage(s)).toEqual(['w1-heart-bench', 'w1-ribbon-tree']);
    s = placeDecoration(s, 0, 'w1-heart-bench', content);
    expect(s.garden.decorationSlots[0]).toBe('w1-heart-bench');
    expect(storage(s)).toEqual(['w1-flower-pot', 'w1-ribbon-tree']);
    expect(s.ownedDecorationIds).toHaveLength(3);
  });
  test('이미 다른 슬롯에 있는 장식은 이동한다 (복제되지 않음)', () => {
    let s = placeDecoration(withOwned(), 0, 'w1-flower-pot', content);
    s = placeDecoration(s, 3, 'w1-flower-pot', content);
    expect(s.garden.decorationSlots.filter((d) => d === 'w1-flower-pot')).toHaveLength(1);
    expect(s.garden.decorationSlots[0]).toBeNull();
    expect(s.garden.decorationSlots[3]).toBe('w1-flower-pot');
  });
  test('clearDecoration은 보관함으로 돌린다', () => {
    const s = clearDecoration(placeDecoration(withOwned(), 1, 'w1-flower-pot', content), 1);
    expect(s.garden.decorationSlots[1]).toBeNull();
    expect(storage(s)).toContain('w1-flower-pot');
  });
  test('빈 슬롯 clear는 변화 없음', () => {
    const s = withOwned();
    expect(clearDecoration(s, 1)).toBe(s);
  });
});

describe('placeFriend', () => {
  test('소유한 친구를 놓는다', () => {
    const s = placeFriend(withOwned(), 1, 'hachuping');
    expect(s.garden.friendSlots).toEqual([null, 'hachuping', null]);
    expect(() => validateSave(s, content)).not.toThrow();
  });
  test('소유하지 않은 친구 거부, 슬롯 범위(0..2) 밖 거부', () => {
    expect(() => placeFriend(withOwned(), 0, 'kikiping')).toThrow();
    expect(() => placeFriend(withOwned(), 3, 'hachuping')).toThrow();
  });
  test('같은 친구는 한 자리에만: 다른 자리로 옮기면 이전 자리가 빈다', () => {
    let s = placeFriend(withOwned(), 0, 'hachuping');
    s = placeFriend(s, 2, 'hachuping');
    expect(s.garden.friendSlots).toEqual([null, null, 'hachuping']);
  });
  test('이미 찬 자리에 다른 친구를 놓으면 교체', () => {
    let s = placeFriend(withOwned(), 0, 'hachuping');
    s = placeFriend(s, 0, 'chachaping');
    expect(s.garden.friendSlots).toEqual(['chachaping', null, null]);
  });
  test('clearFriend', () => {
    const s = clearFriend(placeFriend(withOwned(), 0, 'hachuping'), 0);
    expect(s.garden.friendSlots).toEqual([null, null, null]);
  });
});

describe('setBackground', () => {
  test('해금된 정원만 배경으로 선택', () => {
    expect(setBackground(withOwned(), 'w1', content).garden.backgroundWorldId).toBe('w1');
    expect(() => setBackground(withOwned(), 'w9', content)).toThrow();
  });
});

describe('storage', () => {
  test('소유 − 배치', () => {
    const s = placeDecoration(withOwned(), 0, 'w1-heart-bench', content);
    expect(storage(s)).toEqual(['w1-flower-pot', 'w1-ribbon-tree']);
  });
});

describe('isAdjacentPairTap (두 친구 함께 흔들림)', () => {
  test('슬롯 차이 1 & 3000ms 이내', () => {
    expect(isAdjacentPairTap({ slot: 0, at: 1000 }, { slot: 1, at: 3999 })).toBe(true);
    expect(isAdjacentPairTap({ slot: 2, at: 1000 }, { slot: 1, at: 4000 })).toBe(true);
  });
  test('3001ms 이상이면 아님', () => {
    expect(isAdjacentPairTap({ slot: 0, at: 1000 }, { slot: 1, at: 4001 })).toBe(false);
  });
  test('같은 슬롯, 떨어진 슬롯, 이전 탭 없음은 아님', () => {
    expect(isAdjacentPairTap({ slot: 1, at: 0 }, { slot: 1, at: 100 })).toBe(false);
    expect(isAdjacentPairTap({ slot: 0, at: 0 }, { slot: 2, at: 100 })).toBe(false);
    expect(isAdjacentPairTap(null, { slot: 1, at: 100 })).toBe(false);
  });
});

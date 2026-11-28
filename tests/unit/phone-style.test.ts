import { describe, expect, test } from 'vitest';
import {
  DEFAULT_PHONE_STYLE, FRIENDS_PER_UNLOCK, PHONE_CATALOG, STYLE_IDS, STYLE_KINDS, defaultPhoneSave, isStyleUnlocked, itemRequiredFriends,
  newlyUnlockedItems, nextUnlock, selectPhoneStyle, styleItemId, unlockMilestones, unlockedCountFor,
  type PhoneSave,
} from '../../src/core/phoneStyle';

const itemKey = (i: { kind: string; id: string }) => `${i.kind}:${i.id}`;

describe('꾸미기 종류와 기본값', () => {
  test('종류는 7가지이고 종류마다 기본 항목이 첫째다', () => {
    expect(STYLE_KINDS).toEqual(['gem', 'ribbon', 'body', 'screen', 'crown', 'charm', 'sticker']);
    expect(DEFAULT_PHONE_STYLE).toEqual({ gem: 'pink', ribbon: 'pink', body: 'dream', screen: 'night', crown: 'classic', charm: 'none', sticker: 'none' });
    for (const k of STYLE_KINDS) expect(STYLE_IDS[k][0]).toBe(DEFAULT_PHONE_STYLE[k]);
  });
  test('젬과 리본의 id는 옛 저장과 같다', () => {
    expect(STYLE_IDS.gem).toEqual(['pink', 'mint', 'sky', 'lavender', 'yellow', 'rose']);
    expect(STYLE_IDS.ribbon).toEqual(['pink', 'white', 'mint', 'sky', 'lavender', 'yellow']);
  });
  test('새 저장의 폰: 종류마다 기본 항목만 열려 있다', () => {
    const p = defaultPhoneSave();
    expect(p).toMatchObject(DEFAULT_PHONE_STYLE);
    expect([...p.unlocked].sort()).toEqual(STYLE_KINDS.map((k) => styleItemId(k, DEFAULT_PHONE_STYLE[k])).sort());
  });
  test('defaultPhoneSave는 부를 때마다 새 객체다 (저장끼리 배열을 공유하지 않는다)', () => {
    const a = defaultPhoneSave(), b = defaultPhoneSave();
    a.unlocked.push('gem:mint');
    expect(b.unlocked).not.toContain('gem:mint');
  });
  test('styleItemId는 종류와 id를 합친다', () => {
    expect(styleItemId('gem', 'mint')).toBe('gem:mint');
    expect(styleItemId('charm', 'heart-bead')).toBe('charm:heart-bead');
  });
});

describe('해금 카탈로그', () => {
  test('열리는 항목은 모두 35개이고 기본 항목은 들어 있지 않다', () => {
    expect(PHONE_CATALOG).toHaveLength(35);
    const defaults = new Set(STYLE_KINDS.map((k) => styleItemId(k, DEFAULT_PHONE_STYLE[k])));
    for (const item of PHONE_CATALOG) expect(defaults.has(itemKey(item))).toBe(false);
  });
  test('종류별 개수: 보석 5 리본 5 본체 6 화면 5 왕관 4 폰줄 5 스티커 5', () => {
    const count = (k: string) => PHONE_CATALOG.filter((i) => i.kind === k).length;
    expect(STYLE_KINDS.map(count)).toEqual([5, 5, 6, 5, 4, 5, 5]);
  });
  test('카탈로그는 STYLE_IDS의 기본이 아닌 항목 전부를 정확히 한 번씩 담는다', () => {
    const expected = STYLE_KINDS.flatMap((k) => STYLE_IDS[k].slice(1).map((id) => styleItemId(k, id)));
    expect(PHONE_CATALOG.map(itemKey).sort()).toEqual(expected.sort());
  });
  test('처음 7개는 종류가 모두 다르다 (첫 열쇠부터 새 종류를 만난다)', () => {
    expect(new Set(PHONE_CATALOG.slice(0, 7).map((i) => i.kind)).size).toBe(7);
  });
  test('이름은 한글이고 비어 있지 않다', () => {
    for (const i of PHONE_CATALOG) expect(i.nameKo).toMatch(/^[가-힣 ]+$/);
  });
  test('옛 시즌 보상 10개가 모두 카탈로그에 있다 (옛 저장의 열린 항목이 어긋나지 않는다)', () => {
    const legacy = ['gem:mint', 'gem:sky', 'gem:lavender', 'gem:yellow', 'gem:rose', 'ribbon:white', 'ribbon:mint', 'ribbon:sky', 'ribbon:lavender', 'ribbon:yellow'];
    const keys = PHONE_CATALOG.map(itemKey);
    for (const l of legacy) expect(keys).toContain(l);
  });
});

describe('친구 수와 해금', () => {
  test('친구 5마리마다 하나씩, 175마리면 35개 모두', () => {
    expect(FRIENDS_PER_UNLOCK).toBe(5);
    expect([0, 4, 5, 9, 10, 24, 25, 174, 175, 400].map(unlockedCountFor)).toEqual([0, 0, 1, 1, 2, 4, 5, 34, 35, 35]);
  });
  test('이상한 수(음수·NaN)는 0개로 본다', () => {
    expect(unlockedCountFor(-3)).toBe(0);
    expect(unlockedCountFor(Number.NaN)).toBe(0);
  });
  test('nextUnlock: 다음 항목과 남은 친구 수, 다 열면 null', () => {
    expect(nextUnlock(0)).toEqual({ item: PHONE_CATALOG[0], friendsNeeded: 5 });
    expect(nextUnlock(24)).toEqual({ item: PHONE_CATALOG[4], friendsNeeded: 1 });
    expect(nextUnlock(25)).toEqual({ item: PHONE_CATALOG[5], friendsNeeded: 5 });
    expect(nextUnlock(174)).toEqual({ item: PHONE_CATALOG[34], friendsNeeded: 1 });
    expect(nextUnlock(175)).toBeNull();
  });
  test('itemRequiredFriends: 카탈로그 n번째는 5n마리, 기본이나 모르는 항목은 null', () => {
    PHONE_CATALOG.forEach((item, n) => expect(itemRequiredFriends(item.kind, item.id)).toBe(5 * (n + 1)));
    expect(itemRequiredFriends('gem', 'pink')).toBeNull();
    expect(itemRequiredFriends('gem', 'nope')).toBeNull();
  });
});

describe('unlockMilestones', () => {
  test('친구 수만큼 카탈로그 앞에서부터 열고, 원본은 그대로다', () => {
    const p0 = defaultPhoneSave();
    const p = unlockMilestones(p0, 10);
    expect(p.unlocked).toEqual(expect.arrayContaining(PHONE_CATALOG.slice(0, 2).map(itemKey)));
    expect(p.unlocked).not.toContain(itemKey(PHONE_CATALOG[2]!));
    expect(p0.unlocked).toHaveLength(7);
  });
  test('175마리면 7개 기본과 35개 해금 항목이 모두 열린다', () => {
    const p = unlockMilestones(defaultPhoneSave(), 175);
    expect(p.unlocked).toHaveLength(42);
    expect(new Set(p.unlocked).size).toBe(42);
  });
  test('새로 열 것이 없으면 같은 객체를 돌려준다 (멱등)', () => {
    const p0 = defaultPhoneSave();
    expect(unlockMilestones(p0, 4)).toBe(p0);
    const p1 = unlockMilestones(p0, 12);
    expect(unlockMilestones(p1, 12)).toBe(p1);
    expect(unlockMilestones(p1, 10)).toBe(p1);
  });
  test('옛 시즌 보상으로 열려 있던 항목은 친구가 적어도 잠기지 않고, 고른 모양도 그대로다', () => {
    const legacy: PhoneSave = { ...defaultPhoneSave(), gem: 'mint', unlocked: [...defaultPhoneSave().unlocked, 'gem:mint', 'ribbon:lavender'] };
    const p = unlockMilestones(legacy, 5);
    expect(p.unlocked).toEqual(expect.arrayContaining(['gem:mint', 'ribbon:lavender']));
    expect(p.gem).toBe('mint');
    const same = unlockMilestones(legacy, 0);
    expect(same).toBe(legacy);
  });
  test('이미 열린 항목은 중복해서 넣지 않는다', () => {
    const first = PHONE_CATALOG[0]!;
    const legacy: PhoneSave = { ...defaultPhoneSave(), unlocked: [...defaultPhoneSave().unlocked, itemKey(first)] };
    const p = unlockMilestones(legacy, 5);
    expect(p).toBe(legacy);
    expect(p.unlocked.filter((u) => u === itemKey(first))).toHaveLength(1);
  });
});

describe('newlyUnlockedItems', () => {
  test('4마리에서 5마리가 되면 첫 항목 하나', () => {
    const before = unlockMilestones(defaultPhoneSave(), 4);
    const after = unlockMilestones(before, 5);
    expect(newlyUnlockedItems(before, after)).toEqual([PHONE_CATALOG[0]]);
  });
  test('바뀐 것이 없으면 빈 목록, 여럿이 열려도 카탈로그 순서', () => {
    const p = defaultPhoneSave();
    expect(newlyUnlockedItems(p, p)).toEqual([]);
    expect(newlyUnlockedItems(p, unlockMilestones(p, 15))).toEqual(PHONE_CATALOG.slice(0, 3));
  });
  test('줄어든 항목은 새로 열린 것으로 세지 않는다', () => {
    const after = unlockMilestones(defaultPhoneSave(), 10);
    expect(newlyUnlockedItems(after, defaultPhoneSave())).toEqual([]);
  });
});

describe('selectPhoneStyle', () => {
  const owned: PhoneSave = { ...defaultPhoneSave(), unlocked: [...defaultPhoneSave().unlocked, 'gem:mint', 'ribbon:white', 'body:sunset', 'sticker:stars'] };
  test('열린 항목으로 바꾸면 새 객체를 돌려주고 원본은 그대로다', () => {
    const next = selectPhoneStyle(owned, { gem: 'mint' });
    expect(next).toMatchObject({ gem: 'mint', ribbon: 'pink' });
    expect(owned.gem).toBe('pink');
    expect(selectPhoneStyle(owned, { ribbon: 'white', body: 'sunset', sticker: 'stars' })).toMatchObject({ gem: 'pink', ribbon: 'white', body: 'sunset', sticker: 'stars' });
  });
  test('잠긴 항목이면 거부한다 (하나라도 잠겼으면 전체를 거부한다)', () => {
    expect(() => selectPhoneStyle(owned, { gem: 'rose' })).toThrow();
    expect(() => selectPhoneStyle(owned, { crown: 'cat' })).toThrow();
    expect(() => selectPhoneStyle(owned, { gem: 'mint', charm: 'moon' })).toThrow();
  });
  test('모르는 id면 거부한다', () => {
    expect(() => selectPhoneStyle(owned, { gem: 'nope' as never })).toThrow();
    expect(() => selectPhoneStyle(owned, { screen: '' as never })).toThrow();
  });
  test('바꿀 것이 없거나 이미 그 항목이면 같은 객체를 돌려준다', () => {
    expect(selectPhoneStyle(owned, {})).toBe(owned);
    expect(selectPhoneStyle(owned, { gem: 'pink', body: 'dream' })).toBe(owned);
  });
  test('isStyleUnlocked', () => {
    expect(isStyleUnlocked(owned, 'gem', 'mint')).toBe(true);
    expect(isStyleUnlocked(owned, 'gem', 'rose')).toBe(false);
    expect(isStyleUnlocked(owned, 'body', 'dream')).toBe(true);
    expect(isStyleUnlocked(owned, 'ribbon', 'nope')).toBe(false);
  });
});

import { describe, expect, test } from 'vitest';
import { SEASON_IDS } from '../../src/content/roster';
import {
  DEFAULT_PHONE_STYLE, GEM_IDS, RIBBON_IDS, SEASON_STYLE, defaultPhoneSave, isStyleUnlocked, selectPhoneStyle, styleItemId, unlockSeasonReward,
} from '../../src/core/phoneStyle';

describe('꾸미기 종류와 기본값', () => {
  test('젬 6종, 리본 6종이고 기본은 분홍/분홍', () => {
    expect(GEM_IDS).toEqual(['pink', 'mint', 'sky', 'lavender', 'yellow', 'rose']);
    expect(RIBBON_IDS).toEqual(['pink', 'white', 'mint', 'sky', 'lavender', 'yellow']);
    expect(DEFAULT_PHONE_STYLE).toEqual({ gem: 'pink', ribbon: 'pink' });
  });
  test('새 저장의 폰: 기본 젬·리본만 열려 있다', () => {
    expect(defaultPhoneSave()).toEqual({ gem: 'pink', ribbon: 'pink', unlocked: ['gem:pink', 'ribbon:pink'] });
  });
  test('defaultPhoneSave는 부를 때마다 새 객체다 (저장끼리 배열을 공유하지 않는다)', () => {
    const a = defaultPhoneSave(), b = defaultPhoneSave();
    a.unlocked.push('gem:mint');
    expect(b.unlocked).toEqual(['gem:pink', 'ribbon:pink']);
  });
  test('styleItemId는 종류와 색을 합친다', () => {
    expect(styleItemId('gem', 'mint')).toBe('gem:mint');
    expect(styleItemId('ribbon', 'white')).toBe('ribbon:white');
  });
});

describe('시즌 완성 보상표 (SEASON_STYLE)', () => {
  test('모든 시즌이 보상을 하나씩 가진다', () => {
    expect(Object.keys(SEASON_STYLE).sort()).toEqual([...SEASON_IDS].sort());
  });
  test('보상은 서로 겹치지 않고, 기본이 아닌 젬·리본 10종을 정확히 한 번씩 모두 연다', () => {
    const rewards = SEASON_IDS.map((s) => styleItemId(SEASON_STYLE[s].kind, SEASON_STYLE[s].id));
    expect(new Set(rewards).size).toBe(rewards.length);
    const everything = [...GEM_IDS.map((g) => styleItemId('gem', g)), ...RIBBON_IDS.map((r) => styleItemId('ribbon', r))];
    const nonDefault = everything.filter((x) => x !== 'gem:pink' && x !== 'ribbon:pink');
    expect([...rewards].sort()).toEqual([...nonDefault].sort());
  });
});

describe('selectPhoneStyle', () => {
  const owned = { gem: 'pink', ribbon: 'pink', unlocked: ['gem:pink', 'ribbon:pink', 'gem:mint', 'ribbon:white'] } as const;
  test('열린 색으로 바꾸면 새 객체를 돌려주고 원본은 그대로다', () => {
    const next = selectPhoneStyle(owned as never, { gem: 'mint' });
    expect(next).toMatchObject({ gem: 'mint', ribbon: 'pink' });
    expect(owned.gem).toBe('pink');
    expect(selectPhoneStyle(owned as never, { ribbon: 'white', gem: 'mint' })).toMatchObject({ gem: 'mint', ribbon: 'white' });
  });
  test('잠긴 색이면 거부한다 (잠긴 값으로 바꿀 수 없다)', () => {
    expect(() => selectPhoneStyle(owned as never, { gem: 'rose' })).toThrow();
    expect(() => selectPhoneStyle(owned as never, { ribbon: 'yellow' })).toThrow();
    // 하나라도 잠겼으면 전체를 거부한다 (반쯤 바뀌지 않는다)
    expect(() => selectPhoneStyle(owned as never, { gem: 'mint', ribbon: 'yellow' })).toThrow();
  });
  test('모르는 색이면 거부한다', () => {
    expect(() => selectPhoneStyle(owned as never, { gem: 'nope' as never })).toThrow();
    expect(() => selectPhoneStyle(owned as never, { ribbon: '' as never })).toThrow();
  });
  test('바꿀 것이 없거나 이미 그 색이면 같은 객체를 돌려준다', () => {
    expect(selectPhoneStyle(owned as never, {})).toBe(owned);
    expect(selectPhoneStyle(owned as never, { gem: 'pink' })).toBe(owned);
  });
  test('isStyleUnlocked', () => {
    expect(isStyleUnlocked(owned as never, 'gem', 'mint')).toBe(true);
    expect(isStyleUnlocked(owned as never, 'gem', 'rose')).toBe(false);
    expect(isStyleUnlocked(owned as never, 'ribbon', 'nope' as never)).toBe(false);
  });
});

describe('unlockSeasonReward', () => {
  test('그 시즌의 보상이 열리고 중복되지 않는다 (멱등)', () => {
    const p0 = defaultPhoneSave();
    const p1 = unlockSeasonReward(p0, 's1');
    const item = styleItemId(SEASON_STYLE.s1.kind, SEASON_STYLE.s1.id);
    expect(p1.unlocked).toContain(item);
    expect(p0.unlocked).not.toContain(item); // 원본은 그대로
    expect(unlockSeasonReward(p1, 's1')).toBe(p1); // 이미 있으면 같은 객체
  });
  test('여러 시즌을 차례로 열어도 서로 지우지 않는다', () => {
    let p = defaultPhoneSave();
    for (const s of SEASON_IDS) p = unlockSeasonReward(p, s);
    expect(p.unlocked).toHaveLength(12);
    expect(new Set(p.unlocked).size).toBe(12);
  });
  test('모르는 시즌이면 던지지 않고 그대로 돌려준다', () => {
    const p = defaultPhoneSave();
    expect(unlockSeasonReward(p, 'nope' as never)).toBe(p);
  });
});

import { describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { createDefaultSave, migrateSave, validateSave } from '../../src/core/saveSchema';
import { PHONE_CATALOG, STYLE_KINDS, defaultPhoneSave, styleItemId } from '../../src/core/phoneStyle';

const content = getContent();
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const fresh = (): any => clone(createDefaultSave('T', content));
/** 콘텐츠 앞쪽 n마리를 만난 저장 */
const metFriends = (n: number): any => {
  const s = fresh();
  s.friends = Object.fromEntries(content.characters.slice(0, n).map((c) => [c.id, { firstCaughtAt: 'T', friendshipPoints: 1, unlockedAppearanceIds: [c.primaryAppearanceId], activeAppearanceId: c.primaryAppearanceId }]));
  return s;
};
const catalogKeys = (n: number) => PHONE_CATALOG.slice(0, n).map((i) => styleItemId(i.kind, i.id));

describe('SaveV1.phone — 새 저장과 옛 저장', () => {
  test('새 저장은 기본 폰을 가진다', () => {
    expect(createDefaultSave('T', content).phone).toEqual(defaultPhoneSave());
  });
  test('옛 저장(phone 필드 없음)이 손상이 아니라 기본 폰으로 열린다', () => {
    const old = fresh();
    delete old.phone;
    expect(() => validateSave(old, content)).not.toThrow();
    expect(validateSave(old, content).phone).toEqual(defaultPhoneSave());
  });
  test('migrateSave는 원본을 바꾸지 않고, 이미 phone이 있으면 그대로 둔다', () => {
    const old = fresh();
    delete old.phone;
    const before = JSON.stringify(old);
    const migrated = migrateSave(old, content) as any;
    expect(JSON.stringify(old)).toBe(before);
    expect(migrated.phone).toEqual(defaultPhoneSave());
    const withPhone = fresh();
    withPhone.phone = { ...defaultPhoneSave(), gem: 'mint', unlocked: [...defaultPhoneSave().unlocked, 'gem:mint'] };
    expect((migrateSave(withPhone, content) as any).phone).toEqual(withPhone.phone);
  });
  test('열린 색을 고른 저장은 통과한다', () => {
    const s = fresh();
    s.phone = { ...defaultPhoneSave(), gem: 'mint', ribbon: 'white', unlocked: [...defaultPhoneSave().unlocked, 'gem:mint', 'ribbon:white'] };
    expect(() => validateSave(s, content)).not.toThrow();
  });
  test('새 종류의 열린 항목을 고른 저장도 통과한다', () => {
    const s = fresh();
    s.phone = { ...defaultPhoneSave(), crown: 'cat', charm: 'moon', unlocked: [...defaultPhoneSave().unlocked, 'crown:cat', 'charm:moon'] };
    expect(() => validateSave(s, content)).not.toThrow();
  });
  test('모든 항목이 열린 저장(7 기본 + 35)이 통과한다', () => {
    const s = fresh();
    s.phone = { ...defaultPhoneSave(), unlocked: [...defaultPhoneSave().unlocked, ...catalogKeys(35)] };
    expect(() => validateSave(s, content)).not.toThrow();
  });
});

describe('옛 저장 마이그레이션 — 새 종류 채우기와 친구 수만큼 해금', () => {
  const OLD_PHONE = { gem: 'mint', ribbon: 'pink', unlocked: ['gem:pink', 'ribbon:pink', 'gem:mint'] };
  test('젬·리본만 있던 옛 폰은 새 종류가 기본값으로 채워지고 기본 항목이 열린다', () => {
    const s = fresh();
    s.phone = clone(OLD_PHONE);
    const phone = (migrateSave(s, content) as any).phone;
    expect(phone).toMatchObject({ gem: 'mint', ribbon: 'pink', body: 'dream', screen: 'night', crown: 'classic', charm: 'none', sticker: 'none' });
    for (const k of STYLE_KINDS) expect(phone.unlocked).toContain(styleItemId(k, k === 'gem' ? 'pink' : (defaultPhoneSave() as any)[k]));
    expect(phone.unlocked).toContain('gem:mint');
    expect(() => validateSave(s, content)).not.toThrow();
  });
  test('이미 만난 친구 수만큼 카탈로그 앞에서 열린다 (친구 12마리면 2개)', () => {
    const s = metFriends(12);
    delete s.phone;
    const phone = (migrateSave(s, content) as any).phone;
    expect(phone.unlocked).toEqual(expect.arrayContaining(catalogKeys(2)));
    expect(phone.unlocked).not.toContain(catalogKeys(3)[2]);
    expect(phone.unlocked).toHaveLength(7 + 2);
    expect(() => validateSave(s, content)).not.toThrow();
  });
  test('친구가 많은 옛 저장은 열어 보면 바로 열려 있다 (50마리면 10개)', () => {
    const s = metFriends(50);
    s.phone = clone(OLD_PHONE);
    const phone = validateSave(s, content).phone;
    expect(phone.unlocked).toEqual(expect.arrayContaining(catalogKeys(10)));
  });
  test('옛 시즌 보상(gem:mint 등)은 친구가 적어도 잠기지 않고 고른 모양도 그대로다', () => {
    const s = metFriends(3);
    s.phone = { gem: 'rose', ribbon: 'yellow', unlocked: ['gem:pink', 'ribbon:pink', 'gem:rose', 'ribbon:yellow'] };
    const phone = validateSave(s, content).phone;
    expect(phone).toMatchObject({ gem: 'rose', ribbon: 'yellow' });
    expect(phone.unlocked).toEqual(expect.arrayContaining(['gem:rose', 'ribbon:yellow']));
  });
  test('콘텐츠에 없어 걷어낸 친구는 해금 수에 세지 않는다', () => {
    const s = metFriends(5);
    s.phone = { gem: 'pink', ribbon: 'pink', unlocked: ['gem:pink', 'ribbon:pink'] };
    for (let i = 0; i < 11; i++) s.friends[`ghost${i}`] = { firstCaughtAt: 'T', friendshipPoints: 1, unlockedAppearanceIds: ['ghost-a'], activeAppearanceId: 'ghost-a' };
    const phone = (migrateSave(s, content) as any).phone;
    expect(phone.unlocked).toHaveLength(7 + 1);
  });
  test('같은 저장을 두 번 마이그레이션해도 결과가 같다 (멱등)', () => {
    const s = metFriends(27);
    s.phone = clone(OLD_PHONE);
    const once = migrateSave(s, content) as any;
    expect(migrateSave(once, content)).toEqual(once);
  });
  test('마이그레이션은 원본 저장을 바꾸지 않는다', () => {
    const s = metFriends(20);
    s.phone = clone(OLD_PHONE);
    const before = JSON.stringify(s);
    migrateSave(s, content);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('SaveV1.phone — 엄격한 검증 (가져오기·손상 방어)', () => {
  const bad = (mut: (s: any) => void, why: string) =>
    test(`거부: ${why}`, () => {
      const s = fresh();
      mut(s);
      expect(() => validateSave(s, content)).toThrow();
    });
  const D = defaultPhoneSave();
  const withPhone = (over: Record<string, unknown>) => (s: any) => (s.phone = { ...clone(D), ...over });
  bad(withPhone({ gem: 'rose' }), '잠긴 젬을 고른 채 저장됨');
  bad(withPhone({ ribbon: 'yellow' }), '잠긴 리본을 고른 채 저장됨');
  bad(withPhone({ body: 'galaxy' }), '잠긴 본체를 고른 채 저장됨');
  bad(withPhone({ screen: 'ocean' }), '잠긴 화면을 고른 채 저장됨');
  bad(withPhone({ crown: 'star' }), '잠긴 왕관을 고른 채 저장됨');
  bad(withPhone({ charm: 'moon' }), '잠긴 폰줄을 고른 채 저장됨');
  bad(withPhone({ sticker: 'stars' }), '잠긴 스티커를 고른 채 저장됨');
  bad(withPhone({ gem: 'nope', unlocked: [...D.unlocked, 'gem:nope'] }), '알 수 없는 젬 id');
  bad(withPhone({ unlocked: [...D.unlocked, 'hat:red'] }), '알 수 없는 종류의 항목');
  bad(withPhone({ unlocked: [...D.unlocked, 'gem:nope'] }), '열린 목록에 알 수 없는 색');
  bad(withPhone({ unlocked: [...D.unlocked, 'crown:nope'] }), '열린 목록에 알 수 없는 왕관');
  bad(withPhone({ unlocked: D.unlocked.filter((x) => x !== 'gem:pink') }), '기본 젬이 열려 있지 않음');
  bad(withPhone({ unlocked: D.unlocked.filter((x) => x !== 'ribbon:pink') }), '기본 리본이 열려 있지 않음');
  bad(withPhone({ unlocked: [...D.unlocked, 'gem:mint', 'gem:mint'] }), '열린 목록에 중복');
  bad(withPhone({ unlocked: 'gem:pink' }), '열린 목록이 배열이 아님');
  bad((s) => (s.phone = { gem: 'pink', ribbon: 'pink' }), '열린 목록이 없음');
  bad((s) => (s.phone = null), 'phone이 null');
  bad((s) => (s.phone = 'pink'), 'phone이 문자열');
  bad(withPhone({ unlocked: Array(100).fill('gem:pink') }), '열린 목록이 비정상적으로 김');
  test('Object.prototype 키 같은 이름도 항목으로 인정하지 않는다', () => {
    const s = fresh();
    s.phone = { ...clone(D), gem: 'constructor', unlocked: [...D.unlocked, 'gem:constructor'] };
    expect(() => validateSave(s, content)).toThrow();
    const t = fresh();
    t.phone = { ...clone(D), unlocked: [...D.unlocked, 'gem:__proto__'] };
    expect(() => validateSave(t, content)).toThrow();
    const u = fresh();
    u.phone = { ...clone(D), unlocked: [...D.unlocked, 'constructor:pink'] };
    expect(() => validateSave(u, content)).toThrow();
  });
});

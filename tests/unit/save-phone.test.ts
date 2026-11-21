import { describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { createDefaultSave, migrateSave, validateSave } from '../../src/core/saveSchema';
import { defaultPhoneSave } from '../../src/core/phoneStyle';

const content = getContent();
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const fresh = (): any => clone(createDefaultSave('T', content));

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
    withPhone.phone = { gem: 'mint', ribbon: 'pink', unlocked: ['gem:pink', 'ribbon:pink', 'gem:mint'] };
    expect((migrateSave(withPhone, content) as any).phone).toEqual(withPhone.phone);
  });
  test('열린 색을 고른 저장은 통과한다', () => {
    const s = fresh();
    s.phone = { gem: 'mint', ribbon: 'white', unlocked: ['gem:pink', 'ribbon:pink', 'gem:mint', 'ribbon:white'] };
    expect(() => validateSave(s, content)).not.toThrow();
  });
});

describe('SaveV1.phone — 엄격한 검증 (가져오기·손상 방어)', () => {
  const bad = (mut: (s: any) => void, why: string) =>
    test(`거부: ${why}`, () => {
      const s = fresh();
      mut(s);
      expect(() => validateSave(s, content)).toThrow();
    });
  bad((s) => (s.phone = { gem: 'rose', ribbon: 'pink', unlocked: ['gem:pink', 'ribbon:pink'] }), '잠긴 젬을 고른 채 저장됨');
  bad((s) => (s.phone = { gem: 'pink', ribbon: 'yellow', unlocked: ['gem:pink', 'ribbon:pink'] }), '잠긴 리본을 고른 채 저장됨');
  bad((s) => (s.phone = { gem: 'nope', ribbon: 'pink', unlocked: ['gem:pink', 'ribbon:pink', 'gem:nope'] }), '알 수 없는 젬 id');
  bad((s) => (s.phone = { gem: 'pink', ribbon: 'pink', unlocked: ['gem:pink', 'ribbon:pink', 'hat:red'] }), '알 수 없는 종류의 항목');
  bad((s) => (s.phone = { gem: 'pink', ribbon: 'pink', unlocked: ['gem:pink', 'ribbon:pink', 'gem:nope'] }), '열린 목록에 알 수 없는 색');
  bad((s) => (s.phone = { gem: 'pink', ribbon: 'pink', unlocked: ['ribbon:pink'] }), '기본 젬이 열려 있지 않음');
  bad((s) => (s.phone = { gem: 'pink', ribbon: 'pink', unlocked: ['gem:pink'] }), '기본 리본이 열려 있지 않음');
  bad((s) => (s.phone = { gem: 'pink', ribbon: 'pink', unlocked: ['gem:pink', 'ribbon:pink', 'gem:mint', 'gem:mint'] }), '열린 목록에 중복');
  bad((s) => (s.phone = { gem: 'pink', ribbon: 'pink', unlocked: 'gem:pink' }), '열린 목록이 배열이 아님');
  bad((s) => (s.phone = { gem: 'pink', ribbon: 'pink' }), '열린 목록이 없음');
  bad((s) => (s.phone = null), 'phone이 null');
  bad((s) => (s.phone = 'pink'), 'phone이 문자열');
  bad((s) => (s.phone = { gem: 'pink', ribbon: 'pink', unlocked: Array(100).fill('gem:pink') }), '열린 목록이 비정상적으로 김');
  test('Object.prototype 키 같은 이름도 색으로 인정하지 않는다', () => {
    const s = fresh();
    s.phone = { gem: 'constructor', ribbon: 'pink', unlocked: ['gem:pink', 'ribbon:pink', 'gem:constructor'] };
    expect(() => validateSave(s, content)).toThrow();
    const t = fresh();
    t.phone = { gem: 'pink', ribbon: 'pink', unlocked: ['gem:pink', 'ribbon:pink', 'gem:__proto__'] };
    expect(() => validateSave(t, content)).toThrow();
  });
});

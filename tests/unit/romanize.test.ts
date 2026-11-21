import { describe, expect, test } from 'vitest';
import { romanize } from '../../scripts/lib/romanize';

describe('romanize (한글 음절 → 소문자 로마자, 음운 변동 없음)', () => {
  test('음운 변동을 적용하지 않는다: 받침 ㄹ은 l, 다음 글자 첫소리 ㄹ은 r (소리 나는 대로가 아니라 글자 그대로)', () => {
    expect(romanize('찰랑')).toBe('chalrang');
    expect(romanize('블랙')).toBe('beulraek');
  });

  test.each([
    ['고마핑', 'gomaping'],
    ['뿌뿌핑', 'ppuppuping'],
    ['레비어스', 'rebieoseu'],
    ['제니', 'jeni'],
    ['블랙홀', 'beulraekhol'],
    ['가면핑', 'gamyeonping'],
    ['보석드래곤', 'boseokdeuraegon'],
    ['거울정령', 'geouljeongryeong'],
    ['트러핑', 'teureoping'],
    ['소라핑', 'soraping'],
    ['찰랑핑', 'chalrangping'],
  ])('%s → %s', (hangul, out) => expect(romanize(hangul)).toBe(out));

  test('받침 14종과 겹받침이 모두 변환된다 (빈 문자열이나 한글이 남지 않는다)', () => {
    for (const w of ['닭핑', '값핑', '앉핑', '읽핑', '삶핑', '옮핑', '핥핑', '젊핑', '넓핑', '없핑', '꽃핑', '앞핑', '밖핑', '있핑']) {
      const r = romanize(w);
      expect(r, w).toMatch(/^[a-z]+$/);
      expect(r.endsWith('ping'), w).toBe(true);
    }
  });

  test('쌍둥이 이름의 &·괄호·공백·느낌표 같은 기호는 버려진다', () => {
    expect(romanize('커핑&머핑')).toBe('keopingmeoping');
    expect(romanize('미루아르(캐치! 티니핑 시리즈)')).toBe('miruareu');
    expect(romanize('아롱핑 & 다롱핑')).toBe('arongpingdarongping');
  });

  test('영문·숫자는 소문자로 그대로 남는다', () => {
    expect(romanize('ABC핑2')).toBe('abcping2');
  });

  test('결과는 항상 소문자 영문·숫자뿐이다 (id 규칙 kebab-case의 한 조각)', () => {
    for (const w of ['하츄핑', '제니', '가면핑', 'Q핑', '핑핑핑']) expect(romanize(w)).toMatch(/^[a-z0-9]+$/);
  });

  test('로마자가 하나도 안 나오는 입력은 던진다 (id가 빈 문자열이 되면 안 된다)', () => {
    expect(() => romanize('')).toThrow();
    expect(() => romanize('!!! ??')).toThrow();
    expect(() => romanize('(캐치)')).toThrow();
  });

  test('같은 입력은 항상 같은 결과다 (결정적)', () => {
    expect(romanize('방울핑')).toBe(romanize('방울핑'));
  });
});

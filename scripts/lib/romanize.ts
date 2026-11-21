/**
 * 한글 이름 → 소문자 로마자 id 조각. 음운 변동(연음·비음화 등)은 적용하지 않고 글자 하나하나를 초성·중성·종성 표로 옮긴다.
 * 그래서 읽는 소리와 조금 다를 수 있지만 **규칙이 단순하고 결정적**이라 id로 쓰기에 알맞다.
 * 괄호 안(작품 표기), 기호, 공백은 버린다. 영문·숫자는 소문자로 남긴다.
 */
const CHOSEONG = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'];
const JUNGSEONG = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'];
const JONGSEONG = ['', 'k', 'kk', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'p', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't'];

export function romanize(text: string): string {
  // 괄호(작품 표기)는 통째로 버린다. 중첩 없는 단순 괄호만 다룬다.
  const body = text.normalize('NFC').replace(/\([^)]*\)/g, '');
  let out = '';
  for (const ch of body) {
    const code = ch.codePointAt(0)!;
    if (code >= 0xac00 && code <= 0xd7a3) {
      const i = code - 0xac00;
      out += CHOSEONG[Math.floor(i / 588)]! + JUNGSEONG[Math.floor((i % 588) / 28)]! + JONGSEONG[i % 28]!;
    } else if (/[a-zA-Z0-9]/.test(ch)) {
      out += ch.toLowerCase();
    }
    // 그 밖의 글자(공백, &, 느낌표, 자모 낱글자 등)는 버린다
  }
  if (out.length === 0) throw new Error(`로마자로 바꿀 글자가 없어요: "${text}"`);
  return out;
}

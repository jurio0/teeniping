/**
 * 받침에 따라 목적격 조사 "을/를"을 붙인다. 한글 음절의 종성(받침) 유무는 유니코드 계산으로 안다.
 * 한글 음절이 아닌 끝글자(영문·숫자·빈 문자열)는 받침이 없는 것으로 보고 "를"을 붙인다.
 */
export function eulReul(word: string): string {
  const code = word.length > 0 ? word.charCodeAt(word.length - 1) : 0;
  const isHangul = code >= 0xac00 && code <= 0xd7a3;
  const hasBatchim = isHangul && (code - 0xac00) % 28 !== 0;
  return word + (hasBatchim ? '을' : '를');
}

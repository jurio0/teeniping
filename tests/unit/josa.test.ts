import { describe, expect, test } from 'vitest';
import { eulReul } from '../../src/ui/josa';
import { SHAPE_IDS, SHAPE_NAME_KO } from '../../src/core/minigames/shapes';

describe('eulReul (받침에 따라 을/를)', () => {
  test.each([
    ['별', '별을'], ['하트', '하트를'], ['구름', '구름을'], ['꽃', '꽃을'], ['초승달', '초승달을'],
    ['물방울', '물방울을'], ['잎사귀', '잎사귀를'], ['집', '집을'], ['컵케이크', '컵케이크를'], ['왕관', '왕관을'],
    ['보석', '보석을'], ['해님', '해님을'], ['풍선', '풍선을'], ['우산', '우산을'], ['사과', '사과를'], ['물고기', '물고기를'],
  ])('%s → %s', (word, out) => expect(eulReul(word)).toBe(out));
  test('16종 모양 이름 모두에 올바른 조사가 붙는다 (받침 있으면 을, 없으면 를)', () => {
    for (const id of SHAPE_IDS) {
      const w = SHAPE_NAME_KO[id], last = w.charCodeAt(w.length - 1);
      const hasBatchim = (last - 0xac00) % 28 !== 0;
      expect(eulReul(w)).toBe(w + (hasBatchim ? '을' : '를'));
    }
  });
  test('한글이 아닌 끝글자(숫자·영문·빈 문자열)는 던지지 않고 "를"을 붙인다', () => {
    expect(eulReul('A')).toBe('A를');
    expect(eulReul('')).toBe('를');
  });
});

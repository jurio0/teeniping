import { describe, expect, test } from 'vitest';
import { canStartSeeking, emptyHiding, hideHere, pickFriendsForRound, undoLastHide } from '../../src/core/hunt/hiding';
import type { HiddenFriend } from '../../src/core/hunt/types';

const IDS = ['a', 'b', 'c', 'd', 'e'] as const;
const at = (x: number, y = 0, z = 0): [number, number, number] => [x, y, z];

function hideN(n: number): HiddenFriend[] {
  let cur = emptyHiding();
  for (let i = 0; i < n; i++) {
    const r = hideHere(cur, at(i * 1.0), IDS);
    if (!r.ok) throw new Error(`unexpected ${r.reason} at ${i}`);
    cur = r.friends;
  }
  return cur;
}

describe('hideHere', () => {
  test('표면이 없으면(pos=null) no-surface', () => {
    expect(hideHere(emptyHiding(), null, IDS)).toEqual({ ok: false, reason: 'no-surface' });
  });
  test('첫 마리는 slot 0, characterIds[0], found=false, 위치 그대로', () => {
    const r = hideHere(emptyHiding(), at(1, 0.2, -2), IDS);
    expect(r).toEqual({ ok: true, friends: [{ slot: 0, characterId: 'a', pos: [1, 0.2, -2], found: false }] });
  });
  test('slot과 친구는 숨긴 순서대로 배정된다', () => {
    const f = hideN(3);
    expect(f.map((x) => [x.slot, x.characterId])).toEqual([[0, 'a'], [1, 'b'], [2, 'c']]);
  });
  test('0.3m 이내는 too-close, 정확히 0.3m는 통과 (Review Focus 1)', () => {
    const base = hideN(1);
    expect(hideHere(base, at(0.29), IDS)).toEqual({ ok: false, reason: 'too-close' });
    expect(hideHere(base, at(0.3), IDS).ok).toBe(true);
  });
  test('겹침은 3D 거리 기준이다 (높이가 달라도 가까우면 거부, 충분히 멀면 허용)', () => {
    const base = hideN(1);
    expect(hideHere(base, at(0.1, 0.2, 0), IDS)).toEqual({ ok: false, reason: 'too-close' }); // 거리 ≈0.22
    expect(hideHere(base, at(0.1, 0.5, 0), IDS).ok).toBe(true); // 거리 ≈0.51
  });
  test('5마리를 모두 숨긴 뒤 6번째는 full', () => {
    expect(hideHere(hideN(5), at(99), IDS)).toEqual({ ok: false, reason: 'full' });
  });
  test('거부되면 기존 목록은 바뀌지 않는다 (불변)', () => {
    const base = hideN(2);
    const copy = JSON.parse(JSON.stringify(base));
    hideHere(base, at(0.01), IDS);
    hideHere(base, null, IDS);
    expect(base).toEqual(copy);
  });
  test('characterIds가 부족하면 full로 취급한다 (남은 친구만 다시 숨기는 이어하기)', () => {
    const two = ['x', 'y'] as const;
    let cur = emptyHiding();
    for (let i = 0; i < 2; i++) {
      const r = hideHere(cur, at(i), two);
      expect(r.ok).toBe(true);
      if (r.ok) cur = r.friends;
    }
    expect(hideHere(cur, at(9), two)).toEqual({ ok: false, reason: 'full' });
  });
});

describe('canStartSeeking (Review Focus 1)', () => {
  test('5마리 미만에서는 false, 정확히 5마리에서 true', () => {
    for (let n = 0; n < 5; n++) expect(canStartSeeking(hideN(n))).toBe(false);
    expect(canStartSeeking(hideN(5))).toBe(true);
  });
  test('이어하기: 남은 친구 수(expected)만큼 숨기면 true', () => {
    expect(canStartSeeking(hideN(3), 3)).toBe(true);
    expect(canStartSeeking(hideN(2), 3)).toBe(false);
  });
});

describe('undoLastHide', () => {
  test('마지막 한 마리만 지운다', () => {
    expect(undoLastHide(hideN(3)).map((f) => f.characterId)).toEqual(['a', 'b']);
  });
  test('빈 목록은 변화 없음', () => {
    const e = emptyHiding();
    expect(undoLastHide(e)).toEqual([]);
  });
  test('지운 뒤 같은 자리에 다시 숨길 수 있다', () => {
    const base = undoLastHide(hideN(2));
    expect(hideHere(base, at(1.0), IDS).ok).toBe(true);
  });
});

describe('pickFriendsForRound', () => {
  const roster = ['hachuping', 'limeping', 'lemonping', 'cherryping', 'museping', 'divaping'];
  test('5개를 뽑고 모두 roster에 있으며 중복이 없다', () => {
    const p = pickFriendsForRound(roster, 7);
    expect(p).toHaveLength(5);
    expect(new Set(p).size).toBe(5);
    for (const id of p) expect(roster).toContain(id);
  });
  test('같은 seed는 같은 결과, 다른 seed는 (여러 번 중) 다른 조합이 나온다', () => {
    expect(pickFriendsForRound(roster, 11)).toEqual(pickFriendsForRound(roster, 11));
    const seen = new Set<string>();
    for (let s = 0; s < 30; s++) seen.add(pickFriendsForRound(roster, s).join(','));
    expect(seen.size).toBeGreaterThan(1);
  });
  test('roster가 5 미만이면 던진다', () => {
    expect(() => pickFriendsForRound(['a', 'b', 'c', 'd'], 1)).toThrow();
  });
  test('이어하기: 이미 찾은 친구는 제외하고 남은 수(5-찾은 수)만 뽑는다', () => {
    const p = pickFriendsForRound(roster, 3, ['hachuping', 'limeping']);
    expect(p).toHaveLength(3);
    expect(p).not.toContain('hachuping');
    expect(p).not.toContain('limeping');
    expect(new Set(p).size).toBe(3);
  });
  test('이어하기에서 후보가 모자라면 던진다', () => {
    expect(() => pickFriendsForRound(['a', 'b', 'c'], 1, ['a', 'b'])).toThrow();
  });

  describe('못 만난 친구부터 (도감)', () => {
    const roster19 = Array.from({ length: 19 }, (_, i) => `f${String(i).padStart(2, '0')}`);
    test('아무도 안 만났으면 5마리가 모두 서로 다르고 roster 안에 있다', () => {
      const p = pickFriendsForRound(roster19, 5, [], new Set());
      expect(new Set(p).size).toBe(5);
      for (const id of p) expect(roster19).toContain(id);
    });
    test('15마리를 만났으면 못 만난 4마리는 모두 포함되고 나머지 1마리는 만난 친구다 (Review Focus 3)', () => {
      const met = new Set(roster19.slice(0, 15));
      const unmet = roster19.slice(15);
      for (let seed = 0; seed < 20; seed++) {
        const p = pickFriendsForRound(roster19, seed, [], met);
        expect(p).toHaveLength(5);
        expect(new Set(p).size).toBe(5);
        for (const u of unmet) expect(p).toContain(u);
        expect(p.filter((x) => met.has(x))).toHaveLength(1);
      }
    });
    test('못 만난 친구가 5마리 이상이면 모두 못 만난 친구 중에서 뽑는다', () => {
      const met = new Set(roster19.slice(0, 10));
      for (let seed = 0; seed < 20; seed++) for (const id of pickFriendsForRound(roster19, seed, [], met)) expect(met.has(id)).toBe(false);
    });
    test('19마리를 모두 만난 뒤에도 판이 막히지 않는다 (Review Focus 4)', () => {
      const met = new Set(roster19);
      const p = pickFriendsForRound(roster19, 9, [], met);
      expect(p).toHaveLength(5);
      expect(new Set(p).size).toBe(5);
    });
    test('같은 입력은 같은 결과다 (결정적)', () => {
      const met = new Set(roster19.slice(0, 7));
      expect(pickFriendsForRound(roster19, 4, [], met)).toEqual(pickFriendsForRound(roster19, 4, [], met));
    });
    test('이어하기 + 못 만난 우선: 찾은 친구는 제외하고 남은 수만, 못 만난 쪽을 먼저', () => {
      const met = new Set(roster19.slice(0, 17));
      const found = [roster19[0]!, roster19[1]!];
      const p = pickFriendsForRound(roster19, 2, found, met);
      expect(p).toHaveLength(3);
      for (const f of found) expect(p).not.toContain(f);
      expect(p).toContain('f17');
      expect(p).toContain('f18');
    });
    test('metIds를 주지 않으면 기존 동작과 같다 (옛 호출부 호환)', () => {
      expect(pickFriendsForRound(roster19, 3)).toEqual(pickFriendsForRound(roster19, 3, [], new Set()));
    });
  });
});

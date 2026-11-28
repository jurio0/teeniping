import { describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { SEASON_IDS } from '../../src/content/roster';
import { applyCatch, applyFinish, choosePendingReward, startHunt } from '../../src/core/progression';
import { collectionProgress, newlyUnlockedSeason } from '../../src/core/collection';
import { PHONE_CATALOG, defaultPhoneSave, styleItemId } from '../../src/core/phoneStyle';
import { createDefaultSave, validateSave } from '../../src/core/saveSchema';
import type { MiniResult, SaveV1 } from '../../src/core/types';

const content = getContent();
const clean: MiniResult = { errors: 0, hintUsed: false, manualAssist: false, autoAssist: false };
const fresh = (): SaveV1 => createDefaultSave('T0', content);
const persist = (s: SaveV1): SaveV1 => JSON.parse(JSON.stringify(s));
const ch = (id: string) => content.characters.find((c) => c.id === id)!;
let n = 0;
/** 지정한 친구 한 마리를 한 판(1마리)으로 숨겨서 잡는다 (판은 끝내지 않는다) */
function catchOne(s0: SaveV1, id: string): SaveV1 {
  // 3판마다 장식 선물이 생겨 새 판 전에 골라야 한다 (실제 게임과 같다)
  const s = s0.pendingReward ? choosePendingReward(s0, s0.pendingReward.id, s0.pendingReward.candidateIds[0]!, content) : s0;
  const runId = `r${++n}`;
  const started = startHunt(s, { seed: 7, runId, nowIso: 'T1', characterIds: [id] }, content);
  const caught = applyCatch(started, { runId, slotIndex: 0, result: clean, nowIso: 'T2' }, content);
  return applyFinish(caught, runId, 'T3', content);
}
const seasonIds = (season: string) => content.characters.filter((c) => c.seasonId === season).map((c) => c.id);

describe('다른 모습 수집', () => {
  test('처음 만나면 대표 모습 하나만 연다', () => {
    const s = catchOne(fresh(), 'hachuping');
    expect(s.friends.hachuping!.unlockedAppearanceIds).toEqual([ch('hachuping').primaryAppearanceId]);
  });
  test('다시 만날 때마다 아직 못 연 모습이 하나씩 열리고, 활성 모습은 바뀌지 않는다', () => {
    const primary = ch('hachuping').primaryAppearanceId;
    let s = catchOne(fresh(), 'hachuping');
    const seen: number[] = [1];
    for (let i = 0; i < 3; i++) {
      s = catchOne(s, 'hachuping');
      seen.push(s.friends.hachuping!.unlockedAppearanceIds.length);
      expect(s.friends.hachuping!.activeAppearanceId).toBe(primary);
    }
    expect(seen).toEqual([1, 2, 3, 4]);
    expect(new Set(s.friends.hachuping!.unlockedAppearanceIds).size).toBe(4); // 중복 없음
    expect(() => validateSave(persist(s), content)).not.toThrow();
  });
  test('모습이 7장 모두 열린 뒤에 또 만나도 던지지 않고 더 늘지 않는다', () => {
    let s = fresh();
    for (let i = 0; i < 12; i++) s = catchOne(s, 'hachuping');
    expect(s.friends.hachuping!.unlockedAppearanceIds).toHaveLength(ch('hachuping').appearanceIds.length);
    expect(() => validateSave(persist(s), content)).not.toThrow();
  });
  test('모습이 1장뿐인 친구는 다시 만나도 변화가 없다', () => {
    const only = content.characters.find((c) => c.appearanceIds.length === 1)!;
    const s = catchOne(catchOne(fresh(), only.id), only.id);
    expect(s.friends[only.id]!.unlockedAppearanceIds).toEqual([only.primaryAppearanceId]);
    expect(s.friends[only.id]!.friendshipPoints).toBe(2);
  });
  test('열리는 모습은 항상 그 친구의 모습 목록 안에 있다', () => {
    let s = fresh();
    for (let i = 0; i < 5; i++) s = catchOne(s, 'ppuppuping');
    const valid = new Set(ch('ppuppuping').appearanceIds);
    for (const a of s.friends.ppuppuping!.unlockedAppearanceIds) expect(valid.has(a)).toBe(true);
  });
  test('같은 캐치 이벤트를 다시 적용해도 모습이 더 열리지 않는다 (멱등)', () => {
    const runId = 'idem';
    let s = catchOne(fresh(), 'hachuping');
    s = startHunt(s, { seed: 7, runId, nowIso: 'T1', characterIds: ['hachuping'] }, content);
    const once = applyCatch(s, { runId, slotIndex: 0, result: clean, nowIso: 'T2' }, content);
    const twice = applyCatch(once, { runId, slotIndex: 0, result: clean, nowIso: 'T2' }, content);
    expect(twice).toBe(once);
    expect(once.friends.hachuping!.unlockedAppearanceIds).toHaveLength(2);
  });
});

describe('collectionProgress — 시즌별과 모습', () => {
  test('시즌별 합이 전체이고, 시즌 순서를 따른다', () => {
    const p = collectionProgress(content, fresh());
    expect(Object.keys(p.bySeason)).toEqual([...SEASON_IDS]);
    const sum = Object.values(p.bySeason).reduce((a, b) => a + b.total, 0);
    expect(sum).toBe(p.total);
    expect(Object.values(p.bySeason).every((v) => v.met === 0)).toBe(true);
  });
  test('만난 친구가 그 시즌의 met에만 센다', () => {
    const p = collectionProgress(content, catchOne(fresh(), 'hachuping'));
    const season = ch('hachuping').seasonId;
    expect(p.bySeason[season].met).toBe(1);
    for (const sid of SEASON_IDS) if (sid !== season) expect(p.bySeason[sid].met).toBe(0);
    expect(p.met).toBe(1);
  });
  test('모습 수집: 전체 모습 수와 열린 수', () => {
    const total = content.characters.reduce((a, c) => a + c.appearanceIds.length, 0);
    const empty = collectionProgress(content, fresh());
    expect(empty.appearances).toEqual({ unlocked: 0, total });
    const s = catchOne(catchOne(fresh(), 'hachuping'), 'hachuping');
    expect(collectionProgress(content, s).appearances).toEqual({ unlocked: 2, total });
  });
  test('저장에 콘텐츠에 없는 모습이 있어도 세지 않는다', () => {
    const s = catchOne(fresh(), 'hachuping');
    s.friends.hachuping!.unlockedAppearanceIds.push('hachuping-ghost');
    expect(collectionProgress(content, s).appearances.unlocked).toBe(1);
  });
});

const key = (n: number) => styleItemId(PHONE_CATALOG[n]!.kind, PHONE_CATALOG[n]!.id);
const first = (n: number) => content.characters.slice(0, n).map((c) => c.id);
/** 서로 다른 친구를 차례로 n마리 만난다 */
const meet = (s0: SaveV1, ids: string[]): SaveV1 => ids.reduce((s, id) => catchOne(s, id), s0);

describe('친구 5마리마다 폰 꾸미기 해금', () => {
  test('4마리까지는 아무것도 안 열리고, 5번째 새 친구를 만나는 그 캐치에서 첫 항목이 열린다', () => {
    const ids = first(5);
    const four = meet(fresh(), ids.slice(0, 4));
    expect(four.phone.unlocked).toHaveLength(7);
    const five = catchOne(four, ids[4]!);
    expect(five.phone.unlocked).toContain(key(0));
    expect(five.phone.unlocked).toHaveLength(8);
    expect(() => validateSave(persist(five), content)).not.toThrow();
  });
  test('10마리면 둘, 25마리면 다섯이 열린다', () => {
    const ten = meet(fresh(), first(10));
    expect(ten.phone.unlocked).toEqual(expect.arrayContaining([key(0), key(1)]));
    expect(ten.phone.unlocked).toHaveLength(9);
    const t25 = meet(ten, first(25).slice(10));
    expect(t25.phone.unlocked).toHaveLength(12);
  });
  test('이미 만난 친구를 다시 만나면 해금 수가 변하지 않고 같은 폰 객체다', () => {
    const s = meet(fresh(), first(5));
    const again = catchOne(s, first(1)[0]!);
    expect(again.phone).toBe(s.phone);
  });
  test('시즌을 모두 만나도 더는 꾸미기가 열리지 않는다 (극장판 1편 1마리)', () => {
    const s = catchOne(fresh(), seasonIds('movie1')[0]!);
    expect(s.phone.unlocked).toEqual(defaultPhoneSave().unlocked);
    expect(s.phone.unlocked).not.toContain('ribbon:lavender');
  });
  test('옛 시즌 보상이 이미 열려 있으면 그대로 남고, 고른 모양도 유지된다', () => {
    const s0 = fresh();
    const legacy = { ...s0, phone: { ...s0.phone, gem: 'mint' as const, unlocked: [...s0.phone.unlocked, 'gem:mint', 'ribbon:lavender'] } };
    const after = meet(legacy, first(5));
    expect(after.phone.unlocked).toEqual(expect.arrayContaining(['gem:mint', 'ribbon:lavender', key(0)]));
    expect(after.phone.gem).toBe('mint');
  });
  test('같은 캐치 이벤트를 다시 적용해도 변하지 않는다 (멱등)', () => {
    const runId = 'once';
    const started = startHunt(fresh(), { seed: 7, runId, nowIso: 'T1', characterIds: seasonIds('movie1') }, content);
    const a = applyCatch(started, { runId, slotIndex: 0, result: clean, nowIso: 'T2' }, content);
    expect(applyCatch(a, { runId, slotIndex: 0, result: clean, nowIso: 'T2' }, content)).toBe(a);
  });
  test('폰 모양을 고른 값은 해금해도 바뀌지 않는다', () => {
    const after = meet(fresh(), first(5));
    expect(after.phone).toMatchObject({ gem: 'pink', ribbon: 'pink', body: 'dream' });
  });
});

describe('newlyUnlockedSeason — 시즌 완성 축하 판정', () => {
  test('극장판 1편(1마리)을 만나면 그 캐치로 새로 완성된 시즌이 된다', () => {
    const only = seasonIds('movie1');
    expect(only).toHaveLength(1);
    const before = fresh();
    const s = catchOne(before, only[0]!);
    expect(newlyUnlockedSeason(content, before, s)).toBe('movie1');
    expect(() => validateSave(persist(s), content)).not.toThrow();
  });
  test('마지막 한 마리를 만나는 그 캐치에서만 새로 완성된다', () => {
    const ids = seasonIds('movie2');
    expect(ids.length).toBeGreaterThan(1);
    let s = fresh();
    ids.forEach((id, i) => {
      const before = s;
      s = catchOne(s, id);
      expect(newlyUnlockedSeason(content, before, s)).toBe(i < ids.length - 1 ? null : 'movie2');
    });
  });
  test('이미 완성된 시즌의 친구를 또 만나도 새 완성이 아니다', () => {
    const s = catchOne(fresh(), seasonIds('movie1')[0]!);
    expect(newlyUnlockedSeason(content, s, catchOne(s, seasonIds('movie1')[0]!))).toBeNull();
  });
  test('변화가 없으면 null', () => {
    const s = fresh();
    expect(newlyUnlockedSeason(content, s, s)).toBeNull();
  });
});

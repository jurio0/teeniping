import { describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { SEASON_IDS } from '../../src/content/roster';
import { applyCatch, applyFinish, choosePendingReward, startHunt } from '../../src/core/progression';
import { collectionProgress, newlyUnlockedSeason } from '../../src/core/collection';
import { SEASON_STYLE, styleItemId } from '../../src/core/phoneStyle';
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

describe('시즌 완성 보상', () => {
  test('극장판 1편(1마리)을 만나면 그 캐치에서 보상이 열린다', () => {
    const only = seasonIds('movie1');
    expect(only).toHaveLength(1);
    const s = catchOne(fresh(), only[0]!);
    expect(s.phone.unlocked).toContain(styleItemId(SEASON_STYLE.movie1.kind, SEASON_STYLE.movie1.id));
    expect(newlyUnlockedSeason(fresh(), s)).toBe('movie1');
    expect(() => validateSave(persist(s), content)).not.toThrow();
  });
  test('마지막 한 마리를 만나는 그 캐치에서만 열린다 (그 전에는 안 열림)', () => {
    const ids = seasonIds('movie2');
    expect(ids.length).toBeGreaterThan(1);
    let s = fresh();
    const item = styleItemId(SEASON_STYLE.movie2.kind, SEASON_STYLE.movie2.id);
    ids.forEach((id, i) => {
      const before = s;
      s = catchOne(s, id);
      if (i < ids.length - 1) {
        expect(s.phone.unlocked).not.toContain(item);
        expect(newlyUnlockedSeason(before, s)).toBeNull();
      } else {
        expect(s.phone.unlocked).toContain(item);
        expect(newlyUnlockedSeason(before, s)).toBe('movie2');
      }
    });
  });
  test('이미 열린 뒤 같은 시즌 친구를 또 만나도 중복되지 않고 새 축하도 없다', () => {
    let s = catchOne(fresh(), seasonIds('movie1')[0]!);
    const unlocked = [...s.phone.unlocked];
    const after = catchOne(s, seasonIds('movie1')[0]!);
    expect(after.phone.unlocked).toEqual(unlocked);
    expect(newlyUnlockedSeason(s, after)).toBeNull();
  });
  test('다른 시즌의 보상은 건드리지 않는다', () => {
    const s = catchOne(fresh(), seasonIds('movie1')[0]!);
    expect(s.phone.unlocked).toHaveLength(3);
  });
  test('같은 캐치 이벤트를 다시 적용해도 변하지 않는다 (멱등)', () => {
    const runId = 'once';
    const started = startHunt(fresh(), { seed: 7, runId, nowIso: 'T1', characterIds: seasonIds('movie1') }, content);
    const a = applyCatch(started, { runId, slotIndex: 0, result: clean, nowIso: 'T2' }, content);
    expect(applyCatch(a, { runId, slotIndex: 0, result: clean, nowIso: 'T2' }, content)).toBe(a);
  });
  test('시즌을 모두 모은 저장인데 보상이 없는 경우(옛 저장 등)에도 다음 캐치에서 스스로 바로잡힌다', () => {
    const only = seasonIds('movie1')[0]!;
    let s = catchOne(fresh(), only);
    s = { ...s, phone: { ...s.phone, unlocked: s.phone.unlocked.filter((x) => !x.startsWith(SEASON_STYLE.movie1.kind + ':' + SEASON_STYLE.movie1.id)) } };
    expect(s.phone.unlocked).toHaveLength(2);
    const healed = catchOne(s, only);
    expect(healed.phone.unlocked).toContain(styleItemId(SEASON_STYLE.movie1.kind, SEASON_STYLE.movie1.id));
  });
  test('보상을 고른 폰 모양은 그대로 유지된다', () => {
    let s = fresh();
    s = { ...s, phone: { ...s.phone, gem: 'pink', ribbon: 'pink' } };
    const after = catchOne(s, seasonIds('movie1')[0]!);
    expect(after.phone.gem).toBe('pink');
    expect(after.phone.ribbon).toBe('pink');
  });
  test('newlyUnlockedSeason: 변화가 없으면 null이고 입력이 같으면 null', () => {
    const s = fresh();
    expect(newlyUnlockedSeason(s, s)).toBeNull();
  });
});

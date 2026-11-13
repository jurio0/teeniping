import { describe, expect, test } from 'vitest';
import { arrowForSession, emptyUi, nearestUnfound, sessionForRun, slotsForRun } from '../../src/app/huntFlow';
import { createHunt, finishEncounter, help, hide, startSeeking, tapFriend } from '../../src/core/hunt/hunt';
import { fakeCamera } from '../helpers/fakeAR';
import type { RunSave } from '../../src/core/types';

const run = (completed: number[]): RunSave => ({
  id: 'r', kind: 'hunt', worldId: 'w1', seed: 1,
  slots: ['a', 'b', 'c', 'd', 'e'].map((characterId) => ({ characterId, miniGameId: 'gift' as const, variantId: 'hunt' })),
  completedSlots: completed, activeSlotIndex: 0, modePreference: 'ar',
});

function seekingWith(level: 1 | 2 | 3 | 4, positions: [number, number, number][]) {
  let s = createHunt(level, positions.map((_, i) => 'abcde'[i]!));
  for (const p of positions) s = hide(s, p).session;
  return startSeeking(s);
}

describe('sessionForRun (이어하기)', () => {
  test('새 판은 5마리, slot 0..4', () => {
    const s = sessionForRun(1, run([]));
    expect(s.roster).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(s.slotIds).toEqual([0, 1, 2, 3, 4]);
    expect(s.alreadyFound).toEqual([]);
  });
  test('이어하기는 못 찾은 슬롯만, 원래 번호 유지', () => {
    const s = sessionForRun(2, run([1, 3]));
    expect(s.roster).toEqual(['a', 'c', 'e']);
    expect(s.slotIds).toEqual([0, 2, 4]);
    expect(s.alreadyFound).toEqual([1, 3]);
    expect(s.level).toBe(2);
  });
});

describe('slotsForRun (상단 5칸)', () => {
  test('찾은 슬롯만 친구 id, 나머지는 null(물음표)', () => {
    expect(slotsForRun(run([1, 3]))).toEqual([null, 'b', null, 'd', null]);
    expect(slotsForRun(run([]))).toEqual([null, null, null, null, null]);
    expect(slotsForRun(null)).toEqual([null, null, null, null, null]);
  });
});

describe('nearestUnfound', () => {
  test('찾은 친구는 건너뛴다', () => {
    let s = seekingWith(1, [[0, 0, -1], [0, 0, -5]]);
    s = finishEncounter(tapFriend(s, 0, 1).session);
    expect(nearestUnfound(s, [0, 0, 0])!.slot).toBe(1);
  });
  test('못 찾은 친구가 없으면 null', () => {
    let s = seekingWith(1, [[0, 0, -1]]);
    s = finishEncounter(tapFriend(s, 0, 1).session);
    expect(nearestUnfound(s, [0, 0, 0])).toBeNull();
  });
});

describe('arrowForSession', () => {
  test('1단계는 시야 밖 친구에게 항상 화살표를 켠다', () => {
    const s = seekingWith(1, [[40, 0, -3]]);
    expect(arrowForSession(s, fakeCamera())!.show).toBe(true);
  });
  test('시야 안에 있으면 화살표가 없다', () => {
    const s = seekingWith(1, [[0, 0, -3]]);
    expect(arrowForSession(s, fakeCamera())).toBeNull();
  });
  test('2단계는 도움을 받기 전에는 화살표가 없고, 도움 1회 뒤에 켜진다', () => {
    let s = seekingWith(2, [[40, 0, -3]]);
    expect(arrowForSession(s, fakeCamera())).toBeNull();
    s = help(s, 0);
    expect(arrowForSession(s, fakeCamera())!.show).toBe(true);
  });
  test('카메라가 없거나 찾는 중이 아니면 null', () => {
    expect(arrowForSession(seekingWith(1, [[40, 0, -3]]), null)).toBeNull();
    expect(arrowForSession(createHunt(1, ['a']), fakeCamera())).toBeNull();
  });
  test('화살표에 가장 가까운 친구까지의 거리가 담긴다', () => {
    const s = seekingWith(1, [[40, 0, -3], [-50, 0, -3]]);
    const a = arrowForSession(s, fakeCamera())!;
    expect(a.distM).toBeCloseTo(Math.hypot(40, 3), 5);
  });
});

describe('emptyUi', () => {
  test('5칸이 모두 물음표이고 단계 안내 문구가 담긴다', () => {
    const u = emptyUi(1);
    expect(u.slots).toEqual([null, null, null, null, null]);
    expect(u.levelHint).toBe('바닥에 숨겨 주세요');
    expect(emptyUi(2).levelHint).toBe('탁자나 낮은 선반에도 숨겨 보세요');
  });
});

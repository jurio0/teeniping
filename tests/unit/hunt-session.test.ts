import { describe, expect, test } from 'vitest';
import { createHunt, finishEncounter, help, hide, startSeeking, tapFriend, tick, undoHide, type HuntSession } from '../../src/core/hunt/hunt';

const IDS = ['a', 'b', 'c', 'd', 'e'];
const at = (x: number): [number, number, number] => [x, 0, 0];

function hidden(level: 1 | 2 | 3 | 4 = 1, ids = IDS): HuntSession {
  let s = createHunt(level, ids);
  for (let i = 0; i < ids.length; i++) {
    const r = hide(s, at(i * 1.0));
    if (!r.result.ok) throw new Error(`unexpected ${r.result.reason}`);
    s = r.session;
  }
  return s;
}
const seeking = (level: 1 | 2 | 3 | 4 = 1): HuntSession => startSeeking(hidden(level));
const snapshot = (s: HuntSession): string => JSON.stringify(s);

describe('숨기기 단계', () => {
  test('시작은 HIDING, 친구는 아직 없다', () => {
    const s = createHunt(1, IDS);
    expect(s.phase).toBe('HIDING');
    expect(s.friends).toEqual([]);
    expect(s.activeSlot).toBeNull();
  });
  test('hide는 한 마리씩 추가하고 거부 사유를 그대로 돌려준다', () => {
    let s = createHunt(1, IDS);
    const r1 = hide(s, at(0));
    expect(r1.result.ok).toBe(true);
    s = r1.session;
    expect(hide(s, at(0.1)).result).toEqual({ ok: false, reason: 'too-close' });
    expect(hide(s, null).result).toEqual({ ok: false, reason: 'no-surface' });
  });
  test('거부된 hide는 세션을 바꾸지 않는다', () => {
    const s = hide(createHunt(1, IDS), at(0)).session;
    const before = snapshot(s);
    expect(snapshot(hide(s, at(0.05)).session)).toBe(before);
  });
  test('SEEKING 이후에는 더 숨길 수 없다', () => {
    const s = seeking();
    const r = hide(s, at(50));
    expect(r.session).toBe(s);
    expect(r.result.ok).toBe(false);
  });
  test('startSeeking은 5마리 전에는 변화 없음 (Review Focus 1)', () => {
    let s = createHunt(1, IDS);
    for (let i = 0; i < 4; i++) s = hide(s, at(i)).session;
    expect(startSeeking(s)).toBe(s);
    expect(startSeeking(s).phase).toBe('HIDING');
  });
  test('5마리를 숨기면 SEEKING으로 갈 수 있다', () => {
    expect(startSeeking(hidden()).phase).toBe('SEEKING');
  });
  test('이어하기: 남은 3마리만 숨기면 시작할 수 있다', () => {
    const s = startSeeking(hidden(1, ['c', 'd', 'e']));
    expect(s.phase).toBe('SEEKING');
    expect(s.friends).toHaveLength(3);
  });
});

describe('찾기 단계: tapFriend (Review Focus 2, 3)', () => {
  test('탭 가능 거리 안이면 found, ENCOUNTER로 가고 그 친구가 활성', () => {
    const r = tapFriend(seeking(1), 2, 3.0);
    expect(r.feedback).toBe('found');
    expect(r.session.phase).toBe('ENCOUNTER');
    expect(r.session.activeSlot).toBe(2);
  });
  test('보이지만 멀면 too-far, 상태 불변이고 nudge(벌 없음)', () => {
    const s = seeking(1);
    const r = tapFriend(s, 1, 3.5);
    expect(r.feedback).toBe('too-far');
    expect(r.session.phase).toBe('SEEKING');
    expect(r.session.activeSlot).toBeNull();
    expect(r.session.friends).toEqual(s.friends);
    expect(r.session.nudge).toEqual({ slot: 1, ms: 1200 });
  });
  test('보이는 거리 밖이면 not-visible, nudge 없음', () => {
    const r = tapFriend(seeking(1), 0, 9);
    expect(r.feedback).toBe('not-visible');
    expect(r.session.nudge).toBeNull();
  });
  test('단계가 탭 거리를 결정한다 (4단계는 1.5m까지만)', () => {
    expect(tapFriend(seeking(4), 0, 1.5).feedback).toBe('found');
    expect(tapFriend(seeking(4), 0, 2.0).feedback).toBe('too-far');
  });
  test('이미 찾은 친구를 다시 눌러도 무시된다 (친밀도 두 번 오르지 않음)', () => {
    let s = tapFriend(seeking(1), 0, 1).session;
    s = finishEncounter(s);
    const r = tapFriend(s, 0, 1);
    expect(r.session).toBe(s);
    expect(r.session.phase).toBe('SEEKING');
  });
  test('ENCOUNTER 중에 다른 친구를 눌러도 무시된다', () => {
    const s = tapFriend(seeking(1), 0, 1).session;
    const r = tapFriend(s, 3, 1);
    expect(r.session).toBe(s);
    expect(r.session.activeSlot).toBe(0);
  });
  test('HIDING 중의 탭은 무시된다', () => {
    const s = hidden();
    expect(tapFriend(s, 0, 1).session).toBe(s);
  });
  test('없는 slot은 무시된다', () => {
    const s = seeking();
    expect(tapFriend(s, 9, 1).session).toBe(s);
    expect(tapFriend(s, -1, 1).session).toBe(s);
  });
  test('멀리서 누르면 nudge가 걸리지만 이후 가까이서 누르면 정상 found', () => {
    let s = seeking(1);
    s = tapFriend(s, 0, 5).session;
    expect(s.nudge).not.toBeNull();
    const r = tapFriend(s, 0, 2);
    expect(r.feedback).toBe('found');
    expect(r.session.nudge).toBeNull();
  });
});

describe('finishEncounter', () => {
  test('찾은 친구는 found=true가 되고 SEEKING으로 돌아온다', () => {
    const s = finishEncounter(tapFriend(seeking(), 1, 1).session);
    expect(s.phase).toBe('SEEKING');
    expect(s.friends.find((f) => f.slot === 1)!.found).toBe(true);
    expect(s.activeSlot).toBeNull();
  });
  test('찾는 순서는 자유이며 마지막 친구를 찾으면 DONE', () => {
    let s = seeking();
    for (const slot of [3, 0, 4, 1]) {
      s = finishEncounter(tapFriend(s, slot, 1).session);
      expect(s.phase).toBe('SEEKING');
    }
    s = finishEncounter(tapFriend(s, 2, 1).session);
    expect(s.phase).toBe('DONE');
    expect(s.friends.every((f) => f.found)).toBe(true);
  });
  test('ENCOUNTER가 아닐 때 호출해도 변화 없음', () => {
    const s = seeking();
    expect(finishEncounter(s)).toBe(s);
  });
});

describe('help', () => {
  test('같은 친구에 1 → 2 → 2(상한)', () => {
    let s = seeking();
    s = help(s, 2);
    expect(s.helpLevel[2]).toBe(1);
    s = help(s, 2);
    expect(s.helpLevel[2]).toBe(2);
    s = help(s, 2);
    expect(s.helpLevel[2]).toBe(2);
  });
  test('다른 친구는 독립이다', () => {
    let s = help(seeking(), 1);
    s = help(s, 3);
    expect(s.helpLevel).toEqual({ 1: 1, 3: 1 });
  });
  test('nearestSlot=null이면 변화 없음', () => {
    const s = seeking();
    expect(help(s, null)).toBe(s);
  });
  test('이미 찾은 친구나 없는 slot에는 도움을 주지 않는다', () => {
    let s = finishEncounter(tapFriend(seeking(), 0, 1).session);
    expect(help(s, 0)).toBe(s);
    expect(help(s, 99)).toBe(s);
  });
  test('SEEKING이 아니면(숨기는 중, 놀이 중) 도움은 무시된다', () => {
    const h = hidden();
    expect(help(h, 0)).toBe(h);
    const e = tapFriend(seeking(), 0, 1).session;
    expect(help(e, 1)).toBe(e);
  });
});

describe('tick', () => {
  test('nudge는 시간이 지나면 사라진다', () => {
    let s = tapFriend(seeking(1), 0, 5).session;
    s = tick(s, 600);
    expect(s.nudge).toEqual({ slot: 0, ms: 600 });
    s = tick(s, 700);
    expect(s.nudge).toBeNull();
  });
  test('nudge가 없으면 같은 객체를 돌려준다', () => {
    const s = seeking();
    expect(tick(s, 16)).toBe(s);
  });
  test('큰 dt(탭 복귀 직후)도 안전하다', () => {
    const s = tapFriend(seeking(1), 0, 5).session;
    expect(tick(s, 100000).nudge).toBeNull();
    expect(() => tick(s, -5)).not.toThrow();
    expect(tick(s, -5).nudge).toEqual({ slot: 0, ms: 1200 });
  });
});

describe('불변성', () => {
  test('어떤 전이도 입력 세션을 변형하지 않는다', () => {
    const s = seeking();
    const before = snapshot(s);
    tapFriend(s, 0, 1);
    tapFriend(s, 0, 9);
    help(s, 0);
    tick(s, 100);
    finishEncounter(s);
    hide(s, at(77));
    expect(snapshot(s)).toBe(before);
  });
});

describe('이어하기: 이미 찾은 친구로 시작', () => {
  test('foundSlots를 주면 해당 친구는 found이고 SEEKING에서 시작하지 않고 HIDING에서 시작한다', () => {
    // 이어하기는 "못 찾은 친구만" 다시 숨기므로 found 친구는 목록에 없다. foundSlots는 진행 표시(상단 5칸)용이다.
    const s = createHunt(1, ['c', 'd', 'e'], [0, 1]);
    expect(s.phase).toBe('HIDING');
    expect(s.alreadyFound).toEqual([0, 1]);
  });
  test('이어하기의 판 완료는 남은 친구만 찾으면 DONE', () => {
    let s = startSeeking(hidden(1, ['c', 'd', 'e']));
    for (const slot of [0, 1, 2]) s = finishEncounter(tapFriend(s, slot, 1).session);
    expect(s.phase).toBe('DONE');
  });
});

describe('slotIds: 이어하기에서 원래 run의 slot 번호를 유지한다', () => {
  test('남은 친구가 run의 2,3,4번 슬롯이면 숨긴 친구의 slot도 2,3,4다', () => {
    let s = createHunt(1, ['c', 'd', 'e'], [0, 1], [2, 3, 4]);
    for (let i = 0; i < 3; i++) s = hide(s, [i * 1.0, 0, 0]).session;
    expect(s.friends.map((f) => [f.slot, f.characterId])).toEqual([[2, 'c'], [3, 'd'], [4, 'e']]);
  });
  test('slot 3을 눌러 찾고 끝내면 그 친구만 found가 된다', () => {
    let s = createHunt(1, ['c', 'd', 'e'], [0, 1], [2, 3, 4]);
    for (let i = 0; i < 3; i++) s = hide(s, [i * 1.0, 0, 0]).session;
    s = startSeeking(s);
    const r = tapFriend(s, 3, 1);
    expect(r.feedback).toBe('found');
    s = finishEncounter(r.session);
    expect(s.friends.filter((f) => f.found).map((f) => f.slot)).toEqual([3]);
    expect(s.phase).toBe('SEEKING');
  });
  test('이어하기에서 원래 번호가 아닌 slot(0,1)은 눌러도 없는 친구다', () => {
    let s = createHunt(1, ['c', 'd', 'e'], [0, 1], [2, 3, 4]);
    for (let i = 0; i < 3; i++) s = hide(s, [i * 1.0, 0, 0]).session;
    s = startSeeking(s);
    expect(tapFriend(s, 0, 1).session).toBe(s);
  });
  test('slotIds를 생략하면 0..n-1이다', () => {
    expect(createHunt(1, ['a', 'b']).slotIds).toEqual([0, 1]);
  });
  test('slotIds 길이가 친구 수와 다르면 던진다', () => {
    expect(() => createHunt(1, ['a', 'b'], [], [0])).toThrow();
  });
});

describe('undoHide', () => {
  test('숨기는 중에는 마지막 한 마리를 되돌린다', () => {
    let s = createHunt(1, IDS);
    s = hide(s, at(0)).session;
    s = hide(s, at(1)).session;
    expect(undoHide(s).friends).toHaveLength(1);
  });
  test('빈 목록·찾는 중에는 변화 없음', () => {
    const e = createHunt(1, IDS);
    expect(undoHide(e)).toBe(e);
    const k = seeking();
    expect(undoHide(k)).toBe(k);
  });
});

import { abandonEncounter } from '../../src/core/hunt/hunt';

describe('abandonEncounter: 붙잡기에서 도망간 친구를 다시 찾는 상태로 (벌 없음)', () => {
  const seeking = () => {
    let s = createHunt(1, ['a', 'b', 'c', 'd', 'e']);
    for (let i = 0; i < 5; i++) s = hide(s, [i * 1.2, 0, -3]).session;
    return startSeeking(s);
  };
  test('ENCOUNTER → SEEKING으로 돌아오고 친구는 못 찾은 채로 남는다', () => {
    const s = tapFriend(seeking(), 2, 1).session;
    expect(s.phase).toBe('ENCOUNTER');
    const back = abandonEncounter(s);
    expect(back.phase).toBe('SEEKING');
    expect(back.activeSlot).toBeNull();
    expect(back.friends.every((f) => !f.found)).toBe(true);
  });
  test('다시 같은 친구를 찾을 수 있다', () => {
    const back = abandonEncounter(tapFriend(seeking(), 2, 1).session);
    const again = tapFriend(back, 2, 1);
    expect(again.feedback).toBe('found');
    expect(again.session.phase).toBe('ENCOUNTER');
  });
  test('ENCOUNTER가 아니면 아무 일도 없다 (같은 객체)', () => {
    const s = seeking();
    expect(abandonEncounter(s)).toBe(s);
  });
  test('도움 단계는 그대로 유지된다 (도망가도 도움을 잃지 않는다)', () => {
    let s = seeking();
    s = help(s, 2);
    const enc = tapFriend(s, 2, 1).session;
    expect(abandonEncounter(enc).helpLevel[2]).toBe(1);
  });
});

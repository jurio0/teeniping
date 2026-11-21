import { describe, expect, test } from 'vitest';
import { initialAppState, reduce, type AppEvent, type AppState, type Phase } from '../../src/core/gameReducer';

const run = (events: AppEvent[], from: AppState = initialAppState): AppState => events.reduce(reduce, from);
const at = (phase: Phase, extra: Partial<AppState> = {}): AppState => ({ ...initialAppState, phase, ...extra });
const HUNT: Phase[] = ['HUNT_HIDING', 'HUNT_SEEKING', 'HUNT_ENCOUNTER'];

describe('시작', () => {
  test('BOOT → HOME', () => {
    expect(reduce(initialAppState, { type: 'BOOT_OK' }).phase).toBe('HOME');
    expect(reduce(at('HOME'), { type: 'BOOT_OK' }).phase).toBe('HOME');
  });
  test('HOME ↔ GARDEN', () => {
    expect(reduce(at('HOME'), { type: 'OPEN_GARDEN' }).phase).toBe('GARDEN');
    expect(reduce(at('GARDEN'), { type: 'GO_HOME' }).phase).toBe('HOME');
  });
});

describe('폰 꾸미기 화면', () => {
  test('홈에서 열고 닫을 수 있다', () => {
    const open = reduce(at('HOME'), { type: 'OPEN_PHONE_STYLE' });
    expect(open.phase).toBe('PHONE_STYLE');
    expect(reduce(open, { type: 'CLOSE_PHONE_STYLE' }).phase).toBe('HOME');
  });
  test('홈이 아닌 곳에서는 열리지 않는다 (놀이 중에 끼어들지 않는다)', () => {
    for (const p of ['BOOT', 'GARDEN', 'COLLECTION', 'REWARD_CHOICE', 'HUNT_HIDING', 'HUNT_SEEKING', 'HUNT_ENCOUNTER', 'HUNT_DONE'] as const)
      expect(reduce(at(p), { type: 'OPEN_PHONE_STYLE' }).phase).toBe(p);
  });
  test('폰 꾸미기가 아닌 곳에서 CLOSE_PHONE_STYLE은 무시된다', () => {
    expect(reduce(at('HOME'), { type: 'CLOSE_PHONE_STYLE' }).phase).toBe('HOME');
    expect(reduce(at('COLLECTION'), { type: 'CLOSE_PHONE_STYLE' }).phase).toBe('COLLECTION');
  });
  test('어디서든 QUIT은 홈으로 간다', () => {
    expect(reduce(at('PHONE_STYLE'), { type: 'QUIT' }).phase).toBe('HOME');
  });
  test('폰 꾸미기 화면은 일시정지 대상이 아니다 (놀이 중이 아니다)', () => {
    expect(reduce(at('PHONE_STYLE'), { type: 'PAUSE', reason: 'hidden' }).phase).toBe('PHONE_STYLE');
  });
});

describe('도감', () => {
  test('홈에서 도감을 열고 닫을 수 있다', () => {
    const open = reduce(at('HOME'), { type: 'OPEN_COLLECTION' });
    expect(open.phase).toBe('COLLECTION');
    expect(reduce(open, { type: 'CLOSE_COLLECTION' }).phase).toBe('HOME');
  });
  test('홈이 아닌 곳에서는 도감이 열리지 않는다 (놀이 중에 끼어들지 않는다)', () => {
    for (const p of ['BOOT', 'GARDEN', 'REWARD_CHOICE', 'HUNT_HIDING', 'HUNT_SEEKING', 'HUNT_ENCOUNTER', 'HUNT_DONE'] as const)
      expect(reduce(at(p), { type: 'OPEN_COLLECTION' }).phase).toBe(p);
  });
  test('도감이 아닌 곳에서 CLOSE_COLLECTION은 무시된다', () => {
    expect(reduce(at('HOME'), { type: 'CLOSE_COLLECTION' }).phase).toBe('HOME');
    expect(reduce(at('GARDEN'), { type: 'CLOSE_COLLECTION' }).phase).toBe('GARDEN');
  });
  test('도감에서 QUIT은 홈으로 간다', () => {
    expect(reduce(at('COLLECTION'), { type: 'QUIT' }).phase).toBe('HOME');
  });
  test('도감 화면에서는 일시정지하지 않는다 (놀이 중이 아니다)', () => {
    expect(reduce(at('COLLECTION'), { type: 'PAUSE', reason: 'hidden' }).phase).toBe('COLLECTION');
  });
});

describe('숨바꼭질 흐름 (설계서 6.1)', () => {
  test('홈 → 숨기기 → 찾기 → 놀이 → 찾기 → 완료', () => {
    let s = at('HOME');
    s = reduce(s, { type: 'HUNT_START' });
    expect(s).toMatchObject({ phase: 'HUNT_HIDING', mode: 'ar' });
    s = reduce(s, { type: 'HUNT_SEEK' });
    expect(s.phase).toBe('HUNT_SEEKING');
    s = reduce(s, { type: 'HUNT_ENCOUNTER' });
    expect(s.phase).toBe('HUNT_ENCOUNTER');
    s = reduce(s, { type: 'HUNT_BACK_TO_SEEK' });
    expect(s.phase).toBe('HUNT_SEEKING');
    s = reduce(s, { type: 'HUNT_DONE' });
    expect(s.phase).toBe('HUNT_DONE');
  });
  test('GARDEN에서도 시작할 수 있다', () => {
    expect(reduce(at('GARDEN'), { type: 'HUNT_START' }).phase).toBe('HUNT_HIDING');
  });
  test('순서에 맞지 않는 사냥 이벤트는 무시된다', () => {
    const h = at('HOME');
    expect(reduce(h, { type: 'HUNT_SEEK' })).toBe(h);
    expect(reduce(h, { type: 'HUNT_ENCOUNTER' })).toBe(h);
    expect(reduce(h, { type: 'HUNT_DONE' })).toBe(h);
    const hiding = at('HUNT_HIDING', { mode: 'ar' });
    expect(reduce(hiding, { type: 'HUNT_ENCOUNTER' })).toBe(hiding);
    expect(reduce(hiding, { type: 'HUNT_DONE' })).toBe(hiding);
    expect(reduce(hiding, { type: 'HUNT_BACK_TO_SEEK' })).toBe(hiding);
  });
  test('이미 사냥 중이면 시작 이벤트는 무시', () => {
    const s = at('HUNT_SEEKING', { mode: 'ar' });
    expect(reduce(s, { type: 'HUNT_START' })).toBe(s);
  });
  test('받지 않은 선물(REWARD_CHOICE)이 있으면 새 판을 시작할 수 없다', () => {
    const r = at('REWARD_CHOICE');
    expect(reduce(r, { type: 'HUNT_START' })).toBe(r);
    expect(reduce(r, { type: 'GO_HOME' })).toBe(r);
  });
  test('다시 숨기기: 숨기기·찾기·놀이 중에서 숨기기로 돌아간다. 다른 화면에서는 무시', () => {
    for (const p of HUNT) expect(reduce(at(p, { mode: 'ar' }), { type: 'HUNT_REHIDE' }).phase).toBe('HUNT_HIDING');
    const h = at('HOME');
    expect(reduce(h, { type: 'HUNT_REHIDE' })).toBe(h);
  });
  test('완료 뒤: 선물이 있으면 REWARD_CHOICE, 없으면 GARDEN, 모드는 풀린다', () => {
    expect(reduce(at('HUNT_DONE', { mode: 'ar' }), { type: 'FINISH_SHOWN', hasPendingReward: true }).phase).toBe('REWARD_CHOICE');
    const g = reduce(at('HUNT_DONE', { mode: 'ar' }), { type: 'FINISH_SHOWN', hasPendingReward: false });
    expect(g).toMatchObject({ phase: 'GARDEN', mode: null });
    expect(reduce(at('REWARD_CHOICE'), { type: 'REWARD_CHOSEN' }).phase).toBe('GARDEN');
  });
  test('HUNT_DONE이 아닌 곳에서는 FINISH_SHOWN을 무시', () => {
    const s = at('HUNT_SEEKING', { mode: 'ar' });
    expect(reduce(s, { type: 'FINISH_SHOWN', hasPendingReward: false })).toBe(s);
  });
});

describe('부팅 복구', () => {
  test('받지 않은 선물이 있으면 HOME/GARDEN에서 REWARD_CHOICE로', () => {
    expect(reduce(at('HOME'), { type: 'OPEN_REWARD' }).phase).toBe('REWARD_CHOICE');
    expect(reduce(at('GARDEN'), { type: 'OPEN_REWARD' }).phase).toBe('REWARD_CHOICE');
  });
  test('놀이 중에는 OPEN_REWARD를 무시', () => {
    const s = at('HUNT_SEEKING', { mode: 'ar' });
    expect(reduce(s, { type: 'OPEN_REWARD' })).toBe(s);
  });
});

describe('일시정지', () => {
  test.each(HUNT)('%s 중 PAUSE → PAUSED(returnState 보존), RESUME → 원래 상태', (phase) => {
    const playing = at(phase, { mode: 'ar' });
    const paused = reduce(playing, { type: 'PAUSE', reason: 'tracking' });
    expect(paused.phase).toBe('PAUSED');
    expect(paused.pauseReason).toBe('tracking');
    expect(paused.returnState).toEqual(playing);
    expect(reduce(paused, { type: 'RESUME', needsPlacement: false })).toEqual(playing);
  });
  test('이미 PAUSED이면 PAUSE는 사유만 갱신하고 returnState는 유지', () => {
    const playing = at('HUNT_ENCOUNTER', { mode: 'ar' });
    const p1 = reduce(playing, { type: 'PAUSE', reason: 'hidden' });
    const p2 = reduce(p1, { type: 'PAUSE', reason: 'inactive' });
    expect(p2.returnState).toEqual(playing);
    expect(p2.pauseReason).toBe('inactive');
  });
  test('PAUSED가 아닐 때 RESUME은 무시', () => {
    const s = at('HUNT_SEEKING', { mode: 'ar' });
    expect(reduce(s, { type: 'RESUME', needsPlacement: false })).toBe(s);
  });
  test('놀이 중이 아닌 화면에서는 PAUSE가 무시된다', () => {
    for (const p of ['HOME', 'GARDEN', 'REWARD_CHOICE', 'HUNT_DONE'] as const) {
      const s = at(p);
      expect(reduce(s, { type: 'PAUSE', reason: 'hidden' })).toBe(s);
    }
  });
  test('PAUSED 중에는 사냥 진행 이벤트가 무시된다', () => {
    const paused = reduce(at('HUNT_SEEKING', { mode: 'ar' }), { type: 'PAUSE', reason: 'hidden' });
    expect(reduce(paused, { type: 'HUNT_ENCOUNTER' })).toBe(paused);
    expect(reduce(paused, { type: 'HUNT_DONE' })).toBe(paused);
  });
});

describe('종료', () => {
  test.each([...HUNT, 'PAUSED', 'HUNT_DONE'] as const)('%s에서 QUIT → HOME (모드·일시정지 해제)', (phase) => {
    const s = at(phase, { mode: 'ar', returnState: phase === 'PAUSED' ? at('HUNT_SEEKING') : null, pauseReason: phase === 'PAUSED' ? 'user' : null });
    expect(reduce(s, { type: 'QUIT' })).toMatchObject({ phase: 'HOME', mode: null, returnState: null, pauseReason: null });
  });
  test('BOOT 중의 QUIT은 무시', () => {
    expect(reduce(initialAppState, { type: 'QUIT' })).toBe(initialAppState);
  });
});

import { describe, expect, test } from 'vitest';
import { initialAppState, reduce, type AppEvent, type AppState, type Phase } from '../../src/core/gameReducer';

const run = (events: AppEvent[], from: AppState = initialAppState): AppState => events.reduce(reduce, from);
const at = (phase: Phase, extra: Partial<AppState> = {}): AppState => ({ ...initialAppState, phase, ...extra });

describe('정상 흐름 (2D)', () => {
  test('BOOT → … → FRIEND_CARD → FIND', () => {
    const s = run([
      { type: 'BOOT_OK' },
      { type: 'OPEN_ADVENTURES' },
      { type: 'CONFIRM_ADVENTURE', resumeMidRun: false },
      { type: 'START_2D' },
    ]);
    expect(s).toMatchObject({ phase: 'INTRO', mode: 'flat' });
    expect(run([{ type: 'START_TAP' }], s).phase).toBe('FIND');
  });

  test('각 단계 전이', () => {
    expect(reduce(initialAppState, { type: 'BOOT_OK' }).phase).toBe('HOME');
    expect(reduce(at('HOME'), { type: 'OPEN_ADVENTURES' }).phase).toBe('ADVENTURE_SELECT');
    expect(reduce(at('ADVENTURE_SELECT'), { type: 'CONFIRM_ADVENTURE', resumeMidRun: false }).phase).toBe('MODE_SELECT');
    expect(reduce(at('FIND'), { type: 'FOUND' }).phase).toBe('REQUEST');
    expect(reduce(at('REQUEST'), { type: 'REQUEST_DONE' }).phase).toBe('CAPTURE');
    expect(reduce(at('CAPTURE'), { type: 'CAUGHT' }).phase).toBe('FRIEND_CARD');
  });

  test('FRIEND_CARD → 다음 친구가 남으면 FIND, 없으면 ADVENTURE_COMPLETE', () => {
    expect(reduce(at('FRIEND_CARD'), { type: 'NEXT_FRIEND', remaining: 2 }).phase).toBe('FIND');
    expect(reduce(at('FRIEND_CARD'), { type: 'NEXT_FRIEND', remaining: 1 }).phase).toBe('FIND');
    expect(reduce(at('FRIEND_CARD'), { type: 'NEXT_FRIEND', remaining: 0 }).phase).toBe('ADVENTURE_COMPLETE');
  });

  test('ADVENTURE_COMPLETE → 선물이 있으면 REWARD_CHOICE → GARDEN, 없으면 GARDEN', () => {
    expect(reduce(at('ADVENTURE_COMPLETE'), { type: 'FINISH_SHOWN', hasPendingReward: true }).phase).toBe('REWARD_CHOICE');
    expect(reduce(at('ADVENTURE_COMPLETE'), { type: 'FINISH_SHOWN', hasPendingReward: false }).phase).toBe('GARDEN');
    expect(reduce(at('REWARD_CHOICE'), { type: 'REWARD_CHOSEN' }).phase).toBe('GARDEN');
  });

  test('GARDEN → 모험 선택 / HOME', () => {
    expect(reduce(at('GARDEN'), { type: 'OPEN_ADVENTURES' }).phase).toBe('ADVENTURE_SELECT');
    expect(reduce(at('GARDEN'), { type: 'GO_HOME' }).phase).toBe('HOME');
    expect(reduce(at('HOME'), { type: 'OPEN_GARDEN' }).phase).toBe('GARDEN');
  });
});

describe('재개', () => {
  test('저장된 run 재개이면 2D는 INTRO를 건너뛰고 FIND', () => {
    const s = run([{ type: 'CONFIRM_ADVENTURE', resumeMidRun: true }, { type: 'START_2D' }], at('ADVENTURE_SELECT'));
    expect(s.phase).toBe('FIND');
  });
  test('재개 AR은 배치 뒤 복원된 상태 또는 FIND', () => {
    const afterConfirm = reduce(at('ADVENTURE_SELECT'), { type: 'CONFIRM_ADVENTURE', resumeMidRun: true });
    const placement = run([{ type: 'START_AR' }, { type: 'AR_READY' }], afterConfirm);
    expect(placement.phase).toBe('AR_PLACEMENT');
    expect(reduce(placement, { type: 'PLACED', restoreTo: 'REQUEST' }).phase).toBe('REQUEST');
    expect(reduce(placement, { type: 'PLACED', restoreTo: null }).phase).toBe('FIND');
  });
});

describe('AR 경로', () => {
  test('MODE_SELECT → AR_REQUEST → AR_PLACEMENT → INTRO', () => {
    const s = run([{ type: 'START_AR' }, { type: 'AR_READY' }, { type: 'PLACED', restoreTo: null }], at('MODE_SELECT'));
    expect(s).toMatchObject({ phase: 'INTRO', mode: 'ar' });
  });
  test('AR_REQUEST 실패/거부 → MODE_SELECT (재시도·2D 선택 유지)', () => {
    const s = run([{ type: 'START_AR' }, { type: 'AR_FAILED' }], at('MODE_SELECT'));
    expect(s).toMatchObject({ phase: 'MODE_SELECT', mode: null });
    expect(reduce(s, { type: 'START_2D' }).phase).toBe('INTRO');
  });
  test('AR에서 2D로 바꿔도 같은 논리 단계로 이어진다 (PAUSED 중 START_2D)', () => {
    const playing = at('REQUEST', { mode: 'ar' });
    const paused = reduce(playing, { type: 'PAUSE', reason: 'tracking' });
    const flat = reduce(paused, { type: 'START_2D' });
    expect(flat).toMatchObject({ phase: 'REQUEST', mode: 'flat', pauseReason: null });
  });
});

describe('PAUSED', () => {
  test.each(['FIND', 'REQUEST', 'CAPTURE', 'FRIEND_CARD', 'INTRO'] as const)('%s 중 PAUSE → PAUSED, RESUME → 원래 상태', (phase) => {
    const playing = at(phase, { mode: 'flat' });
    const paused = reduce(playing, { type: 'PAUSE', reason: 'hidden' });
    expect(paused.phase).toBe('PAUSED');
    expect(paused.pauseReason).toBe('hidden');
    expect(paused.returnState).toEqual(playing);
    const back = reduce(paused, { type: 'RESUME', needsPlacement: false });
    expect(back).toEqual(playing);
  });

  test('AR 재배치가 필요하면 AR_PLACEMENT를 거쳐 원래 상태로 복원', () => {
    const playing = at('REQUEST', { mode: 'ar' });
    const paused = reduce(playing, { type: 'PAUSE', reason: 'tracking' });
    const placing = reduce(paused, { type: 'RESUME', needsPlacement: true });
    expect(placing.phase).toBe('AR_PLACEMENT');
    expect(reduce(placing, { type: 'PLACED', restoreTo: 'REQUEST' }).phase).toBe('REQUEST');
  });

  test('이미 PAUSED이면 PAUSE는 사유만 갱신하고 returnState는 유지', () => {
    const playing = at('CAPTURE');
    const p1 = reduce(playing, { type: 'PAUSE', reason: 'hidden' });
    const p2 = reduce(p1, { type: 'PAUSE', reason: 'inactive' });
    expect(p2.returnState).toEqual(playing);
    expect(p2.pauseReason).toBe('inactive');
  });

  test('PAUSED가 아닐 때 RESUME은 무시', () => {
    const s = at('FIND');
    expect(reduce(s, { type: 'RESUME', needsPlacement: false })).toBe(s);
  });

  test('비플레이 화면(HOME, GARDEN 등)에서는 PAUSE가 무시된다', () => {
    for (const p of ['HOME', 'GARDEN', 'ADVENTURE_SELECT', 'MODE_SELECT', 'REWARD_CHOICE', 'ADVENTURE_COMPLETE'] as const) {
      const s = at(p);
      expect(reduce(s, { type: 'PAUSE', reason: 'hidden' })).toBe(s);
    }
  });

  test('PAUSED 중에는 게임 진행 이벤트가 무시된다', () => {
    const paused = reduce(at('CAPTURE'), { type: 'PAUSE', reason: 'hidden' });
    expect(reduce(paused, { type: 'CAUGHT' })).toBe(paused);
    expect(reduce(paused, { type: 'REQUEST_DONE' })).toBe(paused);
  });
});

describe('종료와 가드', () => {
  test.each(['FIND', 'REQUEST', 'CAPTURE', 'PAUSED', 'AR_PLACEMENT', 'FRIEND_CARD', 'INTRO'] as const)('%s에서 QUIT → HOME (mode 해제)', (phase) => {
    const s = at(phase, { mode: 'ar', returnState: phase === 'PAUSED' ? at('FIND') : null, pauseReason: phase === 'PAUSED' ? 'user' : null });
    expect(reduce(s, { type: 'QUIT' })).toMatchObject({ phase: 'HOME', mode: null, returnState: null, pauseReason: null });
  });

  test('REWARD_CHOICE에서는 새 모험 시작 대신 선물 선택을 먼저 (OPEN_ADVENTURES 무시)', () => {
    const s = at('REWARD_CHOICE');
    expect(reduce(s, { type: 'OPEN_ADVENTURES' })).toBe(s);
    expect(reduce(s, { type: 'GO_HOME' })).toBe(s);
  });

  test('표에 없는 전이는 상태를 그대로 반환', () => {
    const s = at('HOME');
    expect(reduce(s, { type: 'CAUGHT' })).toBe(s);
    expect(reduce(s, { type: 'FOUND' })).toBe(s);
    expect(reduce(at('FIND'), { type: 'CAUGHT' })).toEqual(at('FIND'));
    expect(reduce(at('INTRO'), { type: 'NEXT_FRIEND', remaining: 1 })).toEqual(at('INTRO'));
  });

  test('OS가 XR을 강제 종료(QUIT)해도 홈으로 돌아가 이어서 놀기를 제안할 수 있다', () => {
    expect(reduce(at('REQUEST', { mode: 'ar' }), { type: 'QUIT' }).phase).toBe('HOME');
  });
});

describe('Task 17 보강: 선물 복구와 배치 중 2D 전환', () => {
  test('부팅 직후 받지 않은 선물이 있으면 HOME에서 REWARD_CHOICE로 이어진다', () => {
    expect(reduce(at('HOME'), { type: 'OPEN_REWARD' }).phase).toBe('REWARD_CHOICE');
    expect(reduce(at('GARDEN'), { type: 'OPEN_REWARD' }).phase).toBe('REWARD_CHOICE');
    const s = at('FIND');
    expect(reduce(s, { type: 'OPEN_REWARD' })).toBe(s);
  });
  test('AR_PLACEMENT에서 바로 2D로 전환하면 처음이면 INTRO, 재개면 FIND', () => {
    expect(reduce(at('AR_PLACEMENT', { mode: 'ar' }), { type: 'START_2D' })).toMatchObject({ phase: 'INTRO', mode: 'flat' });
    expect(reduce(at('AR_PLACEMENT', { mode: 'ar', resumeIsMidRun: true }), { type: 'START_2D' })).toMatchObject({ phase: 'FIND', mode: 'flat' });
  });
  test('배치를 기다리다 PAUSED된 뒤 2D로 전환해도 같은 규칙', () => {
    const paused = reduce(at('AR_PLACEMENT', { mode: 'ar' }), { type: 'PAUSE', reason: 'tracking' });
    expect(reduce(paused, { type: 'START_2D' })).toMatchObject({ phase: 'INTRO', mode: 'flat', returnState: null, pauseReason: null });
  });
});

describe('숨바꼭질 단계 (Task 9)', () => {
  test('홈 → 사냥 시작(AR 준비) → 숨기기 → 찾기 → 놀이 → 찾기 → 완료', () => {
    let s = at('HOME');
    s = reduce(s, { type: 'HUNT_START' });
    expect(s.phase).toBe('HUNT_HIDING');
    expect(s.mode).toBe('ar');
    s = reduce(s, { type: 'HUNT_SEEK' });
    expect(s.phase).toBe('HUNT_SEEKING');
    s = reduce(s, { type: 'HUNT_ENCOUNTER' });
    expect(s.phase).toBe('HUNT_ENCOUNTER');
    s = reduce(s, { type: 'HUNT_BACK_TO_SEEK' });
    expect(s.phase).toBe('HUNT_SEEKING');
    s = reduce(s, { type: 'HUNT_DONE' });
    expect(s.phase).toBe('HUNT_DONE');
  });
  test('GARDEN에서도 사냥을 시작할 수 있다', () => {
    expect(reduce(at('GARDEN'), { type: 'HUNT_START' }).phase).toBe('HUNT_HIDING');
  });
  test('순서에 맞지 않는 사냥 이벤트는 무시된다', () => {
    const h = at('HOME');
    expect(reduce(h, { type: 'HUNT_SEEK' })).toBe(h);
    expect(reduce(h, { type: 'HUNT_ENCOUNTER' })).toBe(h);
    const hiding = at('HUNT_HIDING', { mode: 'ar' });
    expect(reduce(hiding, { type: 'HUNT_ENCOUNTER' })).toBe(hiding);
    expect(reduce(hiding, { type: 'HUNT_DONE' })).toBe(hiding);
  });
  test('놀이 중(HUNT_*)에도 일시정지·재개·종료가 된다', () => {
    for (const phase of ['HUNT_HIDING', 'HUNT_SEEKING', 'HUNT_ENCOUNTER'] as const) {
      const playing = at(phase, { mode: 'ar' });
      const paused = reduce(playing, { type: 'PAUSE', reason: 'tracking' });
      expect(paused.phase).toBe('PAUSED');
      expect(reduce(paused, { type: 'RESUME', needsPlacement: false })).toEqual(playing);
      expect(reduce(playing, { type: 'QUIT' }).phase).toBe('HOME');
    }
  });
  test('HUNT_DONE 뒤: 선물이 있으면 REWARD_CHOICE, 없으면 GARDEN', () => {
    expect(reduce(at('HUNT_DONE'), { type: 'FINISH_SHOWN', hasPendingReward: true }).phase).toBe('REWARD_CHOICE');
    expect(reduce(at('HUNT_DONE'), { type: 'FINISH_SHOWN', hasPendingReward: false }).phase).toBe('GARDEN');
  });
  test('REWARD_CHOICE에서는 사냥을 새로 시작할 수 없다 (받지 않은 선물이 먼저)', () => {
    const r = at('REWARD_CHOICE');
    expect(reduce(r, { type: 'HUNT_START' })).toBe(r);
  });
  test('이미 사냥 중이면 HUNT_START는 무시', () => {
    const s = at('HUNT_SEEKING', { mode: 'ar' });
    expect(reduce(s, { type: 'HUNT_START' })).toBe(s);
  });
  test('다시 숨기기(HUNT_REHIDE): 찾는 중·놀이 중에서 숨기기로 돌아간다', () => {
    expect(reduce(at('HUNT_SEEKING', { mode: 'ar' }), { type: 'HUNT_REHIDE' }).phase).toBe('HUNT_HIDING');
    expect(reduce(at('HUNT_HIDING', { mode: 'ar' }), { type: 'HUNT_REHIDE' }).phase).toBe('HUNT_HIDING');
    const h = at('HOME');
    expect(reduce(h, { type: 'HUNT_REHIDE' })).toBe(h);
  });
});

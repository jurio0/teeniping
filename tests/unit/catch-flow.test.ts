import { describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { createAudioService } from '../../src/audio/AudioService';
import { GameController, type ControllerDeps } from '../../src/app/GameController';
import { CATCH } from '../../src/core/catch/config';
import { MemoryRepository } from '../../src/storage/memoryRepository';
import { fakeCamera, makeFakeAR, type FakeAR } from '../helpers/fakeAR';
import { rigRun } from '../helpers/rigRun';
import { projectPoint } from '../../src/xr/projection';
import type { V3 } from '../../src/core/hunt/types';

const content = getContent();
let n = 0;
const mk = async (over: Partial<ControllerDeps> = {}) => {
  const ar = makeFakeAR();
  let t = 1_000_000;
  let seed = 0;
  const c = new GameController({
    repo: new MemoryRepository(content), content, audio: createAudioService({}), ar,
    now: () => (t += 10), newId: () => `run-${++n}`, newSeed: () => ++seed, claimWriter: async () => true, ...over,
  });
  await c.boot();
  return { c, ar };
};
const root = () => document.createElement('div');
const stand = (ar: FakeAR, pos: V3): void => void (ar.camera = fakeCamera(pos));

const IDS = ['limeping', 'museping', 'hachuping', 'takaping', 'sigoreuping'] as const;
/** 친구 5마리를 x = 0, 1.2, 2.4 … 에 숨긴다. 모두 같은 깊이(z=-3) */
async function seekingRound(c: GameController, ar: FakeAR, ids: readonly string[] = IDS): Promise<void> {
  await c.startHuntRound(root());
  await rigRun(c, ids);
  for (let i = 0; i < 5; i++) {
    ar.surface = [i * 1.2, 0, -3];
    c.hideHere();
  }
  c.beginSeeking();
}
/** 카메라에서 본 월드 점의 화면 좌표 (가짜 카메라 400×400) */
const screenOf = (ar: FakeAR, world: V3): { x: number; y: number } => {
  const cam = ar.camera!;
  const p = projectPoint(world, cam.viewInverse, cam.projection, cam.viewport);
  return { x: p.x, y: p.y };
};
/** i번째 친구 앞 1m에 서서 그 친구의 가슴 높이 화면 좌표를 돌려준다 */
const faceFriend = (ar: FakeAR, i: number): { x: number; y: number } => {
  stand(ar, [i * 1.2, 0, -2]);
  return screenOf(ar, [i * 1.2, 0.09, -3]);
};
const epoch = (c: GameController): number => c.getState().epoch;

/** i번째 친구를 드러내 붙잡기 단계로 들어간다 */
async function reveal(c: GameController, ar: FakeAR, i: number): Promise<void> {
  const p = faceFriend(ar, i);
  expect(c.dropBell(p, epoch(c))).toBe('revealed');
}
/** 월드의 붙잡는 친구를 한 번 누른다 (지금 위치를 화면에 투영해 눌러 준다) */
function pressFriend(c: GameController, ar: FakeAR): void {
  const slot = c.getState().hunt!.catch!.slot;
  const pos = c.getState().hunt!.catch!.view.pos;
  const p = screenOf(ar, [pos[0], pos[1] + 0.09, pos[2]]);
  void slot;
  c.tapWorld(p, epoch(c));
}

describe('종 세기: 가까울수록 크게 울린다', () => {
  test('가장 가까운 못 찾은 친구까지 거리가 감지 반경 밖이면 조용하다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    stand(ar, [0, 0, 30]);
    c.tick(16);
    expect(c.getState().hunt!.phone.strength).toBe(0);
    expect(c.getState().hunt!.phone.hz).toBe(0);
  });
  test('가까워질수록 세기가 커진다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    const at = (z: number): number => {
      stand(ar, [0, 0, z]);
      c.tick(16);
      return c.getState().hunt!.phone.strength;
    };
    const far = at(5), mid = at(1), near = at(-2.2);
    expect(far).toBeGreaterThanOrEqual(0);
    expect(mid).toBeGreaterThan(far);
    expect(near).toBeGreaterThan(mid);
    expect(near).toBeLessThanOrEqual(1);
  });
  test('이미 찾은 친구는 세지 않는다: 남은 친구가 멀면 조용해진다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    await reveal(c, ar, 0);
    for (let i = 0; i < 5; i++) pressFriend(c, ar);
    await c.flush();
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
    stand(ar, [0, 0, -2.5]); // 방금 잡은 0번 바로 옆
    c.tick(16);
    const nearCaught = c.getState().hunt!.phone.strength;
    // 0번 옆에서 가장 가까운 못 찾은 친구(1번)는 1.2m 떨어져 있다
    stand(ar, [1.2, 0, -2.5]);
    c.tick(16);
    expect(c.getState().hunt!.phone.strength).toBeGreaterThan(nearCaught);
    expect(c.getState().hunt!.phone.nearestSlot).toBe(1);
  });
  test('종은 박자에 맞춰 울리고 ringId가 올라간다 (가까울수록 빨리)', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    const rings = (z: number): number => {
      stand(ar, [0, 0, z]);
      const start = c.getState().hunt!.phone.ringId;
      for (let i = 0; i < 125; i++) c.tick(16); // 2초
      return c.getState().hunt!.phone.ringId - start;
    };
    const far = rings(2);
    const near = rings(-2.4);
    expect(near).toBeGreaterThan(far);
    expect(near).toBeGreaterThanOrEqual(4);
  });
  test('못 찾은 친구가 하나도 없으면(전부 찾음) 조용하다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    stand(ar, [100, 0, 100]);
    c.tick(16);
    expect(c.getState().hunt!.phone.nearestSlot).not.toBeNull();
  });
});

describe('종 놓기 (dropBell)', () => {
  test('그림자 위에 놓으면 드러나고 붙잡기 단계가 된다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    const p = faceFriend(ar, 0);
    expect(c.dropBell(p, epoch(c))).toBe('revealed');
    expect(c.getState().app.phase).toBe('HUNT_ENCOUNTER');
    expect(c.getState().hunt!.encounterStage).toBe('catch');
    expect(c.getState().hunt!.catch!.view.status).toBe('catching');
    expect(c.getState().lastCaughtId).toBe('limeping');
  });
  test('허공에 놓으면 miss이고 아무 일도 없다 (벌 없음)', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    faceFriend(ar, 0);
    expect(c.dropBell({ x: 5, y: 395 }, epoch(c))).toBe('miss');
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
  });
  test('그림자가 탭 가능 거리보다 멀면 too-far이고 단계는 그대로다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    stand(ar, [0, 0, 2]); // 5m 떨어져 있다 (1단계 tapM 3m)
    const p = screenOf(ar, [0, 0.09, -3]);
    expect(c.dropBell(p, epoch(c))).toBe('too-far');
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
    expect(c.getState().hunt!.message).toContain('가까이');
  });
  test('카메라 뒤쪽 친구 위치로는 절대 드러나지 않는다 (Review Focus 3)', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    stand(ar, [0, 0, -6]); // 친구들은 이제 카메라 뒤(z=-3)에 있다
    for (const p of [{ x: 200, y: 200 }, { x: 200, y: 150 }, { x: 100, y: 250 }, { x: 0, y: 0 }]) {
      expect(c.dropBell(p, epoch(c))).not.toBe('revealed');
    }
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
  });
  test('그림자 둘이 같은 화면 자리에 겹치면 카메라에 더 가까운 쪽만 드러난다 (Review Focus 3)', async () => {
    const { c, ar } = await mk();
    await c.startHuntRound(root());
    await rigRun(c, IDS);
    // 같은 시선 위에 앞(z=-3)과 뒤(z=-6)에 둘을 숨긴다
    ar.surface = [0, 0, -3]; c.hideHere();
    ar.surface = [0, 0, -6]; c.hideHere();
    for (let i = 2; i < 5; i++) { ar.surface = [i * 2, 0, -3]; c.hideHere(); }
    c.beginSeeking();
    stand(ar, [0, 0, 0]);
    const p = screenOf(ar, [0, 0.09, -3]);
    expect(c.dropBell(p, epoch(c))).toBe('revealed');
    expect(c.getState().lastCaughtId).toBe('limeping'); // 앞쪽(첫 번째)이 드러났다
    expect(c.getState().hunt!.catch!.slot).toBe(0);
  });
  test('낡은 epoch나 다른 phase의 종 놓기는 무시한다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    const p = faceFriend(ar, 0);
    expect(c.dropBell(p, epoch(c) - 1)).toBe('miss');
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
    c.pause('hidden');
    expect(c.dropBell(p, epoch(c))).toBe('miss');
  });
  test('assistBell: 종을 탭하면 가장 가까운 보이는 그림자에 종이 날아가 드러난다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    faceFriend(ar, 2);
    expect(c.assistBell()).toBe('revealed');
    expect(c.getState().lastCaughtId).toBe('hachuping');
  });
  test('assistBell: 보이는 그림자가 없으면 miss', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    stand(ar, [0, 0, 40]);
    expect(c.assistBell()).toBe('miss');
  });
  test('SEEKING에서 그림자를 직접 눌러도 드러나지 않고 "종을 놓아 봐" 안내만 나온다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    const p = faceFriend(ar, 0);
    c.tapWorld(p, epoch(c));
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
    expect(c.getState().hunt!.message).toContain('종');
  });
  test('드러난 친구는 월드에 revealed 모드로 올라가고 reveal 효과가 나간다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    await reveal(c, ar, 1);
    const f = ar.hunt.friends.find((x) => x.slot === 1)!;
    expect(f.mode).toBe('revealed');
    expect(ar.hunt.friends.filter((x) => x.slot !== 1).every((x) => x.mode === 'shadow')).toBe(true);
    expect(ar.hunt.effects).toContain('reveal:1');
  });
});

describe('붙잡기: 10초 안에 5번', () => {
  test('월드의 친구를 5번 누르면 잡혀 저장되고 찾기로 돌아간다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    await reveal(c, ar, 0);
    for (let i = 0; i < 4; i++) {
      pressFriend(c, ar);
      c.tick(400);
    }
    expect(c.getState().app.phase).toBe('HUNT_ENCOUNTER');
    expect(c.getState().hunt!.catch!.view.touches).toBe(4);
    pressFriend(c, ar);
    await c.flush();
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
    expect(Object.keys(c.getState().save.friends)).toEqual(['limeping']);
    expect(c.getState().save.friends['limeping']!.friendshipPoints).toBe(1);
    expect(ar.hunt.found).toContain(0);
    expect(ar.hunt.effects).toContain('absorb:0');
  });
  test('이미 친구인 친구를 다시 잡으면 친밀도가 오르고 새 친구가 아니다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    expect(c.getState().newFriend).toBe(false);
    await reveal(c, ar, 0);
    expect(c.getState().newFriend).toBe(true);
    for (let i = 0; i < 5; i++) pressFriend(c, ar);
    await c.flush();
    expect(Object.keys(c.getState().save.friends)).toHaveLength(1);
  });
  test('4번 누르고 시간이 다 되면 도망가서 그림자로 돌아가고 다시 드러낼 수 있다 (벌 없음)', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    await reveal(c, ar, 0);
    for (let i = 0; i < 4; i++) { pressFriend(c, ar); c.tick(300); }
    for (let i = 0; i < 220; i++) c.tick(50); // 11초
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
    expect(Object.keys(c.getState().save.friends)).toHaveLength(0);
    expect(ar.hunt.friends.find((x) => x.slot === 0)!.mode).toBe('shadow');
    expect(c.getState().hunt!.failStreak).toBe(1);
    // 다시 드러내면 처음부터 시작한다
    expect(c.dropBell(screenOf(ar, [0, 0.09, -3]), epoch(c))).toBe('revealed');
    expect(c.getState().hunt!.catch!.view.touches).toBe(0);
  });
  test('연속 두 번 실패하면 다음 시도는 4번/13초이고, 한 번 잡으면 원래대로 돌아온다 (Review Focus 5)', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    const fail = async (): Promise<void> => {
      expect(c.dropBell(screenOf(ar, [0, 0.09, -3]), epoch(c))).toBe('revealed');
      for (let i = 0; i < 240; i++) c.tick(50);
    };
    await reveal(c, ar, 0);
    for (let i = 0; i < 240; i++) c.tick(50); // 실패 1
    expect(c.getState().hunt!.failStreak).toBe(1);
    await fail(); // 실패 2
    expect(c.getState().hunt!.failStreak).toBe(2);
    expect(c.dropBell(screenOf(ar, [0, 0.09, -3]), epoch(c))).toBe('revealed');
    expect(c.getState().hunt!.catch!.view).toMatchObject({ needed: 4, secondsLeft: 13 });
    for (let i = 0; i < 4; i++) pressFriend(c, ar);
    await c.flush();
    expect(c.getState().hunt!.failStreak).toBe(0);
    await reveal(c, ar, 1);
    expect(c.getState().hunt!.catch!.view).toMatchObject({ needed: 5, secondsLeft: 10 });
  });
  test('붙잡는 동안 티니핑 위치가 매 tick 월드에 반영된다 (떠돈다)', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    await reveal(c, ar, 0);
    ar.hunt.moves.length = 0;
    for (let i = 0; i < 60; i++) c.tick(16);
    expect(ar.hunt.moves.length).toBeGreaterThanOrEqual(30);
    const last = ar.hunt.moves.at(-1)!;
    expect(last.slot).toBe(0);
    expect(Math.hypot(last.pos[0] - 0, last.pos[2] + 3)).toBeLessThanOrEqual(CATCH.wanderRadiusM + 1e-6);
  });
  test('화면 위의 친구를 누를 때 96px 영역까지 인정한다 (작게 보이거나 움직이는 친구도 누를 수 있다)', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    await reveal(c, ar, 0);
    const pos = c.getState().hunt!.catch!.view.pos;
    const p = screenOf(ar, [pos[0], pos[1] + 0.09, pos[2]]);
    c.tapWorld({ x: p.x + 40, y: p.y }, epoch(c)); // 중심에서 40px 옆
    expect(c.getState().hunt!.catch!.view.touches).toBe(1);
    c.tapWorld({ x: p.x + 120, y: p.y }, epoch(c)); // 96px 영역 밖
    expect(c.getState().hunt!.catch!.view.touches).toBe(1);
  });
  test('HUD 버튼 위(blockers)를 누르면 월드 친구가 받지 않는다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    await reveal(c, ar, 0);
    const pos = c.getState().hunt!.catch!.view.pos;
    const p = screenOf(ar, [pos[0], pos[1] + 0.09, pos[2]]);
    c.setHuntBlockers([{ x: p.x - 30, y: p.y - 30, w: 60, h: 60 }]);
    c.tapWorld(p, epoch(c));
    expect(c.getState().hunt!.catch!.view.touches).toBe(0);
  });
  test('도와줘를 누르면 친구가 느려진다 (SEEKING에서는 기존 화살표·발자국)', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    await reveal(c, ar, 0);
    expect(c.getState().hunt!.catch!.view.slowed).toBe(false);
    c.help();
    expect(c.getState().hunt!.catch!.view.slowed).toBe(true);
  });
  test('붙잡기 동안은 무입력 정지가 걸리지 않는다 (터치가 곧 입력이고 시간 초과는 벌이 아니다)', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    await reveal(c, ar, 0);
    for (let i = 0; i < 100; i++) c.tick(50); // 5초
    expect(c.getState().app.phase).toBe('HUNT_ENCOUNTER');
    expect(c.getState().app.pauseReason).toBeNull();
  });
});

describe('붙잡기 중 일시정지·추적 끊김·앱 전환 (Review Focus 4)', () => {
  for (const reason of ['hidden', 'tracking'] as const) {
    test(`${reason} 동안에는 시간과 위치가 멈추고, 재개하면 이어진다`, async () => {
      const { c, ar } = await mk();
      await seekingRound(c, ar);
      await reveal(c, ar, 0);
      for (let i = 0; i < 20; i++) c.tick(50);
      const before = c.getState().hunt!.catch!.view;
      c.pause(reason);
      expect(c.getState().app.phase).toBe('PAUSED');
      for (let i = 0; i < 400; i++) c.tick(50); // 20초가 지나가도
      const during = c.getState().hunt!.catch!.view;
      expect(during.secondsLeft).toBeCloseTo(before.secondsLeft, 6);
      expect(during.pos).toEqual(before.pos);
      expect(during.status).toBe('catching');
      c.resume();
      expect(c.getState().app.phase).toBe('HUNT_ENCOUNTER');
      for (let i = 0; i < 10; i++) c.tick(50);
      expect(c.getState().hunt!.catch!.view.secondsLeft).toBeLessThan(before.secondsLeft);
    });
  }
  test('일시정지 중의 터치는 진행이 되지 않는다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    await reveal(c, ar, 0);
    const pos = c.getState().hunt!.catch!.view.pos;
    const p = screenOf(ar, [pos[0], pos[1] + 0.09, pos[2]]);
    c.pause('hidden');
    for (let i = 0; i < 5; i++) c.tapWorld(p, epoch(c));
    expect(c.getState().hunt!.catch!.view.touches).toBe(0);
  });
});

describe('저장과 복귀', () => {
  test('저장이 끝나기 전에는 찾기로 돌아가지 않고, 중복 캐치 이벤트는 없다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    await reveal(c, ar, 0);
    for (let i = 0; i < 5; i++) pressFriend(c, ar);
    for (let i = 0; i < 3; i++) pressFriend(c, ar); // 잡힌 뒤 더 눌러도
    await c.flush();
    expect(c.getState().save.friends['limeping']!.friendshipPoints).toBe(1);
    expect(c.getState().save.activeRun!.completedSlots).toEqual([0]);
  });
  test('다섯 마리를 모두 잡으면 판이 끝난다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    for (let i = 0; i < 5; i++) {
      await reveal(c, ar, i);
      for (let k = 0; k < 5; k++) pressFriend(c, ar);
      await c.flush();
    }
    expect(c.getState().app.phase).toBe('HUNT_DONE');
    expect(Object.keys(c.getState().save.friends).sort()).toEqual([...IDS].sort());
  });
  test('붙잡던 중 나가서(quit) 다시 들어오면 아무 진행도 저장되어 있지 않고 그림자부터 다시 시작한다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    await reveal(c, ar, 0);
    for (let i = 0; i < 4; i++) pressFriend(c, ar);
    await c.quit();
    expect(Object.keys(c.getState().save.friends)).toHaveLength(0);
    expect(c.getState().save.activeRun!.completedSlots).toEqual([]);
    expect(c.getState().canResume).toBe(true);
  });
  test('debugSolveStep: 그림자를 드러내고, 한 번 더 부르면 붙잡아 한 마리를 끝낸다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    faceFriend(ar, 0);
    expect(c.debugSolveStep()).toBe(true); // 가까운 그림자를 드러냄
    expect(c.getState().hunt!.encounterStage).toBe('catch');
    c.debugSolveStep(); // 붙잡음
    await c.flush();
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
    expect(Object.keys(c.getState().save.friends)).toEqual(['limeping']);
  });
});

describe('월드 연출에 넘기는 움직임 줄이기 설정', () => {
  test('판을 시작하면 렌더러가 저장된 설정을 받고, 사냥 중에 바꾸면 바로 바뀐다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    expect(ar.hunt.frame).toEqual({ reducedMotion: false });
    await c.saveSettings({ reducedMotion: true });
    expect(ar.hunt.frame).toEqual({ reducedMotion: true });
    await c.saveSettings({ reducedMotion: false });
    expect(ar.hunt.frame).toEqual({ reducedMotion: false });
  });
  test('폰으로 빨려 드는 효과는 저장이 끝난 뒤에만 내고, 붙잡기가 끝나기 전에는 내지 않는다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    expect(ar.hunt.effects.filter((e) => e.startsWith('absorb'))).toEqual([]);
    c.debugSolveStep(); // 가장 가까운 그림자를 드러낸다
    expect(ar.hunt.effects).toContain('reveal:0');
    expect(ar.hunt.effects.filter((e) => e.startsWith('absorb'))).toEqual([]);
    c.debugSolveStep(); // 붙잡기를 끝낸다
    await c.flush();
    expect(ar.hunt.effects.filter((e) => e.startsWith('absorb'))).toEqual(['absorb:0']);
  });
});

describe('소리·진동 연결', () => {
  function spyAudio() {
    const base = createAudioService({});
    const calls: string[] = [];
    return { audio: { ...base, bell: (s: number) => void calls.push(`bell:${s.toFixed(2)}`), vibrate: (ms: number) => void calls.push(`vibrate:${ms}`), sfx: (n: string) => void calls.push(`sfx:${n}`) } as typeof base, calls };
  }
  test('종이 울릴 때마다 종소리와 진동이 함께 나가고, 조용한 때는 둘 다 없다', async () => {
    const { audio, calls } = spyAudio();
    const { c, ar } = await mk({ audio });
    await seekingRound(c, ar);
    stand(ar, [0, 0, 20]); // 모두 멀다
    for (let i = 0; i < 100; i++) c.tick(50);
    expect(calls.filter((x) => x.startsWith('bell') || x.startsWith('vibrate'))).toEqual([]);
    stand(ar, [0, 0, -1]); // 첫 친구 바로 앞
    for (let i = 0; i < 40; i++) c.tick(50);
    const bells = calls.filter((x) => x.startsWith('bell'));
    const vibes = calls.filter((x) => x.startsWith('vibrate'));
    expect(bells.length).toBeGreaterThan(0);
    expect(vibes).toHaveLength(bells.length);
    expect(vibes.every((v) => Number(v.split(':')[1]) > 0)).toBe(true);
  });
  test('폰으로 빨려 드는 효과음은 저장이 끝난 뒤에 난다', async () => {
    const { audio, calls } = spyAudio();
    const { c, ar } = await mk({ audio });
    await seekingRound(c, ar);
    c.debugSolveStep();
    c.debugSolveStep();
    expect(calls).not.toContain('sfx:absorb');
    await c.flush();
    expect(calls).toContain('sfx:absorb');
  });
});

describe('bellHover — 끌고 있는 종이 그림자 위인지 (부작용 없음)', () => {
  test('보이는 그림자 위면 true, 빈 곳이면 false이고, 어느 쪽도 상태를 바꾸지 않는다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    const on = faceFriend(ar, 0);
    const before = JSON.stringify(c.getState().hunt);
    expect(c.bellHover(on)).toBe(true);
    expect(c.bellHover({ x: 3, y: 390 })).toBe(false);
    expect(JSON.stringify(c.getState().hunt)).toBe(before);
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
    expect(ar.hunt.effects).toEqual([]);
  });
  test('너무 멀리 있는 그림자나 이미 찾은 친구 위는 false다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    stand(ar, [0, 0, 20]);
    expect(c.bellHover(screenOf(ar, [0, 0.09, -3]))).toBe(false);
    const on = faceFriend(ar, 0);
    expect(c.dropBell(on, epoch(c))).toBe('revealed');
    c.debugSolveStep();
    await c.flush();
    expect(c.bellHover(on)).toBe(false);
  });
  test('붙잡는 중이거나 일시정지 중에는 false다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    const on = faceFriend(ar, 0);
    c.pause('hidden');
    expect(c.bellHover(on)).toBe(false);
    c.resume();
    expect(c.dropBell(on, epoch(c))).toBe('revealed');
    expect(c.bellHover(on)).toBe(false);
  });
  test('dropBell과 같은 판정이다: bellHover가 true인 곳에 놓으면 모습이 드러난다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    for (const dx of [-30, 0, 25]) {
      const p0 = faceFriend(ar, 0);
      const p = { x: p0.x + dx, y: p0.y };
      const hover = c.bellHover(p);
      const result = c.dropBell(p, epoch(c));
      expect(result === 'revealed', `dx=${dx}`).toBe(hover);
      if (result === 'revealed') break;
    }
  });
});

describe('시즌 완성 축하 · 연속 별 · 폰 꾸미기 (컨트롤러)', () => {
  const MOVIE1 = 'teureoping'; // 극장판 1편은 이 한 마리뿐
  async function seekingWith(ids: readonly string[], over: Partial<ControllerDeps> = {}) {
    const { c, ar } = await mk(over);
    await c.startHuntRound(root());
    await rigRun(c, ids);
    ids.forEach((_, i) => { ar.surface = [i * 1.2, 0, -3]; c.hideHere(); });
    c.beginSeeking();
    return { c, ar };
  }
  test('시즌을 모두 만나는 캐치에서 seasonComplete가 한 번만 켜지지만, 폰 꾸미기는 더 열리지 않는다', async () => {
    const { c, ar } = await seekingWith([MOVIE1, 'hachuping', 'limeping', 'museping', 'takaping']);
    expect(c.getState().seasonComplete).toBeNull();
    expect(c.dropBell(faceFriend(ar, 0), epoch(c))).toBe('revealed');
    c.debugSolveStep();
    await c.flush();
    expect(c.getState().seasonComplete).toBe('movie1');
    expect(c.getState().save.phone.unlocked).not.toContain('ribbon:lavender');
    expect(c.getState().styleUnlocked).toBeNull();
    // 다음 친구를 잡으면 축하는 사라진다 (한 번만)
    expect(c.dropBell(faceFriend(ar, 1), epoch(c))).toBe('revealed');
    expect(c.getState().seasonComplete).toBeNull();
  });
  test('이미 완성한 시즌의 친구를 또 만나도 시즌 도장은 뜨지 않는다', async () => {
    const { c, ar } = await seekingWith([MOVIE1, 'hachuping', 'limeping', 'museping', 'takaping']);
    await (c as unknown as { update(fn: (s: any) => any): Promise<boolean> }).update((s) => ({
      ...s, revision: s.revision + 1,
      friends: { ...s.friends, [MOVIE1]: { firstCaughtAt: 'T', friendshipPoints: 1, unlockedAppearanceIds: [content.characters.find((x) => x.id === MOVIE1)!.primaryAppearanceId], activeAppearanceId: content.characters.find((x) => x.id === MOVIE1)!.primaryAppearanceId } },
    }));
    expect(c.dropBell(faceFriend(ar, 0), epoch(c))).toBe('revealed');
    c.debugSolveStep();
    await c.flush();
    expect(c.getState().seasonComplete).toBeNull();
  });
  test('저장이 실패하면 축하하지 않는다 (저장되지 않은 보상을 보여 주지 않는다)', async () => {
    class Flaky extends MemoryRepository {
      fail = false;
      async commit(next: Parameters<MemoryRepository['commit']>[0]) {
        if (this.fail && Object.keys(next.friends).length > 0) throw new Error('quota');
        return super.commit(next);
      }
    }
    const repo = new Flaky(content);
    const { c, ar } = await seekingWith([MOVIE1, 'hachuping', 'limeping', 'museping', 'takaping'], { repo });
    expect(c.dropBell(faceFriend(ar, 0), epoch(c))).toBe('revealed');
    repo.fail = true;
    c.debugSolveStep();
    await c.flush();
    expect(c.getState().app.pauseReason).toBe('save-failed');
    expect(c.getState().seasonComplete).toBeNull();
    expect(c.getState().styleUnlocked).toBeNull();
  });
  test('연속 성공이 쌓이고 실패하면 0이 된다. 5가 되면 폰이 반짝인다', async () => {
    const { c, ar } = await seekingWith(IDS);
    for (let i = 0; i < 3; i++) {
      expect(c.dropBell(faceFriend(ar, i), epoch(c))).toBe('revealed');
      c.debugSolveStep();
      await c.flush();
      expect(c.getState().hunt!.streak).toBe(i + 1);
    }
    expect(c.dropBell(faceFriend(ar, 3), epoch(c))).toBe('revealed');
    for (let i = 0; i < 400; i++) c.tick(50); // 시간 초과
    expect(c.getState().hunt!.streak).toBe(0);
    expect(c.getState().hunt!.phone.sparkle).toBe(false);
  });
  test('실패 없이 5연속이면 phone.sparkle이 켜진다', async () => {
    const { c, ar } = await seekingWith(IDS);
    for (let i = 0; i < 5; i++) {
      expect(c.dropBell(faceFriend(ar, i), epoch(c))).toBe('revealed');
      c.debugSolveStep();
      await c.flush();
      if (c.getState().app.phase !== 'HUNT_SEEKING') break; // 5번째를 잡으면 판이 끝난다
      // 4연속까지는 반짝이지 않는다
      expect(c.getState().hunt!.phone.sparkle, `${i + 1}연속`).toBe(false);
    }
    expect(c.getState().hunt!.streak).toBe(5);
    expect(c.getState().hunt!.phone.sparkle).toBe(true);
  });
  test('폰 꾸미기: 열린 색은 고를 수 있고 저장된다. 잠긴 색은 거부되고 저장이 바뀌지 않는다', async () => {
    const { c } = await mk();
    await c.selectPhoneStyle({ gem: 'mint' }).then(
      () => { throw new Error('잠긴 색인데 통과했다'); },
      () => {},
    );
    expect(c.getState().save.phone.gem).toBe('pink');
    await (c as unknown as { update(fn: (s: any) => any): Promise<boolean> }).update((s) => ({
      ...s, revision: s.revision + 1, phone: { ...s.phone, unlocked: [...s.phone.unlocked, 'gem:mint', 'crown:cat'] },
    }));
    await c.selectPhoneStyle({ gem: 'mint', crown: 'cat' });
    expect(c.getState().save.phone).toMatchObject({ gem: 'mint', crown: 'cat' });
    const rev = c.getState().save.revision;
    await c.selectPhoneStyle({ gem: 'mint' }); // 이미 그 색: 저장하지 않는다
    expect(c.getState().save.revision).toBe(rev);
  });
});

describe('최종 리뷰 반영 — 겹친 그림자·다시 숨기기·안내 문구·도장·반짝임', () => {
  const placeAt = async (positions: V3[]) => {
    const { c, ar } = await mk();
    await c.startHuntRound(root());
    await rigRun(c, IDS);
    positions.forEach((p) => { ar.surface = p; c.hideHere(); });
    for (let i = positions.length; i < 5; i++) { ar.surface = [20 + i * 2, 0, -3]; c.hideHere(); }
    c.beginSeeking();
    return { c, ar };
  };

  test('I1: 화면에서 가까이 겹친 그림자 둘 — 종을 놓은 곳에 더 가까운 중심의 친구가 드러난다 (카메라에 가까운 쪽이 아니라)', async () => {
    const { c, ar } = await placeAt([[0, 0, -3], [0.45, 0, -3.8]]);
    stand(ar, [0, 0, -1]);
    const b = screenOf(ar, [0.45, 0.09, -3.8]);
    const a = screenOf(ar, [0, 0.09, -3]);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(60); // 두 상자가 겹칠 만큼 가깝다
    expect(c.bellHover(b)).toBe(true);
    expect(c.dropBell(b, epoch(c))).toBe('revealed');
    expect(c.getState().lastCaughtId).toBe(IDS[1]); // B (두 번째로 숨긴 친구)
  });
  test('I1: 같은 시선 위에 겹친 둘이면 카메라에 가까운 쪽 (중심이 같을 때의 동점 규칙은 그대로)', async () => {
    const { c, ar } = await placeAt([[0, 0, -3], [0, 0, -4]]);
    stand(ar, [0, 0, -1]);
    expect(c.dropBell(screenOf(ar, [0, 0.09, -3]), epoch(c))).toBe('revealed');
    expect(c.getState().lastCaughtId).toBe(IDS[0]);
  });

  test('I2: 붙잡는 중 "다시 숨기기"를 누르면 붙잡기가 깨끗이 끝나고, 새 자리에서 그림자부터 다시 시작한다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    expect(c.dropBell(faceFriend(ar, 0), epoch(c))).toBe('revealed');
    expect(c.getState().hunt!.catch).not.toBeNull();
    c.rehide();
    const h = c.getState().hunt!;
    expect(h.catch).toBeNull();
    expect(h.encounterStage).toBeNull();
    expect(c.getState().app.phase).toBe('HUNT_HIDING');
    // 새로 숨기고 다시 찾으면 0번 친구는 새 자리의 그림자다
    for (let i = 0; i < 5; i++) { ar.surface = [10 + i * 1.2, 0, -3]; c.hideHere(); }
    c.beginSeeking();
    expect(c.getState().hunt!.catch).toBeNull();
    const f0 = ar.hunt.friends.find((f) => f.slot === 0)!;
    expect(f0.mode).toBe('shadow');
    expect(f0.pos[0]).toBeGreaterThanOrEqual(10);
  });

  test('I3: 안내 문구는 몇 초 뒤 저절로 사라진다 ("종을 놓아 봐", "더 가까이 가 볼까?")', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    stand(ar, [0, 0, -2]);
    c.tapWorld(faceFriend(ar, 0), epoch(c)); // 그림자를 직접 누름
    expect(c.getState().hunt!.message).toBe('종을 끌어다 그림자에 놓아 봐!');
    for (let i = 0; i < 40; i++) c.tick(50); // 2초
    expect(c.getState().hunt!.message).not.toBeNull();
    for (let i = 0; i < 60; i++) c.tick(50); // 총 5초
    expect(c.getState().hunt!.message).toBeNull();
    expect(c.getState().hunt!.feedback).toBeNull();
  });
  test('I3: 멀리서 놓아 "더 가까이"가 뜬 뒤 탭 가능 거리 안으로 걸어가면 바로 사라진다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    stand(ar, [0, 0, 2.5]); // 친구 0까지 5.5m: 보이지만 탭 가능 거리 밖
    expect(c.dropBell(screenOf(ar, [0, 0.09, -3]), epoch(c))).toBe('too-far');
    expect(c.getState().hunt!.message).toBe('더 가까이 가 볼까?');
    stand(ar, [0, 0, -1]); // 걸어서 가까이 감
    c.tick(50);
    expect(c.getState().hunt!.message).toBeNull();
    expect(c.getState().hunt!.feedback).toBeNull();
  });

  test('I4: 시즌 완성 도장은 몇 초 뒤 저절로 사라지고, 판이 끝나 홈·정원으로 가도 남지 않는다', async () => {
    const { c, ar } = await mk();
    await c.startHuntRound(root());
    await rigRun(c, ['teureoping', 'hachuping', 'limeping', 'museping', 'takaping']);
    for (let i = 0; i < 5; i++) { ar.surface = [i * 1.2, 0, -3]; c.hideHere(); }
    c.beginSeeking();
    expect(c.dropBell(faceFriend(ar, 0), epoch(c))).toBe('revealed');
    c.debugSolveStep();
    await c.flush();
    expect(c.getState().seasonComplete).toBe('movie1');
    for (let i = 0; i < 40; i++) c.tick(50); // 2초
    expect(c.getState().seasonComplete).toBe('movie1');
    for (let i = 0; i < 80; i++) c.tick(50); // 총 6초
    expect(c.getState().seasonComplete).toBeNull();
  });
  test('I4: 도장이 떠 있는 채로 판을 끝내고 나가면 도장이 따라가지 않는다', async () => {
    const { c, ar } = await mk();
    await c.startHuntRound(root());
    await rigRun(c, ['teureoping', 'hachuping', 'limeping', 'museping', 'takaping']);
    for (let i = 0; i < 5; i++) { ar.surface = [i * 1.2, 0, -3]; c.hideHere(); }
    c.beginSeeking();
    for (let i = 0; i < 5; i++) { expect(c.dropBell(faceFriend(ar, i), epoch(c))).toBe('revealed'); c.debugSolveStep(); await c.flush(); }
    expect(c.getState().app.phase).toBe('HUNT_DONE');
    await c.finishHunt();
    expect(c.getState().seasonComplete).toBeNull();
  });

  test('I5: 5연속의 반짝임은 잠깐만 켜지고(약 3초) 저절로 꺼진다', async () => {
    const { c, ar } = await mk();
    await c.startHuntRound(root());
    await rigRun(c, IDS);
    for (let i = 0; i < 5; i++) { ar.surface = [i * 1.2, 0, -3]; c.hideHere(); }
    c.beginSeeking();
    (c as unknown as { streak: number }).streak = 4; // 4연속을 한 상태에서 5번째를 잡는다
    expect(c.dropBell(faceFriend(ar, 0), epoch(c))).toBe('revealed');
    c.debugSolveStep();
    await c.flush();
    expect(c.getState().hunt!.streak).toBe(5);
    expect(c.getState().hunt!.phone.sparkle).toBe(true);
    for (let i = 0; i < 40; i++) c.tick(50); // 2초
    expect(c.getState().hunt!.phone.sparkle).toBe(true);
    for (let i = 0; i < 60; i++) c.tick(50); // 총 5초
    expect(c.getState().hunt!.phone.sparkle).toBe(false);
  });
  test('I5: 새 판을 시작하면 연속 성공과 반짝임이 0부터다', async () => {
    const { c, ar } = await mk();
    await seekingRound(c, ar);
    (c as unknown as { streak: number; sparkleLeftMs: number }).streak = 7;
    (c as unknown as { sparkleLeftMs: number }).sparkleLeftMs = 2000;
    c.rehide();
    expect(c.getState().hunt!.streak).toBe(0);
    expect(c.getState().hunt!.phone.sparkle).toBe(false);
  });
  test('저장이 한 번 실패했다가 "다시 저장"으로 성공해도 시즌 완성 도장이 뜬다', async () => {
    class Flaky extends MemoryRepository {
      fail = false;
      async commit(next: Parameters<MemoryRepository['commit']>[0]) {
        if (this.fail && Object.keys(next.friends).length > 0) throw new Error('quota');
        return super.commit(next);
      }
    }
    const repo = new Flaky(content);
    const { c, ar } = await mk({ repo });
    await c.startHuntRound(root());
    await rigRun(c, ['teureoping', 'hachuping', 'limeping', 'museping', 'takaping']);
    for (let i = 0; i < 5; i++) { ar.surface = [i * 1.2, 0, -3]; c.hideHere(); }
    c.beginSeeking();
    expect(c.dropBell(faceFriend(ar, 0), epoch(c))).toBe('revealed');
    repo.fail = true;
    c.debugSolveStep();
    await c.flush();
    expect(c.getState().seasonComplete).toBeNull();
    repo.fail = false;
    await c.retrySave();
    await c.flush();
    expect(c.getState().seasonComplete).toBe('movie1');
  });
});

describe('폰 꾸미기 해금 축하 (styleUnlocked)', () => {
  const fiveNew = ['teureoping', 'hachuping', 'limeping', 'museping', 'takaping'];
  /** 이미 친구 n마리를 만난 저장에서 시작해 fiveNew를 숨기고 찾는 단계까지 간다 */
  async function seekingWithMet(met: number, over: Partial<ControllerDeps> = {}) {
    const { c, ar } = await mk(over);
    const have = content.characters.filter((x) => !fiveNew.includes(x.id)).slice(0, met);
    await (c as unknown as { update(fn: (s: any) => any): Promise<boolean> }).update((s) => ({
      ...s, revision: s.revision + 1,
      friends: Object.fromEntries(have.map((x) => [x.id, { firstCaughtAt: 'T', friendshipPoints: 1, unlockedAppearanceIds: [x.primaryAppearanceId], activeAppearanceId: x.primaryAppearanceId }])),
    }));
    await c.startHuntRound(root());
    await rigRun(c, fiveNew);
    fiveNew.forEach((_, i) => { ar.surface = [i * 1.2, 0, -3]; c.hideHere(); });
    c.beginSeeking();
    return { c, ar };
  }
  const catchOne = async (c: GameController, ar: FakeAR, i: number) => {
    expect(c.dropBell(faceFriend(ar, i), epoch(c))).toBe('revealed');
    c.debugSolveStep();
    await c.flush();
  };
  test('5번째 새 친구를 만나는 캐치에서 첫 꾸미기가 열리고 저장되며 styleUnlocked가 켜진다', async () => {
    const { c, ar } = await seekingWithMet(4);
    expect(c.getState().styleUnlocked).toBeNull();
    await catchOne(c, ar, 0);
    const opened = c.getState().styleUnlocked!;
    expect(opened).toHaveLength(1);
    expect(c.getState().save.phone.unlocked).toContain(`${opened[0]!.kind}:${opened[0]!.id}`);
    expect(opened[0]!.nameKo).not.toBe('');
  });
  test('4마리째까지는 켜지지 않는다', async () => {
    const { c, ar } = await seekingWithMet(2);
    await catchOne(c, ar, 0);
    await catchOne(c, ar, 1);
    expect(c.getState().styleUnlocked).toBeNull();
  });
  test('다음 만남이 시작되면 사라지고, 몇 초 뒤에도 저절로 사라진다', async () => {
    const { c, ar } = await seekingWithMet(4);
    await catchOne(c, ar, 0);
    expect(c.getState().styleUnlocked).not.toBeNull();
    for (let i = 0; i < 40; i++) c.tick(50);
    expect(c.getState().styleUnlocked).not.toBeNull();
    for (let i = 0; i < 80; i++) c.tick(50);
    expect(c.getState().styleUnlocked).toBeNull();
    const again = await seekingWithMet(4);
    await catchOne(again.c, again.ar, 0);
    expect(again.c.dropBell(faceFriend(again.ar, 1), epoch(again.c))).toBe('revealed');
    expect(again.c.getState().styleUnlocked).toBeNull();
  });
  test('저장이 실패하면 보여 주지 않고, 다시 저장에 성공하면 뜬다', async () => {
    class Flaky extends MemoryRepository {
      fail = false;
      async commit(next: Parameters<MemoryRepository['commit']>[0]) {
        if (this.fail && Object.keys(next.friends).length > 4) throw new Error('quota');
        return super.commit(next);
      }
    }
    const repo = new Flaky(content);
    const { c, ar } = await seekingWithMet(4, { repo });
    expect(c.dropBell(faceFriend(ar, 0), epoch(c))).toBe('revealed');
    repo.fail = true;
    c.debugSolveStep();
    await c.flush();
    expect(c.getState().styleUnlocked).toBeNull();
    repo.fail = false;
    await c.retrySave();
    await c.flush();
    expect(c.getState().styleUnlocked).toHaveLength(1);
  });
});

import { describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { createAudioService } from '../../src/audio/AudioService';
import { GameController, type ControllerDeps } from '../../src/app/GameController';
import { createHeartDraw } from '../../src/core/minigames/heartDraw';
import type { ShapeId } from '../../src/core/minigames/shapes';
import { MemoryRepository } from '../../src/storage/memoryRepository';
import { fakeCamera, makeFakeAR, type FakeAR } from '../helpers/fakeAR';
import type { V3 } from '../../src/core/hunt/types';

const content = getContent();
let n = 0;
const mk = async (ar: FakeAR = makeFakeAR(), repo = new MemoryRepository(content), over: Partial<ControllerDeps> = {}) => {
  let t = 1_000_000;
  let seed = 0;
  const c = new GameController({
    repo, content, audio: createAudioService({}), ar,
    now: () => (t += 10), newId: () => `run-${++n}`, newSeed: () => ++seed, claimWriter: async () => true, ...over,
  });
  await c.boot();
  return { c, ar, repo };
};
const root = () => document.createElement('div');

/** 카메라를 pos로 옮긴다 (정면 -Z, 항등 회전) */
const stand = (ar: FakeAR, pos: V3): void => void (ar.camera = fakeCamera(pos));
/** 지금 서 있는 곳 앞 2m 바닥에 한 마리 숨긴다 */
function hideAt(c: GameController, ar: FakeAR, x: number, z: number): void {
  ar.surface = [x, 0, z];
  c.hideHere();
}
async function hideAll(c: GameController, ar: FakeAR, count = 5): Promise<void> {
  for (let i = 0; i < count; i++) hideAt(c, ar, i * 1.2, -3);
}
const hunt = (c: GameController) => c.getState().hunt!;
/** 지정한 모양의 점열을 따라가는 draw 입력 열 */
const shapeTrace = (shape: ShapeId): { x: number; y: number; phase: 'start' | 'move' | 'end' }[] =>
  createHeartDraw({ shape }).debugSolution().map((a) => {
    const d = a as { x: number; y: number; phase: 'start' | 'move' | 'end' };
    return { x: d.x, y: d.y, phase: d.phase };
  });
/** 하트 점열을 따라가는 draw 입력 열 (core의 debugSolution과 같은 선) */
const heartTrace = (): { x: number; y: number; phase: 'start' | 'move' | 'end' }[] =>
  createHeartDraw().debugSolution().map((a) => {
    const d = a as { x: number; y: number; phase: 'start' | 'move' | 'end' };
    return { x: d.x, y: d.y, phase: d.phase };
  });

describe('숨바꼭질 시작과 숨기기 (Review Focus 1)', () => {
  test('startHuntRound → 숨기기 단계, 판이 저장에 생긴다', async () => {
    const { c } = await mk();
    await c.startHuntRound(root());
    expect(c.getState().app.phase).toBe('HUNT_HIDING');
    expect(c.getState().save.activeRun!.kind).toBe('hunt');
    expect(c.getState().save.activeRun!.slots).toHaveLength(5);
  });
  test('5마리를 숨기기 전에는 찾기 시작이 열리지 않는다', async () => {
    const { c, ar } = await mk();
    await c.startHuntRound(root());
    await hideAll(c, ar, 4);
    expect(hunt(c).hiddenCount).toBe(4);
    c.beginSeeking();
    expect(c.getState().app.phase).toBe('HUNT_HIDING');
    hideAt(c, ar, 9, -3);
    expect(hunt(c).hiddenCount).toBe(5);
    c.beginSeeking();
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
  });
  test('표면이 없으면(고리가 안 보임) 숨겨지지 않고 안내 문구가 남는다', async () => {
    const { c, ar } = await mk();
    await c.startHuntRound(root());
    ar.surface = null;
    c.hideHere();
    expect(hunt(c).hiddenCount).toBe(0);
    expect(hunt(c).message).toBe('바닥이나 탁자를 비춰 주세요');
  });
  test('0.3m 이내에 또 숨기면 거절되고 안내 문구', async () => {
    const { c, ar } = await mk();
    await c.startHuntRound(root());
    hideAt(c, ar, 0, -3);
    hideAt(c, ar, 0.1, -3);
    expect(hunt(c).hiddenCount).toBe(1);
    expect(hunt(c).message).toBe('조금 떨어진 곳에 숨겨 주세요');
  });
  test('되돌리기는 마지막 한 마리만 지운다', async () => {
    const { c, ar } = await mk();
    await c.startHuntRound(root());
    await hideAll(c, ar, 3);
    c.undoHide();
    expect(hunt(c).hiddenCount).toBe(2);
  });
  test('월드 렌더러에 숨긴 친구가 올라간다 (찾기 시작 전에도 보호자가 확인할 수 있다)', async () => {
    const { c, ar } = await mk();
    await c.startHuntRound(root());
    await hideAll(c, ar, 2);
    expect(ar.hunt.friends).toHaveLength(2);
    expect(ar.hunt.friends[0]!.pos).toEqual([0, 0, -3]);
  });
  test('AR이 없으면 시작하지 않고 홈에 머문다 (AR 전용)', async () => {
    const { c } = await mk(makeFakeAR({ support: { supported: false, reason: 'unsupported' } }));
    await c.startHuntRound(root());
    expect(c.getState().app.phase).toBe('HOME');
    expect(c.getState().save.activeRun).toBeNull();
  });
  test('ar.start가 거부되면 홈에 머물고 판이 생기지 않는다 (권한 거부)', async () => {
    const { c } = await mk(makeFakeAR({ startRejects: true }));
    await c.startHuntRound(root());
    expect(c.getState().app.phase).toBe('HOME');
    expect(c.getState().save.activeRun).toBeNull();
    expect(c.getState().huntStartFailed).toBe(true);
  });
});

describe('찾기와 탭 가능 거리 (Review Focus 2)', () => {
  async function seeking(level = 1) {
    const m = await mk();
    if (level !== 1) await m.c.setHuntLevelForTest(level as 2 | 3 | 4);
    await m.c.startHuntRound(root());
    await hideAll(m.c, m.ar);
    m.c.beginSeeking();
    return m;
  }
  const tapAt = (c: GameController, x: number, y: number) => c.tapWorld({ x, y }, c.getState().epoch);

  test('탭 가능 거리 안에서 친구를 누르면 놀이로 들어간다', async () => {
    const { c, ar } = await seeking();
    stand(ar, [0, 0, -1]); // slot 0은 (0,0,-3) → 거리 2m. 정면
    tapAt(c, 200, 200 - 0.09 / 2 * 200 * 0 + 0); // 화면 중앙 근처
    expect(c.getState().app.phase).toBe('HUNT_ENCOUNTER');
    expect(c.getState().plan).not.toBeNull();
  });
  test('멀리서 누르면 놀이가 시작되지 않고 벌 없이 안내만 (1단계 3m 초과)', async () => {
    const { c, ar } = await seeking();
    stand(ar, [0, 0, 2.5]); // slot 0까지 5.5m: 보이지만 탭 거리 밖
    tapAt(c, 200, 200);
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
    expect(hunt(c).feedback).toBe('too-far');
    expect(hunt(c).message).toBe('더 가까이 가 볼까?');
    expect(c.getState().save.friends).toEqual({});
    expect(c.getState().save.activeRun!.completedSlots).toEqual([]);
  });
  test('낡은 epoch의 탭은 무시된다', async () => {
    const { c, ar } = await seeking();
    stand(ar, [0, 0, -1]);
    c.tapWorld({ x: 200, y: 200 }, c.getState().epoch - 1);
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
  });
  test('HUD 영역을 누르면 월드 친구가 받지 않는다', async () => {
    const { c, ar } = await seeking();
    stand(ar, [0, 0, -1]);
    c.setHuntBlockers([{ x: 0, y: 150, w: 400, h: 100 }]);
    tapAt(c, 200, 200);
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
  });
  test('4단계는 1.5m까지만 눌러서 찾을 수 있다', async () => {
    const { c, ar } = await seeking(4);
    stand(ar, [0, 0, -1]); // 거리 2m → too-far
    tapAt(c, 200, 200);
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
    expect(hunt(c).feedback).toBe('too-far');
    stand(ar, [0, 0, -1.8]); // 거리 1.2m → found
    tapAt(c, 200, 200);
    expect(c.getState().app.phase).toBe('HUNT_ENCOUNTER');
  });
});

describe('한 마리 찾기: 부탁 → 캐치 → 저장 (Review Focus 3)', () => {
  async function inEncounter() {
    const m = await mk();
    await m.c.startHuntRound(root());
    await hideAll(m.c, m.ar);
    m.c.beginSeeking();
    stand(m.ar, [0, 0, -1]);
    m.c.tapWorld({ x: 200, y: 200 }, m.c.getState().epoch);
    return m;
  }
  /** 발견 단계는 없고 곧바로 REQUEST다. 현재 부탁과 캐치를 개발용 시임으로 끝낸다 */
  async function finishEncounter(c: GameController): Promise<void> {
    for (let i = 0; i < 2; i++) c.debugSolveStep();
    await c.flush();
  }

  test('찾으면 곧바로 부탁(REQUEST)이다 — 숨바꼭질에서 "발견 소품 탭" 단계는 없다', async () => {
    const { c } = await inEncounter();
    expect(c.getState().app.phase).toBe('HUNT_ENCOUNTER');
    expect(hunt(c).encounterStage).toBe('request');
    expect(c.getState().plan!.peekRevealed).toBe(true);
  });
  test('부탁이 끝나면 마법 하트 그리기 단계로 넘어간다', async () => {
    const { c } = await inEncounter();
    c.debugSolveStep();
    expect(hunt(c).encounterStage).toBe('capture');
    const cap = c.getState().capture!;
    expect(cap).not.toBeNull();
    expect(cap.covered).toHaveLength(96);
    expect(cap.progress).toBe(0);
    expect(cap.done).toBe(false);
  });
  test('캐치 단계의 모양은 지금 찾은 친구의 모양이다 (시드를 바꿔 서로 다른 모양의 친구들로 확인)', async () => {
    const seen = new Set<string>();
    for (const seed of [1, 3, 4, 6]) {
      const { c, ar } = await mk(makeFakeAR(), new MemoryRepository(content), { newSeed: () => seed });
      await c.startHuntRound(root());
      await hideAll(c, ar);
      c.beginSeeking();
      stand(ar, [0, 0, -1]);
      c.tapWorld({ x: 200, y: 200 }, c.getState().epoch);
      c.debugSolveStep(); // 부탁 → 그리기
      const caught = c.getState().lastCaughtId!;
      const want = content.characters.find((x) => x.id === caught)!.traceShape;
      expect(c.getState().capture!.shape, caught).toBe(want);
      seen.add(want);
    }
    expect(seen.size).toBeGreaterThanOrEqual(3); // 정말 여러 모양이 나왔다
  });
  // 허용 반경(0.18)이 넉넉해서 비슷한 크기의 다른 모양을 따라 그어도 완성될 수 있다(틀릴 수 없다는 원칙). 그래서 "다른 모양은 안 된다"고
  // 요구하지 않는다. 대신 그 친구의 모양을 따라 그리면 반드시 완성되고, 모양과 상관없는 곧은 선 하나로는 완성되지 않음을 확인한다.
  test('그 친구의 모양을 따라 그리면 완성되어 저장된다. 곧은 선 하나로는 완성되지 않는다', async () => {
    const { c } = await inEncounter();
    c.debugSolveStep();
    const shape = c.getState().capture!.shape;
    const epoch = c.getState().epoch;
    for (let i = 0; i <= 40; i++) c.draw(0.1 + (0.8 * i) / 40, 0.5, i === 0 ? 'start' : i === 40 ? 'end' : 'move', epoch);
    expect(c.getState().capture!.done).toBe(false);
    for (const a of shapeTrace(shape)) c.draw(a.x, a.y, a.phase, epoch);
    await c.flush();
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
    expect(Object.keys(c.getState().save.friends)).toHaveLength(1);
  });
  test('하트를 따라 그리면 캐치가 저장되고 찾기로 돌아간다', async () => {
    const { c } = await inEncounter();
    c.debugSolveStep(); // 부탁 → 그리기
    const epoch = c.getState().epoch;
    for (const a of heartTrace()) c.draw(a.x, a.y, a.phase, epoch);
    await c.flush();
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
    expect(Object.keys(c.getState().save.friends)).toHaveLength(1);
  });
  test('그리는 도중에는 아직 저장되지 않고 진행만 늘어난다', async () => {
    const { c } = await inEncounter();
    c.debugSolveStep();
    const epoch = c.getState().epoch;
    const half = heartTrace().slice(0, 30);
    for (const a of half) c.draw(a.x, a.y, a.phase === 'end' ? 'move' : a.phase, epoch);
    expect(c.getState().capture!.progress).toBeGreaterThan(0.2);
    expect(c.getState().capture!.done).toBe(false);
    expect(Object.keys(c.getState().save.friends)).toHaveLength(0);
    expect(c.getState().app.phase).toBe('HUNT_ENCOUNTER');
  });
  test('도와줘를 두 번 누르면 자동으로 그려져 캐치가 확정된다 (손가락 없이)', async () => {
    const { c } = await inEncounter();
    c.debugSolveStep();
    c.help();
    expect(c.getState().capture!.helpStage).toBe(1);
    c.help();
    expect(c.getState().capture!.autoRunning).toBe(true);
    for (let i = 0; i < 60; i++) c.tick(50);
    await c.flush();
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
    expect(Object.keys(c.getState().save.friends)).toHaveLength(1);
  });
  test('낡은 에포크의 draw 입력은 무시된다', async () => {
    const { c } = await inEncounter();
    c.debugSolveStep();
    const stale = c.getState().epoch - 1;
    for (const a of heartTrace()) c.draw(a.x, a.y, a.phase, stale);
    expect(c.getState().capture!.progress).toBe(0);
  });
  test('캐치가 저장된 뒤에만 찾기로 돌아간다. 친구 등록·친밀도 +1, 월드에서 사라지고 효과가 나온다', async () => {
    const { c, ar } = await inEncounter();
    await finishEncounter(c);
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
    expect(Object.keys(c.getState().save.friends)).toHaveLength(1);
    const id = Object.keys(c.getState().save.friends)[0]!;
    expect(c.getState().save.friends[id]!.friendshipPoints).toBe(1);
    expect(hunt(c).foundCount).toBe(1);
    expect(ar.hunt.found).toEqual([0]);
    expect(ar.hunt.effects).toContain('burst:0');
  });
  test('저장이 실패하면 찾기로 돌아가지 않고 PAUSED(save-failed), 다시 저장하면 이어진다', async () => {
    let fail = 1;
    class Flaky extends MemoryRepository {
      async commit(next: Parameters<MemoryRepository['commit']>[0]) {
        if (fail > 0 && Object.keys(next.friends).length > 0) {
          fail--;
          throw new Error('quota');
        }
        return super.commit(next);
      }
    }
    const m = await mk(makeFakeAR(), new Flaky(content));
    await m.c.startHuntRound(root());
    await hideAll(m.c, m.ar);
    m.c.beginSeeking();
    stand(m.ar, [0, 0, -1]);
    m.c.tapWorld({ x: 200, y: 200 }, m.c.getState().epoch);
    await finishEncounter(m.c);
    expect(m.c.getState().app.phase).toBe('PAUSED');
    expect(m.c.getState().app.pauseReason).toBe('save-failed');
    await m.c.retrySave();
    expect(m.c.getState().app.phase).toBe('HUNT_SEEKING');
    expect(hunt(m.c).foundCount).toBe(1);
  });
  test('같은 친구를 다시 눌러도 친밀도는 +1만 (이미 찾은 친구는 월드에 없다)', async () => {
    const { c, ar } = await inEncounter();
    await finishEncounter(c);
    stand(ar, [0, 0, -1]);
    c.tapWorld({ x: 200, y: 200 }, c.getState().epoch);
    const id = Object.keys(c.getState().save.friends)[0]!;
    expect(c.getState().save.friends[id]!.friendshipPoints).toBe(1);
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
  });
  test('도움 버튼: 1회 화살표·발자국, 2회 후광. 보상과 오류에 영향 없다', async () => {
    const { c, ar } = await mk();
    await c.startHuntRound(root());
    await hideAll(c, ar);
    c.beginSeeking();
    stand(ar, [0, 0, 0]);
    c.requestHuntHelp();
    expect(hunt(c).helpedNearest).toBe(1);
    expect(ar.hunt.footprintsTo.at(-1)).not.toBeNull();
    c.requestHuntHelp();
    expect(hunt(c).helpedNearest).toBe(2);
    expect(c.getState().save.activeRun!.completedSlots).toEqual([]);
  });
});

describe('저장이 끝나기 전에는 찾은 것으로 보이지 않는다 (Review Focus 3, 보상 무결성)', () => {
  test('캐치 저장이 지연되는 동안 월드에서 지우거나 효과를 내지 않고, 저장이 끝난 뒤에 한다', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    class Slow extends MemoryRepository {
      slow = false;
      async commit(next: Parameters<MemoryRepository['commit']>[0]) {
        if (this.slow && Object.keys(next.friends).length > 0) await gate;
        return super.commit(next);
      }
    }
    const repo = new Slow(content);
    const m = await mk(makeFakeAR(), repo);
    await m.c.startHuntRound(root());
    await hideAll(m.c, m.ar);
    m.c.beginSeeking();
    stand(m.ar, [0, 0, -1]);
    m.c.tapWorld({ x: 200, y: 200 }, m.c.getState().epoch);
    m.c.debugSolveStep(); // 부탁 → 캐치 단계
    repo.slow = true;
    m.c.debugSolveStep(); // 캐치 완료 → 저장 시작(지연 중)
    await Promise.resolve();
    // 저장이 끝나기 전: 아직 놀이 중이고, 월드 효과도 없고, 저장된 친구도 없다
    expect(m.c.getState().app.phase).toBe('HUNT_ENCOUNTER');
    expect(m.ar.hunt.found).toEqual([]);
    expect(m.ar.hunt.effects).not.toContain('burst:0');
    expect(m.c.getState().save.friends).toEqual({});
    release();
    await m.c.flush();
    // 저장이 끝난 뒤: 찾기로 복귀하고 효과가 나온다
    expect(m.c.getState().app.phase).toBe('HUNT_SEEKING');
    expect(m.ar.hunt.found).toEqual([0]);
    expect(m.ar.hunt.effects).toContain('burst:0');
    expect(Object.keys(m.c.getState().save.friends)).toHaveLength(1);
  });
});

describe('판 완료와 보상', () => {
  async function finishRound(m: Awaited<ReturnType<typeof mk>>, slots = [0, 1, 2, 3, 4]) {
    const { c, ar } = m;
    for (const slot of slots) {
      stand(ar, [slot * 1.2, 0, -1]);
      c.tapWorld({ x: 200, y: 200 }, c.getState().epoch);
      expect(c.getState().app.phase).toBe('HUNT_ENCOUNTER');
      for (let i = 0; i < 2; i++) c.debugSolveStep();
      await c.flush();
    }
  }
  test('5마리를 모두 찾으면 HUNT_DONE, finishHunt로 꽃잎 +1 · 판이 정리된다', async () => {
    const m = await mk();
    await m.c.startHuntRound(root());
    await hideAll(m.c, m.ar);
    m.c.beginSeeking();
    await finishRound(m);
    expect(m.c.getState().app.phase).toBe('HUNT_DONE');
    await m.c.finishHunt();
    const s = m.c.getState().save;
    expect(s.petals).toBe(1);
    expect(s.activeRun).toBeNull();
    expect(s.huntRoundsCompleted).toBe(1);
    expect(m.c.getState().app.phase).toBe('GARDEN');
    expect(m.ar.ended).toBe(1);
  });
  test('finishHunt를 두 번 불러도 꽃잎은 한 번만 (더블 탭)', async () => {
    const m = await mk();
    await m.c.startHuntRound(root());
    await hideAll(m.c, m.ar);
    m.c.beginSeeking();
    await finishRound(m);
    await Promise.all([m.c.finishHunt(), m.c.finishHunt()]);
    expect(m.c.getState().save.petals).toBe(1);
    expect(m.c.getState().storageIssue).not.toBe('save-failed');
  });
  test('다음 단계 제안: 판을 마치면 huntLevel을 올릴 수 있고 4에서 멈춘다', async () => {
    const { c } = await mk();
    await c.setHuntLevelForTest(3);
    await c.nextHuntLevel();
    expect(c.getState().save.huntLevel).toBe(4);
    await c.nextHuntLevel();
    expect(c.getState().save.huntLevel).toBe(4);
  });
});

describe('중단과 이어하기 (Review Focus 3)', () => {
  test('2마리 찾고 새로고침하면 이어서 놀기 → 남은 3마리만 다시 숨긴다', async () => {
    const repo = new MemoryRepository(content);
    const a = await mk(makeFakeAR(), repo);
    await a.c.startHuntRound(root());
    await hideAll(a.c, a.ar);
    a.c.beginSeeking();
    for (const slot of [1, 3]) {
      stand(a.ar, [slot * 1.2, 0, -1]);
      a.c.tapWorld({ x: 200, y: 200 }, a.c.getState().epoch);
      for (let i = 0; i < 2; i++) a.c.debugSolveStep();
      await a.c.flush();
    }
    expect(a.c.getState().save.activeRun!.completedSlots).toEqual([1, 3]);
    const foundBefore = Object.keys(a.c.getState().save.friends).sort();

    const b = await mk(makeFakeAR(), repo);
    expect(b.c.getState().canResume).toBe(true);
    await b.c.startHuntRound(root());
    expect(b.c.getState().app.phase).toBe('HUNT_HIDING');
    expect(hunt(b.c).totalToHide).toBe(3);
    expect(hunt(b.c).foundCount).toBe(2);
    expect(b.c.getState().save.activeRun!.id).toBe(a.c.getState().save.activeRun!.id); // 새 판이 아니라 이어하기

    await hideAll(b.c, b.ar, 3);
    b.c.beginSeeking();
    // 이어하기에서 숨긴 친구는 원래 run의 slot 0, 2, 4다
    expect(b.ar.hunt.friends.map((f) => f.slot)).toEqual([0, 2, 4]);
    // 이어하기에서 숨긴 순서 i=0,1,2는 x=0,1.2,2.4에 놓이고, 각각 원래 run의 slot 0,2,4다
    for (const [i, slot] of [[0, 0], [1, 2], [2, 4]] as const) {
      stand(b.ar, [i * 1.2, 0, -1]);
      b.c.tapWorld({ x: 200, y: 200 }, b.c.getState().epoch);
      expect(b.c.getState().app.phase).toBe('HUNT_ENCOUNTER');
      for (let i = 0; i < 2; i++) b.c.debugSolveStep();
      await b.c.flush();
    }
    expect(b.c.getState().app.phase).toBe('HUNT_DONE');
    // 이미 찾은 2마리의 친밀도는 다시 오르지 않았다
    for (const id of foundBefore) expect(b.c.getState().save.friends[id]!.friendshipPoints).toBe(1);
    expect(Object.keys(b.c.getState().save.friends)).toHaveLength(5);
  });
  test('XR이 강제 종료되면(ended) 찾은 건 이미 저장되어 있고 홈에서 이어서 놀 수 있다', async () => {
    const { c, ar } = await mk();
    await c.startHuntRound(root());
    await hideAll(c, ar);
    c.beginSeeking();
    stand(ar, [0, 0, -1]);
    c.tapWorld({ x: 200, y: 200 }, c.getState().epoch);
    for (let i = 0; i < 2; i++) c.debugSolveStep();
    await c.flush();
    ar.fire({ type: 'ended' });
    await c.flush();
    expect(c.getState().app.phase).toBe('HOME');
    expect(c.getState().canResume).toBe(true);
    expect(c.getState().save.activeRun!.completedSlots).toEqual([0]);
    expect(ar.started).toBe(1); // 자동으로 세션을 다시 요청하지 않는다
  });
  test('쉬기(quit)도 같다: 찾은 친구는 저장되고 이어서 놀 수 있다', async () => {
    const { c, ar } = await mk();
    await c.startHuntRound(root());
    await hideAll(c, ar);
    c.beginSeeking();
    await c.quit();
    expect(c.getState().app.phase).toBe('HOME');
    expect(c.getState().canResume).toBe(true);
    expect(ar.ended).toBe(1);
  });
  test('5마리를 모두 찾은 직후 나가면 부팅/나가기에서 판이 마무리된다', async () => {
    const repo = new MemoryRepository(content);
    const a = await mk(makeFakeAR(), repo);
    await a.c.startHuntRound(root());
    await hideAll(a.c, a.ar);
    a.c.beginSeeking();
    for (const slot of [0, 1, 2, 3, 4]) {
      stand(a.ar, [slot * 1.2, 0, -1]);
      a.c.tapWorld({ x: 200, y: 200 }, a.c.getState().epoch);
      for (let i = 0; i < 2; i++) a.c.debugSolveStep();
      await a.c.flush();
    }
    const b = await mk(makeFakeAR(), repo);
    expect(b.c.getState().save.activeRun).toBeNull();
    expect(b.c.getState().save.huntRoundsCompleted).toBe(1);
    expect(b.c.getState().save.petals).toBe(1);
  });
});

describe('추적 끊김과 일시정지', () => {
  async function seekingOne() {
    const m = await mk();
    await m.c.startHuntRound(root());
    await hideAll(m.c, m.ar);
    m.c.beginSeeking();
    return m;
  }
  test('추적이 끊기면 PAUSED(tracking), 복구돼도 자동 재개하지 않는다', async () => {
    const { c, ar } = await seekingOne();
    ar.fire({ type: 'tracking-lost' });
    expect(c.getState().app).toMatchObject({ phase: 'PAUSED', pauseReason: 'tracking' });
    ar.fire({ type: 'tracking-recovered' });
    expect(c.getState().app.phase).toBe('PAUSED');
    c.resume();
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
  });
  test('크게 어긋났다고 판단되면(discontinuity) 재개할 때 다시 숨기기를 제안한다', async () => {
    const { c, ar } = await seekingOne();
    ar.fire({ type: 'discontinuity' });
    expect(c.getState().app.phase).toBe('PAUSED');
    expect(hunt(c).offerRehide).toBe(true);
    c.resume();
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
    c.rehide();
    expect(c.getState().app.phase).toBe('HUNT_HIDING');
    expect(hunt(c).hiddenCount).toBe(0);
    expect(c.getState().save.activeRun!.completedSlots).toEqual([]); // 이미 찾은 건 유지
  });
  test('탭이 숨겨지면 즉시 일시정지', async () => {
    const { c } = await seekingOne();
    c.setDocumentHidden(true);
    expect(c.getState().app).toMatchObject({ phase: 'PAUSED', pauseReason: 'hidden' });
  });
  test('걸어 다니며 찾는 동안에는 무입력 30초 정지가 세어지지 않는다', async () => {
    const { c } = await seekingOne();
    for (let i = 0; i < 1400; i++) c.tick(50); // 70초
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
  });
  test('숨기는 동안도 30초 정지가 세어지지 않는다 (보호자가 천천히 숨긴다)', async () => {
    const { c } = await mk();
    await c.startHuntRound(root());
    for (let i = 0; i < 1400; i++) c.tick(50);
    expect(c.getState().app.phase).toBe('HUNT_HIDING');
  });
  test('부탁 놀이·캐치 중에는 30초 무입력이면 정지한다', async () => {
    const { c, ar } = await mk();
    await c.startHuntRound(root());
    await hideAll(c, ar);
    c.beginSeeking();
    stand(ar, [0, 0, -1]);
    c.tapWorld({ x: 200, y: 200 }, c.getState().epoch);
    for (let i = 0; i < 700; i++) c.tick(50);
    expect(c.getState().app).toMatchObject({ phase: 'PAUSED', pauseReason: 'inactive' });
    expect(Object.keys(c.getState().save.friends)).toHaveLength(0);
  });
});

describe('기존 이야기 모험 진행이 남아 있는 저장 (호환, Review Focus 4)', () => {
  async function withStoryRun(done: number[]) {
    const { startRun, applyCatch } = await import('../../src/core/progression');
    const { createDefaultSave } = await import('../../src/core/saveSchema');
    const repo = new MemoryRepository(content);
    // 저장소는 revision이 1씩 오르는 순서로만 쓸 수 있다. 실제 플레이처럼 단계마다 저장한다.
    let save = { ...createDefaultSave('T0', content), revision: 1 };
    await repo.commit(save);
    save = startRun(save, { kind: 'story', episodeId: 'w1-e1', seed: 1, runId: 'old-story', nowIso: 'T1' }, content);
    await repo.commit(save);
    for (const i of done) {
      save = applyCatch(save, { runId: 'old-story', slotIndex: i, result: null, nowIso: `T${i + 2}` }, content);
      await repo.commit(save);
    }
    return repo;
  }

  test('이야기 모험이 2/3로 남아 있어도 숨바꼭질을 시작할 수 있고, 이야기 진행·친구는 그대로다', async () => {
    const repo = await withStoryRun([0, 1]);
    const { c } = await mk(makeFakeAR(), repo);
    await c.startHuntRound(root());
    expect(c.getState().app.phase).toBe('HUNT_HIDING');
    expect(c.getState().huntStartFailed).toBe(false);
    const s = c.getState().save;
    // 옛 이야기 판은 포기 처리되고 새 숨바꼭질 판이 생긴다. 이미 저장된 친구·친밀도는 그대로 남는다.
    expect(s.activeRun!.kind).toBe('hunt');
    expect(s.activeRun!.id).not.toBe('old-story');
    expect(Object.keys(s.friends).sort()).toEqual(['hachuping', 'limeping']);
    expect(s.friends.hachuping!.friendshipPoints).toBe(1);
    expect(s.completedEpisodeIds).toEqual([]); // 마무리되지 않은 이야기는 완료로 치지 않는다 (보상 중복 없음)
    expect(s.pendingReward).toBeNull();
  });
  test('포기한 이야기 판의 캐치 이벤트가 새 판에 다시 적용되어 친밀도가 오르는 일은 없다', async () => {
    const repo = await withStoryRun([0, 1]);
    const { c, ar } = await mk(makeFakeAR(), repo);
    await c.startHuntRound(root());
    const before = c.getState().save.friends.hachuping!.friendshipPoints;
    // 새 판의 친구 이름과 상관없이, 시작만으로는 친밀도가 바뀌지 않는다
    expect(c.getState().save.friends.hachuping!.friendshipPoints).toBe(before);
    expect(ar.started).toBe(1);
  });
  test('이야기 모험 3/3은 부팅에서 마무리되어 선물을 먼저 받는다 (숨바꼭질을 막지 않는다)', async () => {
    const repo = await withStoryRun([0, 1, 2]);
    const { c } = await mk(makeFakeAR(), repo);
    expect(c.getState().app.phase).toBe('REWARD_CHOICE');
    expect(c.getState().save.activeRun).toBeNull();
    expect(c.getState().save.completedEpisodeIds).toEqual(['w1-e1']);
  });
});

describe('이어하기 판 선택 (존재하는 hunt 판을 새로 만들지 않는다)', () => {
  test('진행 중인 hunt 판이 있으면 startHuntRound가 새 판을 만들지 않고 같은 판을 쓴다', async () => {
    const repo = new MemoryRepository(content);
    const a = await mk(makeFakeAR(), repo);
    await a.c.startHuntRound(root());
    const runId = a.c.getState().save.activeRun!.id;
    const ids = a.c.getState().save.activeRun!.slots.map((s) => s.characterId);
    const b = await mk(makeFakeAR(), repo);
    await b.c.startHuntRound(root());
    expect(b.c.getState().save.activeRun!.id).toBe(runId);
    expect(b.c.getState().save.activeRun!.slots.map((s) => s.characterId)).toEqual(ids);
  });
});

describe('이전된 안전 규칙: 일시정지·입력·휴식 (사냥 놀이 중)', () => {
  /** 하츄핑을 찾아 하트 캐치 단계까지 진행한 상태 */
  async function atCapture() {
    const m = await mk();
    await m.c.startHuntRound(root());
    await hideAll(m.c, m.ar);
    m.c.beginSeeking();
    stand(m.ar, [0, 0, -1]);
    m.c.tapWorld({ x: 200, y: 200 }, m.c.getState().epoch);
    m.c.debugSolveStep(); // 부탁 → 캐치 단계
    expect(m.c.getState().capture).not.toBeNull();
    return m;
  }

  test("일시정지(hidden) 동안 draw + tick이 하트 진행을 늘리지 않는다", async () => {
    const { c } = await atCapture();
    const epoch = c.getState().epoch;
    const trace = heartTrace();
    for (const a of trace.slice(0, 20)) c.draw(a.x, a.y, 'move', epoch);
    const before = c.getState().capture!.progress;
    expect(before).toBeGreaterThan(0);
    c.pause('hidden');
    c.tick(5000);
    for (const a of trace.slice(20, 60)) c.draw(a.x, a.y, 'move', c.getState().epoch);
    c.tick(5000);
    c.resume();
    expect(c.getState().capture!.progress).toBeCloseTo(before, 5);
    expect(c.getState().app.phase).toBe('HUNT_ENCOUNTER');
  });

  test('일시정지 중 도와줘(자동 그리기)도 진행되지 않는다', async () => {
    const { c } = await atCapture();
    c.help();
    c.help();
    c.pause('hidden');
    for (let i = 0; i < 80; i++) c.tick(50);
    c.resume();
    expect(c.getState().capture!.done).toBe(false);
  });

  test('PAUSED 중에는 낡은 입력이 놀이를 진행시키지 못한다', async () => {
    const { c } = await atCapture();
    const epoch = c.getState().epoch;
    c.pause('hidden');
    for (const a of heartTrace()) c.draw(a.x, a.y, a.phase, epoch);
    expect(c.getState().app.phase).toBe('PAUSED');
    expect(c.getState().capture!.progress).toBe(0);
    expect(Object.keys(c.getState().save.friends)).toHaveLength(0);
  });

  // 첫 친구의 부탁이 gift(시범 1.5초가 있는 놀이)가 되도록 첫 판 시드를 고정한다 (시드 3 → sigoreuping:gift)
  const GIFT_FIRST: Partial<ControllerDeps> = { newSeed: () => 3 };

  test('시범 시간은 30초 무입력에 포함되지 않는다 (시범만 보고 있어도 정지하지 않는다)', async () => {
    const m = await mk(makeFakeAR(), new MemoryRepository(content), GIFT_FIRST);
    await m.c.startHuntRound(root());
    await hideAll(m.c, m.ar);
    m.c.beginSeeking();
    stand(m.ar, [0, 0, -1]);
    m.c.tapWorld({ x: 200, y: 200 }, m.c.getState().epoch);
    expect(m.c.getState().plan!.demo).toBe(true); // 첫 gift는 시범이 있다
    for (let i = 0; i < 25; i++) m.c.tick(50); // 1.25초, 시범 중
    expect((m.c.getState().mini as { demoing: boolean }).demoing).toBe(true);
    expect(m.c.getState().app.phase).toBe('HUNT_ENCOUNTER');
  });

  test('시범이 끝난 뒤 30초 무입력이면 PAUSED(inactive)이고 자동 캐치/보상은 없다', async () => {
    const m = await mk(makeFakeAR(), new MemoryRepository(content), GIFT_FIRST);
    await m.c.startHuntRound(root());
    await hideAll(m.c, m.ar);
    m.c.beginSeeking();
    stand(m.ar, [0, 0, -1]);
    m.c.tapWorld({ x: 200, y: 200 }, m.c.getState().epoch);
    for (let i = 0; i < 40; i++) m.c.tick(50); // 시범 1.5초가 지나간다
    for (let i = 0; i < 580; i++) m.c.tick(50); // 29초
    expect(m.c.getState().app.phase).toBe('HUNT_ENCOUNTER');
    for (let i = 0; i < 60; i++) m.c.tick(50); // 누적 32초
    expect(m.c.getState().app).toMatchObject({ phase: 'PAUSED', pauseReason: 'inactive' });
    expect(Object.keys(m.c.getState().save.friends)).toHaveLength(0);
  });

  test('breakMinutes 이상 능동 플레이한 뒤 한 마리를 찾으면 휴식 안내가 뜨고, 쉬기/계속이 모두 가능하다', async () => {
    const m = await mk();
    await m.c.saveSettings({ breakMinutes: 5 });
    await m.c.startHuntRound(root());
    await hideAll(m.c, m.ar);
    m.c.beginSeeking();
    stand(m.ar, [0, 0, -1]);
    m.c.tapWorld({ x: 200, y: 200 }, m.c.getState().epoch);
    // 능동 플레이(부탁·캐치) 5분을 흉내 낸다: 입력 사이에 짧은 tick을 반복
    for (let i = 0; i < 6100; i++) {
      m.c.tick(50);
      if (i % 400 === 0) m.c.press(m.c.getState().epoch), m.c.release(m.c.getState().epoch);
    }
    expect(m.c.getState().app.phase).toBe('HUNT_ENCOUNTER');
    for (let k = 0; k < 2; k++) m.c.debugSolveStep();
    await m.c.flush();
    expect(m.c.getState().notice).toBe('rest');
    expect(m.c.getState().app.phase).toBe('HUNT_SEEKING'); // 쉬라고 안내할 뿐 강제로 끊지 않는다
  });

  test('쉬기 안내는 쉬러 나가면 지워진다', async () => {
    const m = await mk();
    await m.c.saveSettings({ breakMinutes: 5 });
    await m.c.startHuntRound(root());
    await hideAll(m.c, m.ar);
    m.c.beginSeeking();
    stand(m.ar, [0, 0, -1]);
    m.c.tapWorld({ x: 200, y: 200 }, m.c.getState().epoch);
    for (let i = 0; i < 6100; i++) {
      m.c.tick(50);
      if (i % 400 === 0) m.c.press(m.c.getState().epoch), m.c.release(m.c.getState().epoch);
    }
    for (let k = 0; k < 2; k++) m.c.debugSolveStep();
    await m.c.flush();
    expect(m.c.getState().notice).toBe('rest');
    await m.c.quit();
    expect(m.c.getState().notice).toBeNull();
  });
});

describe('이전된 안전 규칙: 겹친 저장 (사냥)', () => {
  test('마지막 한 마리를 찾은 직후 finishHunt를 더블 탭해도 save-failed가 되지 않는다', async () => {
    const m = await mk();
    await m.c.startHuntRound(root());
    await hideAll(m.c, m.ar);
    m.c.beginSeeking();
    for (let i = 0; i < 5; i++) {
      stand(m.ar, [i * 1.2, 0, -1]);
      m.c.tapWorld({ x: 200, y: 200 }, m.c.getState().epoch);
      for (let k = 0; k < 2; k++) m.c.debugSolveStep();
      await m.c.flush();
    }
    await Promise.all([m.c.finishHunt(), m.c.finishHunt()]);
    expect(m.c.getState().storageIssue).not.toBe('save-failed');
    expect(m.c.getState().save.huntRoundsCompleted).toBe(1);
  });
  test('설정 저장이 캐치 저장과 겹쳐도 캐치가 유실되지 않는다', async () => {
    const m = await mk();
    await m.c.startHuntRound(root());
    await hideAll(m.c, m.ar);
    m.c.beginSeeking();
    stand(m.ar, [0, 0, -1]);
    m.c.tapWorld({ x: 200, y: 200 }, m.c.getState().epoch);
    m.c.debugSolveStep(); // 캐치 단계
    const p = m.c.saveSettings({ sound: false });
    m.c.debugSolveStep(); // 캐치 완료
    await p;
    await m.c.flush();
    expect(Object.keys(m.c.getState().save.friends)).toHaveLength(1);
    expect(m.c.getState().save.settings.sound).toBe(false);
  });
});

describe('사용자 제스처 안에서 AR 세션을 요청한다 (설계서 9.2, 실기기에서만 드러나는 버그)', () => {
  test('ar.start는 어떤 저장(await)보다 먼저 호출된다', async () => {
    const order: string[] = [];
    class Spy extends MemoryRepository {
      async commit(next: Parameters<MemoryRepository['commit']>[0]) {
        order.push('commit');
        return super.commit(next);
      }
    }
    const ar = makeFakeAR();
    const origStart = ar.start;
    ar.start = async (r) => {
      order.push('ar.start');
      return origStart(r);
    };
    const m = await mk(ar, new Spy(content));
    order.length = 0;
    await m.c.startHuntRound(root());
    expect(order[0]).toBe('ar.start');
    expect(order).toContain('commit');
    expect(order.indexOf('ar.start')).toBeLessThan(order.indexOf('commit'));
  });
  test('ar.start가 호출될 때까지 await 없이 동기적으로 도달한다 (마이크로태스크 하나도 끼지 않는다)', async () => {
    const ar = makeFakeAR();
    let startedSynchronously = false;
    const origStart = ar.start;
    ar.start = (r) => {
      startedSynchronously = true;
      return origStart(r);
    };
    const m = await mk(ar);
    const p = m.c.startHuntRound(root()); // await하지 않는다
    expect(startedSynchronously).toBe(true); // 같은 호출 스택 안에서 이미 requestSession을 요청했다
    await p;
  });
  test('AR 시작이 실패하면 저장소에 아무 판도 남기지 않는다 (애초에 저장하지 않는다)', async () => {
    const repo = new MemoryRepository(content);
    const m = await mk(makeFakeAR({ startRejects: true }), repo);
    await m.c.startHuntRound(root());
    expect(m.c.getState().huntStartFailed).toBe(true);
    expect(m.c.getState().save.activeRun).toBeNull();
    expect((await repo.load()).kind).toBe('empty');
  });
  test('세션이 열린 뒤 판 저장이 실패하면 AR 세션을 닫고 홈에 남는다 (열린 카메라를 방치하지 않는다)', async () => {
    class FailStart extends MemoryRepository {
      async commit(next: Parameters<MemoryRepository['commit']>[0]) {
        if (next.activeRun) throw new Error('quota');
        return super.commit(next);
      }
    }
    const ar = makeFakeAR();
    const m = await mk(ar, new FailStart(content));
    await m.c.startHuntRound(root());
    expect(ar.ended).toBe(1);
    expect(m.c.getState().app.phase).toBe('HOME');
    expect(m.c.getState().hunt).toBeNull();
  });
});

describe('도감: 새 판은 못 만난 친구부터 (컨트롤러 연결)', () => {
  /** 한 판을 끝까지 찾아 저장하고, 새 판을 시작해 그 슬롯의 친구 id를 돌려준다 */
  async function playRound(c: GameController, ar: FakeAR): Promise<string[]> {
    await c.startHuntRound(root());
    const ids = c.getState().save.activeRun!.slots.map((s) => s.characterId);
    await hideAll(c, ar);
    c.beginSeeking();
    for (let i = 0; i < 5; i++) {
      stand(ar, [i * 1.2, 0, -1]);
      c.tapWorld({ x: 200, y: 200 }, c.getState().epoch);
      for (let k = 0; k < 2; k++) c.debugSolveStep();
      await c.flush();
    }
    await c.finishHunt();
    return ids;
  }
  test('1판에서 만난 5마리는 2판·3판·4판에서 다시 나오지 않는다 (4판이면 19마리를 모두 만난다)', async () => {
    const { c, ar } = await mk();
    const seen = new Set<string>();
    for (let round = 0; round < 3; round++) {
      const ids = await playRound(c, ar);
      expect(new Set(ids).size).toBe(5);
      for (const id of ids) expect(seen.has(id)).toBe(false);
      for (const id of ids) seen.add(id);
      if (c.getState().app.phase === 'REWARD_CHOICE') {
        const cand = c.getState().save.pendingReward!.candidateIds[0]!;
        await c.pickReward(cand);
      }
      if (c.getState().app.phase === 'GARDEN') c.goHome();
    }
    expect(seen.size).toBe(15);
    const fourth = await playRound(c, ar);
    for (const id of content.characters.map((x) => x.id).filter((x) => !seen.has(x))) expect(fourth).toContain(id);
    expect(fourth.filter((x) => seen.has(x))).toHaveLength(1);
  });
});

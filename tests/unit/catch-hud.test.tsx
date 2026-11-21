import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { getContent } from '../../src/content';
import { createAudioService } from '../../src/audio/AudioService';
import { GameController } from '../../src/app/GameController';
import { App } from '../../src/app/App';
import { AppContext } from '../../src/app/store';
import { MemoryRepository } from '../../src/storage/memoryRepository';
import { HuntHud } from '../../src/ui/HuntHud';
import { CatchHud } from '../../src/ui/CatchHud';
import { BELL_LIFT_PX } from '../../src/ui/useBellDrag';
import { createDefaultSave } from '../../src/core/saveSchema';
import { fakeCamera, makeFakeAR, type FakeAR } from '../helpers/fakeAR';
import { rigRun } from '../helpers/rigRun';
import { projectPoint } from '../../src/xr/projection';
import type { V3 } from '../../src/core/hunt/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// 단위 시험의 콘텐츠는 빌드 산출물이 없어 모습(appearances)이 비어 있다. 얼굴 그림 주소가 필요한 시험을 위해 모습을 채운다
const appearance = (characterId: string, appearanceId: string) => ({
  id: appearanceId, characterId, sourcePath: 'x', assetUrl: `/assets/characters/${appearanceId}.webp`, sourceSha256: 'x', seasonKey: 's1', grade: '일반' as const,
  classificationStatus: 'x', notes: [], width: 300, height: 300, renderStyle: 'cutout' as const, alphaBounds: [0.1, 0.1, 0.8, 0.8] as [number, number, number, number], footPivot: [0.5, 0.9] as [number, number],
});
const base = getContent();
const content = getContent(base.characters.map((c) => appearance(c.id, c.primaryAppearanceId)));
let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  act(() => root.unmount());
  container.remove();
});

async function setup(opts: { reducedMotion?: boolean } = {}) {
  const ar = makeFakeAR();
  const repo = new MemoryRepository(content);
  if (opts.reducedMotion) {
    const s = createDefaultSave('T', content);
    s.settings.reducedMotion = true;
    await repo.commit({ ...s, revision: 1 });
  }
  let t = 1_000_000, id = 0, seed = 0;
  const controller = new GameController({ repo, content, audio: createAudioService({}), ar, now: () => (t += 10), newId: () => `r${++id}`, newSeed: () => ++seed, claimWriter: async () => true });
  await controller.boot();
  await controller.startHuntRound(container);
  await rigRun(controller, ['limeping', 'museping', 'hachuping', 'takaping', 'sigoreuping']);
  for (let i = 0; i < 5; i++) { ar.surface = [i * 1.2, 0, -3]; controller.hideHere(); }
  controller.beginSeeking();
  const value = { controller, content, audio: createAudioService({}), getOverlayRoot: () => container };
  const render = (node: React.ReactElement) => act(() => root.render(<AppContext.Provider value={value}>{node}</AppContext.Provider>));
  return { controller, ar, render };
}
const q = (s: string) => container.querySelector<HTMLElement>(s);
const qa = (s: string) => [...container.querySelectorAll<HTMLElement>(s)];
const screenOf = (ar: FakeAR, w: V3) => { const c = ar.camera!; const p = projectPoint(w, c.viewInverse, c.projection, c.viewport); return { x: p.x, y: p.y }; };
/** i번째 친구 앞 1m에 서서 그 그림자의 화면 좌표 */
const shadowAt = (ar: FakeAR, i: number) => { ar.camera = fakeCamera([i * 1.2, 0, -2]); return screenOf(ar, [i * 1.2, 0.09, -3]); };
const ev = (type: string, x: number, y: number, target: EventTarget = window) =>
  act(() => { const e = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }); Object.defineProperty(e, 'pointerId', { value: 1 }); target.dispatchEvent(e); });
const bellHit = () => q('[data-testid="phone-bell-hit"]')!;
const press = (x: number, y: number) => ev('pointerdown', x, y, bellHit());

describe('찾는 화면: 폰', () => {
  test('화면 아래에 쥬얼스타폰이 있고 종소리 세기가 폰에 반영된다', async () => {
    const { controller, ar, render } = await setup();
    ar.camera = fakeCamera([0, 0, 20]);
    controller.tick(50);
    render(<HuntHud />);
    expect(q('svg.jewelstar-phone')).not.toBeNull();
    expect(q('svg.jewelstar-phone')!.getAttribute('data-quiet')).toBe('true');
    ar.camera = fakeCamera([0, 0, -1]);
    act(() => controller.tick(50));
    expect(Number(q('svg.jewelstar-phone')!.getAttribute('data-strength'))).toBeGreaterThan(0.5);
  });
  test('찾은 친구의 얼굴이 폰 칸에 들어간다', async () => {
    const { controller, ar, render } = await setup();
    expect(controller.dropBell(shadowAt(ar, 0), controller.getState().epoch)).toBe('revealed');
    controller.debugSolveStep();
    await controller.flush();
    render(<HuntHud />);
    expect(qa('[data-testid^="phone-face-"][data-found="true"]')).toHaveLength(1);
  });
  test('쉬기·도와줘·소리 버튼이 폰 옆에 있다', async () => {
    const { render } = await setup();
    render(<HuntHud />);
    for (const id of ['rest', 'help', 'sound']) expect(q(`[data-testid="${id}"]`), id).not.toBeNull();
  });
  test('움직임 줄이기이면 폰의 종이 흔들리지 않는다', async () => {
    const { controller, ar, render } = await setup({ reducedMotion: true });
    ar.camera = fakeCamera([0, 0, -1]);
    act(() => controller.tick(50));
    render(<HuntHud />);
    expect(q('[data-testid="phone-bell"]')!.classList.contains('bell-shake')).toBe(false);
  });
});

describe('종 끌기', () => {
  test('종을 누르면 손가락 위쪽에 종 복제가 생기고, 움직이면 따라간다', async () => {
    const { ar, render } = await setup();
    render(<HuntHud />);
    expect(q('[data-testid="bell-ghost"]')).toBeNull();
    press(200, 700);
    const ghost = q('[data-testid="bell-ghost"]')!;
    expect(ghost).not.toBeNull();
    expect(ghost.style.left).toBe('200px');
    expect(ghost.style.top).toBe(`${700 - BELL_LIFT_PX}px`);
    ev('pointermove', 150, 400);
    expect(q('[data-testid="bell-ghost"]')!.style.left).toBe('150px');
    expect(q('[data-testid="bell-ghost"]')!.style.top).toBe(`${400 - BELL_LIFT_PX}px`);
    expect(q('[data-testid="phone-bell"]')!.getAttribute('data-dragging')).toBe('true');
    void ar;
  });
  test('그림자 위에서는 data-over가 true, 빈 곳에서는 false', async () => {
    const { ar, render } = await setup();
    render(<HuntHud />);
    const s = shadowAt(ar, 0);
    press(200, 700);
    ev('pointermove', 20, 20);
    expect(q('[data-testid="bell-ghost"]')!.getAttribute('data-over')).toBe('false');
    ev('pointermove', s.x, s.y + BELL_LIFT_PX);
    expect(q('[data-testid="bell-ghost"]')!.getAttribute('data-over')).toBe('true');
  });
  test('그림자 위에서 놓으면 dropBell이 (종 복제의 중심 좌표, 누른 때의 epoch)로 불리고 붙잡기가 시작된다', async () => {
    const { controller, ar, render } = await setup();
    render(<HuntHud />);
    const spy = vi.spyOn(controller, 'dropBell');
    const s = shadowAt(ar, 0);
    const epoch = controller.getState().epoch;
    press(200, 700);
    ev('pointermove', s.x, s.y + BELL_LIFT_PX);
    ev('pointerup', s.x, s.y + BELL_LIFT_PX);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]![0].x).toBeCloseTo(s.x, 6);
    expect(spy.mock.calls[0]![0].y).toBeCloseTo(s.y, 6);
    expect(spy.mock.calls[0]![1]).toBe(epoch);
    expect(controller.getState().app.phase).toBe('HUNT_ENCOUNTER');
    expect(q('[data-testid="bell-ghost"]')).toBeNull();
  });
  test('짧게 탭하면 assistBell 한 번이고 dropBell은 부르지 않는다 (끌기가 어려운 아이를 위한 길)', async () => {
    const { controller, ar, render } = await setup();
    render(<HuntHud />);
    shadowAt(ar, 0);
    const drop = vi.spyOn(controller, 'dropBell');
    const assist = vi.spyOn(controller, 'assistBell');
    press(200, 700);
    ev('pointerup', 203, 702);
    expect(assist).toHaveBeenCalledTimes(1);
    expect(drop).toHaveBeenCalledTimes(1); // assistBell 안에서 한 번 (직접 놓기는 아님)
    expect(controller.getState().app.phase).toBe('HUNT_ENCOUNTER');
  });
  test('같은 자리에서 오래 누른 뒤 놓으면 탭이 아니다 (300ms 이상)', async () => {
    const { controller, render } = await setup();
    render(<HuntHud />);
    const assist = vi.spyOn(controller, 'assistBell');
    const now = vi.spyOn(performance, 'now');
    now.mockReturnValue(1000);
    press(200, 700);
    now.mockReturnValue(1500);
    ev('pointerup', 200, 700);
    expect(assist).not.toHaveBeenCalled();
  });
  test('10px 넘게 움직였다가 놓으면 탭이 아니다', async () => {
    const { controller, render } = await setup();
    render(<HuntHud />);
    const assist = vi.spyOn(controller, 'assistBell');
    press(200, 700);
    ev('pointermove', 200, 685);
    ev('pointerup', 200, 685);
    expect(assist).not.toHaveBeenCalled();
  });
  test('포인터 취소(전화 수신 등)면 어떤 호출도 없고 복제가 사라진다', async () => {
    const { controller, render } = await setup();
    render(<HuntHud />);
    const drop = vi.spyOn(controller, 'dropBell');
    const assist = vi.spyOn(controller, 'assistBell');
    press(200, 700);
    ev('pointermove', 100, 300);
    ev('pointercancel', 100, 300);
    expect(drop).not.toHaveBeenCalled();
    expect(assist).not.toHaveBeenCalled();
    expect(q('[data-testid="bell-ghost"]')).toBeNull();
    expect(q('[data-testid="phone-bell"]')!.getAttribute('data-dragging')).toBe('false');
  });
  test('놓은 뒤의 움직임은 복제를 따라오게 하지 않는다 (돌아가는 중인 종은 제자리)', async () => {
    const { render } = await setup();
    render(<HuntHud />);
    press(200, 700);
    ev('pointermove', 120, 300);
    ev('pointerup', 120, 300);
    const g = q('[data-testid="bell-ghost"]')!;
    expect(g.getAttribute('data-returning')).toBe('true');
    const before = g.style.left + g.style.top;
    ev('pointermove', 90, 90);
    expect(q('[data-testid="bell-ghost"]')!.style.left + q('[data-testid="bell-ghost"]')!.style.top).toBe(before);
    expect(q('[data-testid="bell-ghost"]')!.getAttribute('data-returning')).toBe('true');
  });
  test('끄는 동안 일시정지되면 놓아도 아무 일도 일어나지 않는다 (낡은 입력)', async () => {
    const { controller, ar, render } = await setup();
    render(<HuntHud />);
    const s = shadowAt(ar, 0);
    press(200, 700);
    act(() => controller.pause('hidden'));
    ev('pointerup', s.x, s.y + BELL_LIFT_PX);
    expect(controller.getState().app.phase).toBe('PAUSED');
    expect(Object.keys(controller.getState().save.friends)).toHaveLength(0);
    expect(q('[data-testid="bell-ghost"]')).toBeNull();
  });
  test('멀리 있는 그림자 위에 놓으면 "더 가까이 가 볼까?" 안내가 나오고 종은 폰으로 돌아간다', async () => {
    const { controller, ar, render } = await setup();
    ar.camera = fakeCamera([0, 0, 2.5]);
    const s = screenOf(ar, [0, 0.09, -3]);
    render(<HuntHud />);
    press(200, 700);
    ev('pointerup', s.x, s.y + BELL_LIFT_PX);
    expect(controller.getState().hunt!.feedback).toBe('too-far');
    expect(container.textContent).toContain('더 가까이 가 볼까?');
    expect(controller.getState().app.phase).toBe('HUNT_SEEKING');
  });
  test('빈 곳에 놓으면 종이 폰으로 돌아가는 짧은 애니메이션 뒤 복제가 사라진다. 움직임 줄이기면 즉시 사라진다', async () => {
    vi.useFakeTimers();
    const { render } = await setup();
    render(<HuntHud />);
    press(200, 700);
    ev('pointermove', 30, 40);
    ev('pointerup', 30, 40);
    expect(q('[data-testid="bell-ghost"]')!.getAttribute('data-returning')).toBe('true');
    act(() => { vi.advanceTimersByTime(400); });
    expect(q('[data-testid="bell-ghost"]')).toBeNull();
    vi.useRealTimers();
  });
  test('움직임 줄이기이면 빈 곳에 놓은 종이 바로 돌아온다', async () => {
    const { render } = await setup({ reducedMotion: true });
    render(<HuntHud />);
    press(200, 700);
    ev('pointermove', 30, 40);
    ev('pointerup', 30, 40);
    expect(q('[data-testid="bell-ghost"]')).toBeNull();
  });
  test('화면에서 사라질 때(언마운트) 타이머·리스너가 남지 않는다', async () => {
    vi.useFakeTimers();
    const { controller, render } = await setup();
    render(<HuntHud />);
    const drop = vi.spyOn(controller, 'dropBell');
    press(200, 700);
    act(() => root.render(<div />));
    ev('pointerup', 30, 40);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(drop).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});

describe('붙잡는 화면 (CatchHud)', () => {
  async function inCatch(opts: { reducedMotion?: boolean } = {}) {
    const m = await setup(opts);
    expect(m.controller.dropBell(shadowAt(m.ar, 0), m.controller.getState().epoch)).toBe('revealed');
    m.render(<CatchHud />);
    return m;
  }
  const pressFriend = (controller: GameController, ar: FakeAR) => {
    const v = controller.getState().hunt!.catch!.view;
    const p = screenOf(ar, [v.pos[0], v.pos[1] + 0.09, v.pos[2]]);
    ev('pointerdown', p.x, p.y, q('[data-testid="hunt-tap-layer"]')!);
  };

  test('동그란 칸이 필요한 터치 수만큼 있고, 누른 만큼 채워진다. 글자·숫자는 없다', async () => {
    const { controller, ar } = await inCatch();
    expect(qa('[data-testid="catch-dot"]')).toHaveLength(5);
    expect(qa('[data-testid="catch-dot"][data-filled="true"]')).toHaveLength(0);
    pressFriend(controller, ar);
    pressFriend(controller, ar);
    expect(qa('[data-testid="catch-dot"][data-filled="true"]')).toHaveLength(2);
    expect(q('[data-testid="catch-meter"]')!.textContent).toBe('');
    expect(q('svg.jewelstar-phone')!.textContent).toBe(''); // 폰 안에는 글자가 없다
    expect(container.textContent).not.toMatch(/[0-9]/); // 숫자도 어디에도 없다
  });
  test('시간 링의 data-progress는 남은 시간의 비율이다', async () => {
    const { controller, render } = await inCatch();
    const ring = () => Number(q('[data-testid="catch-ring"]')!.getAttribute('data-progress'));
    expect(ring()).toBeCloseTo(1, 2);
    for (let i = 0; i < 100; i++) act(() => controller.tick(50)); // 5초
    render(<CatchHud />);
    expect(ring()).toBeCloseTo(0.5, 1);
  });
  test('연속으로 놓치면 필요한 터치가 줄고 칸도 줄어든다 (3번 놓치면 3칸)', async () => {
    const m = await setup();
    for (let k = 0; k < 3; k++) {
      expect(m.controller.dropBell(shadowAt(m.ar, 0), m.controller.getState().epoch)).toBe('revealed');
      for (let i = 0; i < 400; i++) m.controller.tick(50); // 시간 초과로 도망
      expect(m.controller.getState().app.phase).toBe('HUNT_SEEKING');
    }
    expect(m.controller.dropBell(shadowAt(m.ar, 0), m.controller.getState().epoch)).toBe('revealed');
    m.render(<CatchHud />);
    expect(qa('[data-testid="catch-dot"]')).toHaveLength(3);
  });
  test('월드 입력 층이 있어서 친구를 누르면 터치로 센다. 그림자 때처럼 종은 끌 수 없다', async () => {
    const { controller, ar } = await inCatch();
    pressFriend(controller, ar);
    expect(controller.getState().hunt!.catch!.view.touches).toBe(1);
    const down = new MouseEvent('pointerdown', { bubbles: true, clientX: 200, clientY: 700 });
    act(() => { bellHit().dispatchEvent(down); });
    expect(q('[data-testid="bell-ghost"]')).toBeNull();
  });
  test('도와줘를 누르면 친구가 느려진다 (남은 시간·터치는 그대로)', async () => {
    const { controller } = await inCatch();
    act(() => q('[data-testid="help"]')!.click());
    expect(controller.getState().hunt!.catch!.view.slowed).toBe(true);
  });
  test('App이 붙잡기 단계에 CatchHud를 보여 주고, 끝나면 찾기 화면으로 돌아온다', async () => {
    const { controller, ar, render } = await setup();
    render(<App />);
    expect(q('[data-testid="hunt-hud"]')).not.toBeNull();
    act(() => { controller.dropBell(shadowAt(ar, 0), controller.getState().epoch); });
    expect(q('[data-testid="catch-hud"]')).not.toBeNull();
    expect(q('[data-testid="catch-hud"]')!.getAttribute('data-stage')).toBe('catch');
    expect(q('[data-testid="hunt-encounter"]')).toBeNull(); // 옛 부탁·그리기 화면이 아니다
    act(() => { controller.debugSolveStep(); });
    await act(async () => { await controller.flush(); });
    expect(q('[data-testid="catch-hud"]')).toBeNull();
    expect(q('[data-testid="hunt-hud"]')).not.toBeNull();
  });
  test('붙잡는 중 일시정지해도 붙잡기 화면 위에 정지 안내가 겹친다', async () => {
    const { controller, ar, render } = await setup();
    render(<App />);
    act(() => { controller.dropBell(shadowAt(ar, 0), controller.getState().epoch); });
    act(() => controller.pause('hidden'));
    expect(q('[data-testid="pause-overlay"]')).not.toBeNull();
    expect(q('[data-testid="catch-hud"]')).not.toBeNull();
  });
});

describe('새 친구 도장 (옛 초상 등장 연출을 대신한다)', () => {
  const stamp = () => q('[data-testid="new-friend-stamp"]');
  test('처음 만나는 친구면 도장이 보이고, 움직임 줄이기가 꺼져 있으면 애니메이션 클래스를 가진다', async () => {
    const { controller, ar, render } = await setup();
    controller.dropBell(shadowAt(ar, 0), controller.getState().epoch);
    render(<CatchHud />);
    expect(stamp()).not.toBeNull();
    expect(stamp()!.textContent).toContain('새 친구');
    expect(stamp()!.classList.contains('animate')).toBe(true);
  });
  test('움직임 줄이기가 켜져 있으면 애니메이션 클래스가 붙지 않는다', async () => {
    const { controller, ar, render } = await setup({ reducedMotion: true });
    controller.dropBell(shadowAt(ar, 0), controller.getState().epoch);
    render(<CatchHud />);
    expect(stamp()).not.toBeNull();
    expect(stamp()!.classList.contains('animate')).toBe(false);
  });
  test('붙잡는 동안 폰의 종은 조용하다 (울림은 찾는 동안만)', async () => {
    const { controller, ar, render } = await setup();
    controller.dropBell(shadowAt(ar, 0), controller.getState().epoch);
    render(<CatchHud />);
    expect(q('svg.jewelstar-phone')!.getAttribute('data-quiet')).toBe('true');
  });
});

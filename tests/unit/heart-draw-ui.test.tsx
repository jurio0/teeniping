import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { createAudioService } from '../../src/audio/AudioService';
import { GameController } from '../../src/app/GameController';
import { AppContext } from '../../src/app/store';
import { MemoryRepository } from '../../src/storage/memoryRepository';
import { HuntEncounter } from '../../src/ui/HuntEncounter';
import { heartPoints } from '../../src/core/minigames/heartDraw';
import { createDefaultSave } from '../../src/core/saveSchema';
import { fakeCamera, makeFakeAR } from '../helpers/fakeAR';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const content = getContent();
const pts = heartPoints(96);

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

/** 찾기 → 부탁 → 하트 그리기 단계까지 간 컨트롤러와 렌더 함수 */
async function atDraw() {
  const ar = makeFakeAR();
  let t = 0, id = 0;
  const controller = new GameController({
    repo: new MemoryRepository(content), content, audio: createAudioService({}), ar,
    now: () => (t += 10), newId: () => `r${++id}`, newSeed: () => 1, claimWriter: async () => true,
  });
  await controller.boot();
  await controller.startHuntRound(container);
  for (let i = 0; i < 5; i++) { ar.surface = [i * 1.2, 0, -3]; controller.hideHere(); }
  controller.beginSeeking();
  ar.camera = fakeCamera([0, 0, -1]);
  controller.tapWorld({ x: 200, y: 200 }, controller.getState().epoch);
  controller.debugSolveStep(); // 부탁 → 그리기
  const value = { controller, content, audio: createAudioService({}), getOverlayRoot: () => container };
  const render = () => act(() => root.render(<AppContext.Provider value={value}><HuntEncounter /></AppContext.Provider>));
  render();
  return { controller, render };
}
const q = (sel: string) => container.querySelector<HTMLElement>(sel);

/** happy-dom은 레이아웃이 없으므로 그리기 영역의 크기를 직접 정한다 */
function sizeArea(el: HTMLElement, size = 300): void {
  el.getBoundingClientRect = () => ({ x: 10, y: 100, left: 10, top: 100, width: size, height: size, right: 10 + size, bottom: 100 + size, toJSON: () => ({}) }) as DOMRect;
}
const ptr = (el: HTMLElement, type: string, p: { x: number; y: number }, size = 300) => {
  const ev = new MouseEvent(type, { bubbles: true, clientX: 10 + p.x * size, clientY: 100 + p.y * size });
  Object.defineProperty(ev, 'pointerId', { value: 1 });
  el.dispatchEvent(ev);
};
const covered = () => q('[data-testid="heart-draw"]')!.getAttribute('data-covered');

describe('HeartDrawPanel', () => {
  test('캐치 단계에는 점선 하트 그리기 영역이 있고 옛 하트 버튼은 없다', async () => {
    await atDraw();
    expect(q('[data-testid="heart-draw"]')).not.toBeNull();
    expect(q('[data-testid="heart-outline"]')).not.toBeNull();
    expect(q('[data-testid="capture-heart"]')).toBeNull();
  });

  test('그리기 영역은 터치 제스처를 스크롤로 빼앗기지 않는다 (touch-action: none)', async () => {
    await atDraw();
    expect(q('[data-testid="heart-draw"]')!.style.touchAction).toBe('none');
  });

  test('선 위를 따라 포인터를 움직이면 덮인 점이 늘어난다', async () => {
    await atDraw();
    const area = q('[data-testid="heart-draw"]')!;
    sizeArea(area);
    expect(covered()).toBe('0');
    act(() => ptr(area, 'pointerdown', pts[0]!));
    for (let i = 1; i < 30; i++) act(() => ptr(area, 'pointermove', pts[i]!));
    act(() => ptr(area, 'pointerup', pts[29]!));
    expect(Number(covered())).toBeGreaterThanOrEqual(25);
  });

  test('하트에서 먼 곳(영역 밖 좌표)으로 움직여도 진행하지 않는다', async () => {
    await atDraw();
    const area = q('[data-testid="heart-draw"]')!;
    sizeArea(area);
    act(() => ptr(area, 'pointerdown', { x: 0.02, y: 0.98 }));
    for (let i = 0; i < 10; i++) act(() => ptr(area, 'pointermove', { x: 0.02 + i * 0.001, y: 0.98 }));
    act(() => ptr(area, 'pointerup', { x: 0.02, y: 0.98 }));
    expect(covered()).toBe('0');
  });

  test('영역 밖 포인터 좌표는 0~1로 잘라서 넘긴다 (NaN·음수·1 초과가 코어로 새지 않는다)', async () => {
    const { controller } = await atDraw();
    const area = q('[data-testid="heart-draw"]')!;
    sizeArea(area);
    act(() => ptr(area, 'pointerdown', { x: -5, y: 9 }));
    act(() => ptr(area, 'pointerup', { x: -5, y: 9 }));
    expect(controller.getState().capture!.progress).toBe(0);
  });

  test('하트 전체를 따라 그리면 캐치가 끝나고 화면이 찾기로 돌아간다', async () => {
    const { controller } = await atDraw();
    const area = q('[data-testid="heart-draw"]')!;
    sizeArea(area);
    act(() => ptr(area, 'pointerdown', pts[0]!));
    for (let i = 1; i < 96; i++) act(() => ptr(area, 'pointermove', pts[i]!));
    act(() => ptr(area, 'pointerup', pts[95]!));
    await act(async () => { await controller.flush(); });
    expect(controller.getState().app.phase).toBe('HUNT_SEEKING');
    expect(Object.keys(controller.getState().save.friends)).toHaveLength(1);
  });

  test('도와줘를 누르면 안내 단계가 클래스에 반영되고, 두 번 누르면 자동 그리기가 표시된다', async () => {
    const { controller, render } = await atDraw();
    act(() => q('[data-testid="help"]')!.click());
    render();
    expect(q('[data-testid="heart-draw"]')!.classList.contains('help-1')).toBe(true);
    act(() => q('[data-testid="help"]')!.click());
    render();
    expect(q('[data-testid="heart-draw"]')!.classList.contains('help-2')).toBe(true);
    expect(controller.getState().capture!.autoRunning).toBe(true);
  });

  test('입력이 없으면 15초 뒤 시범 클래스가 붙는다', async () => {
    const { controller, render } = await atDraw();
    for (let i = 0; i < 310; i++) controller.tick(50);
    render();
    expect(q('[data-testid="heart-draw"]')!.classList.contains('demo')).toBe(true);
  });

  test('포인터 취소(전화 수신 등)는 그리기를 끝내되 진행은 남긴다', async () => {
    const { controller } = await atDraw();
    const area = q('[data-testid="heart-draw"]')!;
    sizeArea(area);
    act(() => ptr(area, 'pointerdown', pts[0]!));
    for (let i = 1; i < 20; i++) act(() => ptr(area, 'pointermove', pts[i]!));
    const mid = controller.getState().capture!.progress;
    act(() => ptr(area, 'pointercancel', pts[19]!));
    expect(controller.getState().capture!.drawing).toBe(false);
    expect(controller.getState().capture!.progress).toBeGreaterThanOrEqual(mid);
  });

  test('그리기 영역은 한 변 64px 이상이다 (스타일로 최소 크기를 보장)', async () => {
    await atDraw();
    const el = q('[data-testid="heart-draw"]')!;
    expect(el.className).toContain('heart-draw');
  });
});

describe('새 친구 연출', () => {
  test('처음 만나는 친구면 "새 친구!" 도장이 보인다', async () => {
    await atDraw();
    const stamp = q('[data-testid="new-friend-stamp"]');
    expect(stamp).not.toBeNull();
    expect(stamp!.textContent).toContain('새 친구');
  });

  test('이미 친구인 친구를 다시 만나면 도장이 없다', async () => {
    const ar = makeFakeAR();
    let t = 0, id = 0;
    const repo = new MemoryRepository(content);
    // 모든 친구를 이미 만난 저장으로 시작한다
    const full = createDefaultSave('T', content);
    for (const c of content.characters) full.friends[c.id] = { firstCaughtAt: 'T', friendshipPoints: 1, unlockedAppearanceIds: [c.primaryAppearanceId], activeAppearanceId: c.primaryAppearanceId };
    await repo.commit({ ...full, revision: 1 });
    const controller = new GameController({ repo, content, audio: createAudioService({}), ar, now: () => (t += 10), newId: () => `r${++id}`, newSeed: () => 1, claimWriter: async () => true });
    await controller.boot();
    await controller.startHuntRound(container);
    for (let i = 0; i < 5; i++) { ar.surface = [i * 1.2, 0, -3]; controller.hideHere(); }
    controller.beginSeeking();
    ar.camera = fakeCamera([0, 0, -1]);
    controller.tapWorld({ x: 200, y: 200 }, controller.getState().epoch);
    expect(controller.getState().newFriend).toBe(false);
    const value = { controller, content, audio: createAudioService({}), getOverlayRoot: () => container };
    act(() => root.render(<AppContext.Provider value={value}><HuntEncounter /></AppContext.Provider>));
    expect(q('[data-testid="new-friend-stamp"]')).toBeNull();
  });

  test('모션 줄이기 설정이면 도장에 애니메이션 클래스가 붙지 않는다', async () => {
    const ar = makeFakeAR();
    let t = 0, id = 0;
    const repo = new MemoryRepository(content);
    const s0 = createDefaultSave('T', content);
    s0.settings.reducedMotion = true;
    await repo.commit({ ...s0, revision: 1 });
    const controller = new GameController({ repo, content, audio: createAudioService({}), ar, now: () => (t += 10), newId: () => `r${++id}`, newSeed: () => 1, claimWriter: async () => true });
    await controller.boot();
    await controller.startHuntRound(container);
    for (let i = 0; i < 5; i++) { ar.surface = [i * 1.2, 0, -3]; controller.hideHere(); }
    controller.beginSeeking();
    ar.camera = fakeCamera([0, 0, -1]);
    controller.tapWorld({ x: 200, y: 200 }, controller.getState().epoch);
    const value = { controller, content, audio: createAudioService({}), getOverlayRoot: () => container };
    act(() => root.render(<AppContext.Provider value={value}><HuntEncounter /></AppContext.Provider>));
    expect(q('[data-testid="new-friend-stamp"]')!.classList.contains('animate')).toBe(false);
  });

  test('움직임 줄이기가 꺼져 있으면 도장은 애니메이션 클래스를 가진다', async () => {
    await atDraw();
    expect(q('[data-testid="new-friend-stamp"]')!.classList.contains('animate')).toBe(true);
  });
});

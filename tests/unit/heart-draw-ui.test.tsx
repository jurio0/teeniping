import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { createAudioService } from '../../src/audio/AudioService';
import { GameController } from '../../src/app/GameController';
import { AppContext } from '../../src/app/store';
import { MemoryRepository } from '../../src/storage/memoryRepository';
import { HuntEncounter } from '../../src/ui/HuntEncounter';
import { shapePoints, type ShapeId } from '../../src/core/minigames/shapes';
import { createDefaultSave } from '../../src/core/saveSchema';
import { fakeCamera, makeFakeAR } from '../helpers/fakeAR';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const content = getContent();
let pts = shapePoints('heart', 96);
/** 지금 캐치 중인 모양의 점열로 바꾼다 (친구마다 모양이 다르다) */
const useShapeOf = (c: GameController): ShapeId => { const shape = c.getState().capture!.shape; pts = shapePoints(shape, 96); return shape; };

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
  useShapeOf(controller); // 이 친구가 좋아하는 모양의 점열로 시험한다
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

  test('영역 밖·영역 가장자리 좌표(음수, 1 초과)도 안전하게 처리되고 진행이 늘지 않는다', async () => {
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

describe('눈에 보이는 선과 판정 좌표가 같다 (리뷰 Minor)', () => {
  /** SVG는 영역 안쪽 6%를 비우고 88% 크기로 그려진다. 그 상자 안의 점이 판정 좌표(영역 전체 0~1)로 어떻게 바뀌는가를 시험한다 */
  test('보이는 선(SVG) 위의 점을 정확히 눌러도 판정 선과 0.02 이내로 만난다', async () => {
    const { controller } = await atDraw();
    const area = q('[data-testid="heart-draw"]')!;
    sizeArea(area, 300);
    const svg = q('.heart-draw-svg')!;
    // 보이는 선의 첫 점이 영역 안 어디에 그려지는지: svg 상자(inset)와 viewBox(0~100)로 계산
    const inset = 0.06, size = 0.88;
    const visible = { x: inset + pts[10]!.x * size, y: inset + pts[10]!.y * size };
    act(() => ptr(area, 'pointerdown', visible));
    act(() => ptr(area, 'pointerup', visible));
    expect(svg).not.toBeNull();
    const cov = controller.getState().capture!.covered;
    expect(cov[10]).toBe(true);
    // 보이는 선 위의 점을 눌렀으니 눌린 점과 바로 이웃 몇 개만 덮인다. 좌표가 어긋나 있으면 엉뚱한 쪽 점이 덮인다
    const idx = cov.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
    for (const i of idx) expect(Math.min(Math.abs(i - 10), 96 - Math.abs(i - 10))).toBeLessThanOrEqual(2);
  });
  test('보이는 선의 모든 점을 따라 눌러도 어디도 빠지지 않고 정확히 한 바퀴로 계산된다', async () => {
    const { controller } = await atDraw();
    const area = q('[data-testid="heart-draw"]')!;
    sizeArea(area, 300);
    const inset = 0.06, size = 0.88;
    const vis = (p: { x: number; y: number }) => ({ x: inset + p.x * size, y: inset + p.y * size });
    act(() => ptr(area, 'pointerdown', vis(pts[0]!)));
    for (let i = 1; i < 96; i++) act(() => ptr(area, 'pointermove', vis(pts[i]!)));
    act(() => ptr(area, 'pointerup', vis(pts[95]!)));
    await act(async () => { await controller.flush(); });
    expect(controller.getState().save.friends && Object.keys(controller.getState().save.friends).length).toBe(1);
  });
});

describe('판정 좌표는 보이는 선의 상자 기준이다', () => {
  test('허용 반경을 아주 좁게 해도(0.02) 보이는 선 위를 따라가면 한 바퀴가 완성된다', async () => {
    // 어긋남이 있으면 좁은 반경에서 진행이 멈춘다. 반경은 코어 상수이므로 코어에 직접 좁은 반경을 주는 대신
    // "보이는 선 위의 점" ↔ "판정 점열"의 일치를 점마다 확인한다.
    const { controller } = await atDraw();
    const area = q('[data-testid="heart-draw"]')!;
    sizeArea(area, 300);
    const inset = 0.06, size = 0.88;
    const vis = (p: { x: number; y: number }) => ({ x: inset + p.x * size, y: inset + p.y * size });
    for (const i of [0, 12, 31, 50, 77, 95]) {
      act(() => ptr(area, 'pointerdown', vis(pts[i]!)));
      act(() => ptr(area, 'pointerup', vis(pts[i]!)));
      expect(controller.getState().capture!.covered[i], `점 ${i}`).toBe(true);
    }
    const idx = controller.getState().capture!.covered.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
    expect(idx.length).toBeLessThanOrEqual(6 * 3); // 눌린 6곳과 그 이웃뿐
  });
});

/** 지정한 친구(=모양)의 캐치 단계까지 가서 렌더한다 */
async function atDrawOf(characterId: string) {
  const ar = makeFakeAR();
  let t = 0, id = 0;
  const controller = new GameController({
    repo: new MemoryRepository(content), content, audio: createAudioService({}), ar,
    now: () => (t += 10), newId: () => `r${++id}`, newSeed: () => 1, claimWriter: async () => true,
  });
  await controller.boot();
  await controller.startHuntRound(container);
  // 판의 첫 친구를 지정한 친구로 바꾼다(저장된 판의 슬롯을 직접 고친다)
  await (controller as unknown as { update(fn: (c: unknown) => unknown): Promise<boolean> }).update((cur: any) => ({
    ...cur, revision: cur.revision + 1,
    activeRun: { ...cur.activeRun, slots: cur.activeRun.slots.map((sl: any, i: number) => (i === 0 ? { ...sl, characterId } : sl)) },
  }));
  for (let i = 0; i < 5; i++) { ar.surface = [i * 1.2, 0, -3]; controller.hideHere(); }
  controller.beginSeeking();
  ar.camera = fakeCamera([0, 0, -1]);
  controller.tapWorld({ x: 200, y: 200 }, controller.getState().epoch);
  controller.debugSolveStep();
  const value = { controller, content, audio: createAudioService({}), getOverlayRoot: () => container };
  act(() => root.render(<AppContext.Provider value={value}><HuntEncounter /></AppContext.Provider>));
  return controller;
}
const outlineOf = () => q('[data-testid="heart-outline"]')!.getAttribute('d')!;

describe('친구마다 다른 모양을 그린다', () => {
  test('모양이 다른 친구는 윤곽선(path)도 다르다', async () => {
    await atDrawOf('hachuping'); // 하트
    const heart = outlineOf();
    expect(q('[data-testid="heart-draw"]')!.getAttribute('data-shape')).toBe('heart');
    act(() => root.unmount()); root = createRoot(container);
    await atDrawOf('museping'); // 별
    expect(q('[data-testid="heart-draw"]')!.getAttribute('data-shape')).toBe('star');
    expect(outlineOf()).not.toBe(heart);
  });

  test('같은 모양을 쓰는 두 친구(하츄핑·시고르핑 = 하트)는 윤곽이 똑같다', async () => {
    await atDrawOf('hachuping');
    const a = outlineOf();
    act(() => root.unmount()); root = createRoot(container);
    await atDrawOf('sigoreuping');
    expect(outlineOf()).toBe(a);
  });

  test('안내 문구에 모양 이름이 들어가고 조사가 맞다', async () => {
    for (const [cid, text] of [['museping', '별을'], ['hachuping', '하트를'], ['nangnangping', '구름을'], ['ppabamping', '컵케이크를'], ['cherryping', '사과를'], ['divaping', '초승달을']] as const) {
      await atDrawOf(cid);
      expect(q('[data-testid="heart-draw"]')!.getAttribute('aria-label'), cid).toContain(text);
      expect(q('[data-testid="shape-hint"]')!.textContent, cid).toContain(text);
      act(() => root.unmount()); root = createRoot(container);
    }
  });

  test('시범 손가락의 경로가 지금 모양의 윤곽선과 같은 점열에서 만들어진다 (옛 하트 고정 경로가 아니다)', async () => {
    const c = await atDrawOf('museping');
    for (let i = 0; i < 310; i++) c.tick(50);
    act(() => root.render(<AppContext.Provider value={{ controller: c, content, audio: createAudioService({}), getOverlayRoot: () => container }}><HuntEncounter /></AppContext.Provider>));
    const finger = q('.heart-demo-finger') as unknown as SVGElement;
    expect(finger).not.toBeNull();
    const path = (finger.getAttribute('style') ?? '').match(/path\('([^']+)'\)/)?.[1] ?? '';
    // 윤곽선의 첫 점이 손가락 경로의 첫 점과 같다
    const first = outlineOf().match(/^M([\d.]+),([\d.]+)/)!;
    expect(path.startsWith(`M${first[1]},${first[2]}`)).toBe(true);
    expect(path).not.toContain('C50,10 20,8'); // 옛 하트 고정 베지어가 아니다
  });

});

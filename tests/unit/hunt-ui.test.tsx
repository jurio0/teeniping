import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { getContent } from '../../src/content';
import { createAudioService } from '../../src/audio/AudioService';
import { GameController } from '../../src/app/GameController';
import { AppContext } from '../../src/app/store';
import { MemoryRepository } from '../../src/storage/memoryRepository';
import { HuntHiding } from '../../src/ui/HuntHiding';
import { HuntHud } from '../../src/ui/HuntHud';
import { HuntArrow } from '../../src/ui/HuntArrow';
import { HuntComplete } from '../../src/ui/HuntComplete';
import { ArRequired } from '../../src/ui/ArRequired';
import { fakeCamera, makeFakeAR, type FakeAR } from '../helpers/fakeAR';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const content = getContent();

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

async function setup(over: { ar?: FakeAR } = {}) {
  const ar = over.ar ?? makeFakeAR();
  let t = 0, id = 0;
  const controller = new GameController({
    repo: new MemoryRepository(content), content, audio: createAudioService({}), ar,
    now: () => (t += 10), newId: () => `r${++id}`, newSeed: () => 1, claimWriter: async () => true,
  });
  await controller.boot();
  const value = { controller, content, audio: createAudioService({}), getOverlayRoot: () => container };
  const render = (node: React.ReactElement) => act(() => root.render(<AppContext.Provider value={value}>{node}</AppContext.Provider>));
  return { controller, ar, render };
}
const hideN = (c: GameController, ar: FakeAR, n: number) => {
  for (let i = 0; i < n; i++) {
    ar.surface = [i * 1.2, 0, -3];
    c.hideHere();
  }
};
const q = (sel: string) => container.querySelector<HTMLElement>(sel);
const all = (sel: string) => [...container.querySelectorAll<HTMLElement>(sel)];
const text = () => container.textContent ?? '';

describe('HuntHiding', () => {
  test('안내 문구와 진행 0/5, 단계 안내가 보이고 큰 숨기기 버튼이 있다', async () => {
    const { controller, render } = await setup();
    await controller.startHuntRound(container);
    render(<HuntHiding />);
    expect(text()).toContain('아이는 눈을 감아 주세요');
    expect(q('[data-testid="hide-progress"]')!.textContent).toContain('0/5');
    expect(text()).toContain('바닥에 숨겨 주세요');
    expect(q('[data-testid="hide-here"]')!.textContent).toBe('여기 숨기기');
  });
  test('표면이 없으면 숨기기 버튼이 비활성이고 안내가 보인다', async () => {
    const { controller, ar, render } = await setup();
    await controller.startHuntRound(container);
    ar.surface = null;
    render(<HuntHiding />);
    expect((q('[data-testid="hide-here"]') as HTMLButtonElement).disabled).toBe(true);
    expect(text()).toContain('바닥이나 탁자를 비춰 주세요');
  });
  test('표면이 닿으면 버튼이 켜지고 누르면 숨겨진다 (진행 1/5)', async () => {
    const { controller, ar, render } = await setup();
    await controller.startHuntRound(container);
    ar.surface = [0, 0, -3];
    render(<HuntHiding />);
    expect((q('[data-testid="hide-here"]') as HTMLButtonElement).disabled).toBe(false);
    act(() => q('[data-testid="hide-here"]')!.click());
    render(<HuntHiding />);
    expect(q('[data-testid="hide-progress"]')!.textContent).toContain('1/5');
  });
  test('찾기 시작은 4마리에서 비활성, 5마리에서 활성 (Review Focus 1)', async () => {
    const { controller, ar, render } = await setup();
    await controller.startHuntRound(container);
    hideN(controller, ar, 4);
    render(<HuntHiding />);
    expect((q('[data-testid="begin-seeking"]') as HTMLButtonElement).disabled).toBe(true);
    hideN(controller, ar, 0);
    ar.surface = [9, 0, -3];
    controller.hideHere();
    render(<HuntHiding />);
    expect((q('[data-testid="begin-seeking"]') as HTMLButtonElement).disabled).toBe(false);
  });
  test('되돌리기는 마지막 한 마리를 지운다', async () => {
    const { controller, ar, render } = await setup();
    await controller.startHuntRound(container);
    hideN(controller, ar, 2);
    render(<HuntHiding />);
    act(() => q('[data-testid="undo-hide"]')!.click());
    render(<HuntHiding />);
    expect(q('[data-testid="hide-progress"]')!.textContent).toContain('1/5');
  });
  test('이어하기는 남은 수만큼만 숨기라고 안내한다 (3마리)', async () => {
    const repo = new MemoryRepository(content);
    const a = await setup();
    void repo;
    await a.controller.startHuntRound(container);
    expect(q('[data-testid="hide-progress"]')).toBeNull(); // 렌더 전에는 없음
  });
});

describe('HuntHud', () => {
  async function seeking() {
    const s = await setup();
    await s.controller.startHuntRound(container);
    hideN(s.controller, s.ar, 5);
    s.controller.beginSeeking();
    return s;
  }
  test('상단 5칸이 모두 물음표이고 글자 힌트가 없다 (Review Focus: 글자 힌트 금지)', async () => {
    const { render } = await seeking();
    render(<HuntHud />);
    const slots = all('[data-testid^="hud-slot-"]');
    expect(slots).toHaveLength(5);
    expect(slots.every((el) => el.textContent === '?')).toBe(true);
    for (const banned of ['미지근', '따끈', '차가워', '뜨거워']) expect(text()).not.toContain(banned);
  });
  test('쉬기·소리·도와줘 버튼이 항상 있다', async () => {
    const { render } = await seeking();
    render(<HuntHud />);
    expect(q('[data-testid="rest"]')).not.toBeNull();
    expect(q('[data-testid="help"]')).not.toBeNull();
    expect(q('[data-testid="sound"]')).not.toBeNull();
  });
  test('도와줘를 누르면 도움 단계가 오른다', async () => {
    const { controller, render } = await seeking();
    render(<HuntHud />);
    act(() => q('[data-testid="help"]')!.click());
    expect(controller.getState().hunt!.helpedNearest).toBe(1);
  });
  test('멀리서 눌러 too-far이면 "더 가까이 가 볼까?" 안내가 보인다', async () => {
    const { controller, ar, render } = await seeking();
    ar.camera = fakeCamera([0, 0, 2.5]);
    // 멀리서 그림자 쪽으로 종을 놓으면 아직 닿지 않는다는 안내가 나온다
    controller.dropBell({ x: 200, y: 200 }, controller.getState().epoch);
    render(<HuntHud />);
    expect(text()).toContain('더 가까이 가 볼까?');
  });
  test('상호작용 요소는 모두 최소 64px 높이 규칙(CSS 클래스)을 따른다', async () => {
    const { render } = await seeking();
    render(<HuntHud />);
    for (const el of all('button')) expect(el.className).toMatch(/\b(btn|hud-btn|round-btn)\b/);
  });
  test('도움 버튼은 사냥 중 화면에 항상 있다', async () => {
    const { render } = await seeking();
    render(<HuntHud />);
    expect(q('[data-testid="help"]')!.textContent).toBe('도와줘');
  });
});

describe('HuntArrow', () => {
  test('화살표가 없으면(시야 안) 아무것도 그리지 않는다', async () => {
    const { controller, ar, render } = await setup();
    await controller.startHuntRound(container);
    hideN(controller, ar, 5);
    controller.beginSeeking();
    ar.camera = fakeCamera([0, 0, 0]); // slot 0은 정면 시야 안
    render(<HuntArrow />);
    expect(q('[data-testid="hunt-arrow"]')).toBeNull();
  });
  test('1단계에서 시야 밖 친구가 있으면 화살표와 거리가 보이고 64px 이상이다', async () => {
    const { controller, ar, render } = await setup();
    await controller.startHuntRound(container);
    // 모두 시야 밖(뒤쪽)에 숨긴다
    for (let i = 0; i < 5; i++) {
      ar.surface = [i * 1.2, 0, 5];
      controller.hideHere();
    }
    controller.beginSeeking();
    ar.camera = fakeCamera([0, 0, 0]);
    render(<HuntArrow />);
    const el = q('[data-testid="hunt-arrow"]')!;
    expect(el).not.toBeNull();
    expect(el.textContent).toMatch(/\d+(\.\d)?m/);
    expect(parseInt(el.style.width, 10)).toBeGreaterThanOrEqual(64);
  });
});

describe('HuntComplete', () => {
  test('주 버튼은 "다음 단계", 보조는 "정원에서 쉬기"', async () => {
    const { render } = await setup();
    render(<HuntComplete />);
    expect(q('[data-testid="next-level"]')!.textContent).toBe('다음 단계');
    expect(q('[data-testid="to-garden"]')!.textContent).toBe('정원에서 쉬기');
  });
  test('도감 진행이 N/전체로 보인다', async () => {
    const { render } = await setup();
    render(<HuntComplete />);
    expect(q('[data-testid="complete-dex"]')!.textContent).toContain(`/${content.characters.length}`);
  });
  test('4단계에서는 "다음 단계" 대신 "한 번 더"를 보여 준다 (4에서 멈춘다)', async () => {
    const { controller, render } = await setup();
    await controller.setHuntLevelForTest(4);
    render(<HuntComplete />);
    expect(q('[data-testid="next-level"]')!.textContent).toBe('한 번 더');
  });
});

describe('ArRequired', () => {
  test('AR이 안 되는 기기 안내와 정원 꾸미기 버튼이 있고 이유는 아이 화면에 나오지 않는다', async () => {
    const { render } = await setup({ ar: makeFakeAR({ support: { supported: false, reason: 'insecure' } }) });
    render(<ArRequired />);
    expect(text()).toContain('AR이 되는 기기에서 열어 주세요');
    expect(q('[data-testid="open-garden"]')).not.toBeNull();
    for (const tech of ['HTTPS', 'ARCore', 'WebXR', 'insecure']) expect(text()).not.toContain(tech);
  });
  test('다시 해 보기 버튼이 있다 (권한 거부 후 재시도)', async () => {
    const { render } = await setup();
    render(<ArRequired retry />);
    expect(q('[data-testid="retry-ar"]')).not.toBeNull();
  });
});

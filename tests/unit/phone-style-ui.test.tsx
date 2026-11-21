import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { getContent } from '../../src/content';
import { createAudioService } from '../../src/audio/AudioService';
import { GameController } from '../../src/app/GameController';
import { App } from '../../src/app/App';
import { AppContext } from '../../src/app/store';
import { MemoryRepository } from '../../src/storage/memoryRepository';
import { PhoneStyleScreen } from '../../src/ui/PhoneStyleScreen';
import { GEM_IDS, RIBBON_IDS, SEASON_STYLE } from '../../src/core/phoneStyle';
import { SEASON_IDS, SEASON_NAME_KO } from '../../src/content/roster';
import { createDefaultSave } from '../../src/core/saveSchema';
import { makeFakeAR } from '../helpers/fakeAR';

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

async function setup(unlocked: string[] = ['gem:pink', 'ribbon:pink'], pick: { gem?: string; ribbon?: string } = {}) {
  const repo = new MemoryRepository(content);
  const s = createDefaultSave('T', content);
  s.phone = { gem: (pick.gem ?? 'pink') as never, ribbon: (pick.ribbon ?? 'pink') as never, unlocked };
  s.friends = { hachuping: { firstCaughtAt: 'T', friendshipPoints: 1, unlockedAppearanceIds: ['hachuping-s7'], activeAppearanceId: 'hachuping-s7' } };
  await repo.commit({ ...s, revision: 1 });
  let t = 0, id = 0;
  const controller = new GameController({ repo, content, audio: createAudioService({}), ar: makeFakeAR(), now: () => (t += 10), newId: () => `r${++id}`, newSeed: () => 1, claimWriter: async () => true });
  await controller.boot();
  const value = { controller, content, audio: createAudioService({}), getOverlayRoot: () => container };
  const render = (node: React.ReactElement) => act(() => root.render(<AppContext.Provider value={value}>{node}</AppContext.Provider>));
  return { controller, render };
}
const q = (s: string) => container.querySelector<HTMLElement>(s);
const qa = (s: string) => [...container.querySelectorAll<HTMLElement>(s)];

describe('폰 꾸미기 화면', () => {
  test('젬 6종, 리본 6종이 모두 보이고 지금 고른 것에 표시가 있다', async () => {
    const { render } = await setup();
    render(<PhoneStyleScreen />);
    expect(qa('[data-testid^="style-gem-"]')).toHaveLength(GEM_IDS.length);
    expect(qa('[data-testid^="style-ribbon-"]')).toHaveLength(RIBBON_IDS.length);
    expect(q('[data-testid="style-gem-pink"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(q('[data-testid="style-ribbon-pink"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(qa('[aria-pressed="true"]')).toHaveLength(2);
  });
  test('큰 폰 미리보기가 지금 고른 모양을 보여 준다', async () => {
    const { render } = await setup(['gem:pink', 'ribbon:pink', 'gem:mint', 'ribbon:white'], { gem: 'mint', ribbon: 'white' });
    render(<PhoneStyleScreen />);
    const preview = q('[data-testid="style-preview"] svg.jewelstar-phone')!;
    expect(preview).not.toBeNull();
    expect(q('[data-testid="style-preview"] [data-testid="phone-gem"]')!.outerHTML).toContain('url(');
  });
  test('열린 것은 눌러서 고를 수 있고, 고르면 저장되고 화면이 바뀐다', async () => {
    const { controller, render } = await setup(['gem:pink', 'ribbon:pink', 'gem:mint']);
    render(<PhoneStyleScreen />);
    expect(q('[data-testid="style-gem-mint"]')!.hasAttribute('disabled')).toBe(false);
    await act(async () => { q('[data-testid="style-gem-mint"]')!.click(); await controller.flush(); });
    expect(controller.getState().save.phone.gem).toBe('mint');
    expect(q('[data-testid="style-gem-mint"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(q('[data-testid="style-gem-pink"]')!.getAttribute('aria-pressed')).toBe('false');
  });
  test('잠긴 것은 눌러도 바뀌지 않고, 자물쇠와 "어느 시즌을 모으면 열리는지"가 보인다', async () => {
    const { controller, render } = await setup();
    render(<PhoneStyleScreen />);
    const locked = q('[data-testid="style-gem-mint"]')!;
    expect(locked.getAttribute('data-locked')).toBe('true');
    expect(locked.getAttribute('aria-disabled')).toBe('true');
    expect(locked.querySelector('[data-testid="style-lock"]')).not.toBeNull();
    const spy = vi.spyOn(controller, 'selectPhoneStyle');
    await act(async () => { locked.click(); await controller.flush(); });
    expect(spy).not.toHaveBeenCalled(); // 컨트롤러가 거부해 주기 전에 화면이 먼저 막는다 (컨트롤러 검증에 기대지 않는다)
    expect(controller.getState().save.phone.gem).toBe('pink');
    // 그림으로 알려 주는 것이 주(主)이고 글자는 보조다: 어느 시즌인지 이름이 붙는다
    const season = SEASON_IDS.find((s) => SEASON_STYLE[s].kind === 'gem' && SEASON_STYLE[s].id === 'mint')!;
    expect(locked.getAttribute('data-unlock-season')).toBe(season);
    expect(locked.getAttribute('aria-label')).toContain(SEASON_NAME_KO[season]);
  });
  test('기본 색은 늘 열려 있다 (잠금 표시 없음)', async () => {
    const { render } = await setup();
    render(<PhoneStyleScreen />);
    expect(q('[data-testid="style-gem-pink"]')!.getAttribute('data-locked')).toBe('false');
    expect(q('[data-testid="style-ribbon-pink"]')!.getAttribute('data-locked')).toBe('false');
  });
  test('열린 개수가 잠긴 개수와 맞는다 (모두 열면 잠금 0)', async () => {
    const all = [...GEM_IDS.map((g) => `gem:${g}`), ...RIBBON_IDS.map((r) => `ribbon:${r}`)];
    const { render } = await setup(all);
    render(<PhoneStyleScreen />);
    expect(qa('[data-locked="true"]')).toHaveLength(0);
    expect(qa('[data-testid="style-lock"]')).toHaveLength(0);
  });
  test('모든 누르는 칸은 64px 이상 규칙(CSS 클래스)을 따르고 버튼이다', async () => {
    const { render } = await setup();
    render(<PhoneStyleScreen />);
    for (const el of qa('[data-testid^="style-gem-"], [data-testid^="style-ribbon-"]')) {
      expect(el.tagName).toBe('BUTTON');
      expect(el.className).toContain('style-swatch');
    }
    expect(q('[data-testid="close-phone-style"]')!.className).toMatch(/\bbtn\b/);
  });
  test('돌아가기를 누르면 홈으로 간다', async () => {
    const { controller, render } = await setup();
    controller.openPhoneStyle();
    expect(controller.getState().app.phase).toBe('PHONE_STYLE');
    render(<App />);
    expect(q('[data-testid="phone-style"]')).not.toBeNull();
    act(() => q('[data-testid="close-phone-style"]')!.click());
    expect(controller.getState().app.phase).toBe('HOME');
  });
  test('홈의 "폰 꾸미기" 버튼으로 열린다 (친구가 있을 때)', async () => {
    const { controller, render } = await setup();
    render(<App />);
    act(() => q('[data-testid="open-phone-style"]')!.click());
    expect(controller.getState().app.phase).toBe('PHONE_STYLE');
  });
});

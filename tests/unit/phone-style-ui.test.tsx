import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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
import { StyleUnlockStamp } from '../../src/ui/StyleUnlockStamp';
import { PHONE_CATALOG, STYLE_IDS, STYLE_KINDS, defaultPhoneSave, itemRequiredFriends, unlockMilestones, type PhoneSave, type StyleKind } from '../../src/core/phoneStyle';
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

const keyOf = (i: { kind: string; id: string }) => `${i.kind}:${i.id}`;
/** 만난 친구 n마리인 저장으로 화면을 연다. phone은 그 친구 수만큼 열린 상태가 기본이다 */
async function setup(met = 0, phoneOver: Partial<PhoneSave> | ((p: PhoneSave) => PhoneSave) = {}) {
  const repo = new MemoryRepository(content);
  const s = createDefaultSave('T', content);
  s.friends = Object.fromEntries(content.characters.slice(0, met).map((c) => [c.id, { firstCaughtAt: 'T', friendshipPoints: 1, unlockedAppearanceIds: [c.primaryAppearanceId], activeAppearanceId: c.primaryAppearanceId }]));
  const base = unlockMilestones(defaultPhoneSave(), met);
  s.phone = typeof phoneOver === 'function' ? phoneOver(base) : { ...base, ...phoneOver };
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
const openTab = (kind: StyleKind) => act(() => q(`[data-testid="style-tab-${kind}"]`)!.click());
const itemsShown = () => qa('button.style-item');

describe('폰 꾸미기 화면 구성', () => {
  test('종류 탭이 7개이고 첫 탭(보석)이 선택되어 있다', async () => {
    const { render } = await setup();
    render(<PhoneStyleScreen />);
    expect(qa('[data-testid^="style-tab-"]').map((t) => t.getAttribute('data-testid'))).toEqual(STYLE_KINDS.map((k) => `style-tab-${k}`));
    expect(q('[data-testid="style-tab-gem"]')!.getAttribute('aria-selected')).toBe('true');
    expect(qa('[role="tab"][aria-selected="true"]')).toHaveLength(1);
  });
  test('탭을 누르면 그 종류의 항목 격자로 바뀐다 (기본 항목 포함 전부)', async () => {
    const { render } = await setup();
    render(<PhoneStyleScreen />);
    for (const kind of STYLE_KINDS) {
      openTab(kind);
      expect(itemsShown().map((e) => e.getAttribute('data-testid'))).toEqual(STYLE_IDS[kind].map((id) => `style-${kind}-${id}`));
      expect(q(`[data-testid="style-tab-${kind}"]`)!.getAttribute('aria-selected')).toBe('true');
    }
  });
  test('항목마다 그 항목만 바꾼 작은 폰 썸네일이 있다', async () => {
    const { render } = await setup(175);
    render(<PhoneStyleScreen />);
    openTab('crown');
    const crowns = itemsShown().map((e) => e.querySelector('svg.jewelstar-phone')!.getAttribute('data-style-crown'));
    expect(crowns).toEqual([...STYLE_IDS.crown]);
    for (const e of itemsShown()) expect(e.querySelector('svg.jewelstar-phone')!.getAttribute('data-style-body')).toBe('dream');
  });
  test('큰 폰 미리보기가 지금 고른 모양을 보여 준다', async () => {
    const { render } = await setup(175, { gem: 'mint', ribbon: 'white', body: 'galaxy', charm: 'bunny' });
    render(<PhoneStyleScreen />);
    const preview = q('[data-testid="style-preview"] svg.jewelstar-phone')!;
    expect(['gem', 'ribbon', 'body', 'charm'].map((k) => preview.getAttribute(`data-style-${k}`))).toEqual(['mint', 'white', 'galaxy', 'bunny']);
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
    const { controller, render } = await setup(1);
    render(<App />);
    act(() => q('[data-testid="open-phone-style"]')!.click());
    expect(controller.getState().app.phase).toBe('PHONE_STYLE');
  });
});

describe('폰 꾸미기 화면 고르기와 잠금', () => {
  test('열린 항목은 눌러서 고를 수 있고, 고르면 저장되고 큰 미리보기가 바로 바뀐다', async () => {
    const first = PHONE_CATALOG.find((i) => i.kind === 'body')!;
    const { controller, render } = await setup(5 * (PHONE_CATALOG.indexOf(first) + 1));
    render(<PhoneStyleScreen />);
    openTab('body');
    expect(q('[data-testid="style-preview"] svg')!.getAttribute('data-style-body')).toBe('dream');
    await act(async () => { q(`[data-testid="style-body-${first.id}"]`)!.click(); await controller.flush(); });
    expect(controller.getState().save.phone.body).toBe(first.id);
    expect(q('[data-testid="style-preview"] svg')!.getAttribute('data-style-body')).toBe(first.id);
    expect(q(`[data-testid="style-body-${first.id}"]`)!.getAttribute('aria-pressed')).toBe('true');
    expect(q('[data-testid="style-body-dream"]')!.getAttribute('aria-pressed')).toBe('false');
    expect(qa('.style-item[aria-pressed="true"]')).toHaveLength(1);
  });
  test('잠긴 항목은 눌러도 바뀌지 않고, 자물쇠와 "친구 N마리"가 보인다', async () => {
    const { controller, render } = await setup(3);
    render(<PhoneStyleScreen />);
    const target = PHONE_CATALOG.find((i) => i.kind === 'gem')!;
    const need = itemRequiredFriends('gem', target.id)!;
    const locked = q(`[data-testid="style-gem-${target.id}"]`)!;
    expect(locked.getAttribute('data-locked')).toBe('true');
    expect(locked.getAttribute('aria-disabled')).toBe('true');
    expect(locked.getAttribute('data-unlock-friends')).toBe(String(need));
    expect(locked.querySelector('[data-testid="style-lock"]')).not.toBeNull();
    expect(locked.textContent).toContain(`친구 ${need}마리`);
    expect(locked.getAttribute('aria-label')).toContain(`친구 ${need}마리`);
    const spy = vi.spyOn(controller, 'selectPhoneStyle');
    await act(async () => { locked.click(); await controller.flush(); });
    expect(spy).not.toHaveBeenCalled(); // 컨트롤러가 거부해 주기 전에 화면이 먼저 막는다
    expect(controller.getState().save.phone.gem).toBe('pink');
  });
  test('기본 항목은 늘 열려 있다 (잠금 표시 없음)', async () => {
    const { render } = await setup();
    render(<PhoneStyleScreen />);
    for (const kind of STYLE_KINDS) {
      openTab(kind);
      const def = q(`[data-testid="style-${kind}-${STYLE_IDS[kind][0]}"]`)!;
      expect(def.getAttribute('data-locked'), kind).toBe('false');
      expect(def.querySelector('[data-testid="style-lock"]')).toBeNull();
    }
  });
  test('잠긴 개수는 35에서 친구 수 / 5 를 뺀 만큼이다 (모두 열면 잠금 0)', async () => {
    const lockedAt = async (met: number): Promise<number> => {
      const { render } = await setup(met);
      render(<PhoneStyleScreen />);
      let locked = 0;
      for (const kind of STYLE_KINDS) { openTab(kind); locked += qa('[data-locked="true"]').length; }
      act(() => root.render(<></>));
      return locked;
    };
    expect(await lockedAt(0)).toBe(35);
    expect(await lockedAt(35)).toBe(35 - 7);
    expect(await lockedAt(175)).toBe(0);
  });
  test('옛 저장의 시즌 보상으로 열려 있던 항목은 친구가 적어도 잠겨 있지 않다', async () => {
    const { render } = await setup(2, (p) => ({ ...p, gem: 'mint', unlocked: [...p.unlocked, 'gem:mint', 'ribbon:lavender'] }));
    render(<PhoneStyleScreen />);
    expect(q('[data-testid="style-gem-mint"]')!.getAttribute('data-locked')).toBe('false');
    openTab('ribbon');
    expect(q('[data-testid="style-ribbon-lavender"]')!.getAttribute('data-locked')).toBe('false');
  });
  test('모든 누르는 칸은 버튼이고 64px 규칙(CSS)을 따른다. 글자는 11px 아래로 내려가지 않는다', async () => {
    const { render } = await setup();
    render(<PhoneStyleScreen />);
    for (const el of [...itemsShown(), ...qa('[data-testid^="style-tab-"]')]) {
      expect(el.tagName).toBe('BUTTON');
      expect(el.className).toMatch(/style-item|style-tab/);
    }
    expect(q('[data-testid="close-phone-style"]')!.className).toMatch(/\bbtn\b/);
    const css = readFileSync(join(__dirname, '../../src/styles/screens.css'), 'utf8');
    const zone = css.slice(css.indexOf('/* ───── 폰 꾸미기'), css.indexOf('/* ───── 시즌 완성 도장'));
    expect(zone).toMatch(/\.style-item \{[^}]*min-height: var\(--touch-min\)/);
    expect(zone).toMatch(/\.style-tab \{[^}]*min-width: var\(--touch-min\)/);
    const sizes = [...zone.matchAll(/font-size: (\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]));
    expect(sizes.length).toBeGreaterThan(0);
    for (const px of sizes) expect(px).toBeGreaterThanOrEqual(11);
  });
});

describe('폰 꾸미기 화면 진행 띠', () => {
  const strip = () => q('[data-testid="style-progress"]')!;
  test('"친구 N마리 · 다음 선물까지 M마리"와 다음 항목의 미리보기', async () => {
    const { render } = await setup(24);
    render(<PhoneStyleScreen />);
    expect(strip().textContent).toContain('친구 24마리');
    expect(strip().textContent).toContain('다음 선물까지 1마리');
    const next = PHONE_CATALOG[4]!;
    expect(strip().getAttribute('data-next')).toBe(keyOf(next));
    expect(strip().querySelector(`svg.jewelstar-phone[data-style-${next.kind}="${next.id}"]`)).not.toBeNull();
  });
  test('친구가 0마리여도 다음 선물까지 5마리', async () => {
    const { render } = await setup(0);
    render(<PhoneStyleScreen />);
    expect(strip().textContent).toContain('다음 선물까지 5마리');
  });
  test('5의 배수 바로 뒤에는 다음 항목까지 다시 5마리', async () => {
    const { render } = await setup(25);
    render(<PhoneStyleScreen />);
    expect(strip().textContent).toContain('다음 선물까지 5마리');
    expect(strip().getAttribute('data-next')).toBe(keyOf(PHONE_CATALOG[5]!));
  });
  test('모두 열었으면 축하 문구가 나오고 다음 선물은 없다', async () => {
    const { render } = await setup(175);
    render(<PhoneStyleScreen />);
    expect(strip().getAttribute('data-next')).toBeNull();
    expect(strip().textContent).toContain('모두 모았어요');
    expect(strip().textContent).not.toContain('다음 선물까지');
  });
});

describe('StyleUnlockStamp (새 꾸미기 축하)', () => {
  const items = PHONE_CATALOG.slice(0, 2);
  test('새 항목 이름과 그 항목이 적용된 폰 미리보기를 보여 주고 입력을 막지 않는다', async () => {
    const { render } = await setup(0);
    render(<StyleUnlockStamp items={items} phone={defaultPhoneSave()} reducedMotion={false} />);
    const stamp = q('[data-testid="style-unlock-stamp"]')!;
    expect(stamp.getAttribute('role')).toBe('status');
    expect(stamp.textContent).toContain('새 꾸미기');
    expect(stamp.textContent).toContain(items[0]!.nameKo);
    expect(stamp.getAttribute('aria-label')).toContain(items[0]!.nameKo);
    const phone = stamp.querySelector('svg.jewelstar-phone')!;
    expect(phone.getAttribute(`data-style-${items[0]!.kind}`)).toBe(items[0]!.id);
    expect(stamp.classList.contains('animate')).toBe(true);
  });
  test('움직임 줄이기이면 애니메이션 클래스가 없다', async () => {
    const { render } = await setup(0);
    render(<StyleUnlockStamp items={items} phone={defaultPhoneSave()} reducedMotion />);
    expect(q('[data-testid="style-unlock-stamp"]')!.classList.contains('animate')).toBe(false);
  });
  test('CSS에서 pointer-events: none이라 입력을 막지 않는다', () => {
    const css = readFileSync(join(__dirname, '../../src/styles/screens.css'), 'utf8');
    expect(css).toMatch(/\.style-stamp \{[^}]*pointer-events: none/);
  });
  test('컨트롤러의 styleUnlocked가 있으면 App이 도장을 띄운다', async () => {
    const { controller, render } = await setup(0);
    (controller as unknown as { styleUnlocked: unknown }).styleUnlocked = items;
    (controller as unknown as { cached: unknown }).cached = null;
    render(<App />);
    expect(q('[data-testid="style-unlock-stamp"]')).not.toBeNull();
  });
});

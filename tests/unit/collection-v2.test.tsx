import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { SEASON_IDS, SEASON_NAME_KO } from '../../src/content/roster';
import { createAudioService } from '../../src/audio/AudioService';
import { App } from '../../src/app/App';
import { GameController } from '../../src/app/GameController';
import { AppContext } from '../../src/app/store';
import { MemoryRepository } from '../../src/storage/memoryRepository';
import { createDefaultSave } from '../../src/core/saveSchema';
import { makeFakeAR } from '../helpers/fakeAR';
import type { SaveV1 } from '../../src/core/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const base = getContent();
const content = {
  ...base,
  appearances: base.characters.flatMap((c) =>
    c.appearanceIds.map((id) => ({
      id, characterId: c.id, sourcePath: 'x', assetUrl: `/assets/characters/${id}.webp`, sourceSha256: 'x', seasonKey: c.seasonId, grade: c.grade,
      classificationStatus: 'x', notes: [], width: 200, height: 200, renderStyle: 'cutout' as const,
      alphaBounds: [0, 0, 1, 1] as [number, number, number, number], footPivot: [0.5, 1] as [number, number],
    })),
  ),
};
let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  const mem = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear() },
  });
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const ofSeason = (s: string) => content.characters.filter((c) => c.seasonId === s);
const friend = (id: string, over: Partial<SaveV1['friends'][string]> = {}) => {
  const ch = content.characters.find((c) => c.id === id)!;
  return { firstCaughtAt: '2026-11-20T09:00:00.000Z', friendshipPoints: 1, unlockedAppearanceIds: [ch.primaryAppearanceId], activeAppearanceId: ch.primaryAppearanceId, ...over };
};
async function mount(friends: Record<string, SaveV1['friends'][string]>) {
  const repo = new MemoryRepository(content);
  const s = createDefaultSave('T', content);
  s.friends = friends;
  if (Object.keys(friends).length > 0) await repo.commit({ ...s, revision: 1 });
  let t = 0, id = 0;
  const controller = new GameController({ repo, content, audio: createAudioService({}), ar: makeFakeAR(), now: () => (t += 10), newId: () => `r${++id}`, newSeed: () => 1, claimWriter: async () => true });
  await controller.boot();
  const value = { controller, content, audio: createAudioService({}), getOverlayRoot: () => container };
  await act(async () => root.render(<AppContext.Provider value={value}><App /></AppContext.Provider>));
  await act(async () => q('[data-testid="open-collection"]')!.click());
  return controller;
}
const q = (sel: string) => container.querySelector<HTMLElement>(sel);
const all = (sel: string) => [...container.querySelectorAll<HTMLElement>(sel)];
const tab = (s: string) => q(`[data-testid="season-tab-${s}"]`)!;
const cells = () => all('[data-testid^="dex-"]').filter((el) => /^dex-[a-z0-9-]+$/.test(el.getAttribute('data-testid')!) && !el.getAttribute('data-testid')!.startsWith('dex-detail'));
const selectTab = (s: string) => act(() => tab(s).click());
/** 칸이 화면 밖 행에 있으면(창 그리기) 그 행으로 스크롤해서 그려지게 한다. happy-dom은 레이아웃이 없어 높이를 직접 정해 준다 */
function scrollTo(id: string, season: string): void {
  const scroller = q('[data-testid="collection-grid"]')!;
  const list = content.characters.filter((c) => c.seasonId === season);
  const row = Math.floor(list.findIndex((c) => c.id === id) / 4);
  Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 560 });
  act(() => {
    scroller.scrollTop = row * 120;
    scroller.dispatchEvent(new Event('scroll'));
  });
}
const flushFrames = () => act(async () => { await new Promise((r) => setTimeout(r, 40)); });

describe('시즌 탭', () => {
  test('시즌 10개의 탭이 순서대로 있고 이름이 맞다', async () => {
    await mount({ limeping: friend('limeping') });
    const tabs = all('[data-testid^="season-tab-"]');
    expect(tabs.map((t) => t.getAttribute('data-testid'))).toEqual(SEASON_IDS.map((s) => `season-tab-${s}`));
    for (const s of SEASON_IDS) expect(tab(s).textContent).toContain(SEASON_NAME_KO[s]);
  });
  test('탭 배지는 N/M이고, 전체 합이 위쪽 전체 진행과 같다', async () => {
    await mount({ limeping: friend('limeping'), hachuping: friend('hachuping') });
    let met = 0, total = 0;
    for (const s of SEASON_IDS) {
      const m = /(\d+)\/(\d+)/.exec(tab(s).textContent!)!;
      expect(Number(m[2])).toBe(ofSeason(s).length);
      met += Number(m[1]);
      total += Number(m[2]);
    }
    expect(met).toBe(2);
    expect(total).toBe(content.characters.length);
    expect(q('[data-testid="collection-count"]')!.textContent).toContain(`2/${content.characters.length}`);
  });
  test('완성한 시즌의 탭에만 별이 있다', async () => {
    await mount({ [ofSeason('movie1')[0]!.id]: friend(ofSeason('movie1')[0]!.id), limeping: friend('limeping') });
    expect(tab('movie1').querySelector('[data-testid="season-star"]')).not.toBeNull();
    expect(tab('movie1').getAttribute('data-complete')).toBe('true');
    expect(tab('s1').querySelector('[data-testid="season-star"]')).toBeNull();
    expect(tab('s1').getAttribute('data-complete')).toBe('false');
  });
  test('처음 보이는 탭은 가장 최근에 만난 친구의 시즌, 아무도 없으면 1기', async () => {
    const c1 = ofSeason('s3')[0]!.id, c2 = ofSeason('s5')[0]!.id;
    await mount({
      [c1]: friend(c1, { firstCaughtAt: '2026-11-01T00:00:00.000Z' }),
      [c2]: friend(c2, { firstCaughtAt: '2026-11-15T00:00:00.000Z' }),
    });
    expect(tab('s5').getAttribute('aria-selected')).toBe('true');
    expect(all('[aria-selected="true"]')).toHaveLength(1);
  });
  test('친구가 없으면 1기가 선택된다', async () => {
    const repo = new MemoryRepository(content);
    let t = 0;
    const controller = new GameController({ repo, content, audio: createAudioService({}), ar: makeFakeAR(), now: () => (t += 10), newId: () => 'r', newSeed: () => 1, claimWriter: async () => true });
    await controller.boot();
    const value = { controller, content, audio: createAudioService({}), getOverlayRoot: () => container };
    controller.openCollection();
    await act(async () => root.render(<AppContext.Provider value={value}><App /></AppContext.Provider>));
    expect(tab('s1').getAttribute('aria-selected')).toBe('true');
  });
  test('탭을 누르면 그 시즌의 칸만 보인다', async () => {
    await mount({ limeping: friend('limeping') });
    selectTab('movie2');
    const ids = cells().map((c) => c.getAttribute('data-testid')!.replace('dex-', ''));
    expect(ids.sort()).toEqual(ofSeason('movie2').map((c) => c.id).sort());
    selectTab('s2');
    expect(cells().every((c) => ofSeason('s2').some((x) => `dex-${x.id}` === c.getAttribute('data-testid')))).toBe(true);
  });
  test('탭은 tablist 역할이고 선택 상태가 aria로 전달된다', async () => {
    await mount({ limeping: friend('limeping') });
    expect(q('[role="tablist"]')).not.toBeNull();
    for (const t of all('[data-testid^="season-tab-"]')) expect(t.getAttribute('role')).toBe('tab');
  });
});

describe('칸', () => {
  test('못 만난 칸은 이름이 새지 않는다 (텍스트·alt·aria 모두)', async () => {
    await mount({ limeping: friend('limeping') });
    selectTab('s1');
    const ghost = ofSeason('s1').find((c) => c.id !== 'limeping')!;
    const el = q(`[data-testid="dex-${ghost.id}"]`)!;
    expect(el.getAttribute('data-met')).toBe('false');
    expect(el.textContent).not.toContain(ghost.nameKo);
    expect(el.textContent).toContain('?');
    expect(el.getAttribute('aria-label') ?? '').not.toContain(ghost.nameKo);
    for (const img of el.querySelectorAll('img')) expect(img.getAttribute('alt')).toBe('');
  });
  test('만난 칸은 이름과 등급 테두리 클래스를 가진다 (일반/로열/레전드/기타)', async () => {
    const byGrade = (g: string) => content.characters.find((c) => c.grade === g)!;
    const picks = (['일반', '로열', '레전드', '기타·미분류'] as const).map(byGrade);
    await mount(Object.fromEntries(picks.map((c) => [c.id, friend(c.id)])));
    const want: Record<string, string> = { 일반: 'grade-common', 로열: 'grade-royal', 레전드: 'grade-legend', '기타·미분류': 'grade-etc' };
    for (const c of picks) {
      selectTab(c.seasonId);
      const el = q(`[data-testid="dex-${c.id}"]`)!;
      expect(el.classList.contains(want[c.grade]!), `${c.id} ${c.grade}`).toBe(true);
      expect(el.textContent).toContain(c.nameKo);
    }
  });
  test('못 만난 칸에는 등급 테두리가 없다 (등급이 새지 않는다)', async () => {
    await mount({ limeping: friend('limeping') });
    for (const el of cells().filter((c) => c.getAttribute('data-met') === 'false')) expect(el.className).not.toMatch(/grade-/);
  });
  test('쌍둥이 카드(두 마리가 한 장)는 쌍둥이 표시가 있다', async () => {
    const twin = content.characters.find((c) => c.kind === 'twin')!;
    await mount({ [twin.id]: friend(twin.id) });
    selectTab(twin.seasonId);
    expect(q(`[data-testid="dex-${twin.id}"]`)!.getAttribute('data-kind')).toBe('twin');
  });
  test('한 탭에 그리는 칸은 상한이 있다 (1기 44칸이어도 화면 + 여유 행만)', async () => {
    await mount({ limeping: friend('limeping') });
    selectTab('s1');
    expect(ofSeason('s1').length).toBeGreaterThanOrEqual(44);
    // 크기를 못 잰 첫 렌더는 560px로 본다: 보이는 행 5 + 아래 여유 2행 = 7행 × 4열 = 28칸. 44칸 전부(11행)가 아니다
    expect(cells().length).toBeGreaterThan(0);
    expect(cells().length).toBeLessThanOrEqual(7 * 4);
    expect(cells().length).toBeLessThan(ofSeason('s1').length);
    // 스크롤하면 아래쪽 칸이 그려지고 위쪽 칸은 사라진다 (보이는 행만 유지)
    const first = cells()[0]!.getAttribute('data-testid');
    const last = ofSeason('s1').at(-1)!;
    scrollTo(last.id, 's1');
    await flushFrames();
    expect(q(`[data-testid="dex-${last.id}"]`)).not.toBeNull();
    expect(q(`[data-testid="${first}"]`)).toBeNull();
    expect(cells().length).toBeLessThanOrEqual(8 * 4);
  });
  test('칸 이미지는 지연 로딩이고 비동기 디코딩이다', async () => {
    await mount({ limeping: friend('limeping') });
    selectTab('s1');
    const imgs = all('[data-testid^="dex-"] img');
    expect(imgs.length).toBeGreaterThan(0);
    for (const img of imgs) {
      expect(img.getAttribute('loading')).toBe('lazy');
      expect(img.getAttribute('decoding')).toBe('async');
    }
  });
});

describe('상세 시트', () => {
  const open = async (id: string) => {
    if (!q(`[data-testid="dex-${id}"]`)) {
      const season = content.characters.find((c) => c.id === id)!.seasonId;
      scrollTo(id, season);
      await flushFrames();
    }
    act(() => q(`[data-testid="dex-${id}"]`)!.click());
  };
  test('만난 칸을 누르면 이름·시즌·등급·처음 만난 날·다른 모습 a/b가 나온다', async () => {
    const h = content.characters.find((c) => c.id === 'hachuping')!;
    await mount({ hachuping: friend('hachuping', { unlockedAppearanceIds: h.appearanceIds.slice(0, 2) }) });
    selectTab(h.seasonId);
    await open('hachuping');
    const d = q('[data-testid="dex-detail"]')!;
    expect(d).not.toBeNull();
    expect(d.textContent).toContain('하츄핑');
    expect(d.textContent).toContain(SEASON_NAME_KO[h.seasonId]);
    expect(d.textContent).toContain(h.grade);
    expect(d.textContent).toContain('2026');
    expect(q('[data-testid="dex-detail-forms"]')!.textContent).toContain(`2/${h.appearanceIds.length}`);
  });
  test('처음 만난 날을 읽을 수 없는 저장이어도 "처음 만난 날"만 덩그러니 남지 않는다', async () => {
    await mount({ limeping: friend('limeping', { firstCaughtAt: 'T' }) });
    selectTab('s7');
    await open('limeping');
    expect(q('[data-testid="dex-detail"]')!.textContent).not.toContain('처음 만난 날');
    expect(q('[data-testid="dex-detail-date"]')).toBeNull();
  });
  test('다른 모습은 열린 것만 컬러, 아직 못 연 것은 실루엣이다', async () => {
    const h = content.characters.find((c) => c.id === 'hachuping')!;
    await mount({ hachuping: friend('hachuping', { unlockedAppearanceIds: h.appearanceIds.slice(0, 3) }) });
    selectTab(h.seasonId);
    await open('hachuping');
    const forms = all('[data-testid^="dex-form-"]');
    expect(forms).toHaveLength(h.appearanceIds.length);
    expect(forms.filter((f) => f.getAttribute('data-unlocked') === 'true')).toHaveLength(3);
    for (const f of forms.filter((f) => f.getAttribute('data-unlocked') === 'false')) {
      expect(f.classList.contains('silhouette')).toBe(true);
      expect(f.textContent).not.toContain('하츄핑');
      for (const img of f.querySelectorAll('img')) expect(img.getAttribute('alt')).toBe('');
    }
  });
  test('모습이 하나뿐인 친구는 다른 모습 줄이 없다', async () => {
    const only = content.characters.find((c) => c.appearanceIds.length === 1)!;
    await mount({ [only.id]: friend(only.id) });
    selectTab(only.seasonId);
    await open(only.id);
    expect(q('[data-testid="dex-detail"]')).not.toBeNull();
    expect(q('[data-testid="dex-detail-forms"]')).toBeNull();
  });
  test('못 만난 칸을 눌러도 이름은 나오지 않고 "아직 못 만났어"만 나온다', async () => {
    await mount({ limeping: friend('limeping') });
    selectTab('s1');
    const ghost = ofSeason('s1').find((c) => c.id !== 'limeping')!;
    await open(ghost.id);
    const d = q('[data-testid="dex-detail"]')!;
    expect(d.textContent).toContain('아직 못 만났어');
    expect(d.textContent).not.toContain(ghost.nameKo);
    expect(d.getAttribute('aria-label') ?? '').not.toContain(ghost.nameKo);
    expect(d.textContent).not.toContain(h(ghost.grade));
  });
  function h(g: string) { return g === '일반' ? '__none__' : g; }
  test('닫기 버튼과 Escape 키로 닫힌다. 닫기 버튼은 btn 클래스(64px 규칙)다', async () => {
    await mount({ limeping: friend('limeping') });
    selectTab('s7');
    await open('limeping');
    expect(q('[data-testid="dex-detail-close"]')!.className).toMatch(/\bbtn\b/);
    act(() => q('[data-testid="dex-detail-close"]')!.click());
    expect(q('[data-testid="dex-detail"]')).toBeNull();
    await open('limeping');
    expect(q('[data-testid="dex-detail"]')).not.toBeNull();
    act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(q('[data-testid="dex-detail"]')).toBeNull();
  });
  test('시트의 큰 그림은 원본을 넘겨 키우지 않는다 (최대 min(원본, 200px))', async () => {
    await mount({ limeping: friend('limeping') });
    selectTab('s7');
    await open('limeping');
    const img = q('[data-testid="dex-detail"] img')!;
    expect(parseInt(img.style.height || '0', 10)).toBeLessThanOrEqual(200);
  });
  test('탭을 바꾸면 열려 있던 시트는 닫힌다', async () => {
    await mount({ limeping: friend('limeping') });
    selectTab('s7');
    await open('limeping');
    selectTab('s2');
    expect(q('[data-testid="dex-detail"]')).toBeNull();
  });
});

describe('도감 전체 완성과 시즌 완성 연출', () => {
  test('전체 175를 모두 만나면 "도감 완성!"이 보이고 모든 탭에 별이 있다', async () => {
    await mount(Object.fromEntries(content.characters.map((c) => [c.id, friend(c.id)])));
    expect(q('[data-testid="collection-complete"]')!.textContent).toContain('도감 완성');
    expect(all('[data-testid="season-star"]')).toHaveLength(SEASON_IDS.length);
  });
  test('완성한 시즌을 열면 완성 띠가 보이고 이름이 적혀 있다 (폰 꾸미기 보상은 더 이상 없다)', async () => {
    const only = ofSeason('movie1')[0]!;
    await mount({ [only.id]: friend(only.id) });
    selectTab('movie1');
    const banner = q('[data-testid="season-complete-banner"]')!;
    expect(banner).not.toBeNull();
    expect(banner.textContent).toContain(SEASON_NAME_KO.movie1);
    expect(banner.querySelector('svg.jewelstar-phone')).toBeNull();
    expect(banner.textContent).not.toContain('꾸미기');
  });
  test('완성하지 못한 시즌에는 완성 띠가 없다', async () => {
    await mount({ limeping: friend('limeping') });
    selectTab('s1');
    expect(q('[data-testid="season-complete-banner"]')).toBeNull();
  });
  test('움직임 줄이기가 켜져 있으면 완성 띠가 애니메이션 클래스를 갖지 않는다', async () => {
    const only = ofSeason('movie1')[0]!;
    const repo = new MemoryRepository(content);
    const s = createDefaultSave('T', content);
    s.friends = { [only.id]: friend(only.id) };
    s.settings.reducedMotion = true;
    await repo.commit({ ...s, revision: 1 });
    let t = 0;
    const controller = new GameController({ repo, content, audio: createAudioService({}), ar: makeFakeAR(), now: () => (t += 10), newId: () => 'r', newSeed: () => 1, claimWriter: async () => true });
    await controller.boot();
    controller.openCollection();
    const value = { controller, content, audio: createAudioService({}), getOverlayRoot: () => container };
    await act(async () => root.render(<AppContext.Provider value={value}><App /></AppContext.Provider>));
    selectTab('movie1');
    expect(q('[data-testid="season-complete-banner"]')!.classList.contains('animate')).toBe(false);
  });
});

describe('자막', () => {
  test('도감과 폰 꾸미기 화면에서는 남아 있던 자막이 칸을 가리지 않도록 보이지 않는다', async () => {
    const c = await mount({ limeping: friend('limeping') });
    await act(async () => { await (c as unknown as { d: { audio: { playCue(id: string): Promise<void> } } }).d.audio.playCue('start'); });
    expect(q('[data-testid="caption"]')).toBeNull();
  });
});

describe('못 만난 친구의 그림은 어디서도 색이 새지 않는다 (최종 리뷰 C1)', () => {
  const css = () => readFileSync(join(process.cwd(), 'src/styles/screens.css'), 'utf8');
  test('상세 시트의 못 만난 그림에도 칸과 같은 어둡게 누르는 규칙이 걸려 있다', () => {
    // happy-dom은 CSS를 읽지 않으므로 스타일시트에 규칙이 있는지를 본다 (실제 화면은 e2e에서 픽셀로 확인)
    expect(css()).toMatch(/\.dex-sheet\.silhouette\s+\.dex-shadow\s+img\s*\{[^}]*brightness\(0\)/);
    expect(css()).toMatch(/\.dex-cell\.silhouette\s+\.dex-shadow\s+img\s*\{[^}]*brightness\(0\)/);
  });
  test('시트의 못 만난 그림 요소가 그 규칙이 닿는 구조다 (.dex-sheet.silhouette > … .dex-shadow > img)', async () => {
    await mount({ limeping: friend('limeping') });
    selectTab('s1');
    const ghost = ofSeason('s1').find((c) => c.id !== 'limeping')!;
    await act(async () => { q(`[data-testid="dex-${ghost.id}"]`)!.click(); });
    expect(q('.dex-sheet.silhouette .dex-shadow img')).not.toBeNull();
  });
});

import { expect, test, type Page } from '@playwright/test';
import { findOne, reveal, flush, freshStart, hide, setCamera, solve, startHunt } from './helpers';

/**
 * 폰 화면에서 버튼이 잘리거나, 글자가 꺾이거나, 안내 자막이 버튼을 가리지 않는지 본다.
 * (실제 폰에서 "화면이 이상하다"는 것을 코드 테스트가 못 잡던 빈틈을 메운다.)
 */
async function problems(page: Page): Promise<string[]> {
  // 자막은 몇 초만 떠 있어 놓치기 쉽다. 실제 경로(오디오 서비스의 자막)로 띄워 놓고 잰다
  await page.evaluate(() => void (window as any).__tp.controller.d.audio.playCue('start'));
  await page.waitForTimeout(150);
  return page.evaluate(() => {
    const out: string[] = [];
    const W = innerWidth, H = innerHeight;
    const rect = (el: Element) => (el as HTMLElement).getBoundingClientRect();
    const name = (el: Element) => `${el.getAttribute('data-testid') || el.className || el.tagName}:${(el.textContent || '').trim().slice(0, 10)}`;
    const buttons = [...document.querySelectorAll('button')].filter((b) => rect(b).width > 0);
    for (const b of buttons) {
      const r = rect(b);
      // 스크롤되는 화면(.screen의 overflow-y: auto) 안의 버튼이 세로로 보이는 영역 밖인 것은 스크롤하면 닿으므로 잘림이 아니다. 가로로 넘치는 것만 잘림이다
      const scroller = b.closest('.screen') as HTMLElement | null;
      const scrolls = !!scroller && scroller.scrollHeight > scroller.clientHeight + 1;
      // 시즌 탭 줄, 도감 칸 목록, 정원 보관함 띠는 일부러 스크롤된다: 그 안에서 보이는 영역 밖에 있는 것은 아직 안 보일 뿐이다.
      // 대신 스크롤 영역 자체가 화면 안에 있는지와, 영역 안에서 보이는 것이 잘리지 않는지를 본다
      const inner = b.closest('.season-tabs, .dex-scroll, .g-inv') as HTMLElement | null;
      if (inner) {
        const ir = rect(inner);
        if (ir.left < -0.5 || ir.right > W + 0.5) out.push(`스크롤 영역이 화면 밖: ${inner.className}`);
        // 스크롤 영역 안의 항목은 가장자리에서 일부가 가려져 있는 것이 정상이다(스크롤하면 보인다). 영역 자체가 화면 안인지는 위에서 봤다
        continue;
      }
      const outX = r.right > W + 0.5 || r.left < -0.5;
      const outY = r.bottom > H + 0.5 || r.top < -0.5;
      if (outX || (outY && !scrolls)) out.push(`화면 밖: ${name(b)}`);
      // 글자가 한 줄인지: 버튼 안의 "글자 노드"만 잰다(그림 SVG가 위에 있어도 글자 줄 수는 그대로 1이어야 한다)
      const textRects: DOMRect[] = [];
      const walker = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!n.textContent!.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        textRects.push(...range.getClientRects());
      }
      const lines = new Set(textRects.filter((q) => q.width > 0 && q.height > 0 && q.height < 60).map((q) => Math.round(q.top / 6)));
      // 시즌 탭은 이름과 N/M을 일부러 위아래 두 줄로 쌓는다. 그 둘이 각자 한 줄인지는 아래에서 따로 본다
      if (!b.classList.contains('season-tab') && b.textContent!.trim().length > 0 && b.textContent!.trim().length <= 6 && lines.size > 1) out.push(`글자 꺾임: ${name(b)}`);
    }
    // 시즌 탭: 이름과 N/M이 각각 한 줄이고, 탭 안에 들어 있다
    for (const t of document.querySelectorAll('.season-tab')) {
      for (const part of t.querySelectorAll('.season-tab-name, .season-tab-count')) {
        const rs = [...(() => { const r = document.createRange(); r.selectNodeContents(part); return r.getClientRects(); })()].filter((q) => q.width > 0 && q.height > 0);
        if (new Set(rs.map((q) => Math.round(q.top / 4))).size > 1) out.push(`탭 글자 꺾임: ${name(part)}`);
      }
      const tr = rect(t);
      for (const part of t.querySelectorAll('.season-tab-name, .season-tab-count')) {
        const pr = rect(part);
        if (pr.left < tr.left - 1 || pr.right > tr.right + 1) out.push(`탭 글자가 탭 밖으로 나감: ${name(t)}`);
      }
    }
    // 쥬얼스타폰: 화면 안에 통째로 있고, 버튼이 폰을 가리지 않으며, 종을 누르는 영역은 64px 이상이다
    // 규칙은 놀이 화면 아래의 폰(.phone-dock)에만 적용한다. 폰 꾸미기 화면의 미리보기는 누르지 않는 그림이다
    const phone = document.querySelector('.phone-dock svg.jewelstar-phone');
    if (phone) {
      const pr = rect(phone);
      if (pr.left < -0.5 || pr.right > W + 0.5 || pr.bottom > H + 0.5) out.push(`폰이 화면 밖: ${Math.round(pr.left)}..${Math.round(pr.right)} / 아래 ${Math.round(pr.bottom)}`);
      if (pr.top < H * 0.4) out.push(`폰이 너무 커서 월드를 가림: 위 ${Math.round(pr.top)}`);
      for (const b of buttons) {
        const r = rect(b);
        const ox = Math.min(pr.right, r.right) - Math.max(pr.left, r.left), oy = Math.min(pr.bottom, r.bottom) - Math.max(pr.top, r.top);
        if (ox > 2 && oy > 2) out.push(`버튼이 폰을 가림: ${name(b)}`);
      }
      const hit = document.querySelector('[data-testid="phone-bell-hit"]');
      if (hit) {
        const hr = rect(hit);
        if (hr.width < 63.5 || hr.height < 63.5) out.push(`종 누르는 영역이 작음: ${Math.round(hr.width)}px`);
      }
    }
    const ghost = document.querySelector('[data-testid="bell-ghost"]');
    if (ghost) {
      const gr = rect(ghost);
      if (gr.left < -0.5 || gr.right > W + 0.5 || gr.top < -0.5 || gr.bottom > H + 0.5) out.push('끌고 있는 종이 화면 밖');
    }
    const cap = document.querySelector('.caption');
    if (cap) {
      const c = rect(cap);
      for (const el of [...buttons, ...document.querySelectorAll('h1, .title, .badge, .hunt-slots')]) {
        const r = rect(el);
        if (r.width === 0) continue;
        const overlap = Math.min(c.right, r.right) - Math.max(c.left, r.left) > 4 && Math.min(c.bottom, r.bottom) - Math.max(c.top, r.top) > 4;
        if (overlap) out.push(`자막이 가림: ${name(el)}`);
      }
    }
    for (const row of document.querySelectorAll('.friends-row')) {
      const r = rect(row);
      for (const ch of row.children) {
        const c = rect(ch);
        if (c.left < r.left - 1 || c.right > r.right + 1 || c.left < -1 || c.right > W + 1) out.push('완료 화면에서 친구가 잘림');
      }
    }
    // 사진 카드(뮤즈핑·디바핑)는 그림이 카드를 가득 채워야 한다 (다른 규칙에 눌려 옆이 비어 보이는 문제)
    for (const card of document.querySelectorAll('.photo-card')) {
      const c = rect(card), i = card.querySelector('img');
      if (!i || c.width === 0) continue;
      const r = rect(i);
      if (r.width < c.width - 8 || r.height < c.height - 8) out.push(`사진이 카드를 못 채움: ${Math.round(r.width)}x${Math.round(r.height)} / 카드 ${Math.round(c.width)}x${Math.round(c.height)}`);
    }
    // 격자 칸 안의 내용이 칸 밖으로 넘치거나, 이웃 칸과 겹치는가 (사각 사진 카드가 작은 칸에서 깨지는 문제)
    for (const cell of document.querySelectorAll('.slot, .hunt-slot, .dex-cell')) {
      const c = rect(cell);
      if (c.width === 0 || c.height === 0) continue;
      // 스크롤 컨테이너(도감 그리드 등) 안에서 지금 보이는 영역 밖에 있는 칸은 아직 안 보일 뿐이다. 보이는 칸만 검사한다
      const scroller = cell.closest('.dex-grid, .screen') as HTMLElement | null;
      if (scroller && scroller.scrollHeight > scroller.clientHeight + 1) {
        const s = scroller.getBoundingClientRect();
        if (c.bottom < s.top || c.top > s.bottom) continue;
      }
      for (const inner of cell.querySelectorAll('.magic-card, img')) {
        const r = rect(inner);
        if (r.width === 0) continue;
        if (r.left < c.left - 1 || r.right > c.right + 1 || r.top < c.top - 1 || r.bottom > c.bottom + 1) out.push(`칸 밖으로 넘침: ${name(cell)}`);
      }
    }
    const cells = [...document.querySelectorAll('.slot, .dex-cell')].filter((x) => rect(x).width > 0);
    for (let i = 0; i < cells.length; i++)
      for (let j = i + 1; j < cells.length; j++) {
        const a = rect(cells[i]!), b = rect(cells[j]!);
        const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (ox > 2 && oy > 2 && cells[i]!.parentElement === cells[j]!.parentElement) out.push(`칸이 겹침: ${name(cells[i]!)} / ${name(cells[j]!)}`);
      }
    if (document.documentElement.scrollWidth > W) out.push('가로 스크롤');
        return [...new Set(out)];
  });
}

test('숨바꼭질 모든 화면에서 버튼이 잘리거나 자막이 가리지 않는다', async ({ page }) => {
  test.setTimeout(120_000);
  await freshStart(page);
  const seen: Record<string, string[]> = {};
  const check = async (label: string) => { const p = await problems(page); if (p.length) seen[label] = p; };
  await check('home');
  await page.click('[data-testid="primary-action"]');
  await check('guardian');
  await page.click('[data-testid="guardian-ok"]');
  await page.waitForSelector('[data-testid="hunt-hiding"]');
  await hide(page, 5);
  await page.waitForTimeout(200);
  await check('hiding(자막 포함)');
  await page.click('[data-testid="begin-seeking"]');
  await page.waitForSelector('[data-testid="hunt-hud"]');
  await check('seeking');
  // 종을 끄는 도중의 화면: 종 복제가 화면 안에 있고 버튼과 겹치지 않는다
  {
    const bell = (await page.locator('[data-testid="phone-bell-hit"]').boundingBox())!;
    await page.mouse.move(bell.x + bell.width / 2, bell.y + bell.height / 2);
    await page.mouse.down();
    const vp0 = page.viewportSize()!;
    await page.mouse.move(vp0.width / 2, vp0.height * 0.45, { steps: 6 });
    await page.waitForSelector('[data-testid="bell-ghost"]');
    await check('bell-dragging');
    await page.mouse.up();
    await page.waitForTimeout(450);
  }
  for (let i = 0; i < 5; i++) {
    await reveal(page, i);
    await check(`catch-${i}`);
    await solve(page); // 붙잡기를 끝낸다
    await flush(page);
    await page.waitForSelector('[data-testid="hunt-hud"], [data-testid="hunt-complete"]');
    if (i < 4) await check(`seeking-${i + 1}`);
  }
  await page.waitForTimeout(1300); // 등장 연출이 끝난 뒤에 잰다(크기가 커지는 도중에는 칸 경계가 어긋나 보인다)
  await check('complete');
  await page.click('[data-testid="to-garden"]');
  await page.waitForSelector('[data-testid="garden"]');
  await page.waitForTimeout(200);
  await check('garden');
  await page.click('[data-testid="primary-action"]'); // 정원에서 쉬기 → 홈
  await page.waitForSelector('[data-testid="home"]');
  await check('home-with-friends');
  await page.click('[data-testid="open-collection"]');
  await page.waitForSelector('[data-testid="collection"]');
  await page.waitForTimeout(200);
  await check('collection');
  expect(seen).toEqual({});
});

test('사진 카드(뮤즈핑·디바핑)가 홈·도감·정원에서 깨지지 않는다', async ({ page }) => {
  await freshStart(page);
  await page.evaluate(() => (window as any).__tp.seedFriends(['divaping', 'museping', 'sigoreuping', 'hachuping', 'takaping']));
  await page.goto('/?fakear=1');
  await page.waitForSelector('[data-testid="home"]');
  const seen: Record<string, string[]> = {};
  const check = async (label: string) => { const p = await problems(page); if (p.length) seen[label] = p; };
  await check('home');
  await page.click('[data-testid="open-collection"]');
  await page.waitForSelector('[data-testid="collection"]');
  await check('collection');
  await page.click('[data-testid="close-collection"]');
  await page.click('[data-testid="open-garden"]');
  await page.waitForSelector('[data-testid="garden"]');
  await check('garden');
  expect(seen).toEqual({});
  expect(await page.locator('.photo-card').count()).toBeGreaterThan(0); // 검사가 실제로 사진 카드를 봤다
});

test('완료 화면에 사진 카드(뮤즈핑·디바핑)가 들어와도 5마리가 모두 보이고 깨지지 않는다', async ({ page }) => {
  await freshStart(page);
  await startHunt(page);
  // 이번 판에 뮤즈핑·디바핑이 확실히 들어가도록 판의 친구를 바꿔 둔다 (저장에 직접 쓰고 새로고침)
  const ids = ['museping', 'divaping', 'hachuping', 'takaping', 'sigoreuping'];
  await page.evaluate(async (list) => {
    const c = (window as any).__tp.controller;
    const cur = c.getState().save;
    await c.d.repo.commit({ ...cur, revision: cur.revision + 1, activeRun: { ...cur.activeRun, slots: list.map((id: string) => ({ characterId: id, miniGameId: 'gift', variantId: 'hunt' })) } });
  }, ids);
  await page.goto('/?fakear=1');
  await page.waitForSelector('[data-testid="home"]');
  await page.click('[data-testid="primary-action"]');
  await page.waitForSelector('[data-testid="hunt-hiding"]');
  await hide(page, 5);
  await page.click('[data-testid="begin-seeking"]');
  await page.waitForSelector('[data-testid="hunt-hud"]');
  for (let i = 0; i < 5; i++) await findOne(page, i);
  await page.waitForSelector('[data-testid="hunt-complete"]');
  await page.waitForTimeout(1300); // 5마리가 차례로 뛰어나오는 연출(0.12초 간격 + 0.55초)이 끝난 뒤에 잰다
  expect(await page.locator('.friends-row .photo-card').count()).toBe(2); // 뮤즈핑·디바핑
  expect(await problems(page)).toEqual([]);
  // 상단 칸(찾은 얼굴)도 이 판에서는 보았으므로, 완료 직전 화면은 위 findOne 안에서 검사되지 않는다. 완료 화면의 5마리가 모두 보이는지 센다.
  expect(await page.locator('.friends-row > *').count()).toBe(5);
});

// 모양 따라 그리기는 붙잡기 흐름에서 빠졌다(코드와 패널 단위 시험은 남아 있다). 흐름에 다시 넣을 때 이 시험을 되살린다.
test.skip('16종 모양 모두에서 그리기 화면이 잘리거나 겹치지 않고, 실제 마우스로 그려 완성된다', async ({ page }) => {
  test.setTimeout(240_000);
  const SHAPES: Record<string, string> = {
    heart: 'hachuping', leaf: 'limeping', sun: 'lemonping', apple: 'cherryping', star: 'museping', moon: 'divaping', cloud: 'nangnangping',
    house: 'nyanyangping', cupcake: 'ppabamping', balloon: 'ariaping', crown: 'aseoping', fish: 'angangping', umbrella: 'ingingping',
    flower: 'kodiping', gem: 'takaping', drop: 'pangpangping',
  };
  await freshStart(page);
  const seen: Record<string, string[]> = {};
  for (const [shape, friend] of Object.entries(SHAPES)) {
    // 매 모양마다 깨끗한 상태에서 시작해, 판의 첫 친구를 이 모양의 친구로 바꾸고 새로고침 → 이어하기로 그 친구를 찾는다
    if (shape !== 'heart') await freshStart(page);
    await startHunt(page);
    await page.evaluate((cid) => (window as any).__tp.setFirstFriend(cid), friend);
    await page.goto('/?fakear=1');
    await page.waitForSelector('[data-testid="home"]');
    await page.click('[data-testid="primary-action"]');
    await page.waitForSelector('[data-testid="hunt-hiding"]');
    await hide(page, await page.evaluate(() => (window as any).__tp.state().hunt.totalToHide));
    await page.click('[data-testid="begin-seeking"]');
    await page.waitForSelector('[data-testid="hunt-hud"]');
    await setCamera(page, [0, 0, -1]);
    const vp = page.viewportSize()!;
    await page.mouse.click(vp.width / 2, vp.height / 2);
    await page.waitForSelector('[data-testid="hunt-encounter"]');
    await solve(page); // 부탁만
    const area = page.locator('[data-testid="heart-draw"]');
    await area.waitFor();
    // 눌린 친구가 지정한 친구인지 먼저 확인한다(아니면 이 테스트의 설정이 틀린 것이다)
    expect(await page.evaluate(() => (window as any).__tp.controller.getState().lastCaughtId), `${shape}: 눌린 친구`).toBe(friend);
    expect(await area.getAttribute('data-shape'), friend).toBe(shape);
    const p = await problems(page);
    if (p.length) seen[shape] = p;
    // 실제 마우스로 그 모양을 따라 그린다
    const box = (await area.boundingBox())!;
    const pts: { x: number; y: number }[] = await page.evaluate((s) => (window as any).__tp.heartPoints(s), shape);
    const at = (q: { x: number; y: number }) => ({ x: box.x + (0.06 + q.x * 0.88) * box.width, y: box.y + (0.06 + q.y * 0.88) * box.height });
    const f = at(pts[0]!);
    await page.mouse.move(f.x, f.y);
    await page.mouse.down();
    for (const q of pts.slice(1)) { const a = at(q); await page.mouse.move(a.x, a.y, { steps: 2 }); }
    await page.mouse.up();
    await flush(page);
    await page.waitForSelector('[data-testid="hunt-hud"], [data-testid="hunt-complete"]');
    // 다음 모양은 setFirstFriend가 판을 처음 상태(모두 못 찾음, 친구 기록 비움)로 되돌려 시작한다
  }
  expect(seen).toEqual({});
});

test('도감: 시즌 탭·완성 띠·상세 시트가 잘리거나 겹치지 않고 누르는 곳은 64px 이상이다', async ({ page }) => {
  await freshStart(page);
  await page.evaluate(async () => {
    const d = (window as any).__tp.controller.d;
    const chars = d.content.characters as { id: string; seasonId: string; grade: string; kind: string }[];
    const ids = [...chars.filter((c) => c.seasonId === 's1').slice(0, 20), ...chars.filter((c) => c.seasonId === 'movie1'), ...chars.filter((c) => c.grade === '레전드'), ...chars.filter((c) => c.kind === 'twin')].map((c) => c.id);
    await (window as any).__tp.seedFriends([...new Set(ids)]);
  });
  await page.goto('/?fakear=1');
  await page.waitForSelector('[data-testid="home"]');
  await page.click('[data-testid="open-collection"]');
  await page.waitForSelector('[data-testid="collection"]');
  const seen: Record<string, string[]> = {};
  const check = async (label: string) => { const p = await problems(page); if (p.length) seen[label] = p; };
  for (const s of ['s1', 'movie1', 'movie2']) {
    await page.click(`[data-testid="season-tab-${s}"]`);
    await page.waitForTimeout(250);
    await check(`tab-${s}`);
  }
  // 탭과 칸은 64px 이상 (보이는 것만)
  const small = await page.evaluate(() =>
    [...document.querySelectorAll('.season-tab, .dex-cell')].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.width < 63.5 || r.height < 63.5); }).length);
  expect(small).toBe(0);
  // 상세 시트: 화면 안에 있고 닫기 버튼이 64px 이상
  await page.click('[data-testid="season-tab-movie1"]');
  await page.waitForTimeout(200);
  await page.locator('.dex-cell').first().click();
  await page.waitForSelector('[data-testid="dex-detail"]');
  await page.waitForTimeout(200);
  const sheet = await page.evaluate(() => {
    const r = document.querySelector('[data-testid="dex-detail"]')!.getBoundingClientRect();
    const c = document.querySelector('[data-testid="dex-detail-close"]')!.getBoundingClientRect();
    return { l: r.left, r: r.right, t: r.top, b: r.bottom, W: innerWidth, H: innerHeight, closeH: c.height, closeW: c.width };
  });
  expect(sheet.l).toBeGreaterThanOrEqual(0);
  expect(sheet.r).toBeLessThanOrEqual(sheet.W);
  expect(sheet.t).toBeGreaterThanOrEqual(0);
  expect(sheet.b).toBeLessThanOrEqual(sheet.H);
  expect(sheet.closeH).toBeGreaterThanOrEqual(63.5);
  await check('detail');
  expect(seen).toEqual({});
  await page.click('[data-testid="dex-detail-close"]');
  await expect(page.locator('[data-testid="dex-detail"]')).toHaveCount(0);
});

test('정원 친구 칸: 가로로 넓은 캐릭터(쌍둥이·무리)도 칸을 넘치지 않는다', async ({ page }) => {
  await freshStart(page);
  // 가로로 가장 넓은 캐릭터를 골라 정원에 놓는다 (원본 가로세로비가 큰 순)
  const wide: string[] = await page.evaluate(() => {
    const c = (window as any).__tp.controller.d.content;
    const ratio = (id: string) => { const ch = c.characters.find((x: any) => x.id === id); const a = c.appearances.find((x: any) => x.id === ch.primaryAppearanceId); return a ? a.width / a.height : 0; };
    return c.characters.map((x: any) => x.id).sort((a: string, b: string) => ratio(b) - ratio(a)).slice(0, 3);
  });
  await page.evaluate(async (ids) => { await (window as any).__tp.seedFriends(ids); }, wide);
  await page.goto('/?fakear=1');
  await page.waitForSelector('[data-testid="home"]');
  await page.click('[data-testid="open-garden"]');
  await page.waitForSelector('[data-testid="garden"]');
  await page.waitForTimeout(150);
  expect(await page.locator('[data-testid^="friend-slot-"] img').count()).toBeGreaterThan(0);
  const over = await page.evaluate(() => {
    const out: string[] = [];
    for (const cell of document.querySelectorAll('[data-testid^="friend-slot-"]')) {
      const c = cell.getBoundingClientRect();
      for (const img of cell.querySelectorAll('img')) {
        const r = img.getBoundingClientRect();
        if (r.left < c.left - 1 || r.right > c.right + 1) out.push(`${cell.getAttribute('data-testid')} ${Math.round(r.width)} in ${Math.round(c.width)}`);
      }
    }
    return out;
  });
  expect(over).toEqual([]);
});

test('도감: 못 만난 친구는 칸에서도 상세 시트에서도 색이 보이지 않는다 (그림이 어둡게 눌려 있다)', async ({ page }) => {
  await freshStart(page);
  await page.evaluate(async () => { await (window as any).__tp.seedFriends(['limeping']); });
  await page.goto('/?fakear=1');
  await page.waitForSelector('[data-testid="home"]');
  await page.click('[data-testid="open-collection"]');
  await page.waitForSelector('[data-testid="collection"]');
  await page.click('[data-testid="season-tab-s1"]');
  await page.waitForTimeout(300);
  const filterOf = (sel: string) => page.evaluate((q) => { const el = document.querySelector(q); return el ? getComputedStyle(el).filter : null; }, sel);
  const cellFilter = await filterOf('.dex-cell.silhouette .dex-shadow img');
  expect(cellFilter).toContain('brightness(0)');
  await page.locator('.dex-cell.silhouette').first().click();
  await page.waitForSelector('[data-testid="dex-detail"]');
  const sheetFilter = await filterOf('.dex-sheet.silhouette .dex-shadow img');
  expect(sheetFilter).toContain('brightness(0)');
});

test('폰 꾸미기 화면이 잘리거나 겹치지 않고 모든 탭·항목 칸이 64px 이상이다', async ({ page }) => {
  await freshStart(page);
  await page.evaluate(async () => {
    await (window as any).__tp.seedFriends(['hachuping', 'limeping', 'museping']);
    const d = (window as any).__tp.controller.d;
    const cur = (await d.repo.load()).save;
    await d.repo.commit({ ...cur, revision: cur.revision + 1, phone: { ...cur.phone, gem: 'mint', unlocked: [...cur.phone.unlocked, 'gem:mint', 'ribbon:white'] } });
  });
  await page.goto('/?fakear=1');
  await page.waitForSelector('[data-testid="home"]');
  expect(await problems(page)).toEqual([]);
  await page.click('[data-testid="open-phone-style"]');
  await page.waitForSelector('[data-testid="phone-style"]');
  await page.waitForTimeout(200);
  expect(await problems(page)).toEqual([]);
  for (const kind of ['gem', 'ribbon', 'body', 'screen', 'crown', 'charm', 'sticker']) {
    await page.click(`[data-testid="style-tab-${kind}"]`);
    const shape = await page.evaluate(() => {
      const r = (el: Element) => el.getBoundingClientRect();
      const small = [...document.querySelectorAll('.style-tab, .style-item')].filter((el) => r(el).width < 63.5 || r(el).height < 63.5).length;
      const screen = document.querySelector('.phone-style-screen') as HTMLElement;
      return { small, pageScroll: screen.scrollHeight - screen.clientHeight, sideways: document.documentElement.scrollWidth - innerWidth, tabsRight: Math.max(...[...document.querySelectorAll('.style-tab')].map((el) => r(el).right)) - innerWidth };
    });
    expect(shape.small, kind).toBe(0);
    expect(shape.pageScroll, `${kind}: 화면 전체는 스크롤하지 않는다(항목 격자만 스크롤)`).toBeLessThanOrEqual(0);
    expect(shape.sideways, kind).toBeLessThanOrEqual(0);
    expect(shape.tabsRight, kind).toBeLessThanOrEqual(0);
  }
});

test('장식 12개를 모두 가져도 정원·보관함·선물 고르기 화면이 잘리거나 겹치지 않는다 (스크롤은 허용)', async ({ page }) => {
  const ids = ['w1-flower-pot', 'w1-rainbow', 'w1-mushroom-house', 'w1-swing', 'w1-star-lamp', 'w1-balloons', 'w1-fountain', 'w1-heart-bench', 'w1-ribbon-tree', 'w1-petal-lamp', 'w1-tiny-gate', 'w1-picnic-mat'];
  await freshStart(page);
  await page.evaluate(async (l) => { await (window as any).__tp.seedFriends(['hachuping', 'limeping', 'museping']); await (window as any).__tp.seedDecorations(l, 6); }, ids);
  await page.goto('/?fakear=1');
  await page.waitForSelector('[data-testid="home"]');
  await page.click('[data-testid="open-garden"]');
  await page.waitForSelector('[data-testid="garden"]');
  const seen: Record<string, string[]> = {};
  const p = await problems(page);
  if (p.length) seen.garden = p;
  expect(await page.locator('[data-deco]').count()).toBeGreaterThanOrEqual(12);
  // 그림이 칸을 넘치지 않는다: 정원 칸의 그림은 칸 안에 들어 있다
  const overflow = await page.evaluate(() => {
    const bad: string[] = [];
    for (const slot of document.querySelectorAll('[data-testid^="deco-slot-"]')) {
      const s = slot.getBoundingClientRect();
      for (const d of slot.querySelectorAll('[data-deco]')) {
        const r = d.getBoundingClientRect();
        if (r.left < s.left - 1 || r.right > s.right + 1 || r.top < s.top - 1 || r.bottom > s.bottom + 1) bad.push(slot.getAttribute('data-testid')!);
      }
    }
    return bad;
  });
  expect(overflow).toEqual([]);
  expect(seen).toEqual({});
});

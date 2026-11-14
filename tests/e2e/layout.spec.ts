import { expect, test, type Page } from '@playwright/test';
import { findOne, flush, freshStart, hide, setCamera, solve } from './helpers';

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
      if (r.right > W + 0.5 || r.left < -0.5 || r.bottom > H + 0.5 || r.top < -0.5) out.push(`화면 밖: ${name(b)}`);
      const range = document.createRange();
      range.selectNodeContents(b);
      const lines = new Set([...range.getClientRects()].filter((q) => q.width > 0 && q.height > 0 && q.height < 60).map((q) => Math.round(q.top / 6)));
      if (b.textContent!.trim().length > 0 && b.textContent!.trim().length <= 6 && lines.size > 1) out.push(`글자 꺾임: ${name(b)}`);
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
  const vp = page.viewportSize()!;
  for (let i = 0; i < 5; i++) {
    await setCamera(page, [i * 1.2, 0, -1]);
    await page.mouse.click(vp.width / 2, vp.height / 2);
    await page.waitForSelector('[data-testid="hunt-encounter"]');
    await check(`encounter-${i}`);
    await solve(page); // 부탁 → 하트 그리기 단계
    await page.waitForSelector('[data-testid="heart-draw"]');
    await check(`capture-${i}`);
    await solve(page); // 그리기를 끝낸다
    await flush(page);
    await page.waitForSelector('[data-testid="hunt-hud"], [data-testid="hunt-complete"]');
    if (i < 4) await check(`seeking-${i + 1}`);
  }
  await check('complete');
  await page.click('[data-testid="to-garden"]');
  await page.waitForSelector('[data-testid="garden"]');
  await page.waitForTimeout(200);
  await check('garden');
  expect(seen).toEqual({});
});

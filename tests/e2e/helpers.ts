import type { Page } from '@playwright/test';

type Dbg = {
  state(): any;
  autoSolve(): boolean;
  flush(): Promise<void>;
  fakeAr: { setSurface(p: number[] | null): void; setCamera(p: number[]): void; fire(e: { type: string }): void; state(): any };
  controller: any;
};
const dbg = (page: Page) => ({
  eval: <T,>(fn: (d: Dbg) => T | Promise<T>): Promise<T> => page.evaluate(fn as never, undefined as never) as never,
});

/** 비어 있는 IndexedDB·localStorage에서 시작한다. ?fakear=1 이면 가짜 AR (데스크톱 확인용) */
export async function freshStart(page: Page, query = 'fakear=1'): Promise<void> {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const req = indexedDB.deleteDatabase('teeniping');
        req.onsuccess = req.onerror = req.onblocked = () => resolve();
      }),
  );
  await page.evaluate(() => localStorage.clear());
  await page.goto(query ? `/?${query}` : '/');
  await page.waitForSelector('[data-testid="home"], [data-testid="guardian-confirm"], [data-testid="ar-required"]');
}

export const phase = (page: Page): Promise<string | null> => page.locator('.app').getAttribute('data-phase');
export const flush = (page: Page): Promise<void> => page.evaluate(() => (window as any).__tp.flush());
export const solve = (page: Page): Promise<boolean> => page.evaluate(() => (window as any).__tp.autoSolve());
export const state = <T = any,>(page: Page): Promise<T> =>
  page.evaluate(() => {
    const s = (window as any).__tp.state();
    return { phase: s.app.phase, save: s.save, notice: s.notice, storageIssue: s.storageIssue, persistent: s.persistent, hunt: s.hunt, canResume: s.canResume };
  }) as Promise<T>;

export const setSurface = (page: Page, pos: number[] | null): Promise<void> => page.evaluate((p) => (window as any).__tp.fakeAr.setSurface(p), pos);
export const setCamera = (page: Page, pos: number[]): Promise<void> => page.evaluate((p) => (window as any).__tp.fakeAr.setCamera(p), pos);
export const fireAr = (page: Page, type: string): Promise<void> => page.evaluate((t) => (window as any).__tp.fakeAr.fire({ type: t }), type);

/** 홈 → (처음이면 보호자 확인) → 숨기기 단계 */
export async function startHunt(page: Page): Promise<void> {
  await page.click('[data-testid="primary-action"]');
  if (await page.locator('[data-testid="guardian-ok"]').count()) await page.click('[data-testid="guardian-ok"]');
  await page.waitForSelector('[data-testid="hunt-hiding"]');
}

/** 숨기기 단계에서 count마리를 서로 떨어진 자리에 숨긴다 (분홍 고리가 닿은 것처럼 표면을 지정) */
export async function hide(page: Page, count = 5): Promise<void> {
  const have = await page.evaluate(() => (window as any).__tp.state().hunt.hiddenCount as number);
  for (let i = have; i < have + count; i++) {
    await setSurface(page, [i * 1.2, 0, -3]);
    await page.waitForSelector('[data-testid="hide-here"]:not([disabled])');
    await page.click('[data-testid="hide-here"]');
  }
}

/**
 * 못 찾은 slot 하나를 찾아 부탁과 캐치를 끝낸다.
 * 이어하기에서는 숨긴 순서와 slot 번호가 다르므로, 월드 좌표는 (x = 숨긴 순서 × 1.2)이다.
 */
export async function findOne(page: Page, orderIndex: number): Promise<void> {
  await setCamera(page, [orderIndex * 1.2, 0, -1]);
  const vp = page.viewportSize()!;
  await page.mouse.click(vp.width / 2, vp.height / 2);
  await page.waitForSelector('[data-testid="hunt-encounter"]');
  for (let k = 0; k < 2; k++) await solve(page);
  await flush(page);
  await page.waitForSelector('[data-testid="hunt-hud"], [data-testid="hunt-complete"]');
}

import type { Page } from '@playwright/test';

/** 각 테스트는 비어 있는 IndexedDB에서 시작한다 */
export async function freshStart(page: Page): Promise<void> {
  await page.goto('/');
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const req = indexedDB.deleteDatabase('teeniping');
        req.onsuccess = req.onerror = req.onblocked = () => resolve();
      }),
  );
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('[data-testid="home"]');
}

export const phase = (page: Page): Promise<string | null> => page.locator('.app').getAttribute('data-phase');

/** 현재 단계(발견/부탁/캐치)를 개발용 시임으로 끝낸다 */
export async function solve(page: Page): Promise<void> {
  await page.evaluate(() => (window as unknown as { __tp: { autoSolve(): boolean } }).__tp.autoSolve());
}
export async function flush(page: Page): Promise<void> {
  await page.evaluate(() => (window as unknown as { __tp: { flush(): Promise<void> } }).__tp.flush());
}

/** 한 친구: 발견 → 부탁 → 캐치 → 친구 카드까지 */
export async function playFriend(page: Page): Promise<void> {
  for (let i = 0; i < 3; i++) await solve(page);
  await flush(page);
  await page.waitForSelector('[data-testid="friend-card"]');
}

export async function nextFriend(page: Page): Promise<void> {
  await page.click('[data-testid="primary-action"]');
}

export async function state<T = any>(page: Page): Promise<T> {
  return page.evaluate(() => {
    const s = (window as unknown as { __tp: { state(): any } }).__tp.state();
    return { phase: s.app.phase, save: s.save, notice: s.notice, persistent: s.persistent };
  }) as Promise<T>;
}

/** 홈 → 모험 시작 → 2D → 인트로까지 (첫 실행 기준) */
export async function startFirstAdventure(page: Page): Promise<void> {
  await page.click('[data-testid="primary-action"]');
  await page.click('[data-testid="mode-flat"]');
  await page.waitForSelector('[data-testid="intro"]');
  await page.click('[data-testid="primary-action"]');
}

export async function playWholeAdventure(page: Page): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await playFriend(page);
    await nextFriend(page);
  }
}

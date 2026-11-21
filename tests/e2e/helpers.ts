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
 * 못 찾은 slot 하나를 찾는다: 그 친구 앞 2m에 서서 종으로 그림자를 드러내고(autoSolve = 가장 가까운 그림자),
 * 붙잡기를 끝낸다. 이어하기에서는 숨긴 순서와 slot 번호가 다르므로, 월드 좌표는 (x = 숨긴 순서 × 1.2)이다.
 * 종 끌기·붙잡기 터치를 실제 포인터로 하는 시험은 Task 5(CatchHud)의 e2e가 맡는다.
 */
export async function findOne(page: Page, orderIndex: number): Promise<void> {
  await setCamera(page, [orderIndex * 1.2, 0, -1]);
  await solve(page); // 종: 가장 가까운 그림자를 드러낸다
  await page.waitForFunction(() => (window as any).__tp.state().app.phase === 'HUNT_ENCOUNTER');
  await solve(page); // 붙잡기: 남은 터치를 채운다
  await flush(page);
  await page.waitForSelector('[data-testid="hunt-hud"], [data-testid="hunt-complete"]');
}

/** i번째로 숨긴 친구 앞에 서서 종으로 그림자를 드러낸다 (autoSolve = 가장 가까운 그림자). 붙잡기 단계에서 멈춘다 */
export async function reveal(page: Page, orderIndex: number): Promise<void> {
  await setCamera(page, [orderIndex * 1.2, 0, -1]);
  await solve(page);
  await page.waitForFunction(() => (window as any).__tp.state().app.phase === 'HUNT_ENCOUNTER');
}

/** 화면 가운데에 종을 떨어뜨린다 (실제 끌어놓기는 Task 5의 CatchHud e2e가 맡는다). 결과: 'revealed' | 'too-far' | 'miss' */
export const dropBellAtCenter = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const c = (window as any).__tp.controller;
    return c.dropBell({ x: window.innerWidth / 2, y: window.innerHeight / 2 }, c.getState().epoch);
  });

/** 월드 점의 화면 좌표(CSS px). 가짜 AR의 카메라와 투영으로 계산한다 */
export const screenOfWorld = (page: Page, world: number[]): Promise<{ x: number; y: number }> =>
  page.evaluate((w) => {
    const c = (window as any).__tp.controller.d.ar.cameraState();
    const v = c.viewInverse, p = c.projection;
    const [x, y, z] = w as [number, number, number];
    const vx = v[0] * x + v[4] * y + v[8] * z + v[12], vy = v[1] * x + v[5] * y + v[9] * z + v[13], vz = v[2] * x + v[6] * y + v[10] * z + v[14];
    const cx = p[0] * vx + p[4] * vy + p[8] * vz + p[12], cy = p[1] * vx + p[5] * vy + p[9] * vz + p[13], cw = p[3] * vx + p[7] * vy + p[11] * vz + p[15];
    return { x: ((cx / cw + 1) / 2) * window.innerWidth, y: ((1 - cy / cw) / 2) * window.innerHeight };
  }, world);

/** 폰의 종을 실제 포인터로 끌어 (x, y) 위에 놓는다. 종 복제는 손가락 위쪽 56px에 뜨므로 그만큼 아래를 누른 채로 놓는다 */
export async function dragBellTo(page: Page, x: number, y: number): Promise<void> {
  const bell = (await page.locator('[data-testid="phone-bell-hit"]').boundingBox())!;
  await page.mouse.move(bell.x + bell.width / 2, bell.y + bell.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, y + 56, { steps: 10 });
  await page.mouse.up();
}

/** i번째로 숨긴 친구 앞에 서서 실제 포인터로 종을 그림자 위에 놓는다. 붙잡기 단계까지 기다린다 */
export async function revealByDrag(page: Page, orderIndex: number): Promise<void> {
  await setCamera(page, [orderIndex * 1.2, 0, -2]);
  const at = await screenOfWorld(page, [orderIndex * 1.2, 0.09, -3]);
  await dragBellTo(page, at.x, at.y);
  await page.waitForSelector('[data-testid="catch-hud"]');
}

/** 붙잡는 친구를 실제 포인터로 count번 누른다 (매번 친구의 현재 위치를 화면에 투영해 누른다) */
export async function touchFriend(page: Page, count: number): Promise<void> {
  for (let i = 0; i < count; i++) {
    const pos = await page.evaluate(() => (window as any).__tp.state().hunt.catch?.view.pos as number[] | undefined);
    if (!pos) return; // 이미 잡혔다
    const at = await screenOfWorld(page, [pos[0]!, pos[1]! + 0.09, pos[2]!]);
    await page.mouse.click(at.x, at.y);
    await page.waitForTimeout(320); // 연속 터치 사이의 뛰기 간격(300ms)을 지킨다
  }
}

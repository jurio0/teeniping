import { expect, test } from '@playwright/test';
import { findOne, reveal, flush, freshStart, hide, phase, startHunt, state } from './helpers';

/** 숨바꼭질 중에도 지켜져야 하는 장애 복구 규칙 (설계서 15.2). 가짜 AR 위에서 흐름만 확인한다. */
async function seeking(page: import('@playwright/test').Page): Promise<void> {
  await startHunt(page);
  await hide(page, 5);
  await page.click('[data-testid="begin-seeking"]');
  await page.waitForSelector('[data-testid="hunt-hud"]');
}

test.describe('장애 시나리오', () => {
  test('speechSynthesis가 없어도 한 마리를 끝까지 찾을 수 있다 (Review Focus 5)', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true });
    });
    await freshStart(page);
    await seeking(page);
    await findOne(page, 0);
    expect(Object.keys((await state(page)).save.friends)).toHaveLength(1);
  });

  test('이미지 파일이 모두 실패해도 이름 있는 마법 카드가 보이고 친구가 등록된다 (Review Focus 4)', async ({ page }) => {
    await page.route('**/assets/characters/*', (r) => r.abort());
    await freshStart(page);
    await expect(page.locator('[data-testid="magic-card"]').first()).toBeVisible(); // 홈의 하츄핑
    await expect(page.locator('[data-testid="magic-card"]').first()).toContainText('하츄핑');
    await startHunt(page);
    await hide(page, 5);
    await page.click('[data-testid="begin-seeking"]');
    await page.waitForSelector('[data-testid="hunt-hud"]');
    await findOne(page, 0);
    await expect(page.locator('[data-testid="hud-slot-0"] [data-testid="magic-card"], [data-testid="hud-slot-0"]').first()).toBeVisible();
    expect(Object.keys((await state(page)).save.friends)).toHaveLength(1);
  });

  test('IndexedDB를 열 수 없어도 숨바꼭질이 진행되고 저장 불가 안내가 보인다 (Review Focus 1)', async ({ page }) => {
    await page.addInitScript(() => {
      const fail = (): never => {
        throw new DOMException('blocked', 'SecurityError');
      };
      Object.defineProperty(window, 'indexedDB', { value: { open: fail, deleteDatabase: fail }, configurable: true });
    });
    await page.goto('/?fakear=1');
    await page.waitForSelector('[data-testid="home"]');
    await expect(page.locator('[data-testid="storage-banner"]')).toHaveAttribute('data-issue', 'unavailable');
    await startHunt(page);
    await hide(page, 5);
    await page.click('[data-testid="begin-seeking"]');
    await page.waitForSelector('[data-testid="hunt-hud"]');
    await findOne(page, 0);
    const s = await state(page);
    expect(s.persistent).toBe(false);
    expect(Object.keys(s.save.friends)).toHaveLength(1);
  });

  test('저장 레코드가 손상되면 자동 초기화하지 않고 복구 선택이 남는다 (Review Focus 1)', async ({ page }) => {
    await freshStart(page);
    await seeking(page);
    await findOne(page, 0);
    await findOne(page, 1);
    await flush(page);
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('teeniping');
          open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction('save', 'readwrite');
            tx.objectStore('save').put('{not json', 'main');
            tx.oncomplete = () => (db.close(), resolve());
            tx.onerror = () => reject(tx.error);
          };
          open.onerror = () => reject(open.error);
        }),
    );
    await page.goto('/?fakear=1');
    await page.waitForSelector('[data-testid="home"]');
    await expect(page.locator('[data-testid="storage-banner"]')).toHaveAttribute('data-issue', 'corrupt');

    // 아이가 놀이를 시도해도 안내가 사라지지 않는다
    await startHunt(page);
    await page.click('[data-testid="rest"]');
    await page.waitForSelector('[data-testid="home"]');
    await expect(page.locator('[data-testid="storage-banner"]')).toHaveAttribute('data-issue', 'corrupt');

    // 손상된 기록은 그대로 남아 있다 (자동 초기화 없음)
    const raw = await page.evaluate(
      () =>
        new Promise<string>((resolve) => {
          const open = indexedDB.open('teeniping');
          open.onsuccess = () => {
            const db = open.result;
            const r = db.transaction('save').objectStore('save').get('main');
            r.onsuccess = () => (db.close(), resolve(r.result as string));
          };
        }),
    );
    expect(raw).toBe('{not json');

    // 보호자 패널에서 백업 복구
    const g = await page.locator('[data-testid="gear"]').boundingBox();
    await page.mouse.move(g!.x + 20, g!.y + 20);
    await page.mouse.down();
    await page.waitForTimeout(2200);
    await page.mouse.up();
    await page.click('[data-testid="restore-backup"]');
    await page.click('[data-testid="close-parent"]');
    expect(Object.keys((await state(page)).save.friends)).toHaveLength(1); // 직전 정상본(친구 1명)으로 복구
  });

  test('탭이 숨겨진 동안에는 붙잡기 시간이 흐르지 않고 즉시 일시정지한다 (Review Focus 3)', async ({ page }) => {
    await freshStart(page);
    await seeking(page);
    await reveal(page, 0);
    await page.waitForTimeout(300);
    const left = () => page.evaluate(() => (window as any).__tp.state().hunt.catch.view.secondsLeft as number);
    const before = await left();
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(1500); // 이 시간 동안 흐르면 남은 시간이 줄어든다
    expect(await phase(page)).toBe('PAUSED');
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: false, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(await phase(page)).toBe('PAUSED'); // 돌아와도 자동 재개하지 않는다
    expect(await left()).toBeGreaterThanOrEqual(before - 0.05); // 숨겨진 동안 시간이 줄지 않는다
    expect(Object.keys((await state(page)).save.friends)).toHaveLength(0);
  });

  test('걸어 다니며 찾는 동안에는 입력이 없어도 정지하지 않고, 붙잡기는 10초 안에 못 잡아도 정지 없이 도망갈 뿐이다', async ({ page }) => {
    test.setTimeout(60_000);
    await freshStart(page);
    await seeking(page);
    await page.waitForTimeout(3000);
    expect(await phase(page)).toBe('HUNT_SEEKING'); // 찾는 중(걷는 중)에는 정지하지 않는다
    await reveal(page, 0);
    await expect(page.locator('[data-testid="pause-overlay"]')).toHaveCount(0);
    await page.waitForFunction(() => (window as any).__tp.state().app.phase === 'HUNT_SEEKING', undefined, { timeout: 20_000 });
    await expect(page.locator('[data-testid="pause-overlay"]')).toHaveCount(0); // 도망갔을 뿐 멈추지 않았다
    expect(Object.keys((await state(page)).save.friends)).toHaveLength(0);
    expect((await state(page)).save.activeRun.completedSlots).toEqual([]);
  });
});

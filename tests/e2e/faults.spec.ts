import { expect, test } from '@playwright/test';
import { flush, freshStart, nextFriend, phase, playFriend, startFirstAdventure, state } from './helpers';

test.describe('장애 시나리오', () => {
  test('speechSynthesis가 없어도 자막이 표시되고 한 판을 끝낼 수 있다', async ({ page }) => {
    await page.addInitScript(() => {
      // @ts-expect-error 테스트용으로 음성 합성을 지운다
      delete window.speechSynthesis;
      Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true });
    });
    await freshStart(page);
    await startFirstAdventure(page);
    await expect(page.locator('[data-testid="instruction"]')).toHaveText('반짝이는 곳을 눌러 볼까?');
    await playFriend(page);
    await expect(page.locator('[data-testid="friend-card"]')).toBeVisible();
    const s = await state(page);
    expect(s.save.friends.hachuping).toBeDefined();
  });

  test('이미지 파일이 모두 실패해도 이름 있는 마법 카드가 보이고 친구가 등록된다', async ({ page }) => {
    await page.route('**/assets/characters/*', (r) => r.abort());
    await freshStart(page);
    await expect(page.locator('[data-testid="magic-card"]').first()).toBeVisible(); // 홈의 하츄핑
    await expect(page.locator('[data-testid="magic-card"]').first()).toContainText('하츄핑');
    await startFirstAdventure(page);
    await expect(page.locator('[data-testid="stage"] [data-testid="magic-card"]').first()).toBeVisible();
    await playFriend(page);
    await expect(page.locator('[data-testid="friend-card"] [data-testid="magic-card"]')).toContainText('하츄핑');
    expect((await state(page)).save.friends.hachuping).toBeDefined();
  });

  test('IndexedDB를 열 수 없어도 게임이 진행되고 저장 불가 안내가 보호자 패널에 보인다', async ({ page }) => {
    await page.addInitScript(() => {
      const fail = (): never => {
        throw new DOMException('blocked', 'SecurityError');
      };
      Object.defineProperty(window, 'indexedDB', { value: { open: fail, deleteDatabase: fail }, configurable: true });
    });
    await page.goto('/');
    await page.waitForSelector('[data-testid="home"]');
    await expect(page.getByText('이 기기에서는 기록을 남길 수 없어요')).toBeVisible();
    await startFirstAdventure(page);
    await playFriend(page);
    expect((await state(page)).persistent).toBe(false);

    await nextFriend(page);
    expect(await phase(page)).toBe('FIND');
  });

  test('저장 레코드가 손상되면 자동 초기화하지 않고 복구 선택이 보인다', async ({ page }) => {
    await freshStart(page);
    await startFirstAdventure(page);
    await playFriend(page);
    await nextFriend(page);
    await playFriend(page);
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
    await page.reload();
    await page.waitForSelector('[data-testid="home"]');
    await expect(page.locator('[data-testid="storage-banner"]')).toHaveAttribute('data-issue', 'corrupt');

    // 아이가 놀이를 시도해도 안내와 복구 수단이 사라지지 않는다 (리뷰 #1)
    await page.click('[data-testid="primary-action"]');
    await page.click('[data-testid="mode-flat"]');
    await page.click('[data-testid="primary-action"]');
    await page.click('[data-testid="peek-friend"]');
    await page.click('[data-testid="rest"]'); // 쉬기 → 홈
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
    const restored = await state(page);
    expect(Object.keys(restored.save.friends)).toHaveLength(1); // 직전 정상본(친구 1명)으로 복구
  });

  test('데스크톱 Chromium(AR 없음)에서는 안내가 보이고 그림 정원이 즉시 시작된다', async ({ page }) => {
    await freshStart(page);
    await page.click('[data-testid="primary-action"]');
    await expect(page.locator('[data-testid="mode-ar"]')).toBeDisabled();
    await expect(page.locator('[data-testid="mode-ar"]')).toContainText('여기서는 그림 정원에서 만날 수 있어!');
    await page.click('[data-testid="mode-flat"]');
    await expect(page.locator('[data-testid="intro"]')).toBeVisible();
  });

  test('탭이 숨겨진 동안에는 hold가 진행되지 않는다', async ({ page }) => {
    await freshStart(page);
    await startFirstAdventure(page);
    await page.click('[data-testid="peek-friend"]');
    await page.waitForTimeout(1700);
    await page.click('[data-testid="option-heart"]');
    const heart = page.locator('[data-testid="capture-heart"]');
    await heart.waitFor();
    const box = (await heart.boundingBox())!;
    await page.mouse.move(box.x + 48, box.y + 48);
    await page.mouse.down();
    await page.waitForTimeout(200);
    const before = await page.evaluate(() => (window as any).__tp.state().capture.progress);

    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(1500); // 이 시간 동안 누적되면 캐치가 끝나 버린다
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: false, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.mouse.up();
    const after = await state(page);
    expect(after.phase).not.toBe('FRIEND_CARD');
    const progress = await page.evaluate(() => (window as any).__tp.state().capture?.progress ?? 0);
    expect(progress).toBeLessThan(before + 0.35);
    expect(Object.keys(after.save.friends)).toHaveLength(0);
  });

  test('30초 입력이 없으면 정지하고 중앙 `다시 놀자`만 보이며, 자동 캐치는 없다', async ({ page }) => {
    // 실제 시간으로 기다린다: 가짜 시계는 페이지 로드 이후에 설치하면 requestAnimationFrame을 제어하지 못한다.
    test.setTimeout(90_000);
    await freshStart(page);
    await startFirstAdventure(page);
    await page.click('[data-testid="peek-friend"]');
    await page.waitForTimeout(1700); // 시범(1.5초)은 무응답에서 제외된다
    await expect(page.locator('[data-testid="pause-overlay"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="pause-overlay"]')).toBeVisible({ timeout: 40_000 });
    await expect(page.locator('[data-testid="pause-overlay"]')).toHaveAttribute('data-reason', 'inactive');
    await expect(page.locator('[data-testid="resume"]')).toHaveText('다시 놀자');
    expect(Object.keys((await state(page)).save.friends)).toHaveLength(0);
    await page.click('[data-testid="resume"]');
    expect(await phase(page)).toBe('REQUEST');
  });
});

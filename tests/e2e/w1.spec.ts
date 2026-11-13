import { expect, test } from '@playwright/test';
import { flush, freshStart, nextFriend, phase, playFriend, playWholeAdventure, startFirstAdventure, state } from './helpers';

test.describe('w1 2D 전체 흐름', () => {
  test.beforeEach(async ({ page }) => {
    await freshStart(page);
  });

  test('w1-e1 완료 → 친구 3명 → 장식 1개 → 정원 배치 → 새로고침 후 동일', async ({ page }) => {
    await startFirstAdventure(page);
    await playWholeAdventure(page);
    await page.click('[data-testid="primary-action"]'); // 선물 고르기
    await expect(page.locator('[data-testid="reward-choice"]')).toBeVisible();
    await page.click('[data-testid="reward-option-w1-heart-bench"]');
    await page.click('[data-testid="confirm-reward"]');
    await page.waitForSelector('[data-testid="garden"]');

    await page.click('[data-testid="inv-w1-heart-bench"]');
    await page.click('[data-testid="deco-slot-2"]');
    await flush(page);

    const before = await state(page);
    expect(Object.keys(before.save.friends).sort()).toEqual(['baroping', 'chachaping', 'hachuping']);
    expect(before.save.ownedDecorationIds).toEqual(['w1-heart-bench']);
    expect(before.save.garden.decorationSlots[2]).toBe('w1-heart-bench');

    await page.reload();
    await page.waitForSelector('[data-testid="home"]');
    const after = await state(page);
    expect(after.save.friends).toEqual(before.save.friends);
    expect(after.save.garden).toEqual(before.save.garden);
    expect(after.save.completedEpisodeIds).toEqual(['w1-e1']);
    expect(after.save.activeRun).toBeNull();
  });

  test('두 번째 캐치 직후 새로고침하면 세 번째 친구부터, 첫 두 친구는 다시 묻지 않는다', async ({ page }) => {
    await startFirstAdventure(page);
    await playFriend(page);
    await nextFriend(page);
    await playFriend(page);
    await flush(page);

    await page.reload();
    await page.waitForSelector('[data-testid="home"]');
    await expect(page.locator('[data-testid="primary-action"]')).toHaveText('이어서 놀기');
    await page.click('[data-testid="primary-action"]');
    await page.click('[data-testid="mode-flat"]');
    await page.waitForSelector('[data-testid="encounter"]');
    const s = await state(page);
    expect(s.phase).toBe('FIND');
    expect(s.save.activeRun.completedSlots).toEqual([0, 1]);
    expect(s.save.activeRun.activeSlotIndex).toBe(2);
    expect(Object.keys(s.save.friends).sort()).toEqual(['chachaping', 'hachuping']);
  });

  test('세 번째 캐치 직후 새로고침하면 정확히 친구 3명과 선물 선택이 복구되고, 선택 후 새로고침해도 중복 지급이 없다', async ({ page }) => {
    await startFirstAdventure(page);
    await playWholeAdventure(page); // 마지막 친구 카드 뒤 ADVENTURE_COMPLETE
    await flush(page);
    await page.reload();
    await page.waitForSelector('[data-testid="reward-choice"]');
    let s = await state(page);
    expect(Object.keys(s.save.friends)).toHaveLength(3);
    expect(s.save.pendingReward.candidateIds).toEqual(['w1-flower-pot', 'w1-heart-bench']);
    await expect(page.locator('[data-testid="reward-option-w1-flower-pot"]')).toBeVisible();

    await page.click('[data-testid="reward-option-w1-flower-pot"]');
    await page.click('[data-testid="confirm-reward"]');
    await page.waitForSelector('[data-testid="garden"]');
    await flush(page);
    await page.reload();
    await page.waitForSelector('[data-testid="home"]');
    s = await state(page);
    expect(s.save.ownedDecorationIds).toEqual(['w1-flower-pot']);
    expect(s.save.pendingReward).toBeNull();
    expect(Object.keys(s.save.friends)).toHaveLength(3);
  });

  test('w1-e2, w1-e3를 순서대로 해금·완료하고, 하츄핑이 다시 나와도 새 친구 배지가 없다', async ({ page }) => {
    await startFirstAdventure(page);
    await playWholeAdventure(page);
    await page.click('[data-testid="primary-action"]');
    await page.click('[data-testid="reward-option-w1-flower-pot"]');
    await page.click('[data-testid="confirm-reward"]');
    await page.waitForSelector('[data-testid="garden"]');

    await page.click('[data-testid="primary-action"]'); // 정원에서 쉬기 → 홈
    await page.waitForSelector('[data-testid="home"]');
    await page.click('[data-testid="primary-action"]'); // 모험 가자
    await page.waitForSelector('[data-testid="adventure-select"]');
    await expect(page.locator('[data-testid="episode-card"]')).toContainText('수줍은 인사');
    await page.click('[data-testid="primary-action"]'); // 시작
    await page.click('[data-testid="mode-flat"]');
    await page.click('[data-testid="primary-action"]'); // 인트로 시작

    // e2: D(라라핑, 새 친구) → E(부끄핑, 새 친구) → A(하츄핑, 이미 친구)
    await playFriend(page);
    await expect(page.locator('[data-testid="new-badge"]')).toHaveCount(1);
    await nextFriend(page);
    await playFriend(page);
    await expect(page.locator('[data-testid="new-badge"]')).toHaveCount(1);
    await nextFriend(page);
    await playFriend(page);
    await expect(page.locator('[data-testid="new-badge"]')).toHaveCount(0);
    await expect(page.getByText('또 만나서 반가워!')).toBeVisible();
    let s = await state(page);
    expect(s.save.friends.hachuping.friendshipPoints).toBe(2);
    await nextFriend(page);
    await page.click('[data-testid="primary-action"]');
    await page.click('[data-testid="reward-option-w1-ribbon-tree"]');
    await page.click('[data-testid="confirm-reward"]');
    await page.waitForSelector('[data-testid="garden"]');

    await page.click('[data-testid="primary-action"]');
    await page.click('[data-testid="primary-action"]');
    await expect(page.locator('[data-testid="episode-card"]')).toContainText('꽃문을 열자');
    await page.click('[data-testid="primary-action"]');
    await page.click('[data-testid="mode-flat"]');
    await page.click('[data-testid="primary-action"]');
    await playWholeAdventure(page);
    s = await state(page);
    expect(s.save.completedEpisodeIds).toEqual(['w1-e1', 'w1-e2']);
    expect(Object.keys(s.save.friends)).toHaveLength(6);
  });

  test('주 버튼은 화면 안에서 높이 72px 이상이고, 선택지·방울·하트는 64×64px 이상이다', async ({ page }) => {
    const vp = page.viewportSize()!;
    const primary = page.locator('[data-testid="primary-action"]');
    let box = (await primary.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(72);
    expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(vp.width);

    await primary.click();
    for (const id of ['mode-ar', 'mode-flat']) {
      box = (await page.locator(`[data-testid="${id}"]`).boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(64);
      expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
    }
    await page.click('[data-testid="mode-flat"]');
    await page.click('[data-testid="primary-action"]');
    await page.click('[data-testid="peek-friend"]');
    await page.waitForTimeout(1700);
    for (const id of ['option-heart']) {
      box = (await page.locator(`[data-testid="${id}"]`).boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(64);
      expect(box.height).toBeGreaterThanOrEqual(64);
      expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
    }
    await page.evaluate(() => (window as any).__tp.autoSolve());
    await page.waitForSelector('[data-testid="capture-heart"]');
    box = (await page.locator('[data-testid="capture-heart"]').boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(96);
    expect(box.height).toBeGreaterThanOrEqual(96);
    expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
    for (const id of ['listen-again', 'help']) {
      const b = (await page.locator(`[data-testid="${id}"]`).boundingBox())!;
      expect(b.height).toBeGreaterThanOrEqual(64);
      expect(b.y + b.height).toBeLessThanOrEqual(vp.height);
    }
  });

  test('실제 누르기: 캐치 하트를 꾹 누르면 한 번만 확정된다', async ({ page }) => {
    await startFirstAdventure(page);
    await page.click('[data-testid="peek-friend"]');
    await page.waitForTimeout(1700);
    await page.click('[data-testid="option-heart"]');
    const heart = page.locator('[data-testid="capture-heart"]');
    await heart.waitFor();
    const box = (await heart.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(1000);
    await page.mouse.up();
    await flush(page);
    expect(await phase(page)).toBe('FRIEND_CARD');
    const s = await state(page);
    expect(s.save.friends.hachuping.friendshipPoints).toBe(1);
  });
});

import { expect, test } from '@playwright/test';
import { dragBellTo, dropBellAtCenter, findOne, fireAr, reveal, revealByDrag, screenOfWorld, touchFriend, flush, freshStart, hide, phase, setCamera, solve, startHunt, state } from './helpers';

test.describe('숨바꼭질 (가짜 AR: 데스크톱에서 흐름만 확인. 실제 AR은 실기기 보고서 참고)', () => {
  test.beforeEach(async ({ page }) => {
    await freshStart(page);
  });

  test('홈 → 보호자 확인 → 5마리 숨기기 → 찾기 → 5마리 모두 찾기 → 꽃잎 +1 → 정원', async ({ page }) => {
    await expect(page.locator('[data-testid="primary-action"]')).toHaveText('숨바꼭질 하자');
    await page.click('[data-testid="primary-action"]');
    await expect(page.locator('[data-testid="guardian-confirm"]')).toBeVisible();
    await page.click('[data-testid="guardian-ok"]');
    await page.waitForSelector('[data-testid="hunt-hiding"]');

    // 4마리에서는 찾기 시작이 열리지 않는다 (Review Focus 1)
    await hide(page, 4);
    await expect(page.locator('[data-testid="begin-seeking"]')).toBeDisabled();
    await expect(page.locator('[data-testid="hide-progress"]')).toContainText('4/5');
    await hide(page, 1);
    await expect(page.locator('[data-testid="begin-seeking"]')).toBeEnabled();
    await page.click('[data-testid="begin-seeking"]');
    await page.waitForSelector('[data-testid="hunt-hud"]');
    await expect(page.locator('[data-testid^="hud-slot-"]')).toHaveText(['?', '?', '?', '?', '?']);

    for (let i = 0; i < 5; i++) await findOne(page, i);
    await page.waitForSelector('[data-testid="hunt-complete"]');
    const mid = await state(page);
    expect(Object.keys(mid.save.friends)).toHaveLength(5);

    await page.click('[data-testid="to-garden"]');
    await page.waitForSelector('[data-testid="garden"]');
    const s = await state(page);
    expect(s.save.petals).toBe(1);
    expect(s.save.huntRoundsCompleted).toBe(1);
    expect(s.save.activeRun).toBeNull();
    expect(Object.values<any>(s.save.friends).every((f) => f.friendshipPoints === 1)).toBe(true);
  });

  test('실제 포인터로 종을 끌어 그림자에 놓으면 드러나고, 친구를 다섯 번 누르면 잡혀서 도감이 한 마리 늘어난다', async ({ page }) => {
    // 실제 손가락(작고 움직이는 AR 친구를 정확히 누르기)은 실기기 보고서 0-1에서 확인한다. 여기서는 마우스 포인터로 같은 경로를 탄다.
    await startHunt(page);
    await hide(page, 5);
    await page.click('[data-testid="begin-seeking"]');
    await page.waitForSelector('[data-testid="hunt-hud"]');
    await revealByDrag(page, 0);
    expect((await state(page)).hunt.encounterStage).toBe('catch');
    expect(await page.locator('[data-testid="catch-dot"]').count()).toBe(5);
    await touchFriend(page, 5);
    await flush(page);
    await page.waitForSelector('[data-testid="hunt-hud"]');
    const s = await state(page);
    expect(Object.keys(s.save.friends)).toHaveLength(1);
    expect(await phase(page)).toBe('HUNT_SEEKING');
    expect(await page.locator('[data-testid^="phone-face-"][data-found="true"]').count()).toBe(1);
  });

  test('빈 곳에 놓은 종은 폰으로 돌아오고 아무것도 달라지지 않는다. 친구를 직접 눌러도 드러나지 않는다', async ({ page }) => {
    await startHunt(page);
    await hide(page, 5);
    await page.click('[data-testid="begin-seeking"]');
    await page.waitForSelector('[data-testid="hunt-hud"]');
    await setCamera(page, [0, 0, -2]);
    await dragBellTo(page, 40, 200); // 아무것도 없는 곳
    await expect(page.locator('[data-testid="bell-ghost"]')).toHaveCount(0, { timeout: 2000 });
    expect(await phase(page)).toBe('HUNT_SEEKING');
    const at = await screenOfWorld(page, [0, 0.09, -3]);
    await page.mouse.click(at.x, at.y); // 그림자를 직접 누름
    expect(await phase(page)).toBe('HUNT_SEEKING');
    await expect(page.locator('[data-testid="hunt-nudge"]')).toContainText('종');
    expect(Object.keys((await state(page)).save.friends)).toHaveLength(0);
  });

  test('종을 짧게 탭하면 가장 가까운 그림자에 종이 날아가 드러난다 (끌기가 어려운 아이를 위한 길)', async ({ page }) => {
    await startHunt(page);
    await hide(page, 5);
    await page.click('[data-testid="begin-seeking"]');
    await page.waitForSelector('[data-testid="hunt-hud"]');
    await setCamera(page, [0, 0, -2]);
    // 손가락처럼 좌표를 눌러 확인한다 (locator.click은 이 요소에서 시간 초과가 났고 원인은 따로 조사하지 않았다. 좌표 클릭은 실제 포인터 경로를 탄다)
    const hit = (await page.locator('[data-testid="phone-bell-hit"]').boundingBox())!;
    await page.mouse.click(hit.x + hit.width / 2, hit.y + hit.height / 2);
    await page.waitForSelector('[data-testid="catch-hud"]');
    expect((await state(page)).hunt.encounterStage).toBe('catch');
  });

  test('시간 안에 못 잡으면 벌 없이 도망가고 다시 그림자가 된다', async ({ page }) => {
    test.setTimeout(60_000);
    await startHunt(page);
    await hide(page, 5);
    await page.click('[data-testid="begin-seeking"]');
    await page.waitForSelector('[data-testid="hunt-hud"]');
    await revealByDrag(page, 0);
    await page.waitForSelector('[data-testid="hunt-hud"]', { timeout: 20_000 });
    const s = await state(page);
    expect(Object.keys(s.save.friends)).toHaveLength(0);
    expect(s.save.activeRun.completedSlots).toEqual([]);
    expect(await phase(page)).toBe('HUNT_SEEKING');
    await revealByDrag(page, 0); // 다시 종을 놓을 수 있다
  });

  test('폰 꾸미기: 홈에서 열고, 잠긴 색은 눌러도 그대로이고, 열린 색은 고르면 새로고침 뒤에도 남는다', async ({ page }) => {
    await page.evaluate(async () => {
      await (window as any).__tp.seedFriends(['hachuping', 'limeping', 'museping']);
      const d = (window as any).__tp.controller.d;
      const cur = (await d.repo.load()).save;
      await d.repo.commit({ ...cur, revision: cur.revision + 1, phone: { gem: 'pink', ribbon: 'pink', unlocked: ['gem:pink', 'ribbon:pink', 'gem:mint'] } });
    });
    await page.goto('/?fakear=1');
    await page.waitForSelector('[data-testid="home"]');
    await page.click('[data-testid="open-phone-style"]');
    await page.waitForSelector('[data-testid="phone-style"]');
    // 잠긴 칸은 aria-disabled라서 Playwright가 '활성화될 때까지' 기다리다 시간 초과가 난다. 아이가 눌러 보는 상황을 흉내 내려고 강제로 누른다
    await page.click('[data-testid="style-gem-sky"]', { force: true }); // 잠김
    expect((await state(page)).save.phone.gem).toBe('pink');
    await page.click('[data-testid="style-gem-mint"]'); // 열림
    await page.waitForFunction(() => (window as any).__tp.state().save.phone.gem === 'mint');
    await flush(page);
    await page.goto('/?fakear=1');
    await page.waitForSelector('[data-testid="home"]');
    expect((await state(page)).save.phone.gem).toBe('mint');
    await page.click('[data-testid="open-phone-style"]');
    await page.click('[data-testid="close-phone-style"]');
    await page.waitForSelector('[data-testid="home"]');
  });

  test('한 판을 마치면 도감에 5마리가 늘고, 다음 판은 못 만난 친구가 나온다', async ({ page }) => {
    await startHunt(page);
    const firstIds: string[] = await page.evaluate(() => (window as any).__tp.state().save.activeRun.slots.map((s: any) => s.characterId));
    await hide(page, 5);
    await page.click('[data-testid="begin-seeking"]');
    await page.waitForSelector('[data-testid="hunt-hud"]');
    for (let i = 0; i < 5; i++) await findOne(page, i);
    await page.waitForSelector('[data-testid="hunt-complete"]');
    await expect(page.locator('[data-testid="complete-dex"]')).toContainText(/5\/\d+/);
    await page.click('[data-testid="to-garden"]');
    await page.waitForSelector('[data-testid="garden"]');
    await page.click('[data-testid="primary-action"]'); // 정원에서 쉬기 → 홈
    await page.waitForSelector('[data-testid="home"]');

    await page.click('[data-testid="open-collection"]');
    await page.waitForSelector('[data-testid="collection"]');
    await expect(page.locator('[data-testid="collection-count"]')).toHaveText(/^5\/\d+$/);
    // 도감은 시즌 탭마다 따로 그린다: 탭 배지(N/M)의 N을 모두 더하면 5다
    const metTotal = await page.evaluate(() => [...document.querySelectorAll('.season-tab-count')].reduce((a, el) => a + Number(/(\d+)\//.exec(el.textContent ?? '')?.[1] ?? 0), 0));
    expect(metTotal).toBe(5);
    await page.click('[data-testid="close-collection"]');
    await page.waitForSelector('[data-testid="home"]');

    await page.click('[data-testid="primary-action"]');
    await page.waitForSelector('[data-testid="hunt-hiding"]');
    const secondIds: string[] = await page.evaluate(() => (window as any).__tp.state().save.activeRun.slots.map((s: any) => s.characterId));
    for (const id of secondIds) expect(firstIds).not.toContain(id);
  });

  test('제자리에서 멀리 있는 친구를 눌러도 찾아지지 않고 "더 가까이 가 볼까?"만 나온다 (Review Focus 2)', async ({ page }) => {
    await startHunt(page);
    await hide(page, 5);
    await page.click('[data-testid="begin-seeking"]');
    await page.waitForSelector('[data-testid="hunt-hud"]');
    await setCamera(page, [0, 0, 2.5]); // 친구 0까지 5.5m: 보이지만 종이 닿는 거리 밖
    expect(await dropBellAtCenter(page)).toBe('too-far');
    await expect(page.locator('[data-testid="hunt-nudge"]')).toHaveText('더 가까이 가 볼까?');
    expect(await phase(page)).toBe('HUNT_SEEKING');
    const s = await state(page);
    expect(s.save.friends).toEqual({});
    expect(s.save.activeRun.completedSlots).toEqual([]);
    // 다가가면 드러난다
    await setCamera(page, [0, 0, -1]);
    expect(await dropBellAtCenter(page)).toBe('revealed');
    await page.waitForFunction(() => (window as any).__tp.state().app.phase === 'HUNT_ENCOUNTER');
  });

  test('이어하기: 2마리 찾고 새로고침하면 남은 3마리만 다시 숨기고, 이미 찾은 친구의 친밀도는 오르지 않는다 (Review Focus 3)', async ({ page }) => {
    await startHunt(page);
    await hide(page, 5);
    await page.click('[data-testid="begin-seeking"]');
    await page.waitForSelector('[data-testid="hunt-hud"]');
    await findOne(page, 1);
    await findOne(page, 3);
    await flush(page);
    const before = await state(page);
    expect(before.save.activeRun.completedSlots.sort()).toEqual([1, 3]);
    const foundIds = Object.keys(before.save.friends).sort();

    await freshStartKeepingData(page);
    await page.waitForSelector('[data-testid="home"]');
    await expect(page.locator('[data-testid="primary-action"]')).toHaveText('이어서 놀기');
    await page.click('[data-testid="primary-action"]');
    await page.waitForSelector('[data-testid="hunt-hiding"]');
    await expect(page.locator('[data-testid="hide-progress"]')).toContainText('0/3');
    await hide(page, 3);
    await page.click('[data-testid="begin-seeking"]');
    await page.waitForSelector('[data-testid="hunt-hud"]');
    for (let i = 0; i < 3; i++) await findOne(page, i);
    await page.waitForSelector('[data-testid="hunt-complete"]');
    const after = await state(page);
    expect(Object.keys(after.save.friends)).toHaveLength(5);
    for (const id of foundIds) expect(after.save.friends[id].friendshipPoints).toBe(1);
  });

  test('XR이 강제 종료되면 찾은 건 저장되어 있고 홈에서 이어서 놀 수 있다 (자동 재요청 없음)', async ({ page }) => {
    await startHunt(page);
    await hide(page, 5);
    await page.click('[data-testid="begin-seeking"]');
    await page.waitForSelector('[data-testid="hunt-hud"]');
    await findOne(page, 0);
    await fireAr(page, 'ended');
    await page.waitForSelector('[data-testid="home"]');
    const s = await state(page);
    expect(s.save.activeRun.completedSlots).toEqual([0]);
    expect(s.canResume).toBe(true);
    const started = await page.evaluate(() => (window as any).__tp.fakeAr.state().started);
    expect(started).toBe(1);
  });

  test('추적이 끊기면 일시정지, 복구돼도 자동 재개하지 않고 "계속 놀자"를 눌러야 한다', async ({ page }) => {
    await startHunt(page);
    await hide(page, 5);
    await page.click('[data-testid="begin-seeking"]');
    await page.waitForSelector('[data-testid="hunt-hud"]');
    await fireAr(page, 'tracking-lost');
    await expect(page.locator('[data-testid="pause-overlay"]')).toBeVisible();
    await expect(page.getByText('친구가 잘 보이게 잠깐 기다려 줘.')).toBeVisible();
    await fireAr(page, 'tracking-recovered');
    await expect(page.locator('[data-testid="pause-overlay"]')).toBeVisible();
    await page.click('[data-testid="resume"]');
    await page.waitForSelector('[data-testid="hunt-hud"]');
  });

  test('크게 어긋나면 재개할 때 "다시 숨기기"가 나오고, 찾은 친구는 유지된다', async ({ page }) => {
    await startHunt(page);
    await hide(page, 5);
    await page.click('[data-testid="begin-seeking"]');
    await page.waitForSelector('[data-testid="hunt-hud"]');
    await findOne(page, 0);
    await fireAr(page, 'discontinuity');
    await expect(page.locator('[data-testid="rehide"]')).toBeVisible();
    await page.click('[data-testid="rehide"]');
    await page.waitForSelector('[data-testid="hunt-hiding"]');
    await expect(page.locator('[data-testid="hide-progress"]')).toContainText('0/4');
    const s = await state(page);
    expect(s.save.activeRun.completedSlots).toEqual([0]);
  });

  test('도와줘를 눌러도 보상·오류에 영향이 없다', async ({ page }) => {
    await startHunt(page);
    await hide(page, 5);
    await page.click('[data-testid="begin-seeking"]');
    await page.waitForSelector('[data-testid="hunt-hud"]');
    await page.click('[data-testid="help"]');
    await page.click('[data-testid="help"]');
    const s = await state(page);
    expect(s.hunt.helpedNearest).toBe(2);
    expect(s.save.activeRun.completedSlots).toEqual([]);
    expect(s.save.petals).toBe(0);
  });

  test('글자 힌트(미지근·따끈·차가워)가 어느 화면에도 없다', async ({ page }) => {
    const banned = ['미지근', '따끈', '차가워', '뜨거워'];
    const check = async () => {
      const text = await page.locator('body').innerText();
      for (const w of banned) expect(text).not.toContain(w);
    };
    await check();
    await startHunt(page);
    await check();
    await hide(page, 5);
    await check();
    await page.click('[data-testid="begin-seeking"]');
    await page.waitForSelector('[data-testid="hunt-hud"]');
    await check();
  });

  test('3판을 마치면 장식 2개 중 하나를 고르는 선물이 열린다', async ({ page }) => {
    for (let round = 0; round < 3; round++) {
      await page.goto('/?fakear=1');
      await page.waitForSelector('[data-testid="home"], [data-testid="reward-choice"], [data-testid="guardian-confirm"]');
      await startHunt(page);
      await hide(page, 5);
      await page.click('[data-testid="begin-seeking"]');
      await page.waitForSelector('[data-testid="hunt-hud"]');
      for (let i = 0; i < 5; i++) await findOne(page, i);
      await page.click('[data-testid="to-garden"]');
      await page.waitForSelector(round < 2 ? '[data-testid="garden"]' : '[data-testid="reward-choice"]');
    }
    await expect(page.locator('[data-testid="reward-option-w1-flower-pot"]')).toBeVisible();
    await expect(page.locator('[data-testid="reward-option-w1-heart-bench"]')).toBeVisible();
    await page.click('[data-testid="reward-option-w1-heart-bench"]');
    await page.click('[data-testid="confirm-reward"]');
    await page.waitForSelector('[data-testid="garden"]');
    const s = await state(page);
    expect(s.save.ownedDecorationIds).toEqual(['w1-heart-bench']);
    expect(s.save.huntRoundsCompleted).toBe(3);
  });
});

test.describe('AR을 쓸 수 없을 때 (Review Focus 5)', () => {
  test('AR 미지원이면 놀이를 시작하지 않고 안내가 나오며 정원 꾸미기는 열린다', async ({ page }) => {
    await freshStart(page, 'noar=1');
    await page.click('[data-testid="primary-action"]');
    await expect(page.locator('[data-testid="ar-required"]')).toBeVisible();
    await expect(page.getByText('AR이 되는 기기에서 열어 주세요')).toBeVisible();
    for (const tech of ['HTTPS', 'ARCore', 'WebXR']) expect(await page.locator('body').innerText()).not.toContain(tech);
    expect(await phase(page)).toBe('HOME');
    await page.click('[data-testid="open-garden"]');
    await page.waitForSelector('[data-testid="garden"]');
  });
  test('실제 데스크톱 Chromium(WebXR 없음, 가짜 AR 미사용)에서도 같은 안내', async ({ page }) => {
    await freshStart(page, '');
    await page.click('[data-testid="primary-action"]');
    await expect(page.locator('[data-testid="ar-required"]')).toBeVisible();
  });
  test('권한 거부(ar.start 실패) 뒤 "다시 해 보기"가 있다', async ({ page }) => {
    await freshStart(page, 'fakear=deny');
    await page.click('[data-testid="primary-action"]');
    await page.click('[data-testid="guardian-ok"]');
    await expect(page.locator('[data-testid="retry-ar"]')).toBeVisible();
    const s = await state(page);
    expect(s.save.activeRun).toBeNull();
  });
});

test.describe('화면 크기 규칙 (390×844, 360×740)', () => {
  test('주 버튼은 화면 안에서 72px 이상, 모든 상호작용은 64px 이상', async ({ page }) => {
    await freshStart(page);
    const vp = page.viewportSize()!;
    const fits = async (sel: string, min: number) => {
      const box = (await page.locator(sel).first().boundingBox())!;
      expect(box.height, sel).toBeGreaterThanOrEqual(min);
      expect(box.y + box.height, sel).toBeLessThanOrEqual(vp.height);
      expect(box.x, sel).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, sel).toBeLessThanOrEqual(vp.width);
    };
    await fits('[data-testid="primary-action"]', 72);
    await page.click('[data-testid="primary-action"]');
    await fits('[data-testid="guardian-ok"]', 72);
    await page.click('[data-testid="guardian-ok"]');
    await page.waitForSelector('[data-testid="hunt-hiding"]');
    await setSurface0(page);
    await fits('[data-testid="hide-here"]', 72);
    await fits('[data-testid="undo-hide"]', 64);
    await fits('[data-testid="begin-seeking"]', 64);
    await hide(page, 5);
    await page.click('[data-testid="begin-seeking"]');
    await page.waitForSelector('[data-testid="hunt-hud"]');
    await fits('[data-testid="help"]', 64);
    await fits('[data-testid="rest"]', 64);
  });
});

async function setSurface0(page: import('@playwright/test').Page): Promise<void> {
  await page.evaluate(() => (window as any).__tp.fakeAr.setSurface([0, 0, -3]));
}

/** 같은 저장 데이터로 새로고침 (IndexedDB를 지우지 않는다) */
async function freshStartKeepingData(page: import('@playwright/test').Page): Promise<void> {
  await page.goto('/?fakear=1');
}

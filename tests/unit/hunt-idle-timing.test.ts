import { describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { createAudioService } from '../../src/audio/AudioService';
import { GameController } from '../../src/app/GameController';
import { MemoryRepository } from '../../src/storage/memoryRepository';
import { fakeCamera, makeFakeAR } from '../helpers/fakeAR';
import { rigRun } from '../helpers/rigRun';

const content = getContent();

/** 걸어 다닌 뒤 친구를 눌러 부탁 단계에 들어간다 */
async function atRequest() {
  const ar = makeFakeAR();
  let t = 0, id = 0;
  const c = new GameController({ repo: new MemoryRepository(content), content, audio: createAudioService({}), ar, now: () => (t += 10), newId: () => `r${++id}`, newSeed: () => 1,
    claimWriter: async () => true });
  await c.boot();
  await c.startHuntRound(document.createElement('div'));
  // 첫 친구의 부탁이 gift(시범 1.5초 + 30초 무입력 계산의 전제)가 되도록 판의 친구를 직접 정한다
  await rigRun(c, ['sigoreuping', 'takaping', 'limeping', 'museping', 'hachuping'], ['gift']);
  for (let i = 0; i < 5; i++) { ar.surface = [i * 1.2, 0, -3]; c.hideHere(); }
  c.beginSeeking();
  ar.camera = fakeCamera([0, 0, -1]);
  c.tapWorld({ x: 200, y: 200 }, c.getState().epoch);
  return c;
}

describe('부탁 단계의 30초 무입력은 프레임 간격에 영향받지 않는다 (불안정 E2E의 원인 조사)', () => {
  test('16ms 프레임으로 시범(1.5초) 뒤 30초가 지나면 정지한다. 정지 시각은 31.5초 근처', async () => {
    const c = await atRequest();
    let elapsed = 0;
    while (c.getState().app.phase === 'HUNT_ENCOUNTER' && elapsed < 60_000) { c.tick(16); elapsed += 16; }
    expect(c.getState().app.pauseReason).toBe('inactive');
    expect(elapsed).toBeGreaterThanOrEqual(31_000);
    expect(elapsed).toBeLessThanOrEqual(32_200);
  });
  test('프레임이 느려도(50ms 상한으로 잘라서 센다) 정지한다', async () => {
    const c = await atRequest();
    let counted = 0;
    // 실제 경과가 100ms씩이어도 clampDt가 50ms로 잘라 센다: 30초를 채우려면 더 오래 걸린다
    while (c.getState().app.phase === 'HUNT_ENCOUNTER' && counted < 200_000) { c.tick(100); counted += 100; }
    expect(c.getState().app.pauseReason).toBe('inactive');
  });
  test('도중에 입력이 한 번 들어오면 카운트가 처음부터 다시 시작한다', async () => {
    const c = await atRequest();
    for (let i = 0; i < 1000; i++) c.tick(16); // 시범 + 14초 남짓
    c.act({ type: 'choose', optionId: 'star' }, c.getState().epoch);
    for (let i = 0; i < 1500; i++) c.tick(16); // 24초
    expect(c.getState().app.phase).toBe('HUNT_ENCOUNTER');
  });
});

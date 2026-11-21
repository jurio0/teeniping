import { describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { createAudioService } from '../../src/audio/AudioService';
import { GameController } from '../../src/app/GameController';
import { MemoryRepository } from '../../src/storage/memoryRepository';
import { fakeCamera, makeFakeAR } from '../helpers/fakeAR';
import { beginEncounterAt } from '../helpers/rigRun';

const content = getContent();

/** 걸어 다닌 뒤 그림자에 종을 놓아 붙잡기 단계에 들어간다 */
async function atCatch() {
  const ar = makeFakeAR();
  let t = 0, id = 0;
  const c = new GameController({ repo: new MemoryRepository(content), content, audio: createAudioService({}), ar, now: () => (t += 10), newId: () => `r${++id}`, newSeed: () => 1,
    claimWriter: async () => true });
  await c.boot();
  await c.startHuntRound(document.createElement('div'));
  for (let i = 0; i < 5; i++) { ar.surface = [i * 1.2, 0, -3]; c.hideHere(); }
  c.beginSeeking();
  expect(beginEncounterAt(c, ar, 0)).toBe('revealed');
  return c;
}

describe('붙잡기 시간은 프레임 간격과 무관하다 (옛 부탁 단계의 30초 무입력 조사를 옮김)', () => {
  test('16ms 프레임이어도 10초 뒤에 도망간다 (무입력 정지가 아니다)', async () => {
    const c = await atCatch();
    let elapsed = 0;
    while (c.getState().app.phase === 'HUNT_ENCOUNTER' && elapsed < 60_000) { c.tick(16); elapsed += 16; }
    expect(c.getState().app.pauseReason).toBeNull();
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
    expect(elapsed).toBeGreaterThanOrEqual(9_900);
    expect(elapsed).toBeLessThanOrEqual(10_200);
  });
  test('프레임이 느려도(50ms 상한으로 잘라서 센다) 정지하지 않고 도망간다', async () => {
    const c = await atCatch();
    let counted = 0;
    while (c.getState().app.phase === 'HUNT_ENCOUNTER' && counted < 200_000) { c.tick(100); counted += 100; }
    expect(c.getState().app.pauseReason).toBeNull();
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
    expect(counted).toBeGreaterThan(10_000); // 100ms 프레임을 50ms로 잘라 세므로 실제로는 더 오래 걸린다
  });
  test('도중에 터치가 들어와도 도망 시각은 10초에서 달라지지 않는다 (터치는 시간을 늘리지 않는다)', async () => {
    const c = await atCatch();
    for (let i = 0; i < 300; i++) c.tick(16); // 4.8초
    c.help();
    let elapsed = 4800;
    while (c.getState().app.phase === 'HUNT_ENCOUNTER' && elapsed < 60_000) { c.tick(16); elapsed += 16; }
    expect(c.getState().app.phase).toBe('HUNT_SEEKING');
    expect(elapsed).toBeLessThanOrEqual(10_200);
  });
});

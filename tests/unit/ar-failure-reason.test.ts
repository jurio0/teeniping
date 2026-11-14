import { describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { createAudioService } from '../../src/audio/AudioService';
import { GameController } from '../../src/app/GameController';
import { MemoryRepository } from '../../src/storage/memoryRepository';
import { makeFakeAR } from '../helpers/fakeAR';

const content = getContent();
const mk = async (ar = makeFakeAR()) => {
  let t = 0, id = 0;
  const c = new GameController({ repo: new MemoryRepository(content), content, audio: createAudioService({}), ar, now: () => (t += 10), newId: () => `r${++id}`, newSeed: () => 1, claimWriter: async () => true });
  await c.boot();
  return { c, ar };
};

describe('AR 시작 실패 사유를 보호자가 볼 수 있게 남긴다 (폰에서 원인을 찾으려면 필요)', () => {
  test('ar.start가 거부하면 이름과 메시지가 huntFailure에 남는다', async () => {
    const ar = makeFakeAR({ startRejects: true });
    ar.start = async () => {
      throw Object.assign(new Error('WebXR is not available in this context'), { name: 'SecurityError' });
    };
    const { c } = await mk(ar);
    await c.startHuntRound(document.createElement('div'));
    expect(c.getState().huntStartFailed).toBe(true);
    expect(c.getState().huntFailure).toEqual({ stage: 'ar-start', name: 'SecurityError', message: 'WebXR is not available in this context' });
  });
  test('판 저장에 실패한 경우는 단계가 save로 구분된다', async () => {
    class FailStart extends MemoryRepository {
      async commit(next: Parameters<MemoryRepository['commit']>[0]) {
        if (next.activeRun) throw new Error('quota');
        return super.commit(next);
      }
    }
    let t = 0, id = 0;
    const ar = makeFakeAR();
    const c = new GameController({ repo: new FailStart(content), content, audio: createAudioService({}), ar, now: () => (t += 10), newId: () => `r${++id}`, newSeed: () => 1, claimWriter: async () => true });
    await c.boot();
    await c.startHuntRound(document.createElement('div'));
    expect(c.getState().huntFailure?.stage).toBe('save');
  });
  test('AR이 아예 없으면 단계가 unsupported', async () => {
    let t = 0;
    const c = new GameController({ repo: new MemoryRepository(content), content, audio: createAudioService({}), ar: null, now: () => (t += 10), newId: () => 'r', newSeed: () => 1, claimWriter: async () => true });
    await c.boot();
    await c.startHuntRound(document.createElement('div'));
    expect(c.getState().huntFailure?.stage).toBe('unsupported');
  });
  test('다음 시도가 시작되면 이전 사유는 지워진다', async () => {
    const ar = makeFakeAR({ startRejects: true });
    const { c } = await mk(ar);
    await c.startHuntRound(document.createElement('div'));
    expect(c.getState().huntFailure).not.toBeNull();
    ar.start = async () => (await import('../helpers/fakeAR')).fakeScene();
    await c.startHuntRound(document.createElement('div'));
    expect(c.getState().huntFailure).toBeNull();
    expect(c.getState().app.phase).toBe('HUNT_HIDING');
  });
});

import { describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { MAX_IMPORT_BYTES, SaveValidationError, createDefaultSave, migrateSave, validateSave } from '../../src/core/saveSchema';
import type { SaveV1 } from '../../src/core/types';

const content = getContent();
const NOW = '2026-11-13T00:00:00.000Z';
const base = (): SaveV1 => createDefaultSave(NOW, content);
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const bad = (mutate: (s: any) => void): unknown => {
  const s = clone(base()) as any;
  mutate(s);
  return s;
};
const withFriend = (s: any, id = 'hachuping', points = 1): void => {
  s.friends[id] = { firstCaughtAt: NOW, friendshipPoints: points, unlockedAppearanceIds: ['hachuping-s1'], activeAppearanceId: 'hachuping-s1' };
};

describe('createDefaultSave', () => {
  test('기본값이 설계서와 같다', () => {
    const s = base();
    expect(s).toMatchObject({
      schemaVersion: 1, revision: 0, createdAt: NOW, updatedAt: NOW, petals: 0, favoriteCharacterId: 'hachuping',
      activeRun: null, pendingReward: null, appliedEventIds: [], recentEncounters: [], friends: {},
    });
    expect(s.settings).toEqual({ sound: true, voice: true, music: true, reducedMotion: false, comfortMode: false, breakMinutes: 8, preferredMode: 'flat' });
    expect(s.garden.backgroundWorldId).toBe('w1');
    expect(s.garden.decorationSlots).toEqual([null, null, null, null, null, null]);
    expect(s.garden.friendSlots).toEqual([null, null, null]);
    expect(Object.keys(s.skills).sort()).toEqual(['bloom', 'bubbles', 'echo', 'gift', 'memory']);
    expect(s.skills.gift.level).toBe(1);
  });
  test('validateSave를 통과한다', () => {
    expect(() => validateSave(base(), content)).not.toThrow();
  });
});

describe('validateSave 거부', () => {
  test.each([
    ['친구 포인트 0', (s: any) => withFriend(s, 'hachuping', 0)],
    ['친구 포인트 7', (s: any) => withFriend(s, 'hachuping', 7)],
    ['친구 포인트 소수', (s: any) => withFriend(s, 'hachuping', 1.5)],
    ['알 수 없는 친구 ID', (s: any) => withFriend(s, 'nobody', 1)],
    ['장식 슬롯 길이 5', (s: any) => { s.garden.decorationSlots = [null, null, null, null, null]; }],
    ['친구 슬롯 길이 4', (s: any) => { s.garden.friendSlots = [null, null, null, null]; }],
    ['친구 슬롯 중복', (s: any) => { withFriend(s); s.garden.friendSlots = ['hachuping', 'hachuping', null]; }],
    ['소유하지 않은 친구를 슬롯에 배치', (s: any) => { s.garden.friendSlots = ['hachuping', null, null]; }],
    ['알 수 없는 장식 ID', (s: any) => { s.ownedDecorationIds = ['w9-nothing']; }],
    ['소유하지 않은 장식을 슬롯에 배치', (s: any) => { s.garden.decorationSlots = ['w1-flower-pot', null, null, null, null, null]; }],
    ['kebab-case 위반 ID', (s: any) => { s.ownedDecorationIds = ['<script>']; }],
    ['recentEncounters 7개', (s: any) => { s.recentEncounters = Array.from({ length: 7 }, () => ({ characterId: 'hachuping', miniGameId: 'gift' })); }],
    ['petals 음수', (s: any) => { s.petals = -1; }],
    ['petals 소수', (s: any) => { s.petals = 1.5; }],
    ['schemaVersion 2', (s: any) => { s.schemaVersion = 2; }],
    ['breakMinutes 7', (s: any) => { s.settings.breakMinutes = 7; }],
    ['알 수 없는 배경 월드', (s: any) => { s.garden.backgroundWorldId = 'w99'; }],
    ['skill level 4', (s: any) => { s.skills.gift.level = 4; }],
    ['skills 누락', (s: any) => { delete s.skills.echo; }],
    ['revision 음수', (s: any) => { s.revision = -1; }],
    ['pendingReward 후보에 알 수 없는 ID', (s: any) => { s.pendingReward = { id: 'p1', kind: 'story-decoration', candidateIds: ['nope'] }; }],
    ['activeRun 슬롯이 3개가 아님', (s: any) => { s.activeRun = { id: 'r', kind: 'story', episodeId: 'w1-e1', worldId: 'w1', seed: 1, slots: [], completedSlots: [], activeSlotIndex: 0, modePreference: 'flat' }; }],
    ['객체가 아님', () => undefined],
  ])('%s', (_name, mutate) => {
    const raw = _name === '객체가 아님' ? 'not an object' : bad(mutate);
    expect(() => validateSave(raw, content)).toThrow(SaveValidationError);
  });

  test('정상 데이터는 통과', () => {
    const s = clone(base()) as any;
    withFriend(s);
    s.garden.friendSlots = ['hachuping', null, null];
    s.ownedDecorationIds = ['w1-flower-pot'];
    s.garden.decorationSlots = ['w1-flower-pot', null, null, null, null, null];
    s.completedEpisodeIds = ['w1-e1'];
    s.petals = 2;
    expect(() => validateSave(s, content)).not.toThrow();
  });

  test('pendingReward 후보가 유효하면 통과', () => {
    const s = clone(base()) as any;
    s.pendingReward = { id: 'p1', kind: 'story-decoration', candidateIds: ['w1-flower-pot', 'w1-heart-bench'], originatingRunId: 'run-1' };
    expect(() => validateSave(s, content)).not.toThrow();
  });
});

describe('migrate / 상수', () => {
  test('migrateSave는 v1을 그대로 돌려준다', () => {
    const s = base();
    expect(migrateSave(s)).toBe(s);
  });
  test('가져오기 최대 크기는 1MiB', () => {
    expect(MAX_IMPORT_BYTES).toBe(1048576);
  });
});

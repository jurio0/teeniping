import { describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { applyCatch, applyFinish, choosePendingReward, recoverOnBoot, setHuntLevel, startHunt, startRun } from '../../src/core/progression';
import { createDefaultSave, migrateSave, validateSave, SaveValidationError } from '../../src/core/saveSchema';
import type { MiniResult, SaveV1 } from '../../src/core/types';

const content = getContent();
const clean: MiniResult = { errors: 0, hintUsed: false, manualAssist: false, autoAssist: false };
const fresh = (): SaveV1 => createDefaultSave('T0', content);
const IDS5 = ['hachuping', 'limeping', 'lemonping', 'cherryping', 'museping'];
const persist = (s: SaveV1): SaveV1 => JSON.parse(JSON.stringify(s));

function hunt(s: SaveV1, runId: string, ids: string[] = IDS5): SaveV1 {
  return startHunt(s, { seed: 7, runId, nowIso: 'T1', characterIds: ids }, content);
}
function catchSlots(s: SaveV1, runId: string, slots: number[]): SaveV1 {
  return slots.reduce((acc, i) => applyCatch(acc, { runId, slotIndex: i, result: clean, nowIso: `T${i + 2}` }, content), s);
}
function playRound(s: SaveV1, runId: string): SaveV1 {
  const n = hunt(s, runId);
  return applyFinish(catchSlots(n, runId, [0, 1, 2, 3, 4]), runId, 'T9', content);
}

describe('기본값 (Review Focus 4: 호환)', () => {
  test('새 저장은 huntLevel=1, huntRoundsCompleted=0', () => {
    expect(fresh().huntLevel).toBe(1);
    expect(fresh().huntRoundsCompleted).toBe(0);
  });
  test('huntLevel·huntRoundsCompleted가 없는 과거 저장도 기본값으로 채워져 유효하다', () => {
    const old: any = JSON.parse(JSON.stringify(fresh()));
    delete old.huntLevel;
    delete old.huntRoundsCompleted;
    const v = validateSave(old, content);
    expect(v.huntLevel).toBe(1);
    expect(v.huntRoundsCompleted).toBe(0);
  });
  test('migrateSave는 원본을 변형하지 않는다', () => {
    const old: any = JSON.parse(JSON.stringify(fresh()));
    delete old.huntLevel;
    const copy = JSON.stringify(old);
    migrateSave(old);
    expect(JSON.stringify(old)).toBe(copy);
  });
  test('huntLevel 0·5·소수는 거부', () => {
    for (const bad of [0, 5, 1.5, -1]) {
      const s: any = JSON.parse(JSON.stringify(fresh()));
      s.huntLevel = bad;
      expect(() => validateSave(s, content)).toThrow(SaveValidationError);
    }
  });
  test('huntRoundsCompleted 음수·소수 거부', () => {
    for (const bad of [-1, 1.5]) {
      const s: any = JSON.parse(JSON.stringify(fresh()));
      s.huntRoundsCompleted = bad;
      expect(() => validateSave(s, content)).toThrow(SaveValidationError);
    }
  });
});

describe('startHunt', () => {
  test('hunt run: 슬롯 5개, 각 슬롯은 친구의 기본 부탁, 완료 0', () => {
    const s = hunt(fresh(), 'run-1');
    const r = s.activeRun!;
    expect(r.kind).toBe('hunt');
    expect(r.slots).toHaveLength(5);
    expect(r.slots.map((x) => x.characterId)).toEqual(IDS5);
    expect(r.slots.map((x) => x.miniGameId)).toEqual(['gift', 'gift', 'bubbles', 'bloom', 'echo']);
    expect(r).toMatchObject({ id: 'run-1', completedSlots: [], activeSlotIndex: 0, worldId: 'w1' });
    expect(() => validateSave(s, content)).not.toThrow();
  });
  test('이미 진행 중인 run이 있으면 던진다', () => {
    expect(() => hunt(hunt(fresh(), 'a'), 'b')).toThrow();
  });
  test('받지 않은 선물이 있으면 던진다', () => {
    const withReward: SaveV1 = { ...fresh(), pendingReward: { id: 'x', kind: 'sticker', candidateIds: ['sticker-star'] } };
    expect(() => hunt(withReward, 'a')).toThrow();
  });
  test('알 수 없는 친구나 0·6마리는 던진다', () => {
    expect(() => hunt(fresh(), 'a', ['nobody'])).toThrow();
    expect(() => hunt(fresh(), 'a', [])).toThrow();
    expect(() => hunt(fresh(), 'a', [...IDS5, 'divaping'])).toThrow();
  });
  test('이어하기: 남은 3마리로 시작할 수 있다', () => {
    const s = hunt(fresh(), 'r', ['lemonping', 'cherryping', 'museping']);
    expect(s.activeRun!.slots).toHaveLength(3);
    expect(() => validateSave(s, content)).not.toThrow();
  });
});

describe('applyCatch on hunt', () => {
  test('slot 0..4 모두 적용 가능, 친구 등록·친밀도 +1', () => {
    const s = catchSlots(hunt(fresh(), 'r'), 'r', [0, 1, 2, 3, 4]);
    expect(Object.keys(s.friends).sort()).toEqual([...IDS5].sort());
    for (const id of IDS5) expect(s.friends[id]!.friendshipPoints).toBe(1);
    expect(s.activeRun!.completedSlots).toEqual([0, 1, 2, 3, 4]);
  });
  test('찾는 순서는 자유다 (slot 3을 먼저 찾아도 된다)', () => {
    const s = catchSlots(hunt(fresh(), 'r'), 'r', [3]);
    expect(s.activeRun!.completedSlots).toEqual([3]);
    expect(s.friends.cherryping).toBeDefined();
    expect(() => validateSave(s, content)).not.toThrow();
  });
  test('같은 이벤트를 다시 적용해도 입력 그대로 (Review Focus 3: 친밀도 두 번 오르지 않음)', () => {
    const once = catchSlots(hunt(fresh(), 'r'), 'r', [1]);
    const twice = applyCatch(once, { runId: 'r', slotIndex: 1, result: clean, nowIso: 'T9' }, content);
    expect(twice).toBe(once);
    expect(twice.friends.limeping!.friendshipPoints).toBe(1);
  });
  test('slot 5는 범위 밖으로 던진다', () => {
    expect(() => catchSlots(hunt(fresh(), 'r'), 'r', [5])).toThrow();
  });
});

describe('applyHuntFinish 의미: 사냥 run의 applyFinish', () => {
  test('5마리를 모두 찾지 않으면 던진다', () => {
    const s = catchSlots(hunt(fresh(), 'r'), 'r', [0, 1, 2, 3]);
    expect(() => applyFinish(s, 'r', 'T9', content)).toThrow();
  });
  test('모두 찾으면 activeRun=null, 꽃잎 +1, story 보상(story-decoration)은 만들지 않는다', () => {
    const s = playRound(fresh(), 'r');
    expect(s.activeRun).toBeNull();
    expect(s.petals).toBe(1);
    expect(s.pendingReward).toBeNull();
    expect(s.completedEpisodeIds).toEqual([]);
    expect(s.huntRoundsCompleted).toBe(1);
    expect(s.appliedEventIds).toContain('finish:r');
  });
  test('같은 finish를 다시 호출해도 변화 없음 (멱등)', () => {
    const s = playRound(fresh(), 'r');
    expect(applyFinish(s, 'r', 'T10', content)).toBe(s);
  });
  test('이어하기로 남은 3마리만 있어도 그 3마리를 모두 찾으면 판 완료', () => {
    const n = hunt(fresh(), 'r', ['lemonping', 'cherryping', 'museping']);
    const done = applyFinish(catchSlots(n, 'r', [0, 1, 2]), 'r', 'T9', content);
    expect(done.activeRun).toBeNull();
    expect(done.huntRoundsCompleted).toBe(1);
  });
  test('3판마다 장식 선택이 열린다: 1·2판은 꽃잎만, 3판에서 장식 후보 2개', () => {
    let s = playRound(fresh(), 'r1');
    expect(s.pendingReward).toBeNull();
    s = playRound(s, 'r2');
    expect(s.pendingReward).toBeNull();
    s = playRound(s, 'r3');
    expect(s.huntRoundsCompleted).toBe(3);
    expect(s.petals).toBe(3);
    expect(s.pendingReward).toMatchObject({ kind: 'story-decoration', candidateIds: ['w1-flower-pot', 'w1-heart-bench'], originatingRunId: 'r3' });
    expect(() => validateSave(s, content)).not.toThrow();
    const picked = choosePendingReward(s, s.pendingReward!.id, 'w1-flower-pot', content);
    expect(picked.ownedDecorationIds).toEqual(['w1-flower-pot']);
    expect(picked.petals).toBe(3); // 3판 장식은 꽃잎을 쓰지 않는다
  });
  test('장식을 모두 가졌으면 3판째에는 스티커 선택', () => {
    const all = content.decorations.map((d) => d.id);
    let s: SaveV1 = { ...fresh(), ownedDecorationIds: all, huntRoundsCompleted: 2 };
    s = playRound(s, 'r');
    expect(s.pendingReward!.kind).toBe('sticker');
  });
  test('꽃잎 상한 99', () => {
    const s = playRound({ ...fresh(), petals: 99 }, 'r');
    expect(s.petals).toBe(99);
  });
  test('판이 끝난 뒤 새 판을 바로 시작할 수 있다 (선물이 없을 때)', () => {
    const s = playRound(fresh(), 'r1');
    expect(() => hunt(s, 'r2')).not.toThrow();
  });
});

describe('setHuntLevel', () => {
  test('1..4만 허용하고 revision이 오른다', () => {
    const s = setHuntLevel(fresh(), 3, 'T5');
    expect(s.huntLevel).toBe(3);
    expect(s.revision).toBe(fresh().revision + 1);
    expect(s.updatedAt).toBe('T5');
  });
  test('범위 밖·소수는 던진다', () => {
    for (const bad of [0, 5, 2.5]) expect(() => setHuntLevel(fresh(), bad as never, 'T')).toThrow();
  });
  test('같은 단계로 설정하면 입력 그대로', () => {
    const s = fresh();
    expect(setHuntLevel(s, 1, 'T')).toBe(s);
  });
});

describe('스키마: kind별 슬롯 수와 복구', () => {
  test('hunt는 슬롯 1..5개를 허용하고 0·6개는 거부', () => {
    const base = hunt(fresh(), 'r');
    const mk = (n: number): any => {
      const s: any = persist(base);
      s.activeRun.slots = Array.from({ length: n }, (_, i) => ({ characterId: IDS5[i % 5], miniGameId: 'gift', variantId: 'hunt' }));
      return s;
    };
    for (const n of [1, 3, 5]) expect(() => validateSave(mk(n), content)).not.toThrow();
    for (const n of [0, 6]) expect(() => validateSave(mk(n), content)).toThrow(SaveValidationError);
  });
  test('story는 여전히 정확히 3개 (기존 저장 호환)', () => {
    const story = startRun(fresh(), { kind: 'story', episodeId: 'w1-e1', seed: 1, runId: 's', nowIso: 'T' }, content);
    expect(() => validateSave(story, content)).not.toThrow();
    const bad: any = persist(story);
    bad.activeRun.slots = bad.activeRun.slots.slice(0, 2);
    expect(() => validateSave(bad, content)).toThrow(SaveValidationError);
  });
  test('activeSlotIndex는 hunt에서 첫 미완료 슬롯과 일치해야 한다 (완료 순서가 자유여도)', () => {
    const s = catchSlots(hunt(fresh(), 'r'), 'r', [3]);
    expect(s.activeRun!.activeSlotIndex).toBe(0);
    expect(() => validateSave(s, content)).not.toThrow();
  });
  test('hunt에서 completedSlots가 slots 범위를 넘으면 거부 (3개짜리 run에 slot 4)', () => {
    const s: any = persist(hunt(fresh(), 'r', ['lemonping', 'cherryping', 'museping']));
    s.activeRun.completedSlots = [4];
    s.activeRun.activeSlotIndex = 0;
    expect(() => validateSave(s, content)).toThrow(SaveValidationError);
  });
});

describe('기존 story 저장 호환 (Review Focus 4)', () => {
  test('story 3/3 저장은 부팅 복구가 여전히 마무리한다', () => {
    let s = startRun(fresh(), { kind: 'story', episodeId: 'w1-e1', seed: 1, runId: 's', nowIso: 'T' }, content);
    s = catchSlots(s, 's', [0, 1, 2]);
    const rec = recoverOnBoot(persist(s), content);
    expect(rec.activeRun).toBeNull();
    expect(rec.pendingReward).toMatchObject({ kind: 'story-decoration' });
    expect(rec.completedEpisodeIds).toEqual(['w1-e1']);
    expect(rec.huntRoundsCompleted).toBe(0); // story 완료는 사냥 판 수에 영향 없음
  });
  test('story 2/3 진행 저장이 열려도 깨지지 않는다', () => {
    let s = startRun(fresh(), { kind: 'story', episodeId: 'w1-e1', seed: 1, runId: 's', nowIso: 'T' }, content);
    s = catchSlots(s, 's', [0, 1]);
    expect(() => validateSave(persist(s), content)).not.toThrow();
    expect(recoverOnBoot(persist(s), content).activeRun).not.toBeNull();
  });
  test('hunt 3/5 저장도 recoverOnBoot이 건드리지 않는다 (아직 끝나지 않음)', () => {
    const s = persist(catchSlots(hunt(fresh(), 'r'), 'r', [0, 1, 2]));
    expect(recoverOnBoot(s, content)).toBe(s);
  });
  test('hunt 5/5 저장은 부팅 복구가 마무리한다', () => {
    const s = persist(catchSlots(hunt(fresh(), 'r'), 'r', [0, 1, 2, 3, 4]));
    const rec = recoverOnBoot(s, content);
    expect(rec.activeRun).toBeNull();
    expect(rec.huntRoundsCompleted).toBe(1);
    expect(rec.petals).toBe(1);
  });
});

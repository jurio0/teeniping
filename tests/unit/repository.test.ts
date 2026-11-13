import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { openDB } from 'idb';
import { beforeEach, describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { createDefaultSave } from '../../src/core/saveSchema';
import type { SaveV1 } from '../../src/core/types';
import { MemoryRepository } from '../../src/storage/memoryRepository';
import { claimWriter } from '../../src/storage/writerLock';
import { RevisionConflictError, SaveFailedError, openRepository } from '../../src/storage/SaveRepository';

const content = getContent();
const save0 = (): SaveV1 => createDefaultSave('T0', content);
const next = (s: SaveV1, patch: Partial<SaveV1> = {}): SaveV1 => ({ ...s, ...patch, revision: s.revision + 1, updatedAt: `T${s.revision + 1}` });

beforeEach(() => {
  (globalThis as any).indexedDB = new IDBFactory();
});

describe('IndexedDB 저장소', () => {
  test('빈 DB는 empty', async () => {
    const repo = await openRepository(content);
    expect(repo.persistent).toBe(true);
    expect(await repo.load()).toEqual({ kind: 'empty' });
  });

  test('commit → load 왕복', async () => {
    const repo = await openRepository(content);
    const s1 = next(save0(), { petals: 2 });
    await repo.commit(s1);
    const r = await repo.load();
    expect(r.kind).toBe('ok');
    if (r.kind === 'ok') expect(r.save).toEqual(s1);
  });

  test('다시 열어도 저장이 남아 있다', async () => {
    const a = await openRepository(content);
    await a.commit(next(save0()));
    const b = await openRepository(content);
    expect((await b.load()).kind).toBe('ok');
  });

  test('revision을 건너뛰거나 되돌리면 RevisionConflictError', async () => {
    const repo = await openRepository(content);
    const s1 = next(save0());
    await repo.commit(s1);
    await expect(repo.commit({ ...s1, revision: 5 })).rejects.toBeInstanceOf(RevisionConflictError);
    await expect(repo.commit({ ...s1 })).rejects.toBeInstanceOf(RevisionConflictError);
    await expect(repo.commit({ ...s1, revision: 0 })).rejects.toBeInstanceOf(RevisionConflictError);
    await repo.commit(next(s1));
  });

  test('첫 저장의 revision은 1이어야 한다 (0 → 1)', async () => {
    const repo = await openRepository(content);
    await expect(repo.commit({ ...save0(), revision: 3 })).rejects.toBeInstanceOf(RevisionConflictError);
  });

  test('commit 때마다 backup이 직전 정상본이 된다', async () => {
    const repo = await openRepository(content);
    const s1 = next(save0(), { petals: 1 });
    const s2 = next(s1, { petals: 2 });
    await repo.commit(s1);
    await repo.commit(s2);
    await corrupt('main');
    const r = await repo.load();
    expect(r.kind).toBe('corrupt');
    if (r.kind === 'corrupt') expect(r.backup).toEqual(s1);
  });

  test('손상된 JSON → corrupt, 레코드는 지워지지 않고 restoreBackup으로 복구', async () => {
    const repo = await openRepository(content);
    const s1 = next(save0(), { petals: 1 });
    const s2 = next(s1, { petals: 2 });
    await repo.commit(s1);
    await repo.commit(s2);
    await corrupt('main');
    expect((await repo.load()).kind).toBe('corrupt');
    expect(await rawMain()).toBe('{not json');
    const restored = await repo.restoreBackup();
    expect(restored).toEqual(s1);
    const after = await repo.load();
    expect(after.kind).toBe('ok');
    if (after.kind === 'ok') expect(after.save.petals).toBe(1);
  });

  test('스키마 위반 레코드도 corrupt (자동 초기화 없음)', async () => {
    const repo = await openRepository(content);
    await repo.commit(next(save0()));
    await corrupt('main', JSON.stringify({ ...save0(), schemaVersion: 9 }));
    expect((await repo.load()).kind).toBe('corrupt');
  });

  test('백업이 없는 상태에서 손상되면 backup은 null', async () => {
    const repo = await openRepository(content);
    await repo.commit(next(save0()));
    await corrupt('main');
    const r = await repo.load();
    expect(r).toEqual({ kind: 'corrupt', backup: null });
    await expect(repo.restoreBackup()).rejects.toThrow();
  });

  test('손상 상태에서 commit은 거부된다 (손상 데이터를 덮어쓰지 않는다)', async () => {
    const repo = await openRepository(content);
    await repo.commit(next(save0()));
    await corrupt('main');
    await expect(repo.commit(next(save0(), {}))).rejects.toBeInstanceOf(SaveFailedError);
    expect(await rawMain()).toBe('{not json');
  });

  test('용량 초과 등 쓰기 실패는 SaveFailedError이고 기존 저장은 유지', async () => {
    const repo = await openRepository(content);
    const s1 = next(save0(), { petals: 1 });
    await repo.commit(s1);
    const db = await openDB('teeniping');
    const orig = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function () {
      throw new DOMException('quota', 'QuotaExceededError');
    };
    try {
      await expect(repo.commit(next(s1, { petals: 2 }))).rejects.toBeInstanceOf(SaveFailedError);
    } finally {
      IDBObjectStore.prototype.put = orig;
      db.close();
    }
    const r = await repo.load();
    expect(r.kind === 'ok' && r.save.petals).toBe(1);
    await repo.commit(next(s1, { petals: 2 }));
  });
});

describe('내보내기 / 가져오기', () => {
  test('exportJson은 현재 저장을 JSON으로 내보낸다 (사진·기기 식별자 없음)', async () => {
    const repo = await openRepository(content);
    const s1 = next(save0(), { petals: 2 });
    await repo.commit(s1);
    const text = await repo.exportJson();
    expect(JSON.parse(text)).toEqual(s1);
  });

  test('importJson 성공: 교체하고, 직전 데이터는 백업된다', async () => {
    const repo = await openRepository(content);
    const mine = next(save0(), { petals: 1 });
    await repo.commit(mine);
    const incoming = { ...save0(), petals: 3, revision: 40 };
    const result = await repo.importJson(JSON.stringify(incoming));
    expect(result.petals).toBe(3);
    expect(result.revision).toBeGreaterThan(mine.revision);
    const after = await repo.load();
    expect(after.kind === 'ok' && after.save.petals).toBe(3);
    await corrupt('main');
    const c = await repo.load();
    expect(c.kind === 'corrupt' && c.backup?.petals).toBe(1);
  });

  test('1MiB 초과는 거부하고 현재 저장은 불변', async () => {
    const repo = await openRepository(content);
    const mine = next(save0());
    await repo.commit(mine);
    const huge = JSON.stringify({ ...save0(), pad: 'x'.repeat(1048576 + 10) });
    await expect(repo.importJson(huge)).rejects.toThrow(/크기|size/i);
    const r = await repo.load();
    expect(r.kind === 'ok' && r.save).toEqual(mine);
  });

  test.each([
    ['알 수 없는 친구 ID', (s: any) => { s.friends = { nobody: { firstCaughtAt: 't', friendshipPoints: 1, unlockedAppearanceIds: [], activeAppearanceId: 'x' } }; }],
    ['<script> 문자열 ID', (s: any) => { s.ownedDecorationIds = ['<script>alert(1)</script>']; }],
    ['잘못된 스키마 버전', (s: any) => { s.schemaVersion = 2; }],
  ])('가져오기 거부: %s (현재 저장 불변)', async (_n, mutate) => {
    const repo = await openRepository(content);
    const mine = next(save0(), { petals: 1 });
    await repo.commit(mine);
    const bad: any = JSON.parse(JSON.stringify(save0()));
    mutate(bad);
    await expect(repo.importJson(JSON.stringify(bad))).rejects.toThrow();
    const r = await repo.load();
    expect(r.kind === 'ok' && r.save).toEqual(mine);
  });

  test('JSON이 아닌 입력은 거부', async () => {
    const repo = await openRepository(content);
    await expect(repo.importJson('not json')).rejects.toThrow();
  });
});

describe('IndexedDB 사용 불가', () => {
  test('indexedDB가 없으면 메모리 저장소(persistent:false)로 계속한다', async () => {
    (globalThis as any).indexedDB = undefined;
    const repo = await openRepository(content);
    expect(repo.persistent).toBe(false);
    expect(await repo.load()).toEqual({ kind: 'empty' });
    const s1 = next(save0(), { petals: 1 });
    await repo.commit(s1);
    const r = await repo.load();
    expect(r.kind === 'ok' && r.save).toEqual(s1);
  });

  test('indexedDB.open이 throw해도 메모리 저장소로 대체', async () => {
    (globalThis as any).indexedDB = { open: () => { throw new DOMException('denied', 'SecurityError'); } };
    const repo = await openRepository(content);
    expect(repo.persistent).toBe(false);
  });

  test('MemoryRepository도 revision 규칙을 지킨다', async () => {
    const repo = new MemoryRepository(content);
    await repo.commit(next(save0()));
    await expect(repo.commit({ ...next(save0()), revision: 9 })).rejects.toBeInstanceOf(RevisionConflictError);
  });
});

describe('단일 작성자', () => {
  test('아무도 없으면 작성자가 된다', async () => {
    expect(await claimWriter({ timeoutMs: 30, channelName: 'tp-test-a' })).toBe(true);
  });
  test('이미 작성자가 응답하면 false', async () => {
    const first = await claimWriter({ timeoutMs: 30, channelName: 'tp-test-b' });
    expect(first).toBe(true);
    expect(await claimWriter({ timeoutMs: 80, channelName: 'tp-test-b' })).toBe(false);
  });
  test('BroadcastChannel이 없으면 작성자가 된다', async () => {
    const orig = (globalThis as any).BroadcastChannel;
    (globalThis as any).BroadcastChannel = undefined;
    try {
      expect(await claimWriter({ timeoutMs: 10, channelName: 'tp-test-c' })).toBe(true);
    } finally {
      (globalThis as any).BroadcastChannel = orig;
    }
  });
});

async function corrupt(key: string, value = '{not json'): Promise<void> {
  const db = await openDB('teeniping');
  await db.put('save', value, key);
  db.close();
}
async function rawMain(): Promise<unknown> {
  const db = await openDB('teeniping');
  const v = await db.get('save', 'main');
  db.close();
  return v;
}

describe('부분 쓰기 방지 (트랜잭션 원자성)', () => {
  test('main 쓰기가 실패하면 직전에 쓴 backup도 롤백된다', async () => {
    const repo = await openRepository(content);
    const s1 = next(save0(), { petals: 1 });
    const s2 = next(s1, { petals: 2 });
    await repo.commit(s1);
    await repo.commit(s2); // backup = s1, main = s2

    const orig = IDBObjectStore.prototype.put;
    let calls = 0;
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore['put']>) {
      calls++;
      if (calls === 2) throw new DOMException('quota', 'QuotaExceededError'); // 1번째=backup, 2번째=main
      return orig.apply(this, args);
    };
    try {
      await expect(repo.commit(next(s2, { petals: 3 }))).rejects.toBeInstanceOf(SaveFailedError);
    } finally {
      IDBObjectStore.prototype.put = orig;
    }

    // main은 s2 그대로이고, backup은 (롤백되어) s1 그대로여야 한다.
    const r = await repo.load();
    expect(r.kind === 'ok' && r.save.petals).toBe(2);
    await corrupt('main');
    const c = await repo.load();
    expect(c.kind === 'corrupt' && c.backup?.petals).toBe(1);
  });

  test('메모리 저장소도 실패 시 아무것도 바꾸지 않는다', async () => {
    const repo = new MemoryRepository(content);
    const s1 = next(save0(), { petals: 1 });
    await repo.commit(s1);
    await expect(repo.commit({ ...s1, revision: 7 })).rejects.toBeInstanceOf(RevisionConflictError);
    const r = await repo.load();
    expect(r.kind === 'ok' && r.save).toEqual(s1);
  });
});

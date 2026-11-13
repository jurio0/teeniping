import { MAX_IMPORT_BYTES, validateSave } from '../core/saveSchema';
import type { GameContent, SaveV1 } from '../core/types';

export type LoadResult = { kind: 'ok'; save: SaveV1 } | { kind: 'empty' } | { kind: 'corrupt'; backup: SaveV1 | null };

export class RevisionConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RevisionConflictError';
  }
}
export class SaveFailedError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'SaveFailedError';
  }
}

export interface SaveRepository {
  /** 메모리 대체 저장소면 false */
  readonly persistent: boolean;
  load(): Promise<LoadResult>;
  /** 한 트랜잭션에서 save 쓰기 + 직전 정상본을 backup에 기록. next.revision은 저장된 revision+1이어야 한다 */
  commit(next: SaveV1): Promise<void>;
  restoreBackup(): Promise<SaveV1>;
  exportJson(): Promise<string>;
  importJson(text: string): Promise<SaveV1>;
}

/** 한 트랜잭션 안에서 쓰는 저수준 연산. 구현체(IDB/메모리)가 원자성을 보장한다. */
export interface TxOps {
  getMain(): Promise<string | undefined>;
  getBackup(): Promise<string | undefined>;
  putMain(value: string): Promise<void>;
  putBackup(value: string): Promise<void>;
}

/** 검증·백업·리비전 규칙은 모든 저장소가 같다. 구현체는 transact만 제공한다. */
export abstract class BaseRepository implements SaveRepository {
  abstract readonly persistent: boolean;
  protected abstract transact<T>(fn: (ops: TxOps) => Promise<T>): Promise<T>;

  constructor(protected readonly content: GameContent) {}

  private parse(raw: string | undefined): SaveV1 | null {
    if (raw === undefined) return null;
    try {
      return validateSave(JSON.parse(raw), this.content);
    } catch {
      return null;
    }
  }

  async load(): Promise<LoadResult> {
    return this.guard(() =>
      this.transact(async (ops) => {
        const raw = await ops.getMain();
        if (raw === undefined) return { kind: 'empty' } as const;
        const save = this.parse(raw);
        if (save) return { kind: 'ok', save } as const;
        return { kind: 'corrupt', backup: this.parse(await ops.getBackup()) } as const;
      }),
    );
  }

  commit(next: SaveV1): Promise<void> {
    return this.write(next, false);
  }

  private async write(next: SaveV1, replaceCorrupt: boolean): Promise<void> {
    await this.guard(() =>
      this.transact(async (ops) => {
        const raw = await ops.getMain();
        const current = this.parse(raw);
        if (raw !== undefined && !current && !replaceCorrupt) {
          throw new SaveFailedError('저장된 기록을 읽을 수 없어서 덮어쓰지 않았어요');
        }
        if (current || raw === undefined) {
          const expected = current ? current.revision + 1 : 1;
          if (next.revision !== expected) {
            throw new RevisionConflictError(`revision ${next.revision} != expected ${expected}`);
          }
        }
        if (current && raw !== undefined) await ops.putBackup(raw);
        await ops.putMain(JSON.stringify(next));
      }),
    );
  }

  async restoreBackup(): Promise<SaveV1> {
    return this.guard(() =>
      this.transact(async (ops) => {
        const raw = await ops.getBackup();
        const backup = this.parse(raw);
        if (!backup || raw === undefined) throw new SaveFailedError('복구할 수 있는 백업이 없어요');
        await ops.putMain(raw);
        return backup;
      }),
    );
  }

  async exportJson(): Promise<string> {
    const r = await this.load();
    if (r.kind !== 'ok') throw new SaveFailedError('내보낼 기록이 없어요');
    return JSON.stringify(r.save);
  }

  async importJson(text: string): Promise<SaveV1> {
    if (new TextEncoder().encode(text).length > MAX_IMPORT_BYTES) throw new Error('파일 크기가 너무 커요 (최대 1MiB)');
    let incoming: SaveV1;
    try {
      incoming = validateSave(JSON.parse(text), this.content);
    } catch (e) {
      throw new Error(`가져올 수 없는 파일이에요: ${(e as Error).message}`);
    }
    const current = await this.load();
    // 현재 기록은 commit 규칙에 따라 백업된다. 손상된 기록은 가져오기로 교체할 수 있다.
    const revision = current.kind === 'ok' ? current.save.revision + 1 : 1;
    const next = { ...incoming, revision };
    await this.write(next, current.kind === 'corrupt');
    return next;
  }

  private async guard<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof RevisionConflictError || e instanceof SaveFailedError) throw e;
      throw new SaveFailedError('기록을 저장하지 못했어요', { cause: e });
    }
  }
}

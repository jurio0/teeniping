import type { GameContent } from '../core/types';
import { BaseRepository, type TxOps } from './repositoryCore';

/** IndexedDB를 쓸 수 없을 때(시크릿 창, 사이트 데이터 차단 등)의 대체. 새로고침하면 사라진다. */
export class MemoryRepository extends BaseRepository {
  readonly persistent = false;
  private main: string | undefined;
  private backup: string | undefined;

  constructor(content: GameContent) {
    super(content);
  }

  protected async transact<T>(fn: (ops: TxOps) => Promise<T>): Promise<T> {
    // 실패하면 아무것도 바뀌지 않도록 사본에 쓰고 성공 시에만 반영한다.
    let main = this.main;
    let backup = this.backup;
    const ops: TxOps = {
      getMain: async () => main,
      getBackup: async () => backup,
      putMain: async (v) => void (main = v),
      putBackup: async (v) => void (backup = v),
    };
    const result = await fn(ops);
    this.main = main;
    this.backup = backup;
    return result;
  }
}

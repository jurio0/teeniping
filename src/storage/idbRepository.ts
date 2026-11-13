import { openDB, type IDBPDatabase } from 'idb';
import type { GameContent } from '../core/types';
import { BaseRepository, type TxOps } from './repositoryCore';

const DB_NAME = 'teeniping';
const KEY = 'main';

export class IdbRepository extends BaseRepository {
  readonly persistent = true;

  private constructor(content: GameContent, private readonly db: IDBPDatabase) {
    super(content);
  }

  static async open(content: GameContent): Promise<IdbRepository> {
    const db = await openDB(DB_NAME, 1, {
      upgrade(d) {
        d.createObjectStore('save');
        d.createObjectStore('backup');
      },
    });
    return new IdbRepository(content, db);
  }

  protected async transact<T>(fn: (ops: TxOps) => Promise<T>): Promise<T> {
    const tx = this.db.transaction(['save', 'backup'], 'readwrite');
    const saves = tx.objectStore('save');
    const backups = tx.objectStore('backup');
    const ops: TxOps = {
      getMain: () => saves.get(KEY) as Promise<string | undefined>,
      getBackup: () => backups.get(KEY) as Promise<string | undefined>,
      putMain: async (v) => void (await saves.put(v, KEY)),
      putBackup: async (v) => void (await backups.put(v, KEY)),
    };
    try {
      const result = await fn(ops);
      await tx.done;
      return result;
    } catch (e) {
      tx.done.catch(() => {});
      try {
        tx.abort();
      } catch {
        /* 이미 끝난 트랜잭션 */
      }
      throw e;
    }
  }
}

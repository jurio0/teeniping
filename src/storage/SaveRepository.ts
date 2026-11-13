import type { GameContent } from '../core/types';
import { IdbRepository } from './idbRepository';
import { MemoryRepository } from './memoryRepository';
import type { SaveRepository } from './repositoryCore';

export { RevisionConflictError, SaveFailedError } from './repositoryCore';
export type { LoadResult, SaveRepository } from './repositoryCore';
export { claimWriter } from './writerLock';

/** IndexedDB를 열 수 없으면 게임을 멈추지 않고 메모리 저장소(persistent:false)로 계속한다. */
export async function openRepository(content: GameContent): Promise<SaveRepository> {
  try {
    if (typeof indexedDB === 'undefined' || !indexedDB) return new MemoryRepository(content);
    return await IdbRepository.open(content);
  } catch {
    return new MemoryRepository(content);
  }
}

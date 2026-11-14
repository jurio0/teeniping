import type { GameContent, SaveV1 } from './types';

export interface CollectionProgress {
  /** 도감 칸 수 (7기 19마리) */
  total: number;
  /** 만난 친구 수. 콘텐츠에 없는 친구는 세지 않는다 */
  met: number;
  /** content.characters 순서 */
  entries: { characterId: string; met: boolean }[];
}

/** 도감 진행. 만났다 = 저장의 friends에 있다 */
export function collectionProgress(content: GameContent, save: SaveV1): CollectionProgress {
  const entries = content.characters.map((c) => ({ characterId: c.id, met: Object.hasOwn(save.friends, c.id) }));
  return { total: entries.length, met: entries.filter((e) => e.met).length, entries };
}

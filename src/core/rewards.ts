import { GAME_CONFIG } from './config';
import type { GameContent, SaveV1 } from './types';

export const STICKER_IDS = ['sticker-star', 'sticker-heart', 'sticker-flower'] as const;

/** 해금된 월드: 첫 월드는 항상, 다음 월드는 이전 월드의 세 모험을 모두 완료하면 열린다. */
export function unlockedWorldIds(save: Pick<SaveV1, 'completedEpisodeIds'>, content: GameContent): string[] {
  const out: string[] = [];
  for (const [i, w] of content.worlds.entries()) {
    if (i > 0) {
      const prev = content.worlds[i - 1]!;
      const prevEpisodes = content.episodes.filter((e) => e.worldId === prev.id);
      if (!prevEpisodes.every((e) => save.completedEpisodeIds.includes(e.id))) break;
    }
    out.push(w.id);
  }
  return out;
}

/**
 * 이야기 보상 후보(최대 2). 미소유 장식을 고정 ID 순서로 순회해 아직 제시하지 않은 것을 우선하고,
 * 모자라면 가장 오래전에 제시한 순으로 채운다. 전부 가졌으면 빈 목록.
 */
export function decorationCandidates(save: Pick<SaveV1, 'ownedDecorationIds' | 'offeredDecorationIds'>, worldId: string, content: GameContent): string[] {
  const unowned = content.decorations.filter((d) => d.worldId === worldId && !save.ownedDecorationIds.includes(d.id)).map((d) => d.id);
  const fresh = unowned.filter((id) => !save.offeredDecorationIds.includes(id));
  const seen = unowned
    .filter((id) => save.offeredDecorationIds.includes(id))
    .sort((a, b) => save.offeredDecorationIds.indexOf(a) - save.offeredDecorationIds.indexOf(b));
  return [...fresh, ...seen].slice(0, 2);
}

/** 꽃잎 교환 후보: 해금된 정원의 미소유 장식 전체(고정 순서). */
export function redemptionCandidates(save: Pick<SaveV1, 'ownedDecorationIds' | 'completedEpisodeIds'>, content: GameContent): string[] {
  const worlds = new Set(unlockedWorldIds(save, content));
  return content.decorations.filter((d) => worlds.has(d.worldId) && !save.ownedDecorationIds.includes(d.id)).map((d) => d.id);
}

export const allDecorationsOwned = (save: Pick<SaveV1, 'ownedDecorationIds'>, content: GameContent): boolean =>
  content.decorations.every((d) => save.ownedDecorationIds.includes(d.id));

export const { petalsPerDecoration } = GAME_CONFIG;

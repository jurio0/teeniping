import { SEASON_IDS, type SeasonId } from '../content/roster';
import { unlockSeasonReward } from './phoneStyle';
import type { GameContent, SaveV1 } from './types';

export interface CollectionProgress {
  /** 도감 칸 수 (모든 시즌의 캐릭터) */
  total: number;
  /** 만난 친구 수. 콘텐츠에 없는 친구는 세지 않는다 */
  met: number;
  /** content.characters 순서 */
  entries: { characterId: string; met: boolean }[];
  /** 시즌별 진행. 키 순서는 SEASON_IDS(도감 탭 순서) */
  bySeason: Record<SeasonId, { met: number; total: number }>;
  /** 다른 모습 수집: 열린 모습 수 / 모든 모습 수 (콘텐츠에 없는 모습은 세지 않는다) */
  appearances: { unlocked: number; total: number };
}

/** 도감 진행. 만났다 = 저장의 friends에 있다 */
export function collectionProgress(content: GameContent, save: SaveV1): CollectionProgress {
  const entries = content.characters.map((c) => ({ characterId: c.id, met: Object.hasOwn(save.friends, c.id) }));
  const bySeason = Object.fromEntries(SEASON_IDS.map((id) => [id, { met: 0, total: 0 }])) as CollectionProgress['bySeason'];
  let unlocked = 0;
  let total = 0;
  content.characters.forEach((c, i) => {
    const bucket = bySeason[c.seasonId];
    if (bucket) {
      bucket.total += 1;
      if (entries[i]!.met) bucket.met += 1;
    }
    total += c.appearanceIds.length;
    const own = Object.hasOwn(save.friends, c.id) ? save.friends[c.id]!.unlockedAppearanceIds : [];
    const valid = new Set(c.appearanceIds);
    unlocked += new Set(own.filter((a) => valid.has(a))).size;
  });
  return { total: entries.length, met: entries.filter((e) => e.met).length, entries, bySeason, appearances: { unlocked, total } };
}

/** 한 시즌의 캐릭터를 모두 만났는가 (캐릭터가 없는 시즌은 완성이 아니다) */
export function isSeasonComplete(content: GameContent, save: SaveV1, season: SeasonId): boolean {
  const ids = content.characters.filter((c) => c.seasonId === season).map((c) => c.id);
  return ids.length > 0 && ids.every((id) => Object.hasOwn(save.friends, id));
}

/**
 * 이번 캐치로 새로 완성된 시즌 (before에는 보상이 없었고 after에는 있는 시즌). 축하 연출용이고 저장하지 않는다.
 * 여러 시즌이 한꺼번에 열릴 수는 없지만(캐치는 한 마리) 방어적으로 첫 번째만 돌려준다.
 */
export function newlyUnlockedSeason(before: SaveV1, after: SaveV1): SeasonId | null {
  for (const id of SEASON_IDS) {
    if (unlockSeasonReward(before.phone, id) !== before.phone) {
      // before에 이 시즌 보상이 없었다: after에 생겼으면 새로 완성
      if (unlockSeasonReward(after.phone, id) === after.phone) return id;
    }
  }
  return null;
}

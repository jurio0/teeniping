import type { GameContent, MiniGameId } from '../core/types';
import { buildCharacters } from './roster';
import { DECORATIONS } from './decorations';
import { EPISODES, VARIANTS } from './episodes';
import { WORLDS } from './worlds';

export { ROSTER_SOURCES, SEASON_IDS, SEASON_NAME_KO, deriveAllowedMiniGames } from './roster';
export type { SeasonId } from './roster';
export { DECORATIONS, EPISODES, VARIANTS, WORLDS };

function storyGamesOf(characterId: string): MiniGameId[] {
  return EPISODES.flatMap((e) => e.encounterSlots).filter((s) => s.characterId === characterId).map((s) => s.miniGameId);
}

export const CHARACTERS = buildCharacters(storyGamesOf);

/** 도감 순서(고정): 시즌 → 이름 가나다. 만난 친구 수 N/전체의 분모 */
export const COLLECTION_IDS: readonly string[] = CHARACTERS.map((c) => c.id);

/** 번들에 들어가는 정적 콘텐츠. appearances는 빌드 산출물(game-content.json)에서 채워진다. */
export function getContent(appearances: GameContent['appearances'] = [], contentVersion = 'dev'): GameContent {
  return { contentVersion, characters: CHARACTERS, worlds: WORLDS, episodes: EPISODES, decorations: DECORATIONS, appearances };
}

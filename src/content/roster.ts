import type { CharacterDef, MiniGameId } from '../core/types';

export interface RosterSource {
  appearanceId: string;
  characterId: string;
  sourcePath: string;
}

/** 설계서 부록 A (w1). 경로는 manifest 상대 경로. */
export const ROSTER_SOURCES: RosterSource[] = [
  { appearanceId: 'hachuping-s1', characterId: 'hachuping', sourcePath: 'characters/01_1기_큐브/02_로열_티니핑/하츄핑.webp' },
  { appearanceId: 'chachaping-main', characterId: 'chachaping', sourcePath: 'characters/01_1기_큐브/02_로열_티니핑/차차핑.webp' },
  { appearanceId: 'baroping-main', characterId: 'baroping', sourcePath: 'characters/01_1기_큐브/02_로열_티니핑/바로핑.webp' },
  { appearanceId: 'lalaping-main', characterId: 'lalaping', sourcePath: 'characters/01_1기_큐브/02_로열_티니핑/라라핑.webp' },
  { appearanceId: 'bukkeuping-main', characterId: 'bukkeuping', sourcePath: 'characters/01_1기_큐브/01_일반_티니핑/부끄핑.webp' },
  { appearanceId: 'kikiping-main', characterId: 'kikiping', sourcePath: 'characters/01_1기_큐브/01_일반_티니핑/키키핑.webp' },
];

/** 하츄핑 시즌별 추가 모습은 해당 정원이 구현되는 단계 3에서 추가한다. */

const BASE: MiniGameId[] = ['gift', 'bubbles', 'echo'];

export function deriveAllowedMiniGames(defaultGame: MiniGameId, storyGames: MiniGameId[]): MiniGameId[] {
  return [...new Set<MiniGameId>([defaultGame, ...BASE, ...storyGames])];
}

interface RosterRow {
  id: string;
  nameKo: string;
  worldId: string;
  appearanceId: string;
  defaultMiniGame: MiniGameId;
}

export const ROSTER_ROWS: RosterRow[] = [
  { id: 'hachuping', nameKo: '하츄핑', worldId: 'w1', appearanceId: 'hachuping-s1', defaultMiniGame: 'gift' },
  { id: 'chachaping', nameKo: '차차핑', worldId: 'w1', appearanceId: 'chachaping-main', defaultMiniGame: 'bloom' },
  { id: 'baroping', nameKo: '바로핑', worldId: 'w1', appearanceId: 'baroping-main', defaultMiniGame: 'bubbles' },
  { id: 'lalaping', nameKo: '라라핑', worldId: 'w1', appearanceId: 'lalaping-main', defaultMiniGame: 'echo' },
  { id: 'bukkeuping', nameKo: '부끄핑', worldId: 'w1', appearanceId: 'bukkeuping-main', defaultMiniGame: 'gift' },
  { id: 'kikiping', nameKo: '키키핑', worldId: 'w1', appearanceId: 'kikiping-main', defaultMiniGame: 'bubbles' },
];

export function buildCharacters(storyGamesOf: (characterId: string) => MiniGameId[]): CharacterDef[] {
  return ROSTER_ROWS.map((r) => ({
    id: r.id,
    nameKo: r.nameKo,
    worldId: r.worldId,
    primaryAppearanceId: r.appearanceId,
    appearanceIds: [r.appearanceId],
    defaultMiniGame: r.defaultMiniGame,
    allowedMiniGames: deriveAllowedMiniGames(r.defaultMiniGame, storyGamesOf(r.id)),
    requestShapes: ['heart', 'star', 'flower'],
    nameCueId: `name-${r.id}`,
    contentProvenance: 'game-authored',
  }));
}

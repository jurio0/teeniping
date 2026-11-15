import type { CharacterDef, MiniGameId } from '../core/types';
import type { ShapeId } from '../core/minigames/shapes';

export interface RosterSource {
  appearanceId: string;
  characterId: string;
  sourcePath: string;
}

/** 7기 스테이지 친구 19마리 (설계: 2026-11-15-season7-collection-heart-draw-design.md). 경로는 manifest 상대 경로. */
export const ROSTER_SOURCES: RosterSource[] = [
  { appearanceId: 'hachuping-s7', characterId: 'hachuping', sourcePath: 'characters/07_7기_스테이지/02_로열_티니핑/하츄핑_07.webp' },
  { appearanceId: 'limeping-main', characterId: 'limeping', sourcePath: 'characters/07_7기_스테이지/02_로열_티니핑/라임핑.webp' },
  { appearanceId: 'lemonping-main', characterId: 'lemonping', sourcePath: 'characters/07_7기_스테이지/02_로열_티니핑/레몬핑.webp' },
  { appearanceId: 'cherryping-main', characterId: 'cherryping', sourcePath: 'characters/07_7기_스테이지/02_로열_티니핑/체리핑.webp' },
  { appearanceId: 'museping-main', characterId: 'museping', sourcePath: 'characters/07_7기_스테이지/03_레전드_티니핑/뮤즈핑.webp' },
  { appearanceId: 'divaping-main', characterId: 'divaping', sourcePath: 'characters/07_7기_스테이지/03_레전드_티니핑/디바핑.webp' },
  { appearanceId: 'nangnangping-main', characterId: 'nangnangping', sourcePath: 'characters/07_7기_스테이지/01_일반_티니핑/낭낭핑.webp' },
  { appearanceId: 'nyanyangping-main', characterId: 'nyanyangping', sourcePath: 'characters/07_7기_스테이지/01_일반_티니핑/냐냥핑.webp' },
  { appearanceId: 'ppabamping-main', characterId: 'ppabamping', sourcePath: 'characters/07_7기_스테이지/01_일반_티니핑/빠밤핑.webp' },
  { appearanceId: 'sigoreuping-main', characterId: 'sigoreuping', sourcePath: 'characters/07_7기_스테이지/01_일반_티니핑/시고르핑.webp' },
  { appearanceId: 'ariaping-main', characterId: 'ariaping', sourcePath: 'characters/07_7기_스테이지/01_일반_티니핑/아리아핑.webp' },
  { appearanceId: 'aseoping-main', characterId: 'aseoping', sourcePath: 'characters/07_7기_스테이지/01_일반_티니핑/아서핑.webp' },
  { appearanceId: 'angangping-main', characterId: 'angangping', sourcePath: 'characters/07_7기_스테이지/01_일반_티니핑/앙앙핑.webp' },
  { appearanceId: 'ingingping-main', characterId: 'ingingping', sourcePath: 'characters/07_7기_스테이지/01_일반_티니핑/잉잉핑.webp' },
  { appearanceId: 'kodiping-main', characterId: 'kodiping', sourcePath: 'characters/07_7기_스테이지/01_일반_티니핑/코디핑.webp' },
  { appearanceId: 'takaping-main', characterId: 'takaping', sourcePath: 'characters/07_7기_스테이지/01_일반_티니핑/타카핑.webp' },
  { appearanceId: 'tikiping-main', characterId: 'tikiping', sourcePath: 'characters/07_7기_스테이지/01_일반_티니핑/티키핑.webp' },
  { appearanceId: 'pangpangping-main', characterId: 'pangpangping', sourcePath: 'characters/07_7기_스테이지/01_일반_티니핑/팡팡핑.webp' },
  { appearanceId: 'poljjakping-main', characterId: 'poljjakping', sourcePath: 'characters/07_7기_스테이지/01_일반_티니핑/폴짝핑.webp' },
];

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
  /** 이 친구가 좋아하는 모양(캐치 때 따라 그린다). 게임을 위해 만든 설정이며 원작 설정이 아니다 */
  traceShape: ShapeId;
}

export const ROSTER_ROWS: RosterRow[] = [
  { id: 'hachuping', nameKo: '하츄핑', worldId: 'w1', appearanceId: 'hachuping-s7', defaultMiniGame: 'gift', traceShape: 'heart' },
  { id: 'limeping', nameKo: '라임핑', worldId: 'w1', appearanceId: 'limeping-main', defaultMiniGame: 'gift', traceShape: 'leaf' },
  { id: 'lemonping', nameKo: '레몬핑', worldId: 'w1', appearanceId: 'lemonping-main', defaultMiniGame: 'bubbles', traceShape: 'sun' },
  { id: 'cherryping', nameKo: '체리핑', worldId: 'w1', appearanceId: 'cherryping-main', defaultMiniGame: 'bloom', traceShape: 'apple' },
  { id: 'museping', nameKo: '뮤즈핑', worldId: 'w1', appearanceId: 'museping-main', defaultMiniGame: 'echo', traceShape: 'star' },
  { id: 'divaping', nameKo: '디바핑', worldId: 'w1', appearanceId: 'divaping-main', defaultMiniGame: 'echo', traceShape: 'moon' },
  { id: 'nangnangping', nameKo: '낭낭핑', worldId: 'w1', appearanceId: 'nangnangping-main', defaultMiniGame: 'gift', traceShape: 'cloud' },
  { id: 'nyanyangping', nameKo: '냐냥핑', worldId: 'w1', appearanceId: 'nyanyangping-main', defaultMiniGame: 'echo', traceShape: 'house' },
  { id: 'ppabamping', nameKo: '빠밤핑', worldId: 'w1', appearanceId: 'ppabamping-main', defaultMiniGame: 'bubbles', traceShape: 'cupcake' },
  { id: 'sigoreuping', nameKo: '시고르핑', worldId: 'w1', appearanceId: 'sigoreuping-main', defaultMiniGame: 'gift', traceShape: 'heart' },
  { id: 'ariaping', nameKo: '아리아핑', worldId: 'w1', appearanceId: 'ariaping-main', defaultMiniGame: 'echo', traceShape: 'balloon' },
  { id: 'aseoping', nameKo: '아서핑', worldId: 'w1', appearanceId: 'aseoping-main', defaultMiniGame: 'bloom', traceShape: 'crown' },
  { id: 'angangping', nameKo: '앙앙핑', worldId: 'w1', appearanceId: 'angangping-main', defaultMiniGame: 'bubbles', traceShape: 'fish' },
  { id: 'ingingping', nameKo: '잉잉핑', worldId: 'w1', appearanceId: 'ingingping-main', defaultMiniGame: 'gift', traceShape: 'umbrella' },
  { id: 'kodiping', nameKo: '코디핑', worldId: 'w1', appearanceId: 'kodiping-main', defaultMiniGame: 'bloom', traceShape: 'flower' },
  { id: 'takaping', nameKo: '타카핑', worldId: 'w1', appearanceId: 'takaping-main', defaultMiniGame: 'bubbles', traceShape: 'gem' },
  { id: 'tikiping', nameKo: '티키핑', worldId: 'w1', appearanceId: 'tikiping-main', defaultMiniGame: 'echo', traceShape: 'star' },
  { id: 'pangpangping', nameKo: '팡팡핑', worldId: 'w1', appearanceId: 'pangpangping-main', defaultMiniGame: 'bubbles', traceShape: 'drop' },
  { id: 'poljjakping', nameKo: '폴짝핑', worldId: 'w1', appearanceId: 'poljjakping-main', defaultMiniGame: 'bloom', traceShape: 'flower' },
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
    traceShape: r.traceShape,
    nameCueId: `name-${r.id}`,
    contentProvenance: 'game-authored',
  }));
}

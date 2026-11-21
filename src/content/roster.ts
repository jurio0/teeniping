import type { CharacterDef, MiniGameId, SourceGrade } from '../core/types';
import { SHAPE_IDS, type ShapeId } from '../core/minigames/shapes';
import { ROSTER_DATA } from './rosterData.generated';

export interface RosterSource {
  appearanceId: string;
  characterId: string;
  sourcePath: string;
}

/** 시즌 id. 도감 탭의 순서이기도 하다 */
export type SeasonId = 's1' | 's2' | 's3' | 's4' | 's5' | 's6' | 's7' | 'movie1' | 'movie2' | 'misc';
export const SEASON_IDS: readonly SeasonId[] = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 'movie1', 'movie2', 'misc'];
export const SEASON_NAME_KO: Record<SeasonId, string> = {
  s1: '1기', s2: '2기', s3: '3기', s4: '4기', s5: '5기', s6: '6기', s7: '7기', movie1: '극장판 1편', movie2: '극장판 2편', misc: '기타',
};

/**
 * 모든 모습의 원본 경로(약 199개). 생성 데이터(rosterData.generated.ts)에서 만든다. 경로는 manifest 상대 경로.
 * 자산 빌드가 이 목록을 public/assets/characters/로 복사한다.
 */
export const ROSTER_SOURCES: RosterSource[] = ROSTER_DATA.flatMap((r) =>
  r.appearances.map((a) => ({ appearanceId: a.id, characterId: r.id, sourcePath: a.sourcePath })),
);

const BASE: MiniGameId[] = ['gift', 'bubbles', 'echo'];

export function deriveAllowedMiniGames(defaultGame: MiniGameId, storyGames: MiniGameId[]): MiniGameId[] {
  return [...new Set<MiniGameId>([defaultGame, ...BASE, ...storyGames])];
}

/**
 * 옛 흐름(부탁 놀이·모양 그리기)이 쓰는 값. 새 캐치 방식에서는 쓰이지 않지만 코드가 남아 있어 채워 둔다.
 * 기존 19마리는 예전에 정한 값을 그대로 두고(저장 호환이 아니라 옛 테스트·동작 보존), 나머지는 id에서 결정적으로 정한다.
 */
const LEGACY_PLAY: Record<string, { game: MiniGameId; shape: ShapeId }> = {
  hachuping: { game: 'gift', shape: 'heart' },
  limeping: { game: 'gift', shape: 'leaf' },
  lemonping: { game: 'bubbles', shape: 'sun' },
  cherryping: { game: 'bloom', shape: 'apple' },
  museping: { game: 'echo', shape: 'star' },
  divaping: { game: 'echo', shape: 'moon' },
  nangnangping: { game: 'gift', shape: 'cloud' },
  nyanyangping: { game: 'echo', shape: 'house' },
  ppabamping: { game: 'bubbles', shape: 'cupcake' },
  sigoreuping: { game: 'gift', shape: 'heart' },
  ariaping: { game: 'echo', shape: 'balloon' },
  aseoping: { game: 'bloom', shape: 'crown' },
  angangping: { game: 'bubbles', shape: 'fish' },
  ingingping: { game: 'gift', shape: 'umbrella' },
  kodiping: { game: 'bloom', shape: 'flower' },
  takaping: { game: 'bubbles', shape: 'gem' },
  tikiping: { game: 'echo', shape: 'star' },
  pangpangping: { game: 'bubbles', shape: 'drop' },
  poljjakping: { game: 'bloom', shape: 'flower' },
};
const GAMES: MiniGameId[] = ['gift', 'bubbles', 'bloom', 'echo'];
const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
const playOf = (id: string): { game: MiniGameId; shape: ShapeId } =>
  LEGACY_PLAY[id] ?? { game: GAMES[hash(id) % GAMES.length]!, shape: SHAPE_IDS[hash(`${id}:shape`) % SHAPE_IDS.length]! };

export function buildCharacters(storyGamesOf: (characterId: string) => MiniGameId[]): CharacterDef[] {
  return ROSTER_DATA.map((r) => {
    const play = playOf(r.id);
    return {
      id: r.id,
      nameKo: r.nameKo,
      worldId: 'w1',
      seasonId: r.seasonId,
      grade: r.grade as SourceGrade,
      kind: r.kind,
      primaryAppearanceId: r.primaryAppearanceId,
      appearanceIds: r.appearances.map((a) => a.id),
      defaultMiniGame: play.game,
      allowedMiniGames: deriveAllowedMiniGames(play.game, storyGamesOf(r.id)),
      requestShapes: ['heart', 'star', 'flower'],
      traceShape: play.shape,
      nameCueId: `name-${r.id}`,
      contentProvenance: 'game-authored',
    };
  });
}

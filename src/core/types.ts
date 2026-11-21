export type GameMode = 'ar' | 'flat';
import type { ShapeId } from './minigames/shapes';
import type { SeasonId } from '../content/roster';
import type { PhoneSave } from './phoneStyle';

export type MiniGameId = 'gift' | 'bubbles' | 'memory' | 'bloom' | 'echo';
export type Level = 0 | 1 | 2 | 3;
export type SourceGrade = '일반' | '로열' | '레전드' | '기타·미분류';
export type Shape = 'heart' | 'star' | 'flower' | 'note';

export interface AppearanceDef {
  id: string;
  characterId: string;
  sourcePath: string;
  assetUrl: string;
  sourceSha256: string;
  seasonKey: string;
  grade: SourceGrade;
  classificationStatus: string;
  notes: string[];
  width: number;
  height: number;
  renderStyle: 'cutout' | 'card';
  alphaBounds?: [number, number, number, number];
  footPivot: [number, number];
}

export interface CharacterDef {
  id: string;
  nameKo: string;
  worldId: string;
  primaryAppearanceId: string;
  appearanceIds: string[];
  defaultMiniGame: MiniGameId;
  allowedMiniGames: MiniGameId[];
  requestShapes: Shape[];
  /** 캐치 때 따라 그리는 모양(옛 흐름용; 새 캐치 방식에서는 쓰이지 않는다) */
  traceShape: ShapeId;
  /** 도감 탭이 되는 시즌. 여러 시즌에 모습이 있으면 가장 이른 시즌 */
  seasonId: SeasonId;
  /** 원본 등급 중 가장 높은 것. 희귀도(붙잡을 때의 속도 등)에 쓴다 */
  grade: SourceGrade;
  /** 'twin'은 두 마리가 한 장의 카드인 캐릭터(노라핑&노리핑 등) */
  kind: 'single' | 'twin';
  nameCueId: string;
  contentProvenance: 'game-authored';
}

export interface EncounterSlot {
  characterId: string;
  miniGameId: MiniGameId;
  variantId: string;
}

export interface EpisodeDef {
  id: string;
  worldId: string;
  order: 1 | 2 | 3;
  titleKo: string;
  introCueId: string;
  encounterSlots: [EncounterSlot, EncounterSlot, EncounterSlot];
  decorationPoolId: string;
  /** 설계서 6.3 "완료 시 무대 변화" (게임 창작 설정) */
  stageChange: string;
  introKo: string;
}

export interface WorldDef {
  id: string;
  nameKo: string;
  levelCap: Level;
  stageChange: string;
}

export interface DecorationDef {
  id: string;
  worldId: string;
  nameKo: string;
}

export interface VariantDef {
  id: string;
  propSet: 'flower-garden';
  giftShape?: Shape;
}

export interface SkillState {
  level: Level;
  completedCount: number;
  cleanStreak: number;
  assistedStreak: number;
  offerCooldown: number;
  pendingLevelOffer: boolean;
}

export interface RunSave {
  id: string;
  kind: 'story' | 'free' | 'replay' | 'hunt';
  episodeId?: string;
  worldId: string;
  seed: number;
  slots: EncounterSlot[];
  completedSlots: number[];
  activeSlotIndex: number;
  modePreference: GameMode;
}

export interface SaveV1 {
  schemaVersion: 1;
  /** 숨바꼭질 단계 1..4 (설계서 7절). 5마리를 모두 찾으면 다음 단계를 제안한다 */
  huntLevel: 1 | 2 | 3 | 4;
  /** 완료한 숨바꼭질 판 수. 3판마다 장식 선택이 열린다 */
  huntRoundsCompleted: number;
  contentVersion: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
  settings: {
    sound: boolean;
    voice: boolean;
    music: boolean;
    reducedMotion: boolean;
    comfortMode: boolean;
    breakMinutes: 5 | 8 | 12;
    preferredMode: GameMode;
  };
  friends: Record<
    string,
    {
      firstCaughtAt: string;
      friendshipPoints: number;
      unlockedAppearanceIds: string[];
      activeAppearanceId: string;
    }
  >;
  completedEpisodeIds: string[];
  ownedDecorationIds: string[];
  offeredDecorationIds: string[];
  petals: number;
  favoriteCharacterId: string | null;
  garden: {
    backgroundWorldId: string;
    decorationSlots: (string | null)[];
    friendSlots: (string | null)[];
  };
  skills: Record<MiniGameId, SkillState>;
  recentEncounters: { characterId: string; miniGameId: MiniGameId }[];
  activeRun: RunSave | null;
  /** 쥬얼스타폰 꾸미기: 지금 고른 젬·리본과 열린 항목. 옛 저장에는 없어서 migrateSave가 기본값을 채운다 */
  phone: PhoneSave;
  pendingReward: null | {
    id: string;
    kind: 'story-decoration' | 'petal-redemption' | 'sticker';
    candidateIds: string[];
    originatingRunId?: string;
  };
  appliedEventIds: string[];
}

/** 미니게임 결과 (Task 5에서 사용, 난이도·저장이 소비) */
export interface MiniResult {
  errors: number;
  hintUsed: boolean;
  manualAssist: boolean;
  autoAssist: boolean;
}

/** planEncounter가 만드는 한 만남의 계획 (Task 9, 8·17이 소비) */
export interface EncounterPlan {
  miniGameId: MiniGameId;
  level: Level;
  demo: boolean;
  seed: number;
  variantId: string;
  shape: Shape;
  captureHoldMs: 700 | 900;
  peekRevealed: boolean;
  peekPropCount: number;
}

export interface GameContent {
  contentVersion: string;
  characters: CharacterDef[];
  worlds: WorldDef[];
  episodes: EpisodeDef[];
  decorations: DecorationDef[];
  appearances: AppearanceDef[];
}

export type GameMode = 'ar' | 'flat';
import type { ShapeId } from './minigames/shapes';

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
  /** 캐치 때 따라 그리는 모양. 같은 친구는 늘 같은 모양이다 */
  traceShape: ShapeId;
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

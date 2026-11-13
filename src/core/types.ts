export type GameMode = 'ar' | 'flat';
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

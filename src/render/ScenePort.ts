import type { AppearanceDef } from '../core/types';

/** 무대 정규화 좌표 0..1 */
export interface StageProp {
  id: string;
  kind: string;
  nx: number;
  ny: number;
}

export interface ScreenRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface StageCharacter {
  appearance: AppearanceDef | null;
  nameKo: string;
  pose: 'hidden' | 'peek' | 'idle' | 'happy';
  /** 무대 가로 위치 0..1 */
  nx: number;
  /** 0..1: 소품 뒤에서 드러난 정도 (peek 단계) */
  exposure: number;
  /** 숨은 소품 id (peek 단계에서 이 소품 뒤에 숨어 있다) */
  hiddenBehind: string | null;
}

export interface StageModel {
  worldId: string;
  character: StageCharacter | null;
  props: StageProp[];
  changes: string[];
}

export type EffectName = 'open' | 'gift-fly' | 'ribbon' | 'sparkle';

/**
 * 모델 스냅샷을 표시하는 렌더러. 정답 판정·보상은 GameCore만 한다 (XR/2D가 복제하지 않는다).
 * 입력은 항상 overlay DOM의 Pointer Events로 받으므로 ScenePort는 입력을 받지 않는다.
 */
export interface ScenePort {
  mount(root: HTMLElement): void;
  setStage(model: StageModel): void;
  playEffect(name: EffectName): void;
  /** 대상('character' 또는 prop id)의 화면상 위치. 화면에 없으면 null */
  anchorOf(targetId: string): ScreenRect | null;
  setReducedMotion(on: boolean): void;
  dispose(): void;
}

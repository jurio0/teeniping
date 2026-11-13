import type { ScenePort } from '../render/ScenePort';

export type ARSupport = { supported: boolean; reason: 'ok' | 'insecure' | 'no-webxr' | 'unsupported' };

export type ARRuntimeEvent = {
  type: 'placement-ready' | 'placement-lost' | 'tracking-lost' | 'tracking-recovered' | 'fallback-offer' | 'discontinuity' | 'ended';
};

/** WebXR 구현이 지켜야 하는 경계. GameController는 이 인터페이스만 안다. */
export interface ARRuntime {
  support(): Promise<ARSupport>;
  /** three/XRScene 등 필요한 모듈을 미리 로드한다. start()가 사용자 제스처 직후 바로 requestSession을 부를 수 있게 한다. */
  preload(): Promise<void>;
  /** 사용자 제스처 안에서 호출. 실패하면 throw */
  start(overlayRoot: HTMLElement): Promise<ScenePort>;
  /** 안정 후보가 있어 무대를 놓았으면 true */
  confirmPlacement(): boolean;
  restartPlacement(): void;
  end(): Promise<void>;
  subscribe(cb: (e: ARRuntimeEvent) => void): () => void;
}

import type { ScenePort } from '../render/ScenePort';
import type { HuntLevel, V3 } from '../core/hunt/types';
import type { RenderFriend } from '../render/HuntRenderer';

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
  /** XR 세션의 프레임마다 불린다(시각은 performance.now 기준). AR 중에 창 rAF가 멈춰도 게임 시계가 흐르게 한다. 해제 함수를 돌려준다 */
  onFrame?(cb: (timeMs: number) => void): () => void;

  // ───── 숨바꼭질 (설계서 6절) ─────
  /** 지금 화면 중앙이 닿은 숨길 수 있는 표면의 점. 없으면 null (분홍 고리가 보이지 않는 상태) */
  surfaceHit(): { pos: V3 } | null;
  /** 월드 입력·화살표 계산에 쓰는 현재 카메라. XR 프레임이 없으면 null */
  cameraState(): { pos: V3; viewInverse: number[]; projection: number[]; viewport: { width: number; height: number } } | null;
  /** 월드에 숨은 친구들을 올린다/바꾼다 */
  setHuntFriends(friends: readonly RenderFriend[]): void;
  /** 찾는 동안 매 프레임 표시 방식을 정하는 데 필요한 값 */
  setHuntFrame(args: { level: HuntLevel; helped: (slot: number) => 0 | 1 | 2; reducedMotion?: boolean }): void;
  markHuntFound(slot: number): void;
  /** 월드 친구의 위치를 바꾼다(붙잡는 동안 떠돈다). 높이는 유지된다 */
  moveHuntFriend(slot: number, pos: V3): void;
  huntEffect(kind: 'burst' | 'bounce' | 'reveal' | 'absorb', slot: number): void;
  showFootprints(to: V3 | null): void;
  clearHunt(): void;
}

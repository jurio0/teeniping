import type { ARRuntime, ARRuntimeEvent } from '../app/ports';
import type { V3 } from '../core/hunt/types';
import type { RenderFriend } from '../render/HuntRenderer';
import type { ScenePort } from '../render/ScenePort';

/**
 * 개발·E2E 전용 가짜 AR. 데스크톱 브라우저에는 WebXR이 없으므로 숨바꼭질 전체 흐름을 이 위에서 확인한다.
 * 실제 카메라·hit-test·렌더링은 하지 않는다 — 그것은 실기기에서만 검증된다(DEVICE_TEST_REPORT.md).
 * `import.meta.env.DEV`일 때만 main.tsx가 불러오며, 프로덕션 번들에는 들어가지 않는다.
 */
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const PROJ = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1.0002, -1, 0, 0, -0.02, 0];

export interface FakeArHandle {
  runtime: ARRuntime;
  setSurface(pos: V3 | null): void;
  /** 카메라를 pos로 옮긴다 (정면은 -Z) */
  setCamera(pos: V3): void;
  fire(e: ARRuntimeEvent): void;
  state(): { friends: RenderFriend[]; found: number[]; effects: string[]; started: number; ended: number; cameraPos: V3 };
}

export function createFakeAr(opts: { supported?: boolean; startRejects?: boolean } = {}): FakeArHandle {
  const listeners = new Set<(e: ARRuntimeEvent) => void>();
  let surface: V3 | null = null;
  let cam: V3 = [0, 0, 0];
  let friends: RenderFriend[] = [];
  const found: number[] = [];
  const effects: string[] = [];
  let started = 0;
  let ended = 0;
  const scene: ScenePort = { mount() {}, setStage() {}, playEffect() {}, anchorOf: () => null, setReducedMotion() {}, dispose() {} };

  const runtime: ARRuntime = {
    support: async () => (opts.supported === false ? { supported: false, reason: 'unsupported' } : { supported: true, reason: 'ok' }),
    preload: async () => {},
    start: async () => {
      started += 1;
      if (opts.startRejects) throw new Error('denied');
      return scene;
    },
    confirmPlacement: () => true,
    restartPlacement: () => {},
    end: async () => void (ended += 1),
    subscribe: (cb) => {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
    surfaceHit: () => (surface ? { pos: surface } : null),
    cameraState: () => ({
      pos: cam,
      viewInverse: [...IDENTITY.slice(0, 12), -cam[0], -cam[1], -cam[2], 1],
      projection: PROJ,
      viewport: { width: window.innerWidth, height: window.innerHeight },
    }),
    setHuntFriends: (f) => void (friends = [...f]),
    setHuntFrame: () => {},
    markHuntFound: (slot) => void found.push(slot),
    moveHuntFriend: () => {},
    huntEffect: (kind, slot) => void effects.push(`${kind}:${slot}`),
    showFootprints: () => {},
    clearHunt: () => {
      friends = [];
    },
  };

  return {
    runtime,
    setSurface: (p) => void (surface = p),
    setCamera: (p) => void (cam = p),
    fire: (e) => listeners.forEach((l) => l(e)),
    state: () => ({ friends, found: [...found], effects: [...effects], started, ended, cameraPos: cam }),
  };
}

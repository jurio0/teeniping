import type { ARRuntime, ARRuntimeEvent, ARSupport } from '../../src/app/ports';
import type { V3 } from '../../src/core/hunt/types';
import type { ScenePort } from '../../src/render/ScenePort';
import type { RenderFriend } from '../../src/render/HuntRenderer';

/** 화면 없이 ScenePort 계약만 만족하는 가짜 장면 */
export const fakeScene = (): ScenePort => ({
  mount() {},
  setStage() {},
  playEffect() {},
  anchorOf: () => null,
  setReducedMotion() {},
  dispose() {},
});

export interface FakeAR extends ARRuntime {
  events: ((e: ARRuntimeEvent) => void)[];
  ended: number;
  started: number;
  fire(e: ARRuntimeEvent): void;
  /** 테스트가 정하는 값 */
  surface: V3 | null;
  camera: { pos: V3; viewInverse: number[]; projection: number[]; viewport: { width: number; height: number } } | null;
  /** 컨트롤러가 렌더러에 올린 것을 확인하는 기록 */
  hunt: { friends: RenderFriend[]; found: number[]; effects: string[]; footprintsTo: (V3 | null)[]; cleared: number; moves: { slot: number; pos: V3 }[]; frame: { reducedMotion?: boolean } | null };
}

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
// 수직 FOV 90°, 정사각 뷰포트용 투영 (near .01, far 100)
const PROJ = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1.0002, -1, 0, 0, -0.02, 0];
export const fakeCamera = (pos: V3 = [0, 0, 0]) => ({ pos, viewInverse: [...IDENTITY.slice(0, 12), -pos[0], -pos[1], -pos[2], 1], projection: PROJ, viewport: { width: 400, height: 400 } });

export function makeFakeAR(opts: { support?: ARSupport; startRejects?: boolean } = {}): FakeAR {
  const ar: FakeAR = {
    events: [],
    ended: 0,
    started: 0,
    surface: null,
    camera: fakeCamera(),
    hunt: { friends: [], found: [], effects: [], footprintsTo: [], cleared: 0, moves: [], frame: null },
    fire: (e) => [...ar.events].forEach((cb) => cb(e)),
    support: async () => opts.support ?? { supported: true, reason: 'ok' },
    preload: async () => {},
    start: async () => {
      ar.started += 1;
      if (opts.startRejects) throw new Error('denied');
      return fakeScene();
    },
    confirmPlacement: () => true,
    restartPlacement: () => {},
    end: async () => void (ar.ended += 1),
    subscribe: (cb) => {
      ar.events.push(cb);
      return () => void ar.events.splice(ar.events.indexOf(cb), 1);
    },
    surfaceHit: () => (ar.surface ? { pos: ar.surface } : null),
    cameraState: () => ar.camera,
    setHuntFriends: (f) => void (ar.hunt.friends = [...f]),
    setHuntFrame: (a) => void (ar.hunt.frame = { reducedMotion: a.reducedMotion }),
    markHuntFound: (slot) => void ar.hunt.found.push(slot),
    moveHuntFriend: (slot, pos) => void ar.hunt.moves.push({ slot, pos }),
    huntEffect: (kind, slot) => void ar.hunt.effects.push(`${kind}:${slot}`),
    showFootprints: (to) => void ar.hunt.footprintsTo.push(to),
    clearHunt: () => void (ar.hunt.cleared += 1),
  };
  return ar;
}

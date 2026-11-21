import type { ARRuntime, ARRuntimeEvent, ARSupport } from '../app/ports';
import type { ScenePort } from '../render/ScenePort';
import { detectARSupport, type XRSystemProbe } from './capabilities';
import { HuntRenderer, type RenderFriend } from '../render/HuntRenderer';
import { phoneAnchorWorld } from './phoneAnchor';
import type { HuntLevel } from '../core/hunt/types';
import { projectNdc } from './projection';
import { evaluateHit, evaluateSurface } from './placement';
import { PlacementFlow } from './placementFlow';
import { ARSessionController, type RendererLike, type XRSystemLike } from './sessionLifecycle';
import { TrackingMonitor } from './trackingMonitor';

type V3 = [number, number, number];

export interface ARRuntimeEnv {
  isSecureContext: boolean;
  xr?: (XRSystemProbe & Partial<XRSystemLike>) | undefined;
}

interface Loaded {
  THREE: typeof import('three');
  XRSceneCtor: typeof import('./XRScene').XRScene;
}

/**
 * 실제 WebXR AR 런타임. three와 XRScene은 AR 경로에서만 필요하므로 동적 import로 분리하고,
 * preload()가 끝난 뒤에야 start()를 허용해 사용자 제스처 직후 requestSession이 바로 불리게 한다.
 */
export function createARRuntime(env: ARRuntimeEnv = { isSecureContext: window.isSecureContext, xr: (navigator as Navigator & { xr?: XRSystem }).xr as never }): ARRuntime {
  const listeners = new Set<(e: ARRuntimeEvent) => void>();
  const emit = (e: ARRuntimeEvent): void => listeners.forEach((l) => l(e));
  const frameListeners = new Set<(timeMs: number) => void>();

  let loaded: Loaded | null = null;
  let loading: Promise<void> | null = null;
  let controller: ARSessionController | null = null;
  let scene: import('./XRScene').XRScene | null = null;
  let renderer: import('three').WebGLRenderer | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let flow: PlacementFlow | null = null;
  let monitor: TrackingMonitor | null = null;
  let hitSource: XRHitTestSource | null = null;
  let localSpace: XRReferenceSpace | null = null;
  let lastFrameMs = 0;
  let cameraPos: V3 = [0, 1.2, 0];
  let overlayCleanup: (() => void) | null = null;
  let ending = false;
  let started = false;
  // ───── 숨바꼭질 ─────
  let hunt: HuntRenderer | null = null;
  let surface: { pos: V3 } | null = null;
  let camState: { pos: V3; viewInverse: number[]; projection: number[]; viewport: { width: number; height: number } } | null = null;
  let huntFrame: { level: HuntLevel; helped: (slot: number) => 0 | 1 | 2; reducedMotion?: boolean } = { level: 1, helped: () => 0 };
  const textureCache = new Map<string, import('three').Texture>();

  /** 친구의 투영 위치가 시야 안인지: 화면 중심 기준 NDC로 판단한다 (카메라 뒤는 제외) */
  function inViewOf(slot: number): boolean {
    const probe = hunt?.worldProbes().find((p) => p.slot === slot);
    if (!probe || !camState) return false;
    const n = projectNdc([probe.pos[0], probe.pos[1] + 0.09, probe.pos[2]], camState.viewInverse, camState.projection);
    return !n.behind && Math.abs(n.x) <= 1.05 && Math.abs(n.y) <= 1.05 && n.z <= 1;
  }

  function onFrame(timeMs: number, frame: XRFrame | undefined): void {
    if (!frame || !scene || !localSpace || !renderer) return;
    const dt = Math.min(0.05, lastFrameMs ? (timeMs - lastFrameMs) / 1000 : 0);
    lastFrameMs = timeMs;
    for (const l of frameListeners) l(timeMs);

    const pose = frame.getViewerPose(localSpace);
    if (!pose) {
      surface = null;
      camState = null;
      // 추적 중단: 입력/게임 시간을 멈추는 것은 컨트롤러(pause)가 한다. 여기서는 판정만 한다.
      monitor?.onFrame(timeMs, { valid: false });
      renderer.render(scene.render(), (renderer.xr.getCamera() as import('three').Camera));
      return;
    }
    const p = pose.transform.position;
    cameraPos = [p.x, p.y, p.z];
    monitor?.onFrame(timeMs, { valid: true, pos: cameraPos });

    if (flow?.placing && hitSource) {
      // 같은 localSpace로 hit pose를 읽어 장면과 어긋나지 않게 한다
      const results = frame.getHitTestResults(hitSource);
      let cand = null;
      for (const r of results) {
        const hp = r.getPose(localSpace);
        if (hp) {
          cand = evaluateHit(hp.transform.matrix, cameraPos);
          if (cand) break;
        }
      }
      flow.onHit(timeMs, cand);
      scene.showReticle(cand ? cand.pos : null);
      const g = flow.guidance(timeMs);
      if (g === 'offer-2d') emit({ type: 'fallback-offer' });
    }

    // 숨바꼭질: 화면 중앙 hit-test에서 숨길 수 있는 표면 점을 얻는다 (배치 흐름과 별개)
    surface = null;
    if (hitSource) {
      for (const r of frame.getHitTestResults(hitSource)) {
        const hp = r.getPose(localSpace);
        const cand = hp ? evaluateSurface(hp.transform.matrix, cameraPos) : null;
        if (cand) {
          surface = { pos: cand.pos };
          break;
        }
      }
    }

    const cam = renderer.xr.getCamera() as import('three').PerspectiveCamera;
    const canvasRect = canvas?.getBoundingClientRect();
    camState = {
      pos: cameraPos,
      viewInverse: Array.from(cam.matrixWorldInverse.elements),
      projection: Array.from(cam.projectionMatrix.elements),
      viewport: { width: canvasRect?.width ?? window.innerWidth, height: canvasRect?.height ?? window.innerHeight },
    };
    scene.setCamera(cam);
    scene.update(dt, cameraPos);
    hunt?.update({ cam: cameraPos, level: huntFrame.level, inView: inViewOf, helped: huntFrame.helped, nowMs: timeMs, phone: phoneAnchorWorld(camState.viewInverse), reducedMotion: huntFrame.reducedMotion });
    renderer.render(scene.render(), cam);
  }

  function pauseIfHidden(): void {
    if (document.hidden) emit({ type: 'tracking-lost' });
  }

  function preloadModules(): Promise<void> {
    if (loaded) return Promise.resolve();
    loading ??= Promise.all([import('three'), import('./XRScene')]).then(([THREE, mod]) => {
      loaded = { THREE, XRSceneCtor: mod.XRScene };
    });
    return loading;
  }

  return {
    support: (): Promise<ARSupport> => detectARSupport({ isSecureContext: env.isSecureContext, xr: env.xr }),

    preload: preloadModules,

    async start(overlayRoot: HTMLElement): Promise<ScenePort> {
      // 사용자 제스처를 잃지 않도록 requestSession 앞에는 비동기 로딩도, 무거운 초기화도 두지 않는다.
      // 그래서 renderer/장면은 *세션을 받은 뒤에* 만들고, 여기서는 모듈이 준비됐는지만 확인한다.
      if (!loaded) {
        // 부팅 때 미리 읽어 두지만, 아직 끝나지 않았다면 여기서 기다린다. 이 await는 requestSession 앞에 있으므로
        // 제스처를 잃을 위험이 있다 — 그래서 부팅 때의 preload가 실패하면 보호자 화면에 사유가 남게 한다.
        await preloadModules();
      }
      if (!env.xr?.requestSession) throw new Error('WebXR unavailable');
      const { THREE, XRSceneCtor } = loaded!;

      // 세션을 만들 때 쓸 렌더러는 아직 없으므로, ARSessionController가 세션을 연 직후 setup을 호출한다.
      const stopSelect = (e: Event): void => e.preventDefault();
      let created = false;
      const setup = (): RendererLike => {
        canvas = document.createElement('canvas');
        canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:0';
        overlayRoot.prepend(canvas);
        renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, xrCompatible: true } as never);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
        renderer.xr.enabled = true;

        // 중복 XR select 입력 방지: 모든 입력은 overlay의 Pointer Events 한 경로로만 받는다
        overlayRoot.addEventListener('beforexrselect', stopSelect);
        document.addEventListener('visibilitychange', pauseIfHidden);
        overlayCleanup = () => {
          overlayRoot.removeEventListener('beforexrselect', stopSelect);
          document.removeEventListener('visibilitychange', pauseIfHidden);
        };

        scene = new XRSceneCtor(THREE, renderer);
        scene.mount(overlayRoot);
        const texLoader = new THREE.TextureLoader();
        hunt = new HuntRenderer(THREE, scene.render(), async (url) => {
          const hit = textureCache.get(url);
          if (hit) return hit;
          const tex = await texLoader.loadAsync(url);
          textureCache.set(url, tex);
          return tex;
        });
        monitor = new TrackingMonitor((e) => {
          emit({ type: e === 'lost' ? 'tracking-lost' : e === 'recovered' ? 'tracking-recovered' : e === 'fallback-offer' ? 'fallback-offer' : 'discontinuity' });
        });
        flow = new PlacementFlow((e) => emit({ type: e }));
        created = true;
        return renderer as unknown as RendererLike;
      };

      controller = new ARSessionController({
        xr: env.xr as XRSystemLike,
        createRenderer: setup,
        overlayRoot,
        onEnd: () => {
          if (created) overlayCleanup?.();
          overlayCleanup = null;
          hunt?.dispose();
          hunt = null;
          for (const t of textureCache.values()) t.dispose();
          textureCache.clear();
          surface = null;
          camState = null;
          scene?.dispose();
          scene = null;
          renderer?.dispose();
          renderer = null;
          canvas?.remove();
          canvas = null;
          hitSource = null;
          localSpace = null;
          flow = null;
          monitor = null;
          lastFrameMs = 0;
          created = false;
          if (!ending && started) emit({ type: 'ended' }); // 시작된 뒤 사용자 종료가 아닌 종료(OS 등)만 알린다
          started = false;
        },
      });

      // 실패하면(권한 거부 포함) ARSessionController가 onEnd로 canvas·렌더러·리스너를 정리한다.
      const res = await controller.start();
      hitSource = res.hitSource;
      localSpace = res.localSpace;
      flow!.begin(performance.now());
      renderer!.setAnimationLoop(onFrame as XRFrameRequestCallback);
      started = true;
      return scene!;
    },

    confirmPlacement(): boolean {
      if (!flow || !scene) return false;
      const placed = flow.confirm(cameraPos);
      if (!placed) return false;
      scene.place(placed.pos, placed.yaw);
      return true;
    },

    restartPlacement(): void {
      if (!flow || !scene) return;
      scene.unplace();
      flow.restart(performance.now());
    },

    onFrame(cb) {
      frameListeners.add(cb);
      return () => void frameListeners.delete(cb);
    },
    surfaceHit: () => surface,
    cameraState: () => camState,
    setHuntFriends(friends: readonly RenderFriend[]): void {
      hunt?.setFriends(friends);
    },
    setHuntFrame(args): void {
      huntFrame = args;
    },
    markHuntFound(slot: number): void {
      hunt?.markFound(slot);
    },
    moveHuntFriend(slot: number, pos): void {
      hunt?.moveFriend(slot, pos);
    },
    huntEffect(kind, slot): void {
      if (kind === 'burst') hunt?.burst(slot);
      else if (kind === 'reveal') hunt?.reveal(slot);
      else if (kind === 'absorb') hunt?.absorb(slot, camState ? phoneAnchorWorld(camState.viewInverse) : cameraPos);
      else hunt?.bounce(slot);
    },
    showFootprints(to): void {
      hunt?.showFootprints(cameraPos, to);
    },
    clearHunt(): void {
      hunt?.clear();
    },

    async end(): Promise<void> {
      ending = true;
      try {
        await controller?.end();
      } finally {
        ending = false;
        controller = null;
      }
    },

    subscribe(cb): () => void {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
  };
}

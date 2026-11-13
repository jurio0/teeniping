import type { ARRuntime, ARRuntimeEvent, ARSupport } from '../app/ports';
import type { ScenePort } from '../render/ScenePort';
import { detectARSupport, type XRSystemProbe } from './capabilities';
import { evaluateHit } from './placement';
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

  function onFrame(timeMs: number, frame: XRFrame | undefined): void {
    if (!frame || !scene || !localSpace || !renderer) return;
    const dt = Math.min(0.05, lastFrameMs ? (timeMs - lastFrameMs) / 1000 : 0);
    lastFrameMs = timeMs;

    const pose = frame.getViewerPose(localSpace);
    if (!pose) {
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

    const cam = renderer.xr.getCamera() as import('three').PerspectiveCamera;
    scene.setCamera(cam);
    scene.update(dt, cameraPos);
    renderer.render(scene.render(), cam);
  }

  function pauseIfHidden(): void {
    if (document.hidden) emit({ type: 'tracking-lost' });
  }

  return {
    support: (): Promise<ARSupport> => detectARSupport({ isSecureContext: env.isSecureContext, xr: env.xr }),

    preload(): Promise<void> {
      if (loaded) return Promise.resolve();
      loading ??= Promise.all([import('three'), import('./XRScene')]).then(([THREE, mod]) => {
        loaded = { THREE, XRSceneCtor: mod.XRScene };
      });
      return loading;
    },

    async start(overlayRoot: HTMLElement): Promise<ScenePort> {
      // 사용자 제스처를 잃지 않도록 requestSession 앞에 비동기 로딩을 두지 않는다.
      if (!loaded) throw new Error('preload() must finish before start()');
      if (!env.xr?.requestSession) throw new Error('WebXR unavailable');
      const { THREE, XRSceneCtor } = loaded;

      canvas = document.createElement('canvas');
      canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:0';
      overlayRoot.prepend(canvas);
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, xrCompatible: true } as never);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      renderer.xr.enabled = true;

      // 중복 XR select 입력 방지: 모든 입력은 overlay의 Pointer Events 한 경로로만 받는다
      const stopSelect = (e: Event): void => e.preventDefault();
      overlayRoot.addEventListener('beforexrselect', stopSelect);
      document.addEventListener('visibilitychange', pauseIfHidden);
      overlayCleanup = () => {
        overlayRoot.removeEventListener('beforexrselect', stopSelect);
        document.removeEventListener('visibilitychange', pauseIfHidden);
      };

      scene = new XRSceneCtor(THREE, renderer);
      scene.mount(overlayRoot);
      monitor = new TrackingMonitor((e) => {
        emit({ type: e === 'lost' ? 'tracking-lost' : e === 'recovered' ? 'tracking-recovered' : e === 'fallback-offer' ? 'fallback-offer' : 'discontinuity' });
      });
      flow = new PlacementFlow((e) => emit({ type: e }));

      controller = new ARSessionController({
        xr: env.xr as XRSystemLike,
        renderer: renderer as unknown as RendererLike,
        overlayRoot,
        onEnd: () => {
          overlayCleanup?.();
          overlayCleanup = null;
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
          if (!ending && started) emit({ type: 'ended' }); // 시작된 뒤 사용자 종료가 아닌 종료(OS 등)만 알린다
          started = false;
        },
      });

      // 실패하면(권한 거부 포함) ARSessionController가 onEnd로 canvas·렌더러·리스너를 정리한다.
      const res = await controller.start();
      hitSource = res.hitSource;
      localSpace = res.localSpace;
      flow.begin(performance.now());
      renderer.setAnimationLoop(onFrame as XRFrameRequestCallback);
      started = true;
      return scene;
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

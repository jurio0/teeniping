/**
 * WebXR 세션 수명주기 (설계서 9.2, 9.7).
 * 사용자 종료·시스템 종료·예외 정리는 모두 같은 cleanup을 통과하며, cleanup은 멱등적이다.
 */

export interface XRSystemLike {
  requestSession(mode: 'immersive-ar', init: XRSessionInit): Promise<XRSession>;
}

export interface RendererLike {
  xr: {
    enabled: boolean;
    setReferenceSpaceType(type: XRReferenceSpaceType): void;
    setSession(session: XRSession): Promise<void>;
    getReferenceSpace(): XRReferenceSpace | XRSpace | null;
  };
  setAnimationLoop(cb: XRFrameRequestCallback | null): void;
}

export interface SessionResult {
  session: XRSession;
  /** hit-test pose와 장면 렌더링이 함께 쓰는 바로 그 공간 */
  localSpace: XRReferenceSpace;
  hitSource: XRHitTestSource;
}

export class ARSessionController {
  private session: XRSession | null = null;
  private hitSource: XRHitTestSource | null = null;
  private starting = false;
  private cleaned = true;
  private endPromise: Promise<void> | null = null;
  private readonly onSessionEnd = (): void => {
    this.cleanup();
  };

  private renderer: RendererLike | null = null;

  constructor(
    private readonly deps: {
      xr: XRSystemLike;
      /**
       * 세션을 *받은 뒤에* 렌더러(WebGL 컨텍스트)를 만든다. 사용자 클릭 직후에는 requestSession만 부르고
       * 무거운 초기화를 앞에 두지 않기 위해서다. 만들다 실패하면 던지고, 정리는 onEnd가 한다.
       */
      createRenderer: () => RendererLike;
      overlayRoot: HTMLElement;
      /** cleanup이 끝날 때 정확히 한 번 호출된다 */
      onEnd: () => void;
    },
  ) {}

  get active(): boolean {
    return this.session !== null;
  }

  /**
   * 사용자 제스처 안에서 호출해야 한다. requestSession 앞에는 비동기 로딩을 두지 않는다.
   * 어느 단계에서 실패해도 세션을 끝내고 정리한 뒤 reject한다(자동 재권한 요청 없음).
   */
  async start(): Promise<SessionResult> {
    if (this.starting) throw new Error('already starting');
    if (this.session) throw new Error('session already active');
    this.starting = true;
    // 이 시점부터 호출자가 만든 자원(canvas, 렌더러, 리스너)이 있다. 어느 실패 경로든 cleanup이 onEnd를 1번 부른다.
    this.cleaned = false;
    const { xr, overlayRoot } = this.deps;

    // requestSession이 resolve되기 전에는 비동기 작업을 끼워 넣지 않는다.
    const pending = xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test', 'dom-overlay'],
      domOverlay: { root: overlayRoot },
    } as XRSessionInit);

    let session: XRSession | undefined;
    try {
      session = await pending;
      this.session = session;
      session.addEventListener('end', this.onSessionEnd);
      if (!session.domOverlayState) throw new Error('overlay-unavailable');

      const renderer = (this.renderer = this.deps.createRenderer());

      renderer.xr.enabled = true;
      renderer.xr.setReferenceSpaceType('local');
      await renderer.xr.setSession(session);
      const localSpace = renderer.xr.getReferenceSpace() as XRReferenceSpace | null;
      if (!localSpace) throw new Error('reference-space-unavailable');

      const viewerSpace = await session.requestReferenceSpace('viewer');
      const hitSource = await session.requestHitTestSource?.({ space: viewerSpace });
      if (!hitSource) throw new Error('hit-source-unavailable');
      this.hitSource = hitSource;
      return { session, localSpace, hitSource };
    } catch (error) {
      if (session) await this.end().catch(() => {});
      else this.cleanup();
      throw error;
    } finally {
      this.starting = false;
    }
  }

  /** 사용자 종료. 이미 끝났거나 동시에 여러 번 불려도 안전하다. */
  end(): Promise<void> {
    if (!this.session) return this.endPromise ?? Promise.resolve();
    if (this.endPromise) return this.endPromise;
    const s = this.session;
    this.endPromise = (async () => {
      try {
        await s.end();
      } catch {
        /* 이미 끝난 세션 */
      } finally {
        this.cleanup(); // 세션 end 이벤트가 먼저 와도 한 번만 실행된다
        this.endPromise = null;
      }
    })();
    return this.endPromise;
  }

  private cleanup(): void {
    if (this.cleaned) return;
    this.cleaned = true;
    const { onEnd } = this.deps;
    const renderer = this.renderer;
    this.renderer = null;
    try {
      this.hitSource?.cancel();
    } catch {
      /* 무시 */
    }
    this.hitSource = null;
    try {
      this.session?.removeEventListener('end', this.onSessionEnd);
    } catch {
      /* 무시 */
    }
    this.session = null;
    try {
      renderer?.setAnimationLoop(null);
      if (renderer) renderer.xr.enabled = false;
    } catch {
      /* 무시 */
    }
    onEnd();
  }
}

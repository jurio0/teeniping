import type { ARSupport } from '../app/ports';

export interface XRSystemProbe {
  isSessionSupported(mode: string): Promise<boolean>;
}

/**
 * 페이지 진입 때 한 번 검사한다. 결과는 권한 허용이나 필요한 feature(hit-test, dom-overlay) 지원을 보장하지 않는다.
 * 실패해도 throw하지 않고 reason만 돌려주며, 2D는 항상 허용된다.
 */
export async function detectARSupport(env: { isSecureContext: boolean; xr?: XRSystemProbe }): Promise<ARSupport> {
  if (!env.isSecureContext) return { supported: false, reason: 'insecure' };
  if (!env.xr) return { supported: false, reason: 'no-webxr' };
  try {
    return (await env.xr.isSessionSupported('immersive-ar')) ? { supported: true, reason: 'ok' } : { supported: false, reason: 'unsupported' };
  } catch {
    return { supported: false, reason: 'unsupported' };
  }
}

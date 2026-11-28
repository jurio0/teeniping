import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/global.css';
import './styles/screens.css';
import './styles/garden.css';
import { App } from './app/App';
import { createFrameLoop } from './app/frameLoop';
import { GameController } from './app/GameController';
import { AppContext } from './app/store';
import { createAudioService } from './audio/AudioService';
import { exposeDebug } from './debug/exposeDebug';
import type { FakeArHandle } from './debug/fakeArRuntime';
import type { GameContent } from './core/types';
import { createARRuntime } from './xr/ARRuntime';
import { openRepository } from './storage/SaveRepository';

async function start(): Promise<void> {
  const rootEl = document.getElementById('root')!;
  const base = import.meta.env.BASE_URL;
  const res = await fetch(`${base}game-content.json`);
  if (!res.ok) throw new Error(`game-content.json ${res.status}`);
  const content = (await res.json()) as GameContent;
  // 콘텐츠 JSON의 assetUrl은 '/assets/...' 절대경로다. 하위 경로 배포(base != '/')에서는 base를 앞에 붙인다.
  if (base !== '/') {
    for (const a of content.appearances) a.assetUrl = base + a.assetUrl.replace(/^\//, '');
  }

  const audio = createAudioService({
    speechSynthesis: 'speechSynthesis' in window ? window.speechSynthesis : undefined,
    AudioContextCtor: window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext,
  });
  const repo = await openRepository(content);

  // 개발 서버에서만: ?fakear=1 이면 가짜 AR로 숨바꼭질 전체를 데스크톱에서 확인한다.
  // 동적 import라서 프로덕션 번들에는 들어가지 않는다 (import.meta.env.DEV가 false면 이 가지가 제거된다).
  let fakeAr: FakeArHandle | undefined;
  let ar = createARRuntime();
  if (import.meta.env.DEV) {
    const q = new URLSearchParams(location.search);
    if (q.has('fakear') || q.has('noar')) {
      const { createFakeAr } = await import('./debug/fakeArRuntime');
      fakeAr = createFakeAr({ supported: !q.has('noar'), startRejects: q.get('fakear') === 'deny' });
      ar = fakeAr.runtime;
    }
  }

  const controller = new GameController({
    repo,
    content,
    audio,
    ar,
    now: () => Date.now(),
    newId: () => crypto.randomUUID(),
    newSeed: () => (crypto.getRandomValues(new Uint32Array(1))[0] ?? 1) >>> 0,
  });
  await controller.boot();
  exposeDebug(controller, fakeAr);
  document.addEventListener('visibilitychange', () => controller.setDocumentHidden(document.hidden));
  const loop = createFrameLoop({ tick: (dt) => controller.tick(dt), onError: (e) => console.error(e) });
  loop.start();
  // AR 세션 중에는 창의 rAF가 멈출 수 있어 XR 프레임도 같은 시계를 굴린다(경과 시간은 한 번만 쌓인다)
  ar.onFrame?.((t) => loop.pulse(t));

  createRoot(rootEl).render(
    <AppContext.Provider value={{ controller, content, audio, getOverlayRoot: () => rootEl }}>
      <App />
    </AppContext.Provider>,
  );
}

start().catch((err) => {
  // 아이 화면에 기술 오류를 보이지 않는다. 콘솔에만 남긴다.
  console.error(err);
  document.getElementById('root')!.textContent = '잠깐만 기다려 줘!';
});

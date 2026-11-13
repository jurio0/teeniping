import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/global.css';
import './styles/screens.css';
import { App } from './app/App';
import { createFrameLoop } from './app/frameLoop';
import { GameController } from './app/GameController';
import { AppContext } from './app/store';
import { createAudioService } from './audio/AudioService';
import { exposeDebug } from './debug/exposeDebug';
import type { GameContent } from './core/types';
import { createARRuntime } from './xr/ARRuntime';
import { openRepository } from './storage/SaveRepository';

async function start(): Promise<void> {
  const rootEl = document.getElementById('root')!;
  const res = await fetch('/game-content.json');
  if (!res.ok) throw new Error(`game-content.json ${res.status}`);
  const content = (await res.json()) as GameContent;

  const audio = createAudioService({
    speechSynthesis: 'speechSynthesis' in window ? window.speechSynthesis : undefined,
    AudioContextCtor: window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext,
  });
  const repo = await openRepository(content);
  const controller = new GameController({
    repo,
    content,
    audio,
    ar: createARRuntime(),
    now: () => Date.now(),
    newId: () => crypto.randomUUID(),
    newSeed: () => (crypto.getRandomValues(new Uint32Array(1))[0] ?? 1) >>> 0,
  });
  await controller.boot();
  exposeDebug(controller);
  document.addEventListener('visibilitychange', () => controller.setDocumentHidden(document.hidden));
  createFrameLoop({ tick: (dt) => controller.tick(dt), onError: (e) => console.error(e) }).start();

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

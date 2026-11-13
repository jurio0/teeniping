import { createContext, useContext, useSyncExternalStore } from 'react';
import type { GameController, UiState } from './GameController';
import type { GameContent } from '../core/types';
import type { AudioService } from '../audio/AudioService';

export interface AppContextValue {
  controller: GameController;
  content: GameContent;
  audio: AudioService;
  /** WebXR DOM Overlay의 루트가 되는 앱 컨테이너 */
  getOverlayRoot: () => HTMLElement;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const v = useContext(AppContext);
  if (!v) throw new Error('AppContext missing');
  return v;
}

export function useUi(): UiState {
  const { controller } = useApp();
  return useSyncExternalStore(
    (cb) => controller.subscribe(cb),
    () => controller.getState(),
  );
}

/** 보호자 확인(최초 1회). 저장 데이터가 아닌 이 기기의 편의 값이라 localStorage를 쓰고, 막혀 있으면 매번 묻는다. */
export const guardianConfirm = {
  get(): boolean {
    try {
      return localStorage.getItem('tp-guardian-ok') === '1';
    } catch {
      return false;
    }
  },
  set(): void {
    try {
      localStorage.setItem('tp-guardian-ok', '1');
    } catch {
      /* 저장할 수 없으면 다음에도 묻는다 */
    }
  },
};

import type { GameMode } from './types';

export type Phase =
  | 'BOOT'
  | 'HOME'
  | 'GARDEN'
  | 'COLLECTION'
  | 'PHONE_STYLE'
  | 'REWARD_CHOICE'
  | 'PAUSED'
  // 숨바꼭질 (설계서 6.1)
  | 'HUNT_HIDING'
  | 'HUNT_SEEKING'
  | 'HUNT_ENCOUNTER'
  | 'HUNT_DONE';

export type PauseReason = 'tracking' | 'hidden' | 'inactive' | 'break' | 'user' | 'save-failed';

export interface AppState {
  phase: Phase;
  mode: GameMode | null;
  /** PAUSED일 때 돌아갈 상태 */
  returnState: AppState | null;
  pauseReason: PauseReason | null;
}

export type AppEvent =
  | { type: 'BOOT_OK' }
  | { type: 'OPEN_GARDEN' }
  | { type: 'GO_HOME' }
  | { type: 'OPEN_COLLECTION' }
  | { type: 'CLOSE_COLLECTION' }
  | { type: 'OPEN_PHONE_STYLE' }
  | { type: 'CLOSE_PHONE_STYLE' }
  | { type: 'QUIT' }
  /** 부팅 직후 받지 않은 선물이 남아 있을 때 선물 선택으로 이어간다 */
  | { type: 'OPEN_REWARD' }
  | { type: 'REWARD_CHOSEN' }
  | { type: 'FINISH_SHOWN'; hasPendingReward: boolean }
  | { type: 'PAUSE'; reason: PauseReason }
  | { type: 'RESUME'; needsPlacement: boolean }
  | { type: 'HUNT_START' }
  | { type: 'HUNT_SEEK' }
  | { type: 'HUNT_ENCOUNTER' }
  | { type: 'HUNT_BACK_TO_SEEK' }
  | { type: 'HUNT_REHIDE' }
  | { type: 'HUNT_DONE' };

export const initialAppState: AppState = { phase: 'BOOT', mode: null, returnState: null, pauseReason: null };

/** 일시정지할 수 있는 '놀이 중' 상태 */
const PAUSABLE: ReadonlySet<Phase> = new Set(['HUNT_HIDING', 'HUNT_SEEKING', 'HUNT_ENCOUNTER']);

const to = (s: AppState, phase: Phase, extra: Partial<AppState> = {}): AppState => ({ ...s, phase, ...extra });
const home: AppState = { ...initialAppState, phase: 'HOME' };

/** 전이 표. 순수 함수. 표에 없는 전이는 상태를 그대로 반환한다. */
export function reduce(s: AppState, e: AppEvent): AppState {
  // 어느 상태든 사용자 종료는 홈으로 (진행 저장과 XR 종료는 컨트롤러가 먼저 수행)
  if (e.type === 'QUIT') return s.phase === 'BOOT' ? s : { ...home };

  if (s.phase === 'PAUSED') {
    switch (e.type) {
      case 'PAUSE':
        return { ...s, pauseReason: e.reason };
      case 'RESUME':
        return s.returnState ?? s;
      default:
        return s;
    }
  }

  switch (e.type) {
    case 'BOOT_OK':
      return s.phase === 'BOOT' ? to(s, 'HOME') : s;
    case 'OPEN_GARDEN':
      return s.phase === 'HOME' ? to(s, 'GARDEN') : s;
    case 'OPEN_COLLECTION':
      return s.phase === 'HOME' ? to(s, 'COLLECTION') : s;
    case 'CLOSE_COLLECTION':
      return s.phase === 'COLLECTION' ? { ...home } : s;
    case 'OPEN_PHONE_STYLE':
      return s.phase === 'HOME' ? to(s, 'PHONE_STYLE') : s;
    case 'CLOSE_PHONE_STYLE':
      return s.phase === 'PHONE_STYLE' ? { ...home } : s;
    case 'GO_HOME':
      return s.phase === 'GARDEN' ? { ...home } : s;
    case 'OPEN_REWARD':
      return s.phase === 'HOME' || s.phase === 'GARDEN' ? to(s, 'REWARD_CHOICE') : s;
    case 'REWARD_CHOSEN':
      return s.phase === 'REWARD_CHOICE' ? to(s, 'GARDEN') : s;
    case 'HUNT_START':
      // 받지 않은 선물(REWARD_CHOICE)이 있으면 새 판보다 먼저 고르게 한다
      return s.phase === 'HOME' || s.phase === 'GARDEN' ? to(s, 'HUNT_HIDING', { mode: 'ar' }) : s;
    case 'HUNT_SEEK':
      return s.phase === 'HUNT_HIDING' ? to(s, 'HUNT_SEEKING') : s;
    case 'HUNT_ENCOUNTER':
      return s.phase === 'HUNT_SEEKING' ? to(s, 'HUNT_ENCOUNTER') : s;
    case 'HUNT_BACK_TO_SEEK':
      return s.phase === 'HUNT_ENCOUNTER' ? to(s, 'HUNT_SEEKING') : s;
    case 'HUNT_REHIDE':
      return PAUSABLE.has(s.phase) ? to(s, 'HUNT_HIDING') : s;
    case 'HUNT_DONE':
      return s.phase === 'HUNT_SEEKING' || s.phase === 'HUNT_ENCOUNTER' ? to(s, 'HUNT_DONE') : s;
    case 'FINISH_SHOWN':
      if (s.phase !== 'HUNT_DONE') return s;
      return to(s, e.hasPendingReward ? 'REWARD_CHOICE' : 'GARDEN', { mode: null });
    case 'PAUSE':
      return PAUSABLE.has(s.phase) ? to(s, 'PAUSED', { returnState: s, pauseReason: e.reason }) : s;
    case 'RESUME':
      return s;
  }
}

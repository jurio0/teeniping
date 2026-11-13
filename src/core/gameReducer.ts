import type { GameMode } from './types';

export type Phase =
  | 'BOOT' | 'HOME' | 'ADVENTURE_SELECT' | 'MODE_SELECT' | 'AR_REQUEST' | 'AR_PLACEMENT' | 'TWO_D_READY'
  | 'INTRO' | 'FIND' | 'REQUEST' | 'CAPTURE' | 'FRIEND_CARD' | 'ADVENTURE_COMPLETE' | 'REWARD_CHOICE' | 'GARDEN' | 'PAUSED'
  // 숨바꼭질 (설계서 6.1)
  | 'HUNT_HIDING' | 'HUNT_SEEKING' | 'HUNT_ENCOUNTER' | 'HUNT_DONE';

export type PauseReason = 'tracking' | 'hidden' | 'inactive' | 'break' | 'user' | 'save-failed';

export interface AppState {
  phase: Phase;
  mode: GameMode | null;
  /** PAUSED일 때 돌아갈 상태 */
  returnState: AppState | null;
  pauseReason: PauseReason | null;
  /** 저장된 run을 이어서 하는 중인가 (2D는 INTRO를 건너뛰고 FIND로) */
  resumeIsMidRun: boolean;
}

export type AppEvent =
  | { type: 'BOOT_OK' }
  | { type: 'OPEN_ADVENTURES' }
  | { type: 'CONFIRM_ADVENTURE'; resumeMidRun: boolean }
  | { type: 'START_AR' }
  | { type: 'AR_READY' }
  | { type: 'AR_FAILED' }
  | { type: 'START_2D' }
  | { type: 'PLACED'; restoreTo: Phase | null }
  | { type: 'START_TAP' }
  | { type: 'FOUND' }
  | { type: 'REQUEST_DONE' }
  | { type: 'CAUGHT' }
  | { type: 'NEXT_FRIEND'; remaining: number }
  | { type: 'FINISH_SHOWN'; hasPendingReward: boolean }
  | { type: 'REWARD_CHOSEN' }
  | { type: 'PAUSE'; reason: PauseReason }
  | { type: 'RESUME'; needsPlacement: boolean }
  | { type: 'GO_HOME' }
  | { type: 'QUIT' }
  | { type: 'OPEN_GARDEN' }
  /** 부팅 직후 받지 않은 선물이 남아 있을 때 선물 선택으로 이어간다 */
  | { type: 'OPEN_REWARD' }
  // 숨바꼭질
  | { type: 'HUNT_START' }
  | { type: 'HUNT_SEEK' }
  | { type: 'HUNT_ENCOUNTER' }
  | { type: 'HUNT_BACK_TO_SEEK' }
  | { type: 'HUNT_REHIDE' }
  | { type: 'HUNT_DONE' };

export const initialAppState: AppState = { phase: 'BOOT', mode: null, returnState: null, pauseReason: null, resumeIsMidRun: false };

/** 일시정지할 수 있는 '놀이 중' 상태 */
const PAUSABLE: ReadonlySet<Phase> = new Set(['AR_PLACEMENT', 'INTRO', 'FIND', 'REQUEST', 'CAPTURE', 'FRIEND_CARD', 'HUNT_HIDING', 'HUNT_SEEKING', 'HUNT_ENCOUNTER']);

const to = (s: AppState, phase: Phase, extra: Partial<AppState> = {}): AppState => ({ ...s, phase, ...extra });
const home: AppState = { ...initialAppState, phase: 'HOME' };

/** 11.1 전이 표. 순수 함수. 표에 없는 전이는 상태를 그대로 반환한다. */
export function reduce(s: AppState, e: AppEvent): AppState {
  // 어느 상태든 사용자 종료는 홈으로 (진행 저장과 XR 종료는 컨트롤러가 먼저 수행)
  if (e.type === 'QUIT') return s.phase === 'BOOT' ? s : { ...home };

  if (s.phase === 'PAUSED') {
    switch (e.type) {
      case 'PAUSE':
        return { ...s, pauseReason: e.reason };
      case 'RESUME': {
        const back = s.returnState;
        if (!back) return s;
        return e.needsPlacement ? to(back, 'AR_PLACEMENT', { returnState: null, pauseReason: null }) : back;
      }
      case 'START_2D': {
        // AR → 2D 전환: 같은 논리 단계를 유지한 채 무대 좌표만 새로 구성한다.
        const back = s.returnState;
        if (!back) return s;
        const target: Phase = back.phase === 'AR_PLACEMENT' ? (back.resumeIsMidRun ? 'FIND' : 'INTRO') : back.phase;
        return { ...back, phase: target, mode: 'flat', pauseReason: null, returnState: null };
      }
      default:
        return s;
    }
  }

  switch (e.type) {
    case 'BOOT_OK':
      return s.phase === 'BOOT' ? to(s, 'HOME') : s;
    case 'OPEN_ADVENTURES':
      return s.phase === 'HOME' || s.phase === 'GARDEN' ? to(s, 'ADVENTURE_SELECT') : s;
    case 'OPEN_GARDEN':
      return s.phase === 'HOME' ? to(s, 'GARDEN') : s;
    case 'GO_HOME':
      return s.phase === 'GARDEN' || s.phase === 'ADVENTURE_SELECT' || s.phase === 'MODE_SELECT' ? { ...home } : s;
    case 'CONFIRM_ADVENTURE':
      return s.phase === 'ADVENTURE_SELECT' ? to(s, 'MODE_SELECT', { resumeIsMidRun: e.resumeMidRun }) : s;
    case 'START_AR':
      return s.phase === 'MODE_SELECT' ? to(s, 'AR_REQUEST', { mode: 'ar' }) : s;
    case 'AR_READY':
      return s.phase === 'AR_REQUEST' ? to(s, 'AR_PLACEMENT') : s;
    case 'AR_FAILED':
      return s.phase === 'AR_REQUEST' ? to(s, 'MODE_SELECT', { mode: null }) : s;
    case 'START_2D':
      // 모드 선택에서 시작하거나, AR 배치를 기다리다 2D로 전환할 때
      if (s.phase !== 'MODE_SELECT' && s.phase !== 'AR_PLACEMENT' && s.phase !== 'AR_REQUEST') return s;
      return to(s, s.resumeIsMidRun ? 'FIND' : 'INTRO', { mode: 'flat' });
    case 'OPEN_REWARD':
      return s.phase === 'HOME' || s.phase === 'GARDEN' ? to(s, 'REWARD_CHOICE') : s;
    case 'PLACED':
      if (s.phase !== 'AR_PLACEMENT') return s;
      return to(s, e.restoreTo ?? (s.resumeIsMidRun ? 'FIND' : 'INTRO'));
    case 'START_TAP':
      return s.phase === 'INTRO' ? to(s, 'FIND') : s;
    case 'FOUND':
      return s.phase === 'FIND' ? to(s, 'REQUEST') : s;
    case 'REQUEST_DONE':
      return s.phase === 'REQUEST' ? to(s, 'CAPTURE') : s;
    case 'CAUGHT':
      return s.phase === 'CAPTURE' ? to(s, 'FRIEND_CARD') : s;
    case 'NEXT_FRIEND':
      if (s.phase !== 'FRIEND_CARD') return s;
      return to(s, e.remaining > 0 ? 'FIND' : 'ADVENTURE_COMPLETE');
    case 'HUNT_START':
      // 받지 않은 선물(REWARD_CHOICE)이 있으면 새 판보다 먼저 고르게 한다
      return s.phase === 'HOME' || s.phase === 'GARDEN' || s.phase === 'ADVENTURE_SELECT' ? to(s, 'HUNT_HIDING', { mode: 'ar', resumeIsMidRun: false }) : s;
    case 'HUNT_SEEK':
      return s.phase === 'HUNT_HIDING' ? to(s, 'HUNT_SEEKING') : s;
    case 'HUNT_ENCOUNTER':
      return s.phase === 'HUNT_SEEKING' ? to(s, 'HUNT_ENCOUNTER') : s;
    case 'HUNT_BACK_TO_SEEK':
      return s.phase === 'HUNT_ENCOUNTER' ? to(s, 'HUNT_SEEKING') : s;
    case 'HUNT_REHIDE':
      return s.phase === 'HUNT_SEEKING' || s.phase === 'HUNT_HIDING' || s.phase === 'HUNT_ENCOUNTER' ? to(s, 'HUNT_HIDING') : s;
    case 'HUNT_DONE':
      return s.phase === 'HUNT_SEEKING' || s.phase === 'HUNT_ENCOUNTER' ? to(s, 'HUNT_DONE') : s;
    case 'FINISH_SHOWN':
      if (s.phase !== 'ADVENTURE_COMPLETE' && s.phase !== 'HUNT_DONE') return s;
      return to(s, e.hasPendingReward ? 'REWARD_CHOICE' : 'GARDEN', { mode: null });
    case 'REWARD_CHOSEN':
      return s.phase === 'REWARD_CHOICE' ? to(s, 'GARDEN') : s;
    case 'PAUSE':
      return PAUSABLE.has(s.phase) ? to(s, 'PAUSED', { returnState: s, pauseReason: e.reason }) : s;
    case 'RESUME':
      return s;
  }
}

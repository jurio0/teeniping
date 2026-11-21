import { arrowFor, type ArrowPlacement } from '../core/hunt/arrow';
import type { CatchView } from '../core/catch';
import { HUNT_COUNT, HUNT_LEVELS } from '../core/hunt/config';
import { createHunt, type HuntSession } from '../core/hunt/hunt';
import type { HuntLevel, V3 } from '../core/hunt/types';
import { projectNdc } from '../xr/projection';
import type { SaveV1 } from '../core/types';

/** 화면(UI)이 읽는 사냥 상태. 순수 데이터라 React/Three 없이 테스트할 수 있다 */
export interface HuntUiView {
  level: HuntLevel;
  /** 상단 5칸: 찾은 친구는 characterId, 못 찾은 칸은 null(물음표) */
  slots: (string | null)[];
  foundCount: number;
  /** 지금 숨겨 둔 수 / 이번에 숨겨야 할 수 (이어하기는 남은 수) */
  hiddenCount: number;
  totalToHide: number;
  /** 숨기기 안내 (단계별). 앱이 막지 않는다 */
  levelHint: string;
  /** 거절·안내 한 줄 ("조금 떨어진 곳에 숨겨 주세요" 등). 벌이 아니다 */
  message: string | null;
  feedback: 'found' | 'too-far' | 'not-visible' | null;
  /** 가장 가까운 못 찾은 친구에게 준 도움 단계 (0~2) */
  helpedNearest: 0 | 1 | 2;
  /** 분홍 고리가 표면에 닿아 있는가 (숨기기 버튼 활성) */
  surfaceReady: boolean;
  /** 숨기는 중이 아니라 찾는 중에 보일 방향 화살표 */
  arrow: ArrowPlacement | null;
  /** 만남 단계. 새 캐치는 'catch'(드러난 친구를 붙잡는 중)뿐이다. 'request'/'capture'는 옛 흐름(코드는 남아 있다)의 이름 */
  encounterStage: 'request' | 'capture' | 'reveal' | 'catch' | null;
  /** 쥬얼스타폰의 종 상태 (찾는 동안 매 프레임 갱신) */
  phone: PhoneView;
  /** 붙잡는 중인 친구. 붙잡는 단계가 아니면 null */
  catch: { slot: number; view: CatchView } | null;
  /** 연속으로 붙잡기에 실패한 횟수 (성공하면 0). 저장하지 않는다 */
  failStreak: number;
  /** 한 판 안에서 실패 없이 연속으로 잡은 수 (실패하면 0). 저장하지 않는다 */
  streak: number;
  /** 추적이 크게 어긋나 "다시 숨기기"를 제안해야 하는가 */
  offerRehide: boolean;
  canStartSeeking: boolean;
}

/** 쥬얼스타폰 종 상태 */
export interface PhoneView {
  /** 0..1. 가장 가까운 못 찾은 친구까지의 거리로 정해진다. 0이면 조용하다 */
  strength: number;
  /** 종이 울리는 빈도(Hz). 0이면 조용하다 */
  hz: number;
  /** 종이 울릴 때마다 1씩 올라간다 (화면이 울림 애니메이션을 다시 시작하는 열쇠) */
  ringId: number;
  /** 지금 그림자가 월드에 보이는(감지 반경 안 + 시야 안) 친구들의 slot */
  shadowSlots: number[];
  /** 가장 가까운 못 찾은 친구의 slot. 없으면 null */
  nearestSlot: number | null;
  /** 실패 없이 5연속으로 잡았을 때 폰이 화려하게 반짝인다(칭찬이고 보상은 없다) */
  sparkle: boolean;
}

export const MSG = {
  noSurface: '바닥이나 탁자를 비춰 주세요',
  bell: '종을 끌어다 그림자에 놓아 봐!',
  tooClose: '조금 떨어진 곳에 숨겨 주세요',
  tooFar: '더 가까이 가 볼까?',
} as const;

export const emptyUi = (level: HuntLevel): HuntUiView => ({
  level, slots: Array(HUNT_COUNT).fill(null), foundCount: 0, hiddenCount: 0, totalToHide: HUNT_COUNT, levelHint: HUNT_LEVELS[level].hint,
  message: null, feedback: null, helpedNearest: 0, surfaceReady: false, arrow: null, encounterStage: null, offerRehide: false, canStartSeeking: false,
  phone: { strength: 0, hz: 0, ringId: 0, shadowSlots: [], nearestSlot: null, sparkle: false }, catch: null, failStreak: 0, streak: 0,
});

/**
 * 저장된 판(activeRun)과 세션에서 새 HuntSession을 만든다.
 * 이어하기는 못 찾은 슬롯의 친구만 원래 slot 번호를 유지한 채 다시 숨긴다.
 */
export function sessionForRun(level: HuntLevel, run: NonNullable<SaveV1['activeRun']>): HuntSession {
  const remaining = run.slots.map((s, i) => ({ s, i })).filter(({ i }) => !run.completedSlots.includes(i));
  return createHunt(
    level,
    remaining.map(({ s }) => s.characterId),
    run.completedSlots,
    remaining.map(({ i }) => i),
  );
}

/** 상단 5칸: 저장된 판의 찾은 슬롯만 친구 id, 나머지는 null */
export function slotsForRun(run: NonNullable<SaveV1['activeRun']> | null): (string | null)[] {
  const out: (string | null)[] = Array(HUNT_COUNT).fill(null);
  if (!run) return out;
  run.completedSlots.forEach((i) => {
    if (i < HUNT_COUNT) out[i] = run.slots[i]?.characterId ?? null;
  });
  return out;
}

/** 가장 가까운 못 찾은 친구 */
export function nearestUnfound(s: HuntSession, cam: V3): { slot: number; dist: number; pos: V3 } | null {
  let best: { slot: number; dist: number; pos: V3 } | null = null;
  for (const f of s.friends) {
    if (f.found) continue;
    const d = Math.hypot(f.pos[0] - cam[0], f.pos[1] - cam[1], f.pos[2] - cam[2]);
    if (!best || d < best.dist) best = { slot: f.slot, dist: d, pos: f.pos };
  }
  return best;
}

/**
 * 찾는 동안의 방향 화살표. 가장 가까운 못 찾은 친구가 시야 안이면 없고(1단계는 항상 켠다),
 * 시야 밖이면 가장자리에 보인다. 2단계 이상은 도움을 받은 친구에게만 켠다.
 */
export function arrowForSession(
  s: HuntSession,
  cam: { pos: V3; viewInverse: number[]; projection: number[]; viewport: { width: number; height: number } } | null,
): ArrowPlacement | null {
  if (!cam || s.phase !== 'SEEKING') return null;
  const near = nearestUnfound(s, cam.pos);
  if (!near) return null;
  const wanted = HUNT_LEVELS[s.level].alwaysArrow || (s.helpLevel[near.slot] ?? 0) >= 1;
  if (!wanted) return null;
  const n = projectNdc([near.pos[0], near.pos[1] + 0.09, near.pos[2]], cam.viewInverse, cam.projection);
  const a = arrowFor({ ndc: n, behind: n.behind, distM: near.dist, viewport: cam.viewport });
  return a.show ? a : null;
}

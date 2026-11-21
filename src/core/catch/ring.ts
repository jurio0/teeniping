import { CATCH } from './config';

const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
/** 이보다 가까우면 세기가 최대다 (m) */
const NEAR_M = 0.3;

/**
 * 가장 가까운 숨은 친구까지의 거리 → 종소리 세기(0..1). ringM 이상이면 0, NEAR_M 이하면 1, 사이는 부드럽게 단조 증가.
 * 이상한 입력(NaN, 음수, 무한대, 반경이 0 이하)은 0 — 종이 이유 없이 울리지 않게 한다.
 */
export function ringStrength(distM: number, ringM: number): number {
  if (!Number.isFinite(distM) || distM < 0 || !Number.isFinite(ringM) || ringM <= NEAR_M) return 0;
  if (distM >= ringM) return 0;
  if (distM <= NEAR_M) return 1;
  const t = (ringM - distM) / (ringM - NEAR_M); // 0(멀다)..1(가깝다)
  return clamp01(t * t);
}

export interface BellCue {
  /** 울리는 빈도 (Hz). 0이면 조용하다 */
  hz: number;
  /** 종 그림 크기 배율 (1 = 기본) */
  scale: number;
  /** 종이 좌우로 흔들리는 각도 (도) */
  shakeDeg: number;
  /** 종소리 높이 (Hz). 0이면 소리 없음 */
  pitchHz: number;
  /** 진동 길이 (ms). 0이면 진동 없음 */
  vibrateMs: number;
}

/** 세기 → 울림의 모양. 모든 값이 세기에 따라 단조 증가한다. 세기 0이면 완전히 조용하다 */
export function bellCue(strength: number): BellCue {
  const s = clamp01(strength);
  if (s === 0) return { hz: 0, scale: 1, shakeDeg: 0, pitchHz: 0, vibrateMs: 0 };
  return {
    hz: CATCH.ringMinHz + (CATCH.ringMaxHz - CATCH.ringMinHz) * s,
    scale: 1 + 0.35 * s,
    shakeDeg: 6 + 22 * s,
    pitchHz: 660 + 440 * s,
    vibrateMs: Math.round(20 + 100 * s),
  };
}

/** 울림 박자 시계. advance가 true를 주면 이번에 종이 한 번 울릴 때다 */
export function createBellClock(): { advance(dtMs: number, hz: number): boolean } {
  let acc = 0;
  return {
    advance(dtMs, hz) {
      if (!Number.isFinite(hz) || hz <= 0) {
        acc = 0; // 조용해지면 쌓인 시간을 비운다(다시 울릴 때 곧바로 울리지 않는다)
        return false;
      }
      if (!Number.isFinite(dtMs) || dtMs <= 0) return false;
      acc += dtMs;
      const period = 1000 / hz;
      if (acc < period) return false;
      acc = acc % period; // 긴 프레임에도 한 번만 울린다
      return true;
    },
  };
}

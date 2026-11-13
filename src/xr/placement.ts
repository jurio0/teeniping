import { GAME_CONFIG } from '../core/config';
import { HUNT_GEOMETRY } from '../core/hunt/config';

type V3 = [number, number, number];

export interface HitCandidate {
  pos: V3;
  normal: V3;
  dist: number;
}

const MIN_UP_DOT = Math.cos((20 * Math.PI) / 180);
const [MIN_DIST, MAX_DIST] = GAME_CONFIG.placementDistanceM;
const MAX_NORMAL_DRIFT = Math.cos((10 * Math.PI) / 180);

const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * hit-test 결과(열 우선 4x4)를 배치 후보로 판정한다.
 * 로컬 +Y(열 1)의 월드 방향이 월드 up과 cos(20°) 이상이어야 하고(벽·천장 제외),
 * 카메라와 0.6~1.5m 이내여야 한다. 안전한 빈 공간 여부는 보장하지 않는다.
 */
export function evaluateHit(m: ArrayLike<number>, cameraPos: V3): HitCandidate | null {
  if (m.length < 16) return null;
  for (let i = 0; i < 16; i++) if (!Number.isFinite(m[i]!)) return null;
  const len = Math.hypot(m[4]!, m[5]!, m[6]!);
  if (len === 0) return null;
  const normal: V3 = [m[4]! / len, m[5]! / len, m[6]! / len];
  if (normal[1] < MIN_UP_DOT) return null;
  const pos: V3 = [m[12]!, m[13]!, m[14]!];
  const dist = Math.hypot(pos[0] - cameraPos[0], pos[1] - cameraPos[1], pos[2] - cameraPos[2]);
  if (dist < MIN_DIST - 1e-9 || dist > MAX_DIST + 1e-9) return null;
  return { pos, normal, dist };
}

const HIDE_MIN_DIST_M = 0.3;
const HIDE_MAX_DIST_M = 4;

/**
 * 숨기기용 표면 판정. 배치(evaluateHit, 0.6~1.5m, 20°)보다 넓다: 방 안 어디든 걸어 다니며 숨기므로
 * 0.3~4m, 기울기 25° 이하의 윗면이면 된다. 숨는 높이는 검사하지 않는다(hit-test는 바닥 기준을 주지 않는다).
 */
export function evaluateSurface(m: ArrayLike<number>, cameraPos: V3): HitCandidate | null {
  if (m.length < 16) return null;
  for (let i = 0; i < 16; i++) if (!Number.isFinite(m[i]!)) return null;
  const len = Math.hypot(m[4]!, m[5]!, m[6]!);
  if (len === 0) return null;
  const normal: V3 = [m[4]! / len, m[5]! / len, m[6]! / len];
  if (normal[1] < HUNT_GEOMETRY.surfaceMinUpDot) return null;
  const pos: V3 = [m[12]!, m[13]!, m[14]!];
  const dist = Math.hypot(pos[0] - cameraPos[0], pos[1] - cameraPos[1], pos[2] - cameraPos[2]);
  if (dist < HIDE_MIN_DIST_M - 1e-9 || dist > HIDE_MAX_DIST_M + 1e-9) return null;
  return { pos, normal, dist };
}

/**
 * 최근 400ms 동안 위치 편차 5cm 이하, 법선 변화 10° 이하인 후보만 '안정'으로 본다.
 * 표시만 평활하고, 확정에는 이 안정 후보를 쓴다.
 */
export class StabilityTracker {
  private samples: { t: number; c: HitCandidate }[] = [];
  private latestStable: HitCandidate | null = null;

  push(tMs: number, c: HitCandidate | null): void {
    if (!c) {
      this.samples = [];
      this.latestStable = null;
      return;
    }
    this.samples.push({ t: tMs, c });
    const windowStart = tMs - GAME_CONFIG.placementStableMs;
    while (this.samples.length > 1 && this.samples[1]!.t <= windowStart) this.samples.shift();

    const spansWindow = this.samples[0]!.t <= windowStart;
    if (!spansWindow) {
      this.latestStable = null;
      return;
    }
    const first = this.samples[0]!.c;
    const ok = this.samples.every(({ c: s }) => {
      const jitter = Math.hypot(s.pos[0] - first.pos[0], s.pos[1] - first.pos[1], s.pos[2] - first.pos[2]);
      return jitter <= GAME_CONFIG.placementJitterM + 1e-9 && dot(s.normal, first.normal) >= MAX_NORMAL_DRIFT - 1e-9;
    });
    this.latestStable = ok ? c : null;
  }

  stable(): HitCandidate | null {
    return this.latestStable;
  }

  reset(): void {
    this.samples = [];
    this.latestStable = null;
  }
}

/** 무대가 카메라를 향하도록 하는 yaw(수평 회전만). pitch는 복사하지 않아 캐릭터가 눕지 않는다. */
export function yawToward(stagePos: V3, cameraPos: V3): number {
  const dx = cameraPos[0] - stagePos[0];
  const dz = cameraPos[2] - stagePos[2];
  if (Math.hypot(dx, dz) < 1e-6) return 0;
  return Math.atan2(dx, dz);
}

/** 배치가 오래 걸릴 때의 보호자 보조 안내: 8초 후 힌트, 15초 후 2D 제안(강제 전환은 하지 않는다) */
export function placementGuidance(elapsedMs: number): 'none' | 'hint' | 'offer-2d' {
  if (elapsedMs >= 15000) return 'offer-2d';
  if (elapsedMs >= 8000) return 'hint';
  return 'none';
}

import { mulberry32 } from '../rng';
import type { V3 } from '../hunt/types';
import type { SourceGrade } from '../types';
import { CATCH, type CatchAttempt } from './config';

export interface CatchView {
  /** 티니핑의 월드 위치 (자리 반경 안, 높이는 자리와 같다) */
  pos: V3;
  touches: number;
  needed: number;
  secondsLeft: number;
  /** 이번 시도의 전체 시간(초). 시간 링의 분모 */
  totalSeconds: number;
  status: 'catching' | 'caught' | 'escaped';
  /** 도와줘로 느려져 있는가 */
  slowed: boolean;
}

export interface CatchSession {
  view(): CatchView;
  /** 티니핑을 한 번 눌렀다. 진행 +1, 간격을 두고 누르면 뛴다 */
  touch(): void;
  /** 시간이 흘렀다. 시간이 다 되면 도망간다(벌은 없다) */
  tick(dtMs: number): void;
  /** 도와줘: helpSlowMs 동안 느려진다 */
  slow(): void;
}

/** 연속 실패 횟수에 따른 다음 시도 설정. 연속 두 번 실패하면 쉬워지기 시작한다. 이상한 값은 처음 설정으로 */
export function nextAttempt(failStreak: number): CatchAttempt {
  const i = Number.isFinite(failStreak) && failStreak >= 0 ? Math.min(Math.floor(failStreak), CATCH.attempts.length - 1) : 0;
  const a = CATCH.attempts[i]!;
  return { touches: a.touches, seconds: a.seconds };
}

/**
 * 붙잡기 한 번. 티니핑이 자리 근처를 천천히 떠돌고(등급이 높을수록 빠르다), 터치할 때마다 한 번 뛴다.
 * 순수하고 결정적이다(같은 seed와 같은 입력이면 같은 궤적).
 */
export function createCatchSession(p: { anchor: V3; grade: SourceGrade; seed: number; attempt: CatchAttempt }): CatchSession {
  const rng = mulberry32(p.seed);
  const [ax, ay, az] = p.anchor;
  const speed = CATCH.speedMps[p.grade] ?? CATCH.speedMps['일반'];
  let x = 0, z = 0; // 자리 기준 상대 위치
  let heading = rng() * Math.PI * 2;
  let touches = 0;
  let msLeft = p.attempt.seconds * 1000;
  let status: CatchView['status'] = 'catching';
  let sinceTouchMs = Infinity;
  let slowMs = 0;

  /** 반경을 넘으면 안쪽으로 되돌린다 */
  const clampToRadius = (): void => {
    const d = Math.hypot(x, z);
    if (d > CATCH.wanderRadiusM) {
      x = (x / d) * CATCH.wanderRadiusM;
      z = (z / d) * CATCH.wanderRadiusM;
    }
  };

  return {
    view: () => ({
      pos: [ax + x, ay, az + z],
      touches,
      needed: p.attempt.touches,
      secondsLeft: Math.max(0, msLeft / 1000),
      totalSeconds: p.attempt.seconds,
      status,
      slowed: slowMs > 0,
    }),
    touch() {
      if (status !== 'catching') return;
      touches += 1;
      if (touches >= p.attempt.touches) {
        status = 'caught';
        return;
      }
      if (sinceTouchMs >= CATCH.hopMinGapMs) {
        // 안쪽(자리 쪽)으로 치우쳐 뛴다: 가장자리에 몰려 영영 못 잡는 일을 막는다
        const a = rng() * Math.PI * 2;
        const r = CATCH.hopM * (0.5 + 0.5 * rng());
        x += Math.cos(a) * r;
        z += Math.sin(a) * r;
        clampToRadius();
        heading = a;
      }
      sinceTouchMs = 0;
    },
    tick(dtMs) {
      if (status !== 'catching' || !Number.isFinite(dtMs) || dtMs <= 0) return;
      const dt = Math.min(dtMs, CATCH.maxStepMs);
      sinceTouchMs += dtMs;
      msLeft -= dtMs; // 시간은 실제 경과 그대로 흐른다(긴 프레임을 잘라 시간을 늘려 주지 않는다)
      if (msLeft <= 0) {
        msLeft = 0;
        status = 'escaped';
        return;
      }
      const factor = slowMs > 0 ? CATCH.helpSlowFactor : 1;
      if (slowMs > 0) slowMs = Math.max(0, slowMs - dtMs);
      // 부드럽게 방향을 틀며 떠돈다
      heading += (rng() - 0.5) * 2.4 * (dt / 1000);
      const step = speed * factor * (dt / 1000);
      x += Math.cos(heading) * step;
      z += Math.sin(heading) * step;
      if (Math.hypot(x, z) > CATCH.wanderRadiusM) {
        // 반경에 닿으면 자리 쪽으로 방향을 돌려 반사한다
        heading = Math.atan2(-z, -x) + (rng() - 0.5) * 0.8;
        clampToRadius();
      }
    },
    slow() {
      if (status !== 'catching') return;
      slowMs = CATCH.helpSlowMs; // 겹쳐 쌓이지 않고 남은 시간만 갱신
    },
  };
}

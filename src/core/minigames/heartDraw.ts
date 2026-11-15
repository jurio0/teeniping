import { HEART_DRAW } from '../config';
import { shapePoints, type Pt, type ShapeId } from './shapes';
import type { MiniAction, MiniResult, MiniSession } from './types';

export type { Pt, ShapeId };

export interface HeartDrawView {
  /** 따라 그리는 모양 (친구마다 다르다) */
  shape: ShapeId;
  /** 0~1: 덮은 점의 비율 */
  progress: number;
  /** 하트 선을 나눈 점마다 덮였는가 (길이 HEART_DRAW.samples) */
  covered: boolean[];
  /** 손가락이 닿아 있는가 */
  drawing: boolean;
  /** 도와줘를 누른 횟수 (0~2). 1 = 빛으로 안내, 2 = 자동 그리기 */
  helpStage: 0 | 1 | 2;
  autoRunning: boolean;
  /** 한동안 입력이 없어 시범(손가락이 선을 따라 도는 안내)을 보여 주는가 */
  demo: boolean;
  done: boolean;
}

/** 하트 점열. `shapePoints('heart', n)`의 별칭이다(기존 호출부 호환) */
export const heartPoints = (n: number): Pt[] => shapePoints('heart', n);

/**
 * 마법 모양 그리기(하트·별·꽃 등 16종, 모양은 친구마다 다르다). **틀릴 수 없다**: 선에서 벗어나면 그냥 멈출 뿐 지워지거나 감점되지 않고, 어디서 어느 방향으로 시작해도 된다.
 * 진행은 손가락이 모양 선의 어느 점에 가장 가까웠는지로 재고, 직전 점과의 사이(짧은 쪽)를 모두 덮는다 — 빠르게 그어도 빠지지 않는다.
 * 완성(HEART_DRAW.completeRatio)에 이르면 끝. 결과는 도움을 써도 항상 성공(오류 0).
 */
export function createHeartDraw(p: { shape?: ShapeId } = {}): MiniSession<HeartDrawView> {
  const shape: ShapeId = p.shape ?? 'heart';
  const N = HEART_DRAW.samples;
  const line = shapePoints(shape, N);
  const covered: boolean[] = Array(N).fill(false);
  let count = 0;
  let drawing = false;
  let last: number | null = null;
  let helpStage: 0 | 1 | 2 = 0;
  let autoRunning = false;
  let autoElapsed = 0;
  let idleMs = 0;
  let done = false;
  const result: MiniResult = { errors: 0, hintUsed: false, manualAssist: false, autoAssist: false };

  const mark = (i: number): void => {
    if (!covered[i]) {
      covered[i] = true;
      count++;
    }
  };
  const check = (): void => {
    if (!done && count / N >= HEART_DRAW.completeRatio) {
      for (let i = 0; i < N; i++) mark(i); // 나머지는 자동으로 이어 준다
      done = true;
      drawing = false;
      autoRunning = false;
    }
  };
  /** 직전 점에서 i까지 원형 선에서 짧은 쪽 방향의 점들을 모두 덮는다 */
  const fill = (from: number, to: number): void => {
    const fwd = (to - from + N) % N;
    const back = (from - to + N) % N;
    const step = fwd <= back ? 1 : -1;
    const len = Math.min(fwd, back);
    for (let k = 0, i = from; k <= len; k++, i = (i + step + N) % N) mark(i);
  };
  const nearest = (x: number, y: number): { i: number; d: number } => {
    let bi = 0, bd = Infinity;
    for (let i = 0; i < N; i++) {
      const d = Math.hypot(line[i]!.x - x, line[i]!.y - y);
      if (d < bd) {
        bd = d;
        bi = i;
      }
    }
    return { i: bi, d: bd };
  };

  const session: MiniSession<HeartDrawView> = {
    kind: 'heart-draw',
    view: () => ({
      shape,
      progress: count / N,
      covered: [...covered],
      drawing,
      helpStage,
      autoRunning,
      demo: idleMs >= HEART_DRAW.demoAfterMs,
      done,
    }),
    act(a: MiniAction) {
      if (done) return;
      if (a.type === 'help') {
        const before = helpStage;
        if (helpStage < 2) helpStage = (helpStage + 1) as 1 | 2;
        result.hintUsed = true;
        result.manualAssist = true;
        idleMs = 0;
        // 자동 그리기는 도움이 1단계에서 2단계로 *바뀌는 순간에만* 시작한다. 이미 돌고 있을 때 다시 눌러도 처음으로 되돌리지 않는다
        // (6살이 도와줘를 연타해도 2초 안에 끝난다).
        if (before < 2 && helpStage === 2) {
          result.autoAssist = true;
          autoRunning = true;
          autoElapsed = 0;
        }
        return;
      }
      if (a.type !== 'draw') return; // press/release/hold 등 옛 캡처 입력은 무시
      if (!Number.isFinite(a.x) || !Number.isFinite(a.y)) {
        if (a.phase === 'end') {
          drawing = false;
          last = null;
        }
        return;
      }
      if (a.phase === 'start') {
        drawing = true;
        last = null;
      }
      const { i, d } = nearest(a.x, a.y);
      if (d > HEART_DRAW.toleranceRatio) {
        last = null; // 선에서 벗어남: 멈출 뿐 지우지 않는다. 다시 선 근처에 대면 그 자리에서 이어진다
      } else {
        idleMs = 0;
        if (last === null) mark(i);
        else fill(last, i);
        last = i;
        check();
      }
      // 손가락을 뗄 때의 마지막 위치도 그은 선의 일부다(위에서 이미 센다). 뗀 뒤에는 이어 그리기 기준을 비운다.
      if (a.phase === 'end') {
        drawing = false;
        last = null;
      }
    },
    tick(dtMs: number) {
      if (done) return;
      if (autoRunning) {
        autoElapsed += dtMs;
        const target = Math.min(N, Math.floor((autoElapsed / HEART_DRAW.autoSecondsMs) * N));
        for (let i = 0; i < target; i++) mark(i);
        if (autoElapsed >= HEART_DRAW.autoSecondsMs) for (let i = 0; i < N; i++) mark(i);
        check();
        if (autoElapsed >= HEART_DRAW.autoSecondsMs) {
          done = true;
          autoRunning = false;
        }
        return;
      }
      idleMs += dtMs;
    },
    get done() {
      return done;
    },
    result: () => ({ ...result }),
    debugSolution(): MiniAction[] {
      return line.map((p, k) => ({ type: 'draw' as const, x: p.x, y: p.y, phase: k === 0 ? ('start' as const) : k === N - 1 ? ('end' as const) : ('move' as const) }));
    },
  };
  return session;
}

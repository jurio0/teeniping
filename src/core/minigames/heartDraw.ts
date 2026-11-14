import { HEART_DRAW } from '../config';
import type { MiniAction, MiniResult, MiniSession } from './types';

export interface HeartDrawView {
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

export interface Pt {
  x: number;
  y: number;
}

/** 표준 하트 곡선 (x = 16 sin³t, y = 13cos t − 5cos 2t − 2cos 3t − cos 4t) */
function curve(t: number): Pt {
  return {
    x: 16 * Math.sin(t) ** 3,
    y: -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)), // 화면은 y가 아래로 커진다
  };
}

const cache = new Map<number, Pt[]>();

/**
 * 0~1 상자 안의 닫힌 하트 선을 호 길이가 거의 같은 간격의 n개 점으로 돌려준다.
 * 위쪽 가운데 파임에서 시작해 시계 방향이다. 하트가 가로·세로 비율을 지키도록 긴 쪽을 1로 맞춘다.
 */
export function heartPoints(n: number): Pt[] {
  const hit = cache.get(n);
  if (hit) return hit;
  const FINE = 4000;
  const raw: Pt[] = [];
  for (let i = 0; i <= FINE; i++) raw.push(curve((i / FINE) * Math.PI * 2));
  const xs = raw.map((p) => p.x);
  const ys = raw.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const scale = Math.max(maxX - minX, maxY - minY);
  // 상자 한가운데에 놓는다
  const offX = (1 - (maxX - minX) / scale) / 2, offY = (1 - (maxY - minY) / scale) / 2;
  const norm = raw.map((p) => ({ x: (p.x - minX) / scale + offX, y: (p.y - minY) / scale + offY }));
  const cum = [0];
  for (let i = 1; i < norm.length; i++) cum.push(cum[i - 1]! + Math.hypot(norm[i]!.x - norm[i - 1]!.x, norm[i]!.y - norm[i - 1]!.y));
  const total = cum[cum.length - 1]!;
  const out: Pt[] = [];
  let j = 0;
  for (let k = 0; k < n; k++) {
    const target = (k / n) * total;
    while (j < cum.length - 2 && cum[j + 1]! < target) j++;
    const span = cum[j + 1]! - cum[j]! || 1;
    const f = (target - cum[j]!) / span;
    out.push({ x: norm[j]!.x + (norm[j + 1]!.x - norm[j]!.x) * f, y: norm[j]!.y + (norm[j + 1]!.y - norm[j]!.y) * f });
  }
  cache.set(n, out);
  return out;
}

/**
 * 마법 하트 그리기. **틀릴 수 없다**: 선에서 벗어나면 그냥 멈출 뿐 지워지거나 감점되지 않고, 어디서 어느 방향으로 시작해도 된다.
 * 진행은 손가락이 하트 선의 어느 점에 가장 가까웠는지로 재고, 직전 점과의 사이(짧은 쪽)를 모두 덮는다 — 빠르게 그어도 빠지지 않는다.
 * 완성(HEART_DRAW.completeRatio)에 이르면 끝. 결과는 도움을 써도 항상 성공(오류 0).
 */
export function createHeartDraw(): MiniSession<HeartDrawView> {
  const N = HEART_DRAW.samples;
  const line = heartPoints(N);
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
        if (helpStage < 2) helpStage = (helpStage + 1) as 1 | 2;
        result.hintUsed = true;
        result.manualAssist = true;
        idleMs = 0;
        if (helpStage === 2) {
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

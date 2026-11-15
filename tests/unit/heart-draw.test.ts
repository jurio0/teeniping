import { describe, expect, test } from 'vitest';
import { createHeartDraw, heartPoints } from '../../src/core/minigames/heartDraw';
import { HEART_DRAW } from '../../src/core/config';
import type { MiniAction } from '../../src/core/minigames/types';

const N = HEART_DRAW.samples;
const pts = heartPoints(N);

/** 하트 점열의 인덱스 순서대로 draw 이벤트를 만든다. offset은 선에서 벗어난 거리 */
function trace(order: number[], offset = 0): MiniAction[] {
  return order.map((i, k) => ({
    type: 'draw' as const,
    x: pts[i]!.x + offset,
    y: pts[i]!.y,
    phase: k === 0 ? ('start' as const) : k === order.length - 1 ? ('end' as const) : ('move' as const),
  }));
}
const range = (a: number, b: number): number[] => Array.from({ length: b - a }, (_, i) => a + i);
const run = (s: ReturnType<typeof createHeartDraw>, acts: MiniAction[]): void => acts.forEach((a) => s.act(a));

describe('heartPoints', () => {
  test('n개, 모두 0~1 안, 서로 다른 점', () => {
    expect(pts).toHaveLength(N);
    for (const p of pts) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(1);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(1);
    }
    expect(new Set(pts.map((p) => `${p.x.toFixed(4)},${p.y.toFixed(4)}`)).size).toBe(N);
  });
  test('하트 모양이다: 위쪽에 봉우리 둘(가운데가 파임), 아래쪽에 뾰족한 끝', () => {
    const top = pts.filter((p) => p.y < 0.35);
    const left = top.filter((p) => p.x < 0.5);
    const right = top.filter((p) => p.x > 0.5);
    expect(left.length).toBeGreaterThan(5);
    expect(right.length).toBeGreaterThan(5);
    const middleTop = pts.filter((p) => Math.abs(p.x - 0.5) < 0.04 && p.y < 0.5);
    expect(middleTop.length).toBeGreaterThan(0); // 가운데 파임의 점
    const bottom = pts.reduce((a, b) => (b.y > a.y ? b : a));
    expect(Math.abs(bottom.x - 0.5)).toBeLessThan(0.05);
  });
  test('호 길이가 거의 균등하다 (점 사이 간격의 최대/최소 비 ≤ 1.5)', () => {
    const d = pts.map((p, i) => Math.hypot(p.x - pts[(i + 1) % N]!.x, p.y - pts[(i + 1) % N]!.y));
    expect(Math.max(...d) / Math.min(...d)).toBeLessThan(1.5);
  });
});

describe('createHeartDraw: 틀릴 수 없다', () => {
  test('하트를 한 바퀴 따라 그리면 완성되고 오류가 0이다', () => {
    const s = createHeartDraw();
    run(s, trace(range(0, N)));
    expect(s.done).toBe(true);
    expect(s.result()).toEqual({ errors: 0, hintUsed: false, manualAssist: false, autoAssist: false });
  });
  test('반대 방향으로 그려도 완성된다 (Review Focus 2)', () => {
    const s = createHeartDraw();
    run(s, trace(range(0, N).reverse()));
    expect(s.done).toBe(true);
  });
  test('중간(40번째 점)에서 시작해 한 바퀴 돌아도 완성된다 (Review Focus 2)', () => {
    const s = createHeartDraw();
    run(s, trace([...range(40, N), ...range(0, 40)]));
    expect(s.done).toBe(true);
  });
  test('하트에서 먼 곳에서 그으면 진행은 0이고 예외도 없다', () => {
    const s = createHeartDraw();
    run(s, [
      { type: 'draw', x: 0.5, y: 5, phase: 'start' },
      { type: 'draw', x: 0.9, y: 6, phase: 'move' },
      { type: 'draw', x: 0.9, y: 6, phase: 'end' },
    ]);
    expect(s.view().progress).toBe(0);
    expect(s.done).toBe(false);
  });
  test('반쯤 그리다 손을 떼고 다른 곳에서 다시 대도 진행이 줄지 않는다 (Review Focus 2)', () => {
    const s = createHeartDraw();
    run(s, trace(range(0, 40)));
    const mid = s.view().progress;
    expect(mid).toBeGreaterThan(0.3);
    run(s, [{ type: 'draw', x: 0.5, y: 5, phase: 'start' }, { type: 'draw', x: 0.5, y: 5, phase: 'end' }]);
    expect(s.view().progress).toBeGreaterThanOrEqual(mid);
    run(s, trace(range(60, 80)));
    expect(s.view().progress).toBeGreaterThan(mid);
  });
  test('선에서 벗어났다가 다시 돌아와도 이어서 그려진다 (지워지지 않는다)', () => {
    const s = createHeartDraw();
    run(s, trace(range(0, 30)));
    const before = s.view().progress;
    run(s, [{ type: 'draw', x: 0.5, y: 5, phase: 'move' }]);
    expect(s.view().progress).toBe(before);
    run(s, trace(range(30, N)));
    expect(s.done).toBe(true);
  });
  test('같은 구간을 두 번 왕복해도 진행이 1을 넘지 않고 두 배로 쌓이지 않는다', () => {
    const s = createHeartDraw();
    run(s, trace(range(0, 20)));
    const once = s.view().progress;
    run(s, trace(range(0, 20)));
    run(s, trace(range(0, 20).reverse()));
    expect(s.view().progress).toBeCloseTo(once, 5);
    expect(s.view().progress).toBeLessThanOrEqual(1);
  });
});

describe('createHeartDraw: 손가락을 뗄 때의 마지막 위치', () => {
  test('end 이벤트의 좌표도 그은 선으로 센다 (마지막 점이 빠지지 않는다)', () => {
    const s = createHeartDraw();
    run(s, trace(range(0, 20))); // 0..19, 마지막(19)은 end
    expect(s.view().covered[19]).toBe(true);
    expect(s.view().progress).toBeCloseTo(20 / N, 5);
  });
  test('선 위에서 눌렀다 바로 떼는 탭 한 번도 그 점을 덮는다', () => {
    const s = createHeartDraw();
    s.act({ type: 'draw', x: pts[10]!.x, y: pts[10]!.y, phase: 'start' });
    s.act({ type: 'draw', x: pts[10]!.x, y: pts[10]!.y, phase: 'end' });
    expect(s.view().covered[10]).toBe(true);
  });
  test('선에서 먼 곳에서 떼면 아무것도 덮지 않고 그리는 중도 아니게 된다', () => {
    const s = createHeartDraw();
    s.act({ type: 'draw', x: 0.5, y: 5, phase: 'end' });
    expect(s.view().progress).toBe(0);
    expect(s.view().drawing).toBe(false);
  });
});

describe('createHeartDraw: 허용 반경과 완성 기준', () => {
  test('허용 반경 안에서 그으면 인정된다', () => {
    const s = createHeartDraw();
    run(s, trace(range(0, N), HEART_DRAW.toleranceRatio * 0.5));
    expect(s.done).toBe(true);
  });
  test('6살의 손은 흔들린다: 선에서 매번 5% 안팎(약 0.05)씩 좌우·위아래로 벗어나며 따라가도 완성된다', () => {
    // 하트 한 변을 1로 볼 때 0.05는 폰(폭 360px, 하트 영역 ≈ 290px)에서 약 15px — 어른이 천천히 그린 손떨림 수준이다
    const s = createHeartDraw();
    const acts = range(0, N).map((i, k) => {
      const dx = (k % 2 === 0 ? 1 : -1) * 0.05;
      const dy = (k % 3 === 0 ? 1 : -1) * 0.05;
      return { type: 'draw' as const, x: pts[i]!.x + dx, y: pts[i]!.y + dy, phase: k === 0 ? ('start' as const) : k === N - 1 ? ('end' as const) : ('move' as const) };
    });
    run(s, acts);
    expect(s.done).toBe(true);
  });
  test('선에서 반경의 90% 떨어진 곳만 따라 그어도 인정된다 (경계 안쪽)', () => {
    const s = createHeartDraw();
    // 하트 바깥쪽으로 밀어낸 점: 중심(0.5,0.5)에서 멀어지는 방향
    const out = (i: number, r: number) => {
      const dx = pts[i]!.x - 0.5, dy = pts[i]!.y - 0.5, len = Math.hypot(dx, dy) || 1;
      return { x: pts[i]!.x + (dx / len) * r, y: pts[i]!.y + (dy / len) * r };
    };
    const r = HEART_DRAW.toleranceRatio * 0.9;
    run(s, range(0, N).map((i, k) => ({ type: 'draw' as const, ...out(i, r), phase: k === 0 ? ('start' as const) : k === N - 1 ? ('end' as const) : ('move' as const) })));
    expect(s.view().progress).toBeGreaterThan(0.5);
  });
  test('선 위의 한 점에서 먼 점으로 뛰어 건너가면 그 사이가 이어진다', () => {
    const s = createHeartDraw();
    s.act({ type: 'draw', x: pts[0]!.x, y: pts[0]!.y, phase: 'start' });
    s.act({ type: 'draw', x: pts[20]!.x, y: pts[20]!.y, phase: 'move' });
    expect(s.view().covered.slice(0, 21).every(Boolean)).toBe(true); // 사이(1~19)도 덮였다
    expect(s.view().progress).toBeCloseTo(21 / N, 5);
  });
  test('선에서 반경보다 멀리 벗어난 순간 이어 그리기가 끊긴다 (건너뛴 사이는 덮이지 않는다)', () => {
    const s = createHeartDraw();
    s.act({ type: 'draw', x: pts[0]!.x, y: pts[0]!.y, phase: 'start' });
    s.act({ type: 'draw', x: 0.5, y: 5, phase: 'move' }); // 멀리 벗어남
    s.act({ type: 'draw', x: pts[20]!.x, y: pts[20]!.y, phase: 'move' }); // 다시 선 위 — 기준이 끊겼으므로 사이를 채우지 않는다
    expect(s.view().covered[10]).toBe(false);
    expect(s.view().covered[0]).toBe(true);
    expect(s.view().covered[20]).toBe(true);
  });
  test('허용 반경 밖(반경의 3배)에서 따라 그으면 진행되지 않는다', () => {
    const s = createHeartDraw();
    run(s, trace(range(0, N), HEART_DRAW.toleranceRatio * 3));
    expect(s.view().progress).toBeLessThan(0.3);
    expect(s.done).toBe(false);
  });
  test('완성 기준 직전에는 done이 아니고, 넘으면 done이다', () => {
    const s = createHeartDraw();
    const need = Math.ceil(N * HEART_DRAW.completeRatio);
    run(s, trace(range(0, need - 4)));
    expect(s.view().progress).toBeLessThan(HEART_DRAW.completeRatio);
    expect(s.done).toBe(false);
    run(s, trace(range(need - 4, need + 4)));
    expect(s.done).toBe(true);
  });
  test('빠르게 그어 점이 드문드문 들어와도(큰 간격) 사이가 채워진다', () => {
    const s = createHeartDraw();
    const sparse = range(0, N).filter((i) => i % 6 === 0);
    run(s, trace([...sparse, N - 1]));
    expect(s.done).toBe(true);
  });
  test('완성되면 더는 입력을 받지 않는다 (done 뒤 진행·covered 불변)', () => {
    const s = createHeartDraw();
    run(s, trace(range(0, N)));
    const v = JSON.stringify(s.view());
    run(s, trace(range(0, 10)));
    expect(JSON.stringify(s.view())).toBe(v);
  });
});

describe('createHeartDraw: 도와줘와 시범', () => {
  test('도와줘 1회: 안내 단계 1, 아직 끝나지 않고, 오류 0·도움 기록', () => {
    const s = createHeartDraw();
    s.act({ type: 'help' });
    expect(s.view().helpStage).toBe(1);
    expect(s.done).toBe(false);
    expect(s.result()).toMatchObject({ errors: 0, hintUsed: true, manualAssist: true, autoAssist: false });
  });
  test('도와줘 2회: 자동 그리기가 돌아 끝난다. 결과는 여전히 성공(오류 0)', () => {
    const s = createHeartDraw();
    s.act({ type: 'help' });
    s.act({ type: 'help' });
    expect(s.view().helpStage).toBe(2);
    expect(s.view().autoRunning).toBe(true);
    for (let t = 0; t < HEART_DRAW.autoSecondsMs + 200 && !s.done; t += 50) s.tick(50);
    expect(s.done).toBe(true);
    expect(s.result()).toEqual({ errors: 0, hintUsed: true, manualAssist: true, autoAssist: true });
  });
  test('도와줘 3회 이상은 단계가 2에서 멈춘다', () => {
    const s = createHeartDraw();
    for (let i = 0; i < 5; i++) s.act({ type: 'help' });
    expect(s.view().helpStage).toBe(2);
  });
  test('도와줘를 계속 연타해도 자동 그리기가 처음으로 되돌아가지 않고 제시간에 끝난다 (리뷰 Important)', () => {
    const s = createHeartDraw();
    s.act({ type: 'help' });
    s.act({ type: 'help' });
    // 450ms마다 도와줘를 누른다(6살의 연타). 2초 + 여유 안에 끝나야 한다
    let t = 0;
    while (t < HEART_DRAW.autoSecondsMs + 600 && !s.done) {
      s.tick(50);
      t += 50;
      if (t % 450 === 0) s.act({ type: 'help' });
    }
    expect(s.done).toBe(true);
  });
  test('자동 그리기가 도는 중의 도와줘는 진행을 되돌리지 않는다', () => {
    const s = createHeartDraw();
    s.act({ type: 'help' });
    s.act({ type: 'help' });
    s.tick(800);
    const before = s.view().progress;
    s.act({ type: 'help' });
    s.tick(50);
    expect(s.view().progress).toBeGreaterThanOrEqual(before);
    expect(s.view().autoRunning).toBe(true);
  });
  test('자동 그리기 도중 손으로 그려도 문제없이 끝난다', () => {
    const s = createHeartDraw();
    s.act({ type: 'help' });
    s.act({ type: 'help' });
    s.tick(500);
    run(s, trace(range(0, N)));
    expect(s.done).toBe(true);
  });
  test('입력 없이 15초가 지나면 시범이 나오고, 그리면 사라진다', () => {
    const s = createHeartDraw();
    s.tick(HEART_DRAW.demoAfterMs - 100);
    expect(s.view().demo).toBe(false);
    s.tick(200);
    expect(s.view().demo).toBe(true);
    run(s, trace(range(0, 5)));
    expect(s.view().demo).toBe(false);
  });
  test('시범은 진행을 만들지 않는다', () => {
    const s = createHeartDraw();
    s.tick(HEART_DRAW.demoAfterMs + 5000);
    expect(s.view().progress).toBe(0);
  });
});

describe('createHeartDraw: 기타', () => {
  test('debugSolution을 그대로 넣으면 끝난다', () => {
    const s = createHeartDraw();
    run(s, s.debugSolution());
    expect(s.done).toBe(true);
  });
  test('누르기·떼기·꾹 누르기 액션은 상태를 바꾸지 않는다 (옛 캡처와 구분)', () => {
    const s = createHeartDraw();
    const v = JSON.stringify(s.view());
    for (const a of [{ type: 'press' }, { type: 'release' }, { type: 'cancel' }, { type: 'hold', ms: 5000 }] as MiniAction[]) s.act(a);
    expect(JSON.stringify(s.view())).toBe(v);
  });
  test('뷰: covered는 samples 길이, 덮은 수와 progress가 일치한다', () => {
    const s = createHeartDraw();
    run(s, trace(range(0, 30)));
    const v = s.view();
    expect(v.covered).toHaveLength(N);
    expect(v.covered.filter(Boolean).length / N).toBeCloseTo(v.progress, 5);
  });
  test('손가락이 그리는 중이면 drawing=true, 떼면 false', () => {
    const s = createHeartDraw();
    s.act({ type: 'draw', x: pts[0]!.x, y: pts[0]!.y, phase: 'start' });
    expect(s.view().drawing).toBe(true);
    s.act({ type: 'draw', x: pts[0]!.x, y: pts[0]!.y, phase: 'end' });
    expect(s.view().drawing).toBe(false);
  });
  test('NaN·무한대 좌표가 와도 죽지 않고 진행을 바꾸지 않는다', () => {
    const s = createHeartDraw();
    run(s, [
      { type: 'draw', x: NaN, y: 0.5, phase: 'start' },
      { type: 'draw', x: Infinity, y: -Infinity, phase: 'move' },
      { type: 'draw', x: 0.5, y: NaN, phase: 'end' },
    ]);
    expect(s.view().progress).toBe(0);
  });
  test('kind는 heart-draw', () => {
    expect(createHeartDraw().kind).toBe('heart-draw');
  });
  test('모양을 주지 않으면 하트이고, 주면 그 모양이 뷰에 담긴다', () => {
    expect(createHeartDraw().view().shape).toBe('heart');
    expect(createHeartDraw({ shape: 'star' }).view().shape).toBe('star');
  });
});

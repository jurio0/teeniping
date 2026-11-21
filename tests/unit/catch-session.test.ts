import { describe, expect, test } from 'vitest';
import { CATCH } from '../../src/core/catch/config';
import { createCatchSession, nextAttempt } from '../../src/core/catch/session';
import type { V3 } from '../../src/core/hunt/types';
import type { SourceGrade } from '../../src/core/types';

const ANCHOR: V3 = [1, 0, -2];
const mk = (over: Partial<Parameters<typeof createCatchSession>[0]> = {}) =>
  createCatchSession({ anchor: ANCHOR, grade: '일반', seed: 7, attempt: { touches: 5, seconds: 10 }, ...over });
const dist = (a: V3, b: V3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const run = (s: ReturnType<typeof mk>, ms: number, step = 16): void => { for (let t = 0; t < ms; t += step) s.tick(step); };

describe('붙잡기 세션: 터치와 시간', () => {
  test('터치 5번이면 잡힌다', () => {
    const s = mk();
    for (let i = 0; i < 4; i++) { s.touch(); s.tick(400); }
    expect(s.view().status).toBe('catching');
    expect(s.view().touches).toBe(4);
    s.touch();
    expect(s.view()).toMatchObject({ status: 'caught', touches: 5, needed: 5 });
  });
  test('터치 4번에서 10초가 지나면 도망간다 (잡힌 것은 아니다)', () => {
    const s = mk();
    for (let i = 0; i < 4; i++) { s.touch(); s.tick(300); }
    run(s, 10_000);
    expect(s.view().status).toBe('escaped');
    expect(s.view().touches).toBe(4);
  });
  test('남은 시간이 줄어들고 0 아래로 내려가지 않는다', () => {
    const s = mk();
    expect(s.view().secondsLeft).toBeCloseTo(10, 6);
    s.tick(2500);
    expect(s.view().secondsLeft).toBeCloseTo(7.5, 3);
    run(s, 20_000);
    expect(s.view().secondsLeft).toBe(0);
    expect(s.view().status).toBe('escaped');
  });
  test('끝난 뒤(잡힘/도망)의 터치·tick은 상태를 바꾸지 않는다', () => {
    const caught = mk();
    for (let i = 0; i < 5; i++) caught.touch();
    const v = JSON.stringify(caught.view());
    caught.touch(); caught.tick(3000);
    expect(JSON.stringify(caught.view())).toBe(v);
    const esc = mk();
    run(esc, 11_000);
    const w = JSON.stringify(esc.view());
    esc.touch(); esc.tick(1000);
    expect(JSON.stringify(esc.view())).toBe(w);
  });
  test('tick의 dt가 0·음수·NaN·무한대면 무시한다', () => {
    const s = mk();
    const before = JSON.stringify(s.view());
    s.tick(0); s.tick(-50); s.tick(NaN); s.tick(Infinity);
    expect(JSON.stringify(s.view())).toBe(before);
  });
  test('필요 터치/시간은 시도 설정을 따른다 (완화 4번/13초)', () => {
    const s = mk({ attempt: { touches: 4, seconds: 13 } });
    expect(s.view()).toMatchObject({ needed: 4, secondsLeft: 13 });
    for (let i = 0; i < 4; i++) s.touch();
    expect(s.view().status).toBe('caught');
  });
  test('같은 순간의 연타도 모두 세어진다 (진행은 잃지 않는다)', () => {
    const s = mk();
    for (let i = 0; i < 5; i++) s.touch(); // tick 없이 연속 5번
    expect(s.view().status).toBe('caught');
  });
});

describe('붙잡기 세션: 움직임', () => {
  test('항상 자리(anchor) 반경 안이고 바닥 높이(y)는 변하지 않는다', () => {
    const s = mk({ grade: '레전드' });
    for (let i = 0; i < 600; i++) {
      s.tick(16);
      if (i % 40 === 0) s.touch();
      const p = s.view().pos;
      expect(Math.hypot(p[0] - ANCHOR[0], p[2] - ANCHOR[2])).toBeLessThanOrEqual(CATCH.wanderRadiusM + 1e-6);
      expect(p[1]).toBe(ANCHOR[1]);
      if (s.view().status !== 'catching') break;
    }
  });
  test('같은 seed와 같은 입력이면 같은 궤적이다 (결정적)', () => {
    const a = mk(), b = mk();
    for (let i = 0; i < 200; i++) { a.tick(16); b.tick(16); if (i === 50) { a.touch(); b.touch(); } }
    expect(a.view().pos).toEqual(b.view().pos);
  });
  test('다른 seed면 궤적이 다르다', () => {
    const a = mk({ seed: 1 }), b = mk({ seed: 2 });
    run(a, 2000); run(b, 2000);
    expect(a.view().pos).not.toEqual(b.view().pos);
  });
  test('실제로 움직인다: 3초 동안 처음 자리에서 눈에 띄게 벗어난다', () => {
    const s = mk({ grade: '일반' });
    const start = s.view().pos;
    let far = 0;
    for (let i = 0; i < 190; i++) { s.tick(16); far = Math.max(far, dist(s.view().pos, start)); }
    expect(far).toBeGreaterThan(0.1);
  });
  test('등급이 높을수록 같은 시간에 더 많이 움직인다 (일반 < 로열 < 레전드)', () => {
    const travel = (grade: SourceGrade): number => {
      const s = mk({ grade, attempt: { touches: 99, seconds: 99 } });
      let total = 0, last = s.view().pos;
      for (let i = 0; i < 600; i++) { s.tick(16); const p = s.view().pos; total += dist(p, last); last = p; }
      return total;
    };
    const normal = travel('일반'), royal = travel('로열'), legend = travel('레전드');
    expect(royal).toBeGreaterThan(normal * 1.2);
    expect(legend).toBeGreaterThan(royal * 1.2);
  });
  test('레전드의 순간 속도도 손가락으로 따라잡을 수 있는 범위다 (최대 0.35 m/s) (Review Focus 5)', () => {
    const s = mk({ grade: '레전드', attempt: { touches: 99, seconds: 99 } });
    let last = s.view().pos, worst = 0;
    for (let i = 0; i < 1500; i++) {
      s.tick(16);
      const p = s.view().pos;
      worst = Math.max(worst, dist(p, last) / 0.016);
      last = p;
    }
    expect(worst).toBeLessThanOrEqual(0.35);
  });
  test('프레임이 매우 길어도(1초) 순간 이동하지 않는다 (한 번에 움직이는 거리에 상한이 있다)', () => {
    const s = mk({ grade: '레전드', attempt: { touches: 99, seconds: 99 } });
    const before = s.view().pos;
    s.tick(1000);
    expect(dist(s.view().pos, before)).toBeLessThanOrEqual(0.2);
  });
});

describe('붙잡기 세션: 터치할 때 뛴다', () => {
  test('터치하면 위치가 바뀐다 (너무 쉽지 않게)', () => {
    const s = mk({ attempt: { touches: 99, seconds: 99 } });
    run(s, 500);
    const before = s.view().pos;
    s.touch();
    expect(dist(s.view().pos, before)).toBeGreaterThan(0.03);
    expect(dist(s.view().pos, before)).toBeLessThanOrEqual(CATCH.hopM + 1e-6);
  });
  test('한 번 뛰는 거리는 hopM을 넘지 않는다 (반경 클램프에 가려지지 않게 자리 한가운데서 첫 터치로 잰다)', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s = mk({ seed, attempt: { touches: 99, seconds: 99 } });
      const before = s.view().pos; // 아직 tick 전: 자리 한가운데
      s.touch();
      // 설정값(CATCH.hopM)이 아니라 설계서가 정한 0.14m를 직접 못 박는다: 설정을 키우면 테스트가 같이 느슨해지는 것을 막는다
      expect(dist(s.view().pos, before), `seed ${seed}`).toBeLessThanOrEqual(0.14 + 1e-9);
      expect(dist(s.view().pos, before), `seed ${seed}`).toBeGreaterThan(0.02); // 실제로 뛴다
    }
  });
  test('뛰어도 반경 밖으로 나가지 않는다', () => {
    const s = mk({ attempt: { touches: 99, seconds: 99 } });
    for (let i = 0; i < 300; i++) {
      s.tick(50);
      s.touch();
      const p = s.view().pos;
      expect(Math.hypot(p[0] - ANCHOR[0], p[2] - ANCHOR[2])).toBeLessThanOrEqual(CATCH.wanderRadiusM + 1e-6);
    }
  });
  test('직전 터치에서 hopMinGapMs 안의 연타는 진행은 세지만 위치는 다시 뛰지 않는다', () => {
    const s = mk({ attempt: { touches: 99, seconds: 99 } });
    s.touch();
    const afterFirst = s.view().pos;
    s.tick(CATCH.hopMinGapMs / 3);
    const mid = s.view().pos;
    s.touch();
    expect(s.view().touches).toBe(2);
    expect(dist(s.view().pos, mid)).toBeLessThan(0.001); // 두 번째는 뛰지 않았다
    expect(dist(mid, afterFirst)).toBeLessThan(0.1);
  });
  test('간격을 두고 누르면 다시 뛴다', () => {
    const s = mk({ attempt: { touches: 99, seconds: 99 } });
    s.touch();
    s.tick(CATCH.hopMinGapMs + 100);
    const before = s.view().pos;
    s.touch();
    expect(dist(s.view().pos, before)).toBeGreaterThan(0.03);
  });
});

describe('붙잡기 세션: 도와주기(slow)', () => {
  const travelFor = (slowAt: number | null): number => {
    const s = mk({ grade: '레전드', attempt: { touches: 99, seconds: 99 } });
    if (slowAt === 0) s.slow();
    let total = 0, last = s.view().pos;
    for (let i = 0; i < 180; i++) { s.tick(16); const p = s.view().pos; total += dist(p, last); last = p; }
    return total;
  };
  test('느려지면 같은 시간에 덜 움직인다', () => {
    expect(travelFor(0)).toBeLessThan(travelFor(null) * 0.7);
  });
  test('helpSlowMs가 지나면 원래 속도로 돌아온다', () => {
    const s = mk({ grade: '레전드', attempt: { touches: 99, seconds: 99 } });
    s.slow();
    expect(s.view().slowed).toBe(true);
    run(s, CATCH.helpSlowMs + 100);
    expect(s.view().slowed).toBe(false);
  });
  test('느린 동안 slow를 다시 불러도 남은 시간만 갱신하고 겹쳐 더 느려지지 않는다', () => {
    const a = mk({ grade: '레전드', attempt: { touches: 99, seconds: 99 } });
    const b = mk({ grade: '레전드', attempt: { touches: 99, seconds: 99 } });
    a.slow(); b.slow(); b.slow(); b.slow();
    let ta = 0, tb = 0, la = a.view().pos, lb = b.view().pos;
    for (let i = 0; i < 100; i++) { a.tick(16); b.tick(16); ta += dist(a.view().pos, la); tb += dist(b.view().pos, lb); la = a.view().pos; lb = b.view().pos; }
    expect(tb).toBeCloseTo(ta, 6);
  });
  test('slow를 여러 번 불러도 느린 시간은 helpSlowMs 한 번분이다 (3번 불렀다고 9초 느려지지 않는다)', () => {
    const s = mk({ grade: '레전드', attempt: { touches: 99, seconds: 99 } });
    s.slow(); s.slow(); s.slow();
    run(s, CATCH.helpSlowMs + 100);
    expect(s.view().slowed).toBe(false);
  });
  test('느린 동안 도와줘를 한 번 더 누르면 그 시점부터 helpSlowMs가 다시 시작된다 (남은 시간 갱신)', () => {
    const s = mk({ grade: '레전드', attempt: { touches: 99, seconds: 99 } });
    s.slow();
    run(s, CATCH.helpSlowMs - 500);
    expect(s.view().slowed).toBe(true);
    s.slow();
    run(s, CATCH.helpSlowMs - 500);
    expect(s.view().slowed).toBe(true); // 첫 느림이었다면 이미 끝났을 시점
    run(s, 700);
    expect(s.view().slowed).toBe(false);
  });
  test('도와줘도 시간은 늘어나지 않고 필요한 터치 수도 줄지 않는다 (벌 없이, 도움이 거저도 아니다)', () => {
    const s = mk();
    s.slow();
    expect(s.view()).toMatchObject({ needed: 5, secondsLeft: 10 });
  });
});

describe('nextAttempt: 연속 실패하면 슬며시 쉬워진다 (Review Focus 5)', () => {
  test.each([
    [0, 5, 10],
    [1, 5, 10],
    [2, 4, 13],
    [3, 3, 16],
    [4, 3, 16],
    [50, 3, 16],
  ])('연속 실패 %i번 → 터치 %i번, %i초', (streak, touches, seconds) => {
    expect(nextAttempt(streak)).toEqual({ touches, seconds });
  });
  test('음수·NaN은 처음 설정으로 안전하게 돌아간다', () => {
    expect(nextAttempt(-1)).toEqual({ touches: 5, seconds: 10 });
    expect(nextAttempt(NaN)).toEqual({ touches: 5, seconds: 10 });
  });
  test('가장 쉬운 설정이어도 터치는 1번 이상, 시간은 양수다', () => {
    const last = nextAttempt(999);
    expect(last.touches).toBeGreaterThanOrEqual(1);
    expect(last.seconds).toBeGreaterThan(0);
  });
});

describe('CATCH 설정 값', () => {
  test('설계서가 정한 값 그대로다 (임의로 바뀌면 알아챈다)', () => {
    expect(CATCH.attempts).toEqual([{ touches: 5, seconds: 10 }, { touches: 5, seconds: 10 }, { touches: 4, seconds: 13 }, { touches: 3, seconds: 16 }]);
    expect(CATCH.wanderRadiusM).toBe(0.25);
    expect(CATCH.hopM).toBe(0.14);
    expect(CATCH.helpSlowMs).toBe(3000);
    expect(CATCH.touchMinPx).toBe(96);
    expect(CATCH.speedMps).toEqual({ 일반: 0.1, 로열: 0.16, 레전드: 0.22, '기타·미분류': 0.12 });
  });
  test('등급별 속도 표가 모든 등급을 담고 높은 등급이 더 빠르다', () => {
    expect(Object.keys(CATCH.speedMps).sort()).toEqual(['기타·미분류', '레전드', '로열', '일반'].sort());
    expect(CATCH.speedMps['일반']).toBeLessThan(CATCH.speedMps['로열']);
    expect(CATCH.speedMps['로열']).toBeLessThan(CATCH.speedMps['레전드']);
  });
  test('터치 영역 최소는 96px이고 완화는 단계가 올라갈수록 쉬워진다', () => {
    expect(CATCH.touchMinPx).toBeGreaterThanOrEqual(96);
    for (let i = 1; i < CATCH.attempts.length; i++) {
      expect(CATCH.attempts[i]!.touches).toBeLessThanOrEqual(CATCH.attempts[i - 1]!.touches);
      expect(CATCH.attempts[i]!.seconds).toBeGreaterThanOrEqual(CATCH.attempts[i - 1]!.seconds);
    }
  });
});

describe('totalSeconds — 시간 링의 분모', () => {
  test('시도 설정의 전체 시간을 그대로 돌려주고, 시간이 흘러도 변하지 않는다', () => {
    const s = createCatchSession({ anchor: [0, 0, 0], grade: '일반', seed: 1, attempt: { touches: 4, seconds: 13 } });
    expect(s.view().totalSeconds).toBe(13);
    for (let i = 0; i < 40; i++) s.tick(50);
    expect(s.view().totalSeconds).toBe(13);
    expect(s.view().secondsLeft).toBeCloseTo(11, 5);
  });
});

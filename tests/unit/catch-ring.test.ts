import { describe, expect, test } from 'vitest';
import { CATCH } from '../../src/core/catch/config';
import { bellCue, createBellClock, ringStrength } from '../../src/core/catch/ring';

describe('ringStrength: 가까울수록 센 종소리 (0..1)', () => {
  test('감지 반경 밖이면 0, 아주 가까우면 1', () => {
    expect(ringStrength(8, 8)).toBe(0);
    expect(ringStrength(9, 8)).toBe(0);
    expect(ringStrength(0.3, 8)).toBe(1);
    expect(ringStrength(0, 8)).toBe(1);
  });
  test('이상한 입력(NaN, 음수, 무한대)은 0이다 — 종이 갑자기 울리지 않는다', () => {
    expect(ringStrength(NaN, 8)).toBe(0);
    expect(ringStrength(-1, 8)).toBe(0);
    expect(ringStrength(Infinity, 8)).toBe(0);
    expect(ringStrength(3, NaN)).toBe(0);
    expect(ringStrength(3, 0)).toBe(0);
    expect(ringStrength(3, -5)).toBe(0);
  });
  test('거리가 줄어들수록 단조 증가한다 (0.1m 간격으로 훑어도 줄어들지 않는다)', () => {
    let prev = -1;
    for (let d = 9; d >= 0; d -= 0.1) {
      const s = ringStrength(d, 8);
      expect(s).toBeGreaterThanOrEqual(prev - 1e-12);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(1);
      prev = s;
    }
  });
  test('반경 한가운데에서는 0과 1 사이다 (한 번에 확 뛰지 않는다)', () => {
    const mid = ringStrength(4, 8);
    expect(mid).toBeGreaterThan(0.05);
    expect(mid).toBeLessThan(0.95);
  });
  test('반경이 다르면 같은 거리에서도 세기가 다르다 (넓은 반경이 더 일찍 울린다)', () => {
    expect(ringStrength(5, 8)).toBeGreaterThan(ringStrength(5, 6));
    expect(ringStrength(5, 6)).toBeGreaterThan(0);
    expect(ringStrength(5, 4)).toBe(0);
  });
});

describe('bellCue: 세기 → 울림의 모양', () => {
  test('세기 0이면 조용하다 (소리·진동·흔들림이 모두 0)', () => {
    expect(bellCue(0)).toEqual({ hz: 0, scale: 1, shakeDeg: 0, pitchHz: 0, vibrateMs: 0 });
  });
  test('세기가 약간만 있어도 울리고, hz는 최소~최대 범위 안이다', () => {
    const lo = bellCue(0.01), hi = bellCue(1);
    expect(lo.hz).toBeGreaterThanOrEqual(CATCH.ringMinHz);
    expect(hi.hz).toBeLessThanOrEqual(CATCH.ringMaxHz);
    expect(hi.hz).toBeCloseTo(CATCH.ringMaxHz, 6);
  });
  test('모든 값이 세기에 따라 단조 증가한다', () => {
    let prev = bellCue(0.01);
    for (let s = 0.02; s <= 1.0001; s += 0.02) {
      const cur = bellCue(Math.min(1, s));
      expect(cur.hz).toBeGreaterThanOrEqual(prev.hz - 1e-9);
      expect(cur.scale).toBeGreaterThanOrEqual(prev.scale - 1e-9);
      expect(cur.shakeDeg).toBeGreaterThanOrEqual(prev.shakeDeg - 1e-9);
      expect(cur.pitchHz).toBeGreaterThanOrEqual(prev.pitchHz - 1e-9);
      expect(cur.vibrateMs).toBeGreaterThanOrEqual(prev.vibrateMs - 1e-9);
      prev = cur;
    }
  });
  test('범위를 벗어난 세기나 NaN은 안전하다 (0~1로 잘라 쓴다)', () => {
    expect(bellCue(NaN)).toEqual(bellCue(0));
    expect(bellCue(-3)).toEqual(bellCue(0));
    expect(bellCue(7)).toEqual(bellCue(1));
  });
  test('진동은 한 번에 길어도 150ms를 넘지 않는다 (아이 손에 부담이 없다)', () => {
    expect(bellCue(1).vibrateMs).toBeLessThanOrEqual(150);
  });
});

describe('createBellClock: 박자', () => {
  test('hz 4면 250ms마다, 0.4면 2500ms마다 울린다', () => {
    const fast = createBellClock();
    let rings = 0;
    for (let t = 0; t < 1000; t += 50) if (fast.advance(50, 4)) rings++;
    expect(rings).toBe(4);
    const slow = createBellClock();
    rings = 0;
    for (let t = 0; t < 5000; t += 50) if (slow.advance(50, 0.4)) rings++;
    expect(rings).toBe(2);
  });
  test('hz 0이면 영원히 울리지 않고 쌓인 시간도 비운다', () => {
    const c = createBellClock();
    c.advance(900, 1); // 거의 한 번 울릴 만큼 쌓임
    for (let i = 0; i < 100; i++) expect(c.advance(100, 0)).toBe(false);
    expect(c.advance(100, 1)).toBe(false); // 쌓였던 시간이 남아 있지 않으니 곧바로 울리지 않는다
  });
  test('프레임이 길어도(1초) 한 번만 울린다 (연타로 소리가 폭주하지 않는다)', () => {
    const c = createBellClock();
    expect(c.advance(1000, 4)).toBe(true);
    expect(c.advance(10, 4)).toBe(false);
  });
  test('dt가 0·음수·NaN이면 무시한다', () => {
    const c = createBellClock();
    expect(c.advance(0, 4)).toBe(false);
    expect(c.advance(-100, 4)).toBe(false);
    expect(c.advance(NaN, 4)).toBe(false);
    expect(c.advance(250, 4)).toBe(true);
  });
  test('hz가 도중에 바뀌어도 이어진다 (가까워지면 더 빨라진다)', () => {
    const c = createBellClock();
    let rings = 0;
    for (let t = 0; t < 2000; t += 50) if (c.advance(50, 1)) rings++;
    const slowRings = rings;
    rings = 0;
    for (let t = 0; t < 2000; t += 50) if (c.advance(50, 4)) rings++;
    expect(rings).toBeGreaterThan(slowRings * 2);
  });
});

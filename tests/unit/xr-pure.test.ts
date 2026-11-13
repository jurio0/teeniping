import { describe, expect, test } from 'vitest';
import { detectARSupport } from '../../src/xr/capabilities';
import { StabilityTracker, evaluateHit, placementGuidance, yawToward } from '../../src/xr/placement';
import { expandToMinTouch, pickTarget, projectPoint } from '../../src/xr/projection';
import { TrackingMonitor } from '../../src/xr/trackingMonitor';

/** 열 우선(column-major) 4x4 변환: 위치 p, 로컬 +Y를 n 방향으로 기울인 행렬 */
function hitMatrix(p: [number, number, number], tiltDeg = 0, axis: 'x' | 'z' = 'x'): number[] {
  const t = (tiltDeg * Math.PI) / 180;
  const c = Math.cos(t), s = Math.sin(t);
  // 로컬 Y축(열 1)이 월드에서 가리키는 방향
  const y = axis === 'x' ? [0, c, s] : [-s, c, 0];
  return [1, 0, 0, 0, y[0]!, y[1]!, y[2]!, 0, 0, 0, 1, 0, p[0], p[1], p[2], 1];
}

describe('detectARSupport', () => {
  test('보안 컨텍스트가 아니면 insecure', async () => {
    expect(await detectARSupport({ isSecureContext: false, xr: { isSessionSupported: async () => true } })).toEqual({ supported: false, reason: 'insecure' });
  });
  test('navigator.xr가 없으면 no-webxr', async () => {
    expect(await detectARSupport({ isSecureContext: true })).toEqual({ supported: false, reason: 'no-webxr' });
  });
  test('isSessionSupported가 reject/false면 unsupported (throw 없음)', async () => {
    expect(await detectARSupport({ isSecureContext: true, xr: { isSessionSupported: async () => Promise.reject(new Error('x')) } })).toEqual({ supported: false, reason: 'unsupported' });
    expect(await detectARSupport({ isSecureContext: true, xr: { isSessionSupported: async () => false } })).toEqual({ supported: false, reason: 'unsupported' });
  });
  test('true면 ok', async () => {
    let asked = '';
    const r = await detectARSupport({ isSecureContext: true, xr: { isSessionSupported: async (m) => ((asked = m), true) } });
    expect(r).toEqual({ supported: true, reason: 'ok' });
    expect(asked).toBe('immersive-ar');
  });
});

describe('evaluateHit (바닥/탁자 윗면, 거리 0.6~1.5m)', () => {
  const cam: [number, number, number] = [0, 1.2, 0];
  test('윗면(+Y)은 채택하고 법선/거리를 돌려준다', () => {
    const h = evaluateHit(hitMatrix([0, 0.4, -1]), cam)!;
    expect(h).not.toBeNull();
    expect(h.normal[1]).toBeCloseTo(1, 5);
    expect(h.dist).toBeCloseTo(Math.hypot(0, -0.8, -1), 5);
    expect(h.pos).toEqual([0, 0.4, -1]);
  });
  test('기울기 19°는 통과, 21°는 거부 (cos20° 기준)', () => {
    expect(evaluateHit(hitMatrix([0, 0.4, -1], 19), cam)).not.toBeNull();
    expect(evaluateHit(hitMatrix([0, 0.4, -1], 21), cam)).toBeNull();
  });
  test('벽면(법선이 수평)은 제외', () => {
    expect(evaluateHit(hitMatrix([0, 1, -1], 90), cam)).toBeNull();
  });
  test('아래를 향한 면(천장 반대)도 제외', () => {
    expect(evaluateHit(hitMatrix([0, 1, -1], 180), cam)).toBeNull();
  });
  test('거리 경계: 0.59m와 1.51m는 거부, 0.6m와 1.5m는 통과', () => {
    const cam0: [number, number, number] = [0, 0, 0];
    expect(evaluateHit(hitMatrix([0.59, 0, 0]), cam0)).toBeNull();
    expect(evaluateHit(hitMatrix([1.51, 0, 0]), cam0)).toBeNull();
    expect(evaluateHit(hitMatrix([0.6, 0, 0]), cam0)).not.toBeNull();
    expect(evaluateHit(hitMatrix([1.5, 0, 0]), cam0)).not.toBeNull();
  });
  test('NaN이 섞인 행렬은 거부', () => {
    const m = hitMatrix([0, 0, -1]);
    m[13] = NaN;
    expect(evaluateHit(m, cam)).toBeNull();
  });
});

describe('StabilityTracker (400ms, 위치 5cm, 법선 10°)', () => {
  const cand = (x: number, nTilt = 0) => {
    const t = (nTilt * Math.PI) / 180;
    return { pos: [x, 0, -1] as [number, number, number], normal: [0, Math.cos(t), Math.sin(t)] as [number, number, number], dist: 1 };
  };
  test('400ms 동안 편차 5cm 이내면 안정', () => {
    const s = new StabilityTracker();
    for (let t = 0; t <= 400; t += 50) s.push(t, cand(0.02 * Math.sin(t)));
    expect(s.stable()).not.toBeNull();
  });
  test('400ms가 되기 전에는 안정이 아니다', () => {
    const s = new StabilityTracker();
    for (let t = 0; t <= 350; t += 50) s.push(t, cand(0));
    expect(s.stable()).toBeNull();
  });
  test('편차 6cm면 안정이 아니다', () => {
    const s = new StabilityTracker();
    for (let t = 0; t <= 500; t += 50) s.push(t, cand(t % 100 === 0 ? 0 : 0.06));
    expect(s.stable()).toBeNull();
  });
  test('법선 변화 11°면 안정이 아니다', () => {
    const s = new StabilityTracker();
    for (let t = 0; t <= 500; t += 50) s.push(t, cand(0, t % 100 === 0 ? 0 : 11));
    expect(s.stable()).toBeNull();
  });
  test('중간에 후보가 사라지면(null) 처음부터 다시', () => {
    const s = new StabilityTracker();
    for (let t = 0; t <= 300; t += 50) s.push(t, cand(0));
    s.push(350, null);
    for (let t = 400; t <= 650; t += 50) s.push(t, cand(0));
    expect(s.stable()).toBeNull();
    s.push(800, cand(0));
    expect(s.stable()).not.toBeNull();
  });
  test('stable()은 최근 안정 후보의 위치를 돌려주고 reset하면 비운다', () => {
    const s = new StabilityTracker();
    for (let t = 0; t <= 500; t += 50) s.push(t, cand(0.3));
    expect(s.stable()!.pos[0]).toBeCloseTo(0.3, 5);
    s.reset();
    expect(s.stable()).toBeNull();
  });
});

describe('yawToward / placementGuidance', () => {
  test('카메라 쪽을 향하는 yaw (수평만)', () => {
    expect(yawToward([0, 0, 0], [0, 1.5, 2])).toBeCloseTo(0, 5); // 카메라가 +Z에 있으면 yaw 0
    expect(yawToward([0, 0, 0], [2, 1.5, 0])).toBeCloseTo(Math.PI / 2, 5);
    expect(yawToward([0, 0, 0], [0, 3, 0])).toBe(0); // 바로 위: 방향 없음
  });
  test('8초 보조 안내, 15초 2D 제안', () => {
    expect(placementGuidance(7999)).toBe('none');
    expect(placementGuidance(8000)).toBe('hint');
    expect(placementGuidance(14999)).toBe('hint');
    expect(placementGuidance(15000)).toBe('offer-2d');
  });
});

describe('projection', () => {
  // 카메라 원점, -Z 방향 응시, 수직 FOV 90°, 정사각 뷰포트 → projection 행렬
  const f = 1;
  const near = 0.01, far = 100;
  const proj = [f, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const vp = { width: 400, height: 400 };

  test('카메라 정면의 점은 화면 중앙', () => {
    const p = projectPoint([0, 0, -2], identity, proj, vp);
    expect(p.visible).toBe(true);
    expect(p.x).toBeCloseTo(200, 3);
    expect(p.y).toBeCloseTo(200, 3);
  });
  test('오른쪽/위의 점은 화면 오른쪽/위쪽(y는 작아짐)', () => {
    const p = projectPoint([1, 1, -2], identity, proj, vp);
    expect(p.x).toBeCloseTo(300, 3);
    expect(p.y).toBeCloseTo(100, 3);
  });
  test('카메라 뒤의 점은 visible:false', () => {
    expect(projectPoint([0, 0, 2], identity, proj, vp).visible).toBe(false);
  });
  test('clip 밖(far 너머, 시야 밖)은 visible:false', () => {
    expect(projectPoint([0, 0, -200], identity, proj, vp).visible).toBe(false);
    expect(projectPoint([50, 0, -2], identity, proj, vp).visible).toBe(false);
  });
  test('devicePixelRatio를 곱하지 않고 CSS px 기준', () => {
    const p = projectPoint([0, 0, -2], identity, proj, { width: 390, height: 844 });
    expect(p.x).toBeCloseTo(195, 3);
    expect(p.y).toBeCloseTo(422, 3);
  });

  test('expandToMinTouch: 48×48을 중심 유지한 채 64×64로', () => {
    expect(expandToMinTouch({ x: 100, y: 100, w: 48, h: 48 })).toEqual({ x: 92, y: 92, w: 64, h: 64 });
    expect(expandToMinTouch({ x: 0, y: 0, w: 100, h: 20 })).toEqual({ x: 0, y: -22, w: 100, h: 64 });
  });

  test('pickTarget: 겹치면 화면 중심 거리 → 앞쪽 z, HUD에 가려진 대상은 제외', () => {
    const targets = [
      { id: 'far', rect: { x: 100, y: 100, w: 100, h: 100 }, z: 0.9 },
      { id: 'near', rect: { x: 100, y: 100, w: 100, h: 100 }, z: 0.2 },
    ];
    expect(pickTarget(targets, { x: 150, y: 150 }, [])).toBe('near');
    // 눌린 점에서 가장 가까운 중심을 가진 대상을 고른다
    const side = [
      { id: 'left', rect: { x: 0, y: 100, w: 100, h: 100 }, z: 0.5 },
      { id: 'right', rect: { x: 90, y: 100, w: 100, h: 100 }, z: 0.5 },
    ];
    // left 중심 x=50, right 중심 x=140. 겹치는 구간(90~100)에서 가까운 쪽을 고른다.
    expect(pickTarget(side, { x: 98, y: 150 }, [])).toBe('right'); // |98-140|=42 < |98-50|=48
    expect(pickTarget(side, { x: 92, y: 150 }, [])).toBe('left'); // |92-50|=42 < |92-140|=48
    expect(pickTarget(targets, { x: 150, y: 150 }, [{ x: 0, y: 100, w: 400, h: 100 }])).toBeNull();
    expect(pickTarget(targets, { x: 5, y: 5 }, [])).toBeNull();
  });
});

describe('TrackingMonitor', () => {
  function rec() {
    const events: string[] = [];
    const m = new TrackingMonitor((e) => events.push(e));
    return { m, events };
  }
  const ok = (x = 0) => ({ valid: true, pos: [x, 0, 0] as [number, number, number] });
  const bad = { valid: false };

  test('pose가 500ms 사라지면 lost 한 번', () => {
    const { m, events } = rec();
    m.onFrame(0, ok());
    for (let t = 100; t <= 450; t += 50) m.onFrame(t, bad);
    expect(events).toEqual([]);
    m.onFrame(600, bad);
    m.onFrame(700, bad);
    expect(events).toEqual(['lost']);
  });
  test('복귀 후 500ms 안정적이어야 recovered', () => {
    const { m, events } = rec();
    m.onFrame(0, ok());
    m.onFrame(100, bad); m.onFrame(700, bad);
    m.onFrame(800, ok());
    m.onFrame(1200, ok());
    expect(events).toEqual(['lost']);
    m.onFrame(1300, ok());
    expect(events).toEqual(['lost', 'recovered']);
    m.onFrame(1400, ok());
    expect(events).toEqual(['lost', 'recovered']);
  });
  test('복귀 중 다시 끊기면 안정 시간이 처음부터', () => {
    const { m, events } = rec();
    m.onFrame(0, ok()); m.onFrame(100, bad); m.onFrame(700, bad);
    m.onFrame(800, ok()); m.onFrame(1100, ok());
    m.onFrame(1150, bad);
    m.onFrame(1200, ok()); m.onFrame(1600, ok());
    expect(events).toEqual(['lost']);
    m.onFrame(1700, ok());
    expect(events).toEqual(['lost', 'recovered']);
  });
  test('10초 지속되면 fallback-offer 한 번', () => {
    const { m, events } = rec();
    m.onFrame(0, ok()); m.onFrame(100, bad);
    for (let t = 1000; t <= 12000; t += 1000) m.onFrame(t, bad);
    expect(events.filter((e) => e === 'fallback-offer')).toHaveLength(1);
    expect(events.filter((e) => e === 'lost')).toHaveLength(1);
  });
  test('한 프레임에 0.5m 초과 이동하면 discontinuity', () => {
    const { m, events } = rec();
    m.onFrame(0, ok(0));
    m.onFrame(16, ok(0.4));
    expect(events).toEqual([]);
    m.onFrame(32, ok(1.0));
    expect(events).toEqual(['discontinuity']);
  });
  test('끊겼다 돌아온 첫 프레임의 위치 점프는 discontinuity로 세지 않는다 (이미 lost 처리)', () => {
    const { m, events } = rec();
    m.onFrame(0, ok(0)); m.onFrame(100, bad); m.onFrame(700, bad);
    m.onFrame(800, ok(3));
    expect(events).toEqual(['lost']);
  });
});

import { evaluateSurface } from '../../src/xr/placement';
import { projectNdc } from '../../src/xr/projection';

describe('evaluateSurface (숨기기용 표면: 0.3~4m, 기울기 25° 이하)', () => {
  const cam: [number, number, number] = [0, 1.2, 0];
  test('윗면은 통과하고 위치·거리를 돌려준다', () => {
    const h = evaluateSurface(hitMatrix([0, 0, -2]), cam)!;
    expect(h.pos).toEqual([0, 0, -2]);
    expect(h.dist).toBeCloseTo(Math.hypot(1.2, 2), 5);
  });
  test('기울기 24°는 통과, 26°는 거부 (cos25° 기준)', () => {
    expect(evaluateSurface(hitMatrix([0, 0, -2], 24), cam)).not.toBeNull();
    expect(evaluateSurface(hitMatrix([0, 0, -2], 26), cam)).toBeNull();
  });
  test('벽·천장 쪽은 거부', () => {
    expect(evaluateSurface(hitMatrix([0, 1, -2], 90), cam)).toBeNull();
    expect(evaluateSurface(hitMatrix([0, 1, -2], 180), cam)).toBeNull();
  });
  test('거리 0.3m 미만·4m 초과는 거부, 경계는 통과 (배치용 0.6~1.5m보다 넓다)', () => {
    const c0: [number, number, number] = [0, 0, 0];
    expect(evaluateSurface(hitMatrix([0.29, 0, 0]), c0)).toBeNull();
    expect(evaluateSurface(hitMatrix([0.3, 0, 0]), c0)).not.toBeNull();
    expect(evaluateSurface(hitMatrix([4.0, 0, 0]), c0)).not.toBeNull();
    expect(evaluateSurface(hitMatrix([4.01, 0, 0]), c0)).toBeNull();
    expect(evaluateSurface(hitMatrix([3, 0, 0]), c0)).not.toBeNull(); // 배치용 evaluateHit은 거부하는 거리
    expect(evaluateHit(hitMatrix([3, 0, 0]), c0)).toBeNull();
  });
  test('NaN·짧은 행렬은 거부', () => {
    const m = hitMatrix([0, 0, -2]);
    m[12] = NaN;
    expect(evaluateSurface(m, cam)).toBeNull();
    expect(evaluateSurface([1, 0, 0], cam)).toBeNull();
  });
});

describe('projectNdc (화살표용: 앞뒤와 NDC를 함께 돌려준다)', () => {
  const f = 1, near = 0.01, far = 100;
  const proj = [f, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  test('정면 점은 ndc (0,0), behind=false', () => {
    const p = projectNdc([0, 0, -3], I, proj);
    expect(p.behind).toBe(false);
    expect(p.x).toBeCloseTo(0, 6);
    expect(p.y).toBeCloseTo(0, 6);
  });
  test('오른쪽 위는 x>0, y>0', () => {
    const p = projectNdc([1, 1, -2], I, proj);
    expect(p.x).toBeCloseTo(0.5, 6);
    expect(p.y).toBeCloseTo(0.5, 6);
  });
  test('카메라 뒤는 behind=true이고 유한한 값', () => {
    const p = projectNdc([1, 0, 3], I, proj);
    expect(p.behind).toBe(true);
    expect(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)).toBe(true);
  });
  test('시야 밖(옆)도 behind=false로 NDC 범위를 넘는다', () => {
    const p = projectNdc([10, 0, -2], I, proj);
    expect(p.behind).toBe(false);
    expect(p.x).toBeGreaterThan(1);
  });
});

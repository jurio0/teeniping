export interface Pt {
  x: number;
  y: number;
}

export type ShapeId =
  | 'heart' | 'star' | 'flower' | 'cloud' | 'moon' | 'drop' | 'leaf' | 'house'
  | 'cupcake' | 'crown' | 'gem' | 'sun' | 'balloon' | 'umbrella' | 'apple' | 'fish';

/** 도감·친구 표에서 쓰는 고정 순서 */
export const SHAPE_IDS: readonly ShapeId[] = [
  'heart', 'star', 'flower', 'cloud', 'moon', 'drop', 'leaf', 'house',
  'cupcake', 'crown', 'gem', 'sun', 'balloon', 'umbrella', 'apple', 'fish',
];

export const SHAPE_NAME_KO: Record<ShapeId, string> = {
  heart: '하트', star: '별', flower: '꽃', cloud: '구름', moon: '초승달', drop: '물방울', leaf: '잎사귀', house: '집',
  cupcake: '컵케이크', crown: '왕관', gem: '보석', sun: '해님', balloon: '풍선', umbrella: '우산', apple: '사과', fish: '물고기',
};

const TAU = Math.PI * 2;

/** 중심 (cx,cy), 반지름 r, 각도 a(0 = 위쪽, 시계 방향)의 점 */
const polar = (cx: number, cy: number, r: number, a: number): Pt => ({ x: cx + r * Math.sin(a), y: cy - r * Math.cos(a) });

/** 닫힌 다각형을 촘촘한 점열로 (꼭짓점을 직선으로 잇는다) */
function polygon(corners: Pt[], per = 120): Pt[] {
  const out: Pt[] = [];
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    for (let k = 0; k < per; k++) out.push({ x: a.x + ((b.x - a.x) * k) / per, y: a.y + ((b.y - a.y) * k) / per });
  });
  return out;
}

/** 3차 베지에 한 조각 */
function bezier(a: Pt, c1: Pt, c2: Pt, b: Pt, steps = 90): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < steps; i++) {
    const t = i / steps, u = 1 - t;
    out.push({
      x: u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x,
      y: u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y,
    });
  }
  return out;
}

/** 베지에 조각들을 이어 닫힌 선으로: [시작점, [c1, c2, 끝점], …]. 마지막 끝점은 시작점과 같아야 한다 */
function path(start: Pt, segs: [Pt, Pt, Pt][]): Pt[] {
  const out: Pt[] = [];
  let cur = start;
  for (const [c1, c2, end] of segs) {
    out.push(...bezier(cur, c1, c2, end));
    cur = end;
  }
  return out;
}
const P = (x: number, y: number): Pt => ({ x, y });

/** 모양별 원시 곡선(좌표계는 자유. 아래에서 0~1 상자로 정규화한다). 시계 방향, 닫힌 선 */
const RAW: Record<ShapeId, () => Pt[]> = {
  heart: () => {
    const out: Pt[] = [];
    for (let i = 0; i <= 4000; i++) {
      const t = (i / 4000) * TAU;
      out.push({ x: 16 * Math.sin(t) ** 3, y: -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) });
    }
    return out;
  },
  // 5각 별: 바깥 꼭짓점과 안쪽 꼭짓점을 번갈아 (안쪽 비율 0.5)
  star: () => polygon(Array.from({ length: 10 }, (_, i) => polar(0, 0, i % 2 === 0 ? 1 : 0.5, (i * TAU) / 10)), 120),
  // 꽃: 5장의 둥근 꽃잎 (반지름이 꽃잎 수만큼 출렁인다)
  flower: () => Array.from({ length: 3001 }, (_, i) => {
    const a = (i / 3000) * TAU;
    return polar(0, 0, 0.62 + 0.38 * Math.abs(Math.cos((5 * a) / 2)) ** 0.8, a);
  }),
  // 구름: 아래가 평평하고 위로 둥근 혹이 셋
  cloud: () => path(P(0.12, 0.78), [
    [P(-0.12, 0.78), P(-0.12, 0.42), P(0.2, 0.46)],
    [P(0.12, 0.1), P(0.62, 0.02), P(0.7, 0.34)],
    [P(0.95, 0.2), P(1.18, 0.5), P(0.98, 0.7)],
    [P(1.1, 0.8), P(1.0, 0.78), P(0.9, 0.78)],
    [P(0.64, 0.78), P(0.38, 0.78), P(0.12, 0.78)],
  ]),
  // 초승달: 큰 원에서, 오른쪽으로 치우친 원을 덜어 낸 모양. 바깥 호(왼쪽이 불룩)와 안쪽 호(오른쪽에서 파인)가 위·아래 뾰족한 두 끝에서 만난다
  moon: () => {
    const R1 = 1, R2 = 0.8, d = 0.5; // 큰 원 중심 (0,0), 덜어 낼 원 중심 (d,0)
    const a = (R1 * R1 - R2 * R2 + d * d) / (2 * d), h = Math.sqrt(R1 * R1 - a * a);
    const out: Pt[] = [];
    // 바깥 호: 위 끝(a,-h)에서 왼쪽을 돌아 아래 끝(a,h)까지. 각도는 x축 기준(+x가 0, 화면 아래가 +y)
    const tTop = Math.atan2(-h, a), tBot = Math.atan2(h, a);
    const outerSpan = TAU - (tBot - tTop); // 오른쪽 작은 부분을 뺀 큰 호
    for (let i = 0; i <= 2000; i++) { const t = tTop - (outerSpan * i) / 2000; out.push({ x: R1 * Math.cos(t), y: R1 * Math.sin(t) }); }
    // 안쪽 호: 아래 끝에서 위 끝까지, 덜어 낼 원의 **왼쪽**(큰 원 안쪽을 향해 불룩한) 호를 따라 간다.
    // 덜어 낼 원 중심에서 본 두 끝의 각도 사이에서, 지름이 큰 쪽(180° 근처, 왼쪽)을 지나도록 위→아래 순서를 맞춘다.
    const uBot = Math.atan2(h, a - d), uTop = Math.atan2(-h, a - d);
    // uBot≈+1.5rad(아래), uTop≈-1.5rad(위). 왼쪽(π)을 지나려면 아래(+)에서 π를 거쳐 위(-)로: uBot → π → TAU+uTop
    const innerSpan = TAU + uTop - uBot;
    for (let i = 0; i <= 2000; i++) { const u = uBot + (innerSpan * i) / 2000; out.push({ x: d + R2 * Math.cos(u), y: R2 * Math.sin(u) }); }
    return out;
  },
  // 물방울: 위가 뾰족하고 아래가 둥근 방울
  drop: () => path(P(0.5, 0.0), [
    [P(0.58, 0.22), P(0.98, 0.5), P(0.98, 0.7)],
    [P(0.98, 0.9), P(0.76, 1.0), P(0.5, 1.0)],
    [P(0.24, 1.0), P(0.02, 0.9), P(0.02, 0.7)],
    [P(0.02, 0.5), P(0.42, 0.22), P(0.5, 0.0)],
  ]),
  // 잎사귀: 아래 왼쪽에서 위 오른쪽으로 뻗은, 양끝이 뾰족한 타원 잎
  leaf: () => path(P(0.08, 0.92), [
    [P(0.0, 0.5), P(0.35, 0.05), P(0.95, 0.05)],
    [P(0.95, 0.55), P(0.55, 0.98), P(0.08, 0.92)],
  ]),
  // 집: 지붕이 뾰족한 오각형 윤곽 (안쪽이 넓게 비어 있어 가운데를 가로질러도 선을 스치지 않는다)
  house: () => polygon([P(0.5, 0.0), P(1.0, 0.42), P(1.0, 1.0), P(0.0, 1.0), P(0.0, 0.42)], 140),
  // 컵케이크: 위는 물결치는 크림 봉우리 셋, 아래는 직선으로 좁아지는 컵. 크림 아래 가장자리와 컵 윗변이 같은 선이라 가운데에 가로선이 생기지 않는다
  cupcake: () => {
    const left = P(0.02, 0.5), right = P(0.98, 0.5);
    const cream = path(left, [
      [P(-0.06, 0.2), P(0.2, 0.0), P(0.34, 0.12)],
      [P(0.4, -0.08), P(0.6, -0.08), P(0.66, 0.12)],
      [P(0.8, 0.0), P(1.06, 0.2), right],
    ]);
    const cup = polygon([right, P(0.84, 1.0), P(0.16, 1.0), left], 120).slice(0, -120); // 마지막 변(컵 윗변)은 크림 시작점으로 이미 이어진다
    return [...cream, ...cup];
  },
  // 왕관: 평평한 밑단 위에 뾰족한 세 봉우리
  crown: () => polygon([P(0.0, 0.95), P(0.0, 0.2), P(0.25, 0.55), P(0.5, 0.0), P(0.75, 0.55), P(1.0, 0.2), P(1.0, 0.95)], 120),
  // 보석: 위가 평평한 다이아몬드(윗면·허리·아래 뾰족)
  gem: () => polygon([P(0.2, 0.0), P(0.8, 0.0), P(1.0, 0.32), P(0.5, 1.0), P(0.0, 0.32)], 150),
  // 해님: 큰 둥근 얼굴 둘레에 짧은 빛살 12개 (별과 구별된다). cos(12a)가 한 바퀴에 봉우리 12개를 만든다
  sun: () => Array.from({ length: 4801 }, (_, i) => {
    const a = (i / 4800) * TAU;
    const spike = Math.max(0, Math.cos(12 * a)) ** 3;
    return polar(0, 0, 0.78 + 0.22 * spike, a);
  }),
  // 풍선: 위가 둥근 풍선과 아래의 작은 매듭 삼각형
  balloon: () => path(P(0.5, 0.0), [
    [P(0.84, 0.0), P(1.0, 0.3), P(0.94, 0.54)],
    [P(0.9, 0.74), P(0.66, 0.84), P(0.56, 0.88)],
    [P(0.6, 0.92), P(0.7, 0.98), P(0.74, 1.04)],
    [P(0.62, 1.0), P(0.38, 1.0), P(0.26, 1.04)],
    [P(0.3, 0.98), P(0.4, 0.92), P(0.44, 0.88)],
    [P(0.34, 0.84), P(0.1, 0.74), P(0.06, 0.54)],
    [P(0.0, 0.3), P(0.16, 0.0), P(0.5, 0.0)],
  ]),
  // 우산: 반원 지붕에 물결 가장자리, 가운데 위 꼭지
  umbrella: () => path(P(0.0, 0.6), [
    [P(0.0, 0.2), P(0.22, 0.0), P(0.5, 0.0)],
    [P(0.78, 0.0), P(1.0, 0.2), P(1.0, 0.6)],
    [P(0.92, 0.5), P(0.84, 0.5), P(0.75, 0.6)],
    [P(0.67, 0.5), P(0.58, 0.5), P(0.5, 0.6)],
    [P(0.42, 0.5), P(0.33, 0.5), P(0.25, 0.6)],
    [P(0.17, 0.5), P(0.08, 0.5), P(0.0, 0.6)],
  ]),
  // 사과: 위가 오목한 통통한 몸통
  apple: () => path(P(0.5, 0.16), [
    [P(0.62, 0.0), P(0.9, 0.0), P(0.98, 0.34)],
    [P(1.06, 0.7), P(0.8, 1.0), P(0.62, 0.98)],
    [P(0.56, 0.97), P(0.52, 0.94), P(0.5, 0.94)],
    [P(0.48, 0.94), P(0.44, 0.97), P(0.38, 0.98)],
    [P(0.2, 1.0), P(-0.06, 0.7), P(0.02, 0.34)],
    [P(0.1, 0.0), P(0.38, 0.0), P(0.5, 0.16)],
  ]),
  // 물고기: 둥근 몸통과 갈라진 꼬리
  fish: () => path(P(0.0, 0.5), [
    [P(0.16, 0.12), P(0.5, 0.0), P(0.72, 0.36)],
    [P(0.82, 0.18), P(0.94, 0.06), P(1.0, 0.0)],
    [P(0.94, 0.24), P(0.94, 0.4), P(0.9, 0.5)],
    [P(0.94, 0.6), P(0.94, 0.76), P(1.0, 1.0)],
    [P(0.94, 0.94), P(0.82, 0.82), P(0.72, 0.64)],
    [P(0.5, 1.0), P(0.16, 0.88), P(0.0, 0.5)],
  ]),
};

const cache = new Map<string, Pt[]>();

/**
 * 0~1 상자 안의 닫힌 선을 호 길이가 거의 같은 간격의 n개 점으로 돌려준다(마지막 점과 첫 점 사이도 한 간격).
 * 긴 쪽을 1로 맞추고 상자 한가운데에 놓는다. 호출자가 배열을 바꿔도 캐시는 오염되지 않는다(복사본을 돌려준다).
 */
export function shapePoints(id: ShapeId, n: number): Pt[] {
  const key = `${id}:${n}`;
  let hit = cache.get(key);
  if (!hit) {
    hit = resample(RAW[id](), n);
    cache.set(key, hit);
  }
  return hit.map((p) => ({ x: p.x, y: p.y }));
}

function resample(raw: Pt[], n: number): Pt[] {
  const xs = raw.map((p) => p.x), ys = raw.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const scale = Math.max(maxX - minX, maxY - minY);
  const offX = (1 - (maxX - minX) / scale) / 2, offY = (1 - (maxY - minY) / scale) / 2;
  const norm = raw.map((p) => ({ x: (p.x - minX) / scale + offX, y: (p.y - minY) / scale + offY }));
  // 닫힌 선: 마지막 점에서 첫 점으로 돌아오는 간격도 길이에 넣는다
  const closed = [...norm, norm[0]!];
  const cum = [0];
  for (let i = 1; i < closed.length; i++) cum.push(cum[i - 1]! + Math.hypot(closed[i]!.x - closed[i - 1]!.x, closed[i]!.y - closed[i - 1]!.y));
  const total = cum[cum.length - 1]!;
  const out: Pt[] = [];
  let j = 0;
  for (let k = 0; k < n; k++) {
    const target = (k / n) * total;
    while (j < cum.length - 2 && cum[j + 1]! < target) j++;
    const span = cum[j + 1]! - cum[j]! || 1;
    const f = (target - cum[j]!) / span;
    out.push({ x: closed[j]!.x + (closed[j + 1]!.x - closed[j]!.x) * f, y: closed[j]!.y + (closed[j + 1]!.y - closed[j]!.y) * f });
  }
  return out;
}

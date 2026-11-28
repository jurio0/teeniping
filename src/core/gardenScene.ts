/**
 * 정원 풍경의 순수 모델. 위치·크기·그리기 순서·풍성함의 단계는 모두 여기 표에서만 정하고,
 * 화면(GardenScene)은 이 표를 읽어 그리기만 한다. 좌표는 풍경 상자 안의 퍼센트(0-100)이고,
 * y가 클수록 앞(가까운 쪽)이다.
 */

export type SkyPhase = 'day' | 'dusk' | 'night';

const DUSK_FROM = 17;
const NIGHT_FROM = 20;
const DAY_FROM = 6;

/** 시각(0-24)으로 하늘의 시간대를 정한다. 범위 밖은 하루 안으로 접는다 */
export function skyPhase(hour: number): SkyPhase {
  const h = Number.isFinite(hour) ? ((Math.floor(hour) % 24) + 24) % 24 : 12;
  if (h >= NIGHT_FROM || h < DAY_FROM) return 'night';
  return h >= DUSK_FROM ? 'dusk' : 'day';
}

export interface Anchor {
  xPct: number;
  yPct: number;
  /** 깊이에 따른 크기. 앞쪽일수록 크다 */
  scale: number;
}

const HORIZON_Y = 40;
const FRONT_Y = 96;
const SCALE_FAR = 0.6;
const SCALE_NEAR = 1.1;

/** 풍경 안 깊이(y)에서 크기를 유도한다. 앵커의 scale은 모두 이 함수로 만든다 */
export function depthScale(yPct: number): number {
  const t = (yPct - HORIZON_Y) / (FRONT_Y - HORIZON_Y);
  return Math.round(Math.max(0.3, SCALE_FAR + t * (SCALE_NEAR - SCALE_FAR)) * 1000) / 1000;
}

/** 그리기 순서(z-index). 앞쪽(y가 큰 쪽)이 위에 그려진다. 풍경 안 모든 것이 이 한 곳에서 순서를 얻는다 */
export function depthZ(yPct: number): number {
  return Math.round(yPct * 10);
}

const at = (xPct: number, yPct: number): Anchor => ({ xPct, yPct, scale: depthScale(yPct) });

/** 친구 3칸: 왼쪽에서 오른쪽 순서로 앞쪽 잔디에 선다 (가운데 친구는 돌길 위) */
export const FRIEND_ANCHORS: readonly Anchor[] = [at(27, 91), at(50, 94), at(73, 91)];

export interface Stroll {
  /** 좌우로 거니는 폭(풍경 폭의 퍼센트) */
  rangePct: number;
  durS: number;
  delayS: number;
  /** 숨쉬는 박자가 서로 어긋나도록 */
  breatheDelayS: number;
}

/** 친구 칸마다 거니는 박자. 셋이 동시에 같은 동작을 하지 않게 어긋나 있다 */
export const FRIEND_STROLL: readonly Stroll[] = [
  { rangePct: 4, durS: 17, delayS: -3, breatheDelayS: 0 },
  { rangePct: 3, durS: 23, delayS: -11, breatheDelayS: -1.1 },
  { rangePct: 4.5, durS: 19, delayS: -7, breatheDelayS: -2.2 },
];

/** 장식 6칸: 울타리 바로 뒤 둘, 울타리 앞 둘, 가까운 잔디 둘 */
export const DECO_ANCHORS: readonly Anchor[] = [at(15, 53), at(85, 54), at(37, 66), at(64, 67), at(11, 77), at(89, 78)];

/** 구불구불한 돌길의 가운데 x. 앞(아래)에서 가운데, 먼 쪽에서 왼쪽으로 휜다 */
export function pathCenterX(yPct: number): number {
  const t = Math.min(1.2, Math.max(0, (100 - yPct) / 56));
  return 50 + 9 * t * Math.sin(t * 4.2);
}

/** 돌길의 반쪽 폭. 멀수록 좁아진다 */
export function pathHalfWidth(yPct: number): number {
  return 2.6 + 0.16 * (Math.min(100, Math.max(44, yPct)) - 44);
}

export const PATH_TOP_Y = 46;

export const PATH_STONES: readonly Anchor[] = [52, 57, 63, 69, 76, 83, 90, 97].map((y, i) => at(pathCenterX(y) + (i % 2 === 0 ? -1.4 : 1.4), y));

export interface FlowerSpot extends Anchor {
  /** 꽃잎 색 번호(팔레트 인덱스) */
  hue: number;
}

const flower = (x: number, y: number, hue: number): FlowerSpot => ({ ...at(x, y), hue });
/** 꽃밭 자리. 풍성함이 커질수록 이 순서로 하나씩 더 핀다. 좌우가 번갈아 채워지게 늘어놓았다 */
export const FLOWER_SPOTS: readonly FlowerSpot[] = [
  flower(22, 76, 0), flower(80, 73.5, 1), flower(5, 76, 2), flower(95, 74, 3),
  flower(18, 71.5, 1), flower(74, 71, 0), flower(7, 92, 3), flower(93, 93, 2),
  flower(36, 80, 0), flower(67, 79, 1), flower(9, 63, 1), flower(92, 62, 0),
  flower(30, 97, 2), flower(71, 98, 3),
];

/** 꽃밭의 흙 자리. 꽃 앞쪽 몇 송이는 이 안에서 핀다 */
export const FLOWER_BEDS: readonly { xPct: number; yPct: number; rx: number; ry: number }[] = [
  { xPct: 20, yPct: 74, rx: 14, ry: 4.4 },
  { xPct: 78, yPct: 72, rx: 13, ry: 4.2 },
];

/** 잔디 풀포기. 돌길 위에는 나지 않는다 */
export const TUFT_SPOTS: readonly Anchor[] = Array.from({ length: 44 }, (_, i) => at(((i * 37 + 11) % 98) + 1, 52 + ((i * 23) % 47))).filter(
  (t) => Math.abs(t.xPct - pathCenterX(t.yPct)) > pathHalfWidth(t.yPct) + 2,
);

export interface TreeSpot extends Anchor {
  kind: 'tree' | 'bush';
}

const tree = (x: number, y: number, kind: TreeSpot['kind']): TreeSpot => ({ ...at(x, y), kind });
/** 언덕 위 나무와 덤불 자리. 첫 번째가 가장 큰 나무 */
export const TREE_SPOTS: readonly TreeSpot[] = [tree(9, 43, 'tree'), tree(91, 43, 'tree'), tree(34, 41, 'tree'), tree(68, 39, 'bush'), tree(52, 40, 'bush')];

export interface Flight {
  xPct: number;
  yPct: number;
  /** 날개 색 번호 */
  hue: number;
  /** 날아다니는 경로 번호(CSS가 몇 가지 경로를 갖고 있다) */
  route: number;
  delayS: number;
  durS: number;
}

const wing = (xPct: number, yPct: number, hue: number, route: number, delayS: number, durS: number): Flight => ({ xPct, yPct, hue, route, delayS, durS });
export const BUTTERFLY_SPOTS: readonly Flight[] = [
  wing(30, 70, 0, 0, 0, 14), wing(70, 58, 1, 1, -4, 17), wing(46, 80, 2, 2, -8, 15), wing(84, 82, 0, 1, -2, 19), wing(16, 58, 1, 2, -11, 16),
];

export interface Drift {
  xPct: number;
  delayS: number;
  durS: number;
  /** 흩날리며 옆으로 흐르는 정도(풍경 폭 퍼센트) */
  driftPct: number;
}

const drift = (xPct: number, delayS: number, durS: number, driftPct: number): Drift => ({ xPct, delayS, durS, driftPct });
export const PETAL_LANES: readonly Drift[] = [
  drift(8, 0, 11, 14), drift(22, -5, 13, 10), drift(36, -9, 12, 16), drift(48, -2, 14, 8), drift(60, -7, 11, 15),
  drift(72, -12, 13, 12), drift(84, -4, 12, 9), drift(94, -10, 15, 11), drift(14, -14, 14, 13), drift(66, -16, 12, 10),
];

export interface Glow {
  xPct: number;
  yPct: number;
  delayS: number;
  durS: number;
}

const glow = (xPct: number, yPct: number, delayS: number, durS: number): Glow => ({ xPct, yPct, delayS, durS });
export const FIREFLY_SPOTS: readonly Glow[] = [
  glow(12, 60, 0, 6), glow(30, 74, -2, 7), glow(52, 66, -4, 6.5), glow(75, 70, -1, 7.5), glow(88, 62, -3, 6),
  glow(20, 86, -5, 8), glow(62, 88, -2.5, 7), glow(40, 54, -6, 7), glow(80, 84, -1.5, 6.5), glow(6, 78, -3.5, 7.5),
  glow(94, 76, -4.5, 6), glow(46, 92, -0.5, 8),
];

export interface CloudLane {
  /** 움직임을 줄였을 때 멈춰 서는 자리 */
  xPct: number;
  yPct: number;
  scale: number;
  delayS: number;
  durS: number;
}

export const CLOUD_LANES: readonly CloudLane[] = [
  { xPct: 18, yPct: 9, scale: 1, delayS: -20, durS: 90 },
  { xPct: 62, yPct: 19, scale: 0.7, delayS: -55, durS: 120 },
  { xPct: 84, yPct: 6, scale: 0.55, delayS: -75, durS: 105 },
  { xPct: 36, yPct: 24, scale: 0.85, delayS: -35, durS: 135 },
];

export interface Star {
  xPct: number;
  yPct: number;
  /** 0-2: 작은 별부터 큰 별 */
  size: 0 | 1 | 2;
  delayS: number;
}

/** 밤하늘의 별. 언덕 위 하늘에만 둔다. 어느 기기에서나 같은 하늘이 되도록 계산으로 정해 둔다 */
export const STAR_SPOTS: readonly Star[] = Array.from({ length: 22 }, (_, i) => ({
  xPct: ((i * 41 + 13) % 96) + 2,
  yPct: 3 + ((i * 29) % 31),
  size: (i % 3) as Star['size'],
  delayS: -((i * 0.37) % 3),
}));

/** 풍경 속 그림 종류마다 한 변의 기준 크기(풍경 폭의 비율). 실제 크기는 깊이(scale)를 곱해 얻는다 */
export const ENTITY_SIZE = { friend: 0.24, decoration: 0.22, tree: 0.38, bush: 0.2, flower: 0.1, butterfly: 0.07 } as const;
export type EntityKind = keyof typeof ENTITY_SIZE;

/** 그림 한 변의 길이(풍경 폭의 퍼센트). 화면은 크기를 따로 정하지 않고 이 함수를 읽는다 */
export function entityPct(kind: EntityKind, scale: number): number {
  return Math.round(ENTITY_SIZE[kind] * scale * 1000) / 10;
}

/** 울타리가 서 있는 깊이. 이보다 멀리 선 장식은 울타리 뒤로 가려진다 */
export const FENCE_Y = 58;

/** 줄무늬 잔디의 줄 경계(y). 줄 사이 간격이 앞으로 갈수록 넓어져 원근이 생긴다 */
export const LAWN_STRIPES: readonly number[] = [50, 54, 58, 63, 69, 76, 84, 92, 100];

export interface GardenGrowth {
  /** 0(빈 정원)에서 5(가장 풍성)까지 */
  tier: 0 | 1 | 2 | 3 | 4 | 5;
  flowers: number;
  butterflies: number;
  trees: number;
  petals: number;
  fireflies: number;
  clouds: number;
  /** 하늘에 무지개가 걸리는가. 친구를 많이 만난 정원의 선물 */
  rainbow: boolean;
}

interface GrowthRow extends GardenGrowth {
  /** 이 단계가 시작되는 만난 친구 수 */
  minFriends: number;
}

const GROWTH_TABLE: readonly GrowthRow[] = [
  { minFriends: 0, tier: 0, flowers: 4, butterflies: 0, trees: 1, petals: 3, fireflies: 3, clouds: 1, rainbow: false },
  { minFriends: 1, tier: 1, flowers: 6, butterflies: 1, trees: 2, petals: 4, fireflies: 5, clouds: 2, rainbow: false },
  { minFriends: 5, tier: 2, flowers: 8, butterflies: 2, trees: 3, petals: 5, fireflies: 6, clouds: 2, rainbow: false },
  { minFriends: 15, tier: 3, flowers: 10, butterflies: 3, trees: 4, petals: 6, fireflies: 8, clouds: 3, rainbow: false },
  { minFriends: 40, tier: 4, flowers: 12, butterflies: 4, trees: 5, petals: 8, fireflies: 10, clouds: 3, rainbow: true },
  { minFriends: 100, tier: 5, flowers: 14, butterflies: 5, trees: 5, petals: 10, fireflies: 12, clouds: 4, rainbow: true },
];

/** 만난 친구 수 → 풍경의 풍성함. 친구를 모을수록 정원이 자란다 */
export function gardenGrowth(metFriends: number): GardenGrowth {
  const n = Number.isFinite(metFriends) ? Math.max(0, Math.floor(metFriends)) : 0;
  let row = GROWTH_TABLE[0]!;
  for (const r of GROWTH_TABLE) if (n >= r.minFriends) row = r;
  const { minFriends: _min, ...growth } = row;
  return growth;
}

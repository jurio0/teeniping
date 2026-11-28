/**
 * 쥬얼스타폰 꾸미기. 7종류를 하나씩 고른다. 종류마다 첫째 항목이 기본이고 늘 열려 있다.
 * 나머지 35개는 만난 친구 5마리마다 PHONE_CATALOG 순서대로 하나씩 열린다(친구 175마리면 모두).
 */
const ITEM_NAMES = {
  gem: { pink: '분홍 보석', mint: '민트 보석', sky: '하늘 보석', lavender: '보라 보석', yellow: '노랑 보석', rose: '장미 보석' },
  ribbon: { pink: '분홍 리본', white: '하양 리본', mint: '민트 리본', sky: '하늘 리본', lavender: '보라 리본', yellow: '노랑 리본' },
  body: { dream: '꿈 본체', sunset: '노을 본체', mint: '민트 본체', sky: '하늘 본체', cream: '크림 본체', galaxy: '은하 본체', rainbow: '무지개 본체' },
  screen: { night: '밤하늘 화면', starry: '별밤 화면', candy: '사탕 화면', ocean: '바다 화면', forest: '숲 화면', aurora: '오로라 화면' },
  crown: { classic: '보석왕관', tiara: '티아라', flower: '꽃관', cat: '고양이귀', star: '별왕관' },
  charm: { none: '폰줄 없음', 'heart-bead': '하트구슬', 'star-dangle': '별방울', bunny: '토끼', cherry: '체리', moon: '달' },
  sticker: { none: '스티커 없음', stars: '별 스티커', hearts: '하트 스티커', flowers: '꽃 스티커', sparkle: '반짝이 스티커', rainbow: '무지개 스티커' },
} as const;

export const STYLE_KINDS = ['gem', 'ribbon', 'body', 'screen', 'crown', 'charm', 'sticker'] as const;
export type StyleKind = (typeof STYLE_KINDS)[number];

type IdOf<K extends StyleKind> = keyof (typeof ITEM_NAMES)[K] & string;
export type GemId = IdOf<'gem'>;
export type RibbonId = IdOf<'ribbon'>;
export type BodyId = IdOf<'body'>;
export type ScreenId = IdOf<'screen'>;
export type CrownId = IdOf<'crown'>;
export type CharmId = IdOf<'charm'>;
export type StickerId = IdOf<'sticker'>;

/** 종류별 id 전체. 첫째가 기본 */
export const STYLE_IDS: { readonly [K in StyleKind]: readonly IdOf<K>[] } = Object.fromEntries(
  STYLE_KINDS.map((k) => [k, Object.keys(ITEM_NAMES[k])]),
) as never;

/** 그림이 쓰는 선택된 모양 */
export interface PhoneStyle {
  gem: GemId;
  ribbon: RibbonId;
  body: BodyId;
  screen: ScreenId;
  crown: CrownId;
  charm: CharmId;
  sticker: StickerId;
}
export const DEFAULT_PHONE_STYLE: PhoneStyle = { gem: 'pink', ribbon: 'pink', body: 'dream', screen: 'night', crown: 'classic', charm: 'none', sticker: 'none' };

/** 저장에 들어가는 폰 상태: 지금 고른 것 + 열린 것 ('gem:mint' 같은 항목 id) */
export interface PhoneSave extends PhoneStyle {
  unlocked: string[];
}

export interface StyleItem {
  kind: StyleKind;
  id: string;
  nameKo: string;
}

/** 아이가 읽는 항목 이름 (기본 항목 포함) */
export const styleNameKo = (kind: StyleKind, id: string): string => (Object.hasOwn(ITEM_NAMES[kind], id) ? (ITEM_NAMES[kind] as Record<string, string>)[id]! : id);

export const styleItemId = (kind: StyleKind, id: string): string => `${kind}:${id}`;

export function defaultPhoneSave(): PhoneSave {
  return { ...DEFAULT_PHONE_STYLE, unlocked: STYLE_KINDS.map((k) => styleItemId(k, DEFAULT_PHONE_STYLE[k])) };
}

export const FRIENDS_PER_UNLOCK = 5;

/**
 * 해금 순서 표. n번째(0부터) 항목은 친구 5(n+1)마리를 만나면 열린다. 종류를 돌아가며 늘어놓아서 처음 7개가 모두 다른 종류다.
 * 이 표가 해금 규칙의 유일한 원천이다.
 */
export const PHONE_CATALOG: readonly StyleItem[] = (() => {
  const rest = STYLE_KINDS.map((kind) => STYLE_IDS[kind].slice(1).map((id): StyleItem => ({ kind, id, nameKo: (ITEM_NAMES[kind] as Record<string, string>)[id]! })));
  const rounds = Math.max(...rest.map((r) => r.length));
  return Array.from({ length: rounds }, (_, i) => rest.flatMap((r) => (r[i] ? [r[i]!] : [])))
    .flat();
})();

const KEY_INDEX: ReadonlyMap<string, number> = new Map(PHONE_CATALOG.map((it, n) => [styleItemId(it.kind, it.id), n] as const));

export function unlockedCountFor(metFriends: number): number {
  if (!Number.isFinite(metFriends) || metFriends < 0) return 0;
  return Math.min(PHONE_CATALOG.length, Math.floor(metFriends / FRIENDS_PER_UNLOCK));
}

/** 다음에 열릴 항목과 그때까지 더 만나야 하는 친구 수. 다 열었으면 null */
export function nextUnlock(metFriends: number): { item: StyleItem; friendsNeeded: number } | null {
  const n = unlockedCountFor(metFriends);
  const item = PHONE_CATALOG[n];
  return item ? { item, friendsNeeded: (n + 1) * FRIENDS_PER_UNLOCK - Math.max(0, Math.floor(metFriends)) } : null;
}

/** 이 항목이 열리는 친구 수. 기본 항목이나 모르는 항목이면 null */
export function itemRequiredFriends(kind: StyleKind, id: string): number | null {
  const n = KEY_INDEX.get(styleItemId(kind, id));
  return n === undefined ? null : (n + 1) * FRIENDS_PER_UNLOCK;
}

/** 만난 친구 수만큼 카탈로그 앞에서부터 연다. 이미 열린 것은 그대로 두고 줄이지 않는다. 새로 열 것이 없으면 같은 객체 */
export function unlockMilestones(phone: PhoneSave, metFriends: number): PhoneSave {
  const have = new Set(phone.unlocked);
  const add = PHONE_CATALOG.slice(0, unlockedCountFor(metFriends)).map((it) => styleItemId(it.kind, it.id)).filter((k) => !have.has(k));
  return add.length === 0 ? phone : { ...phone, unlocked: [...phone.unlocked, ...add] };
}

/** before에는 없고 after에는 열려 있는 항목들 (카탈로그 순서) */
export function newlyUnlockedItems(before: PhoneSave, after: PhoneSave): StyleItem[] {
  const had = new Set(before.unlocked);
  const has = new Set(after.unlocked);
  return PHONE_CATALOG.filter((it) => {
    const key = styleItemId(it.kind, it.id);
    return has.has(key) && !had.has(key);
  });
}

export function isStyleUnlocked(phone: PhoneSave, kind: StyleKind, id: string): boolean {
  const known = Object.hasOwn(STYLE_IDS, kind) && (STYLE_IDS[kind] as readonly string[]).includes(id);
  return known && phone.unlocked.includes(styleItemId(kind, id));
}

/** 꾸미기를 고른다. 모르거나 잠긴 항목이 하나라도 있으면 전체를 거부한다. 바뀐 것이 없으면 같은 객체 */
export function selectPhoneStyle(phone: PhoneSave, pick: Partial<PhoneStyle>): PhoneSave {
  const chosen = Object.fromEntries(STYLE_KINDS.map((k) => [k, pick[k] ?? phone[k]])) as unknown as PhoneStyle;
  for (const kind of STYLE_KINDS) {
    if (!isStyleUnlocked(phone, kind, chosen[kind])) throw new Error(`${kind} ${String(chosen[kind])}은 아직 열리지 않았거나 모르는 항목이에요`);
  }
  return STYLE_KINDS.every((k) => chosen[k] === phone[k]) ? phone : { ...phone, ...chosen };
}

import type { SeasonId } from '../content/roster';

/** 쥬얼스타폰 꾸미기. 젬 6종, 리본 6종. 기본 분홍/분홍 외에 10종은 시즌 하나를 모두 만나면 하나씩 열린다 */
export const GEM_IDS = ['pink', 'mint', 'sky', 'lavender', 'yellow', 'rose'] as const;
export const RIBBON_IDS = ['pink', 'white', 'mint', 'sky', 'lavender', 'yellow'] as const;
export type GemId = (typeof GEM_IDS)[number];
export type RibbonId = (typeof RIBBON_IDS)[number];
export type StyleKind = 'gem' | 'ribbon';

/** 그림이 쓰는 선택된 모양 */
export interface PhoneStyle {
  gem: GemId;
  ribbon: RibbonId;
}
export const DEFAULT_PHONE_STYLE: PhoneStyle = { gem: 'pink', ribbon: 'pink' };

/** 저장에 들어가는 폰 상태: 지금 고른 것 + 열린 것 ('gem:mint' 같은 항목 id) */
export interface PhoneSave extends PhoneStyle {
  unlocked: string[];
}

export const styleItemId = (kind: StyleKind, id: string): string => `${kind}:${id}`;

export function defaultPhoneSave(): PhoneSave {
  return { gem: 'pink', ribbon: 'pink', unlocked: [styleItemId('gem', 'pink'), styleItemId('ribbon', 'pink')] };
}

/**
 * 시즌 → 그 시즌을 모두 만나면 열리는 꾸미기 한 개. 시즌 10개가 기본이 아닌 젬 5 + 리본 5를 하나씩 맡는다.
 * 시즌이 새로 생기면 이 표와 폰 꾸미기 종류를 함께 늘려야 한다(테스트가 어긋나면 알려 준다).
 */
export const SEASON_STYLE: Record<SeasonId, { kind: StyleKind; id: GemId | RibbonId }> = {
  s1: { kind: 'gem', id: 'mint' },
  s2: { kind: 'ribbon', id: 'white' },
  s3: { kind: 'gem', id: 'sky' },
  s4: { kind: 'ribbon', id: 'mint' },
  s5: { kind: 'gem', id: 'lavender' },
  s6: { kind: 'ribbon', id: 'sky' },
  s7: { kind: 'gem', id: 'yellow' },
  movie1: { kind: 'ribbon', id: 'lavender' },
  movie2: { kind: 'gem', id: 'rose' },
  misc: { kind: 'ribbon', id: 'yellow' },
};

export function isStyleUnlocked(phone: PhoneSave, kind: StyleKind, id: string): boolean {
  const known = kind === 'gem' ? (GEM_IDS as readonly string[]).includes(id) : (RIBBON_IDS as readonly string[]).includes(id);
  return known && phone.unlocked.includes(styleItemId(kind, id));
}

/** 젬·리본을 고른다. 모르거나 잠긴 색이 하나라도 있으면 전체를 거부한다. 바뀐 것이 없으면 같은 객체 */
export function selectPhoneStyle(phone: PhoneSave, pick: { gem?: GemId; ribbon?: RibbonId }): PhoneSave {
  const gem = pick.gem ?? phone.gem;
  const ribbon = pick.ribbon ?? phone.ribbon;
  if (!isStyleUnlocked(phone, 'gem', gem)) throw new Error(`젬 ${String(gem)}은 아직 열리지 않았거나 모르는 색이에요`);
  if (!isStyleUnlocked(phone, 'ribbon', ribbon)) throw new Error(`리본 ${String(ribbon)}은 아직 열리지 않았거나 모르는 색이에요`);
  if (gem === phone.gem && ribbon === phone.ribbon) return phone;
  return { ...phone, gem, ribbon };
}

/** 한 시즌을 모두 만났을 때의 보상을 연다. 이미 열렸거나 모르는 시즌이면 같은 객체(멱등) */
export function unlockSeasonReward(phone: PhoneSave, season: SeasonId): PhoneSave {
  const r = SEASON_STYLE[season];
  if (!r) return phone;
  const item = styleItemId(r.kind, r.id);
  if (phone.unlocked.includes(item)) return phone;
  return { ...phone, unlocked: [...phone.unlocked, item] };
}

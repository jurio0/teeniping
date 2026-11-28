import { initialSkillState } from './difficulty';
import { DEFAULT_PHONE_STYLE, STYLE_IDS, STYLE_KINDS, defaultPhoneSave, styleItemId, unlockMilestones, type PhoneSave } from './phoneStyle';
import type { GameContent, MiniGameId, SaveV1 } from './types';

export const MAX_IMPORT_BYTES = 1048576;

export class SaveValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SaveValidationError';
  }
}

const MINI_GAMES: MiniGameId[] = ['gift', 'bubbles', 'memory', 'bloom', 'echo'];
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_STRING = 200;
const MAX_LIST = 2000;
/** 오래된 이벤트 id는 잘라낸다. 잘라도 중복 방지에는 문제가 없다(해당 run은 이미 끝났다) */
export const MAX_APPLIED_EVENTS = 1000;

export function createDefaultSave(nowIso: string, content: GameContent): SaveV1 {
  return {
    schemaVersion: 1,
    huntLevel: 1,
    huntRoundsCompleted: 0,
    contentVersion: content.contentVersion,
    revision: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
    settings: { sound: true, voice: true, music: true, reducedMotion: false, comfortMode: false, breakMinutes: 8, preferredMode: 'flat' },
    friends: {},
    completedEpisodeIds: [],
    ownedDecorationIds: [],
    offeredDecorationIds: [],
    petals: 0,
    favoriteCharacterId: 'hachuping',
    garden: { backgroundWorldId: 'w1', decorationSlots: Array(6).fill(null), friendSlots: Array(3).fill(null) },
    skills: Object.fromEntries(MINI_GAMES.map((g) => [g, initialSkillState()])) as SaveV1['skills'],
    recentEncounters: [],
    activeRun: null,
    phone: defaultPhoneSave(),
    pendingReward: null,
    appliedEventIds: [],
  };
}

/**
 * 과거 저장을 현재 모양으로 올린다. 데이터를 잃지 않는 것이 원칙이며 원본 객체는 바꾸지 않는다.
 * - 숨바꼭질 이전에 만든 저장에는 huntLevel·huntRoundsCompleted가 없으므로 기본값으로 채운다.
 * - content가 주어지면, 지금 콘텐츠에 없는 친구(친구 id가 없거나, 가진 모습 id가 그 친구의 모습 목록에 없는 경우)를
 *   걷어낸다. 로스터가 바뀐 뒤에 옛 저장을 열어도 "손상된 저장"으로 거부되지 않게 한다.
 *   걷어내는 곳: friends, garden.friendSlots(해당 칸을 비움), favoriteCharacterId(null), recentEncounters,
 *   그리고 옛 친구가 슬롯에 든 activeRun(전체를 버리고, 그 판이 낳은 pendingReward도 버린다).
 *   꽃잎·장식·설정·단계 등 나머지는 그대로 둔다.
 * - 폰 꾸미기: phone이 없으면 기본값, 있으면 없는 종류를 기본으로 채우고, 이미 만난 친구 수만큼 해금을 적용한다.
 *   옛 시즌 보상으로 열려 있던 항목은 그대로 남는다.
 */
export function migrateSave(raw: unknown, content?: GameContent): unknown {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return raw;
  let r = raw as Record<string, unknown>;
  if (r.huntLevel === undefined || r.huntRoundsCompleted === undefined) {
    r = { ...r, huntLevel: r.huntLevel ?? 1, huntRoundsCompleted: r.huntRoundsCompleted ?? 0 };
  }
  if (r.phone === undefined) r = { ...r, phone: defaultPhoneSave() };
  if (content) r = dropUnknownFriends(r, content);
  const phone = migratePhone(r.phone, isRec(r.friends) ? Object.keys(r.friends).length : 0);
  return phone === r.phone ? r : { ...r, phone };
}

/** 옛 폰에 없는 종류를 기본으로 채우고 친구 수만큼 연다. 모양이 이상한 phone은 건드리지 않아 validateSave가 거부한다 */
function migratePhone(raw: unknown, metFriends: number): unknown {
  if (!isRec(raw) || !Array.isArray(raw.unlocked) || !raw.unlocked.every((u) => typeof u === 'string')) return raw;
  const missing = STYLE_KINDS.filter((k) => raw[k] === undefined);
  const owned = raw.unlocked as string[];
  // 기본 항목은 옛 저장에 없던 새 종류만 채운다. 옛 종류의 기본이 빠진 저장은 손상이므로 validateSave가 거부한다
  const defaults = missing.map((k) => styleItemId(k, DEFAULT_PHONE_STYLE[k])).filter((key) => !owned.includes(key));
  const filled: Record<string, unknown> =
    missing.length === 0
      ? raw
      : { ...raw, ...Object.fromEntries(missing.map((k) => [k, DEFAULT_PHONE_STYLE[k]])), unlocked: [...owned, ...defaults] };
  // 선택 필드가 문자열이 아니면 손상이므로 해금을 건드리지 않고 validateSave가 거부하게 둔다
  return isKnownPhoneShape(filled) ? unlockMilestones(filled, metFriends) : filled;
}
function isKnownPhoneShape(p: Record<string, unknown>): p is Record<string, unknown> & PhoneSave {
  return STYLE_KINDS.every((k) => typeof p[k] === 'string');
}

function dropUnknownFriends(r: Record<string, unknown>, content: GameContent): Record<string, unknown> {
  const appearancesOf = new Map(content.characters.map((c) => [c.id, new Set(c.appearanceIds)] as const));
  const known = (cid: unknown): cid is string => typeof cid === 'string' && appearancesOf.has(cid);
  /** 지금 콘텐츠에 없는 친구인가: id가 없거나, 가진 모습이 지금 그 친구의 모습이 아니다 */
  const isStale = (cid: string, f: unknown): boolean => {
    const valid = appearancesOf.get(cid);
    if (!valid) return true;
    if (!isRec(f)) return false;
    const own = [f.activeAppearanceId, ...(Array.isArray(f.unlockedAppearanceIds) ? f.unlockedAppearanceIds : [])];
    return own.some((a) => typeof a === 'string' && !valid.has(a));
  };

  // 옛 친구 id 집합. 이것만 걷어내고, 콘텐츠에 있는 친구에 대한 이상한 상태(예: 소유하지 않은 친구를 정원에 배치)는
  // 건드리지 않아 validateSave가 그대로 거부한다.
  const stale = new Set<string>();
  const friends: Record<string, unknown> = {};
  if (isRec(r.friends)) {
    for (const [cid, f] of Object.entries(r.friends)) {
      if (isStale(cid, f)) stale.add(cid);
      else friends[cid] = f;
    }
  }
  const slotStale = (c: unknown): boolean => typeof c === 'string' && (stale.has(c) || !known(c));
  const out: Record<string, unknown> = { ...r };
  if (stale.size > 0) out.friends = friends;

  if (isRec(r.garden) && Array.isArray(r.garden.friendSlots) && r.garden.friendSlots.some(slotStale)) {
    out.garden = { ...r.garden, friendSlots: r.garden.friendSlots.map((f) => (slotStale(f) ? null : f)) };
  }
  if (slotStale(r.favoriteCharacterId)) out.favoriteCharacterId = null;
  if (Array.isArray(r.recentEncounters) && r.recentEncounters.some((e) => isRec(e) && slotStale(e.characterId))) {
    out.recentEncounters = r.recentEncounters.filter((e) => !(isRec(e) && slotStale(e.characterId)));
  }
  // 옛 친구가 든 판은 이어갈 수 없다. 그 판이 낳은 보상 대기도 함께 버린다(다른 판의 보상은 남긴다).
  if (isRec(r.activeRun) && Array.isArray(r.activeRun.slots) && r.activeRun.slots.some((sl) => isRec(sl) && slotStale(sl.characterId))) {
    out.activeRun = null;
    if (isRec(r.pendingReward) && r.pendingReward.originatingRunId === r.activeRun.id) out.pendingReward = null;
  }
  return out;
}

type Rec = Record<string, unknown>;

const fail = (msg: string): never => {
  throw new SaveValidationError(msg);
};
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const rec = (v: unknown, path: string): Rec => (isRec(v) ? v : fail(`${path}: object expected`));
const bool = (v: unknown, path: string): boolean => (typeof v === 'boolean' ? v : fail(`${path}: boolean expected`));
const str = (v: unknown, path: string): string =>
  typeof v === 'string' && v.length <= MAX_STRING ? v : fail(`${path}: string (≤${MAX_STRING}) expected`);
const int = (v: unknown, path: string, min: number, max: number): number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : fail(`${path}: integer ${min}..${max} expected`);
const arr = (v: unknown, path: string): unknown[] =>
  Array.isArray(v) && v.length <= MAX_LIST ? v : fail(`${path}: array (≤${MAX_LIST}) expected`);
const id = (v: unknown, path: string): string => {
  const s = str(v, path);
  return KEBAB.test(s) ? s : fail(`${path}: kebab-case id expected`);
};
const oneOf = <T extends string | number>(v: unknown, path: string, allowed: readonly T[]): T =>
  allowed.includes(v as T) ? (v as T) : fail(`${path}: one of ${allowed.join('|')} expected`);

export function validateSave(raw: unknown, content: GameContent): SaveV1 {
  const s = rec(migrateSave(raw, content), 'save');
  if (s.schemaVersion !== 1) fail(`schemaVersion: 1 expected, got ${String(s.schemaVersion)}`);
  str(s.contentVersion, 'contentVersion');
  int(s.revision, 'revision', 0, Number.MAX_SAFE_INTEGER);
  int(s.huntLevel, 'huntLevel', 1, 4);
  int(s.huntRoundsCompleted, 'huntRoundsCompleted', 0, 1_000_000);
  str(s.createdAt, 'createdAt');
  str(s.updatedAt, 'updatedAt');

  const st = rec(s.settings, 'settings');
  for (const k of ['sound', 'voice', 'music', 'reducedMotion', 'comfortMode']) bool(st[k], `settings.${k}`);
  oneOf(st.breakMinutes, 'settings.breakMinutes', [5, 8, 12] as const);
  oneOf(st.preferredMode, 'settings.preferredMode', ['ar', 'flat'] as const);

  const characterIds = new Set(content.characters.map((c) => c.id));
  const decorationIds = new Set(content.decorations.map((d) => d.id));
  const worldIds = new Set(content.worlds.map((w) => w.id));
  const episodeIds = new Set(content.episodes.map((e) => e.id));
  const appearanceOf = new Map(content.characters.map((c) => [c.id, new Set(c.appearanceIds)] as const));

  const friends = rec(s.friends, 'friends');
  for (const [cid, f] of Object.entries(friends)) {
    if (!characterIds.has(cid) || !Object.hasOwn(friends, cid)) fail(`friends.${cid}: unknown character`);
    const fr = rec(f, `friends.${cid}`);
    str(fr.firstCaughtAt, `friends.${cid}.firstCaughtAt`);
    int(fr.friendshipPoints, `friends.${cid}.friendshipPoints`, 1, 6);
    const valid = appearanceOf.get(cid)!;
    for (const a of arr(fr.unlockedAppearanceIds, `friends.${cid}.unlockedAppearanceIds`))
      if (!valid.has(id(a, 'appearance'))) fail(`friends.${cid}: unknown appearance ${String(a)}`);
    if (!valid.has(str(fr.activeAppearanceId, `friends.${cid}.activeAppearanceId`))) fail(`friends.${cid}: unknown active appearance`);
  }

  for (const e of arr(s.completedEpisodeIds, 'completedEpisodeIds')) if (!episodeIds.has(id(e, 'completedEpisodeIds[]'))) fail(`unknown episode ${String(e)}`);
  const owned = arr(s.ownedDecorationIds, 'ownedDecorationIds').map((d) => id(d, 'ownedDecorationIds[]'));
  for (const d of owned) if (!decorationIds.has(d)) fail(`unknown decoration ${d}`);
  for (const d of arr(s.offeredDecorationIds, 'offeredDecorationIds')) if (!decorationIds.has(id(d, 'offeredDecorationIds[]'))) fail(`unknown decoration ${String(d)}`);
  int(s.petals, 'petals', 0, 99);
  if (s.favoriteCharacterId !== null && !characterIds.has(id(s.favoriteCharacterId, 'favoriteCharacterId'))) fail('favoriteCharacterId: unknown character');

  const g = rec(s.garden, 'garden');
  if (!worldIds.has(id(g.backgroundWorldId, 'garden.backgroundWorldId'))) fail('garden.backgroundWorldId: unknown world');
  const dSlots = arr(g.decorationSlots, 'garden.decorationSlots');
  if (dSlots.length !== 6) fail('garden.decorationSlots: length 6 expected');
  for (const d of dSlots) if (d !== null && !owned.includes(id(d, 'garden.decorationSlots[]'))) fail(`garden.decorationSlots: ${String(d)} is not owned`);
  const fSlots = arr(g.friendSlots, 'garden.friendSlots');
  if (fSlots.length !== 3) fail('garden.friendSlots: length 3 expected');
  const placed = fSlots.filter((f) => f !== null) as string[];
  if (new Set(placed).size !== placed.length) fail('garden.friendSlots: duplicate friend');
  for (const f of placed) if (!Object.hasOwn(friends, id(f, 'garden.friendSlots[]'))) fail(`garden.friendSlots: ${f} is not a friend`);

  const skills = rec(s.skills, 'skills');
  for (const gm of MINI_GAMES) {
    const k = rec(skills[gm], `skills.${gm}`);
    int(k.level, `skills.${gm}.level`, 0, 3);
    for (const f of ['completedCount', 'cleanStreak', 'assistedStreak', 'offerCooldown']) int(k[f], `skills.${gm}.${f}`, 0, 1_000_000);
    bool(k.pendingLevelOffer, `skills.${gm}.pendingLevelOffer`);
  }

  const recent = arr(s.recentEncounters, 'recentEncounters');
  if (recent.length > 6) fail('recentEncounters: at most 6');
  for (const r of recent) {
    const rr = rec(r, 'recentEncounters[]');
    if (!characterIds.has(id(rr.characterId, 'recentEncounters[].characterId'))) fail('recentEncounters: unknown character');
    oneOf(rr.miniGameId, 'recentEncounters[].miniGameId', MINI_GAMES);
  }

  if (s.activeRun !== null) {
    const r = rec(s.activeRun, 'activeRun');
    str(r.id, 'activeRun.id');
    const kind = oneOf(r.kind, 'activeRun.kind', ['story', 'free', 'replay', 'hunt'] as const);
    if (r.episodeId !== undefined && !episodeIds.has(id(r.episodeId, 'activeRun.episodeId'))) fail('activeRun.episodeId: unknown episode');
    if (!worldIds.has(id(r.worldId, 'activeRun.worldId'))) fail('activeRun.worldId: unknown world');
    int(r.seed, 'activeRun.seed', 0, 0xffffffff);
    const slots = arr(r.slots, 'activeRun.slots');
    // 이야기 모험은 정확히 3, 숨바꼭질은 1..5 (이어하기는 남은 친구만 다시 숨기므로 5 미만일 수 있다)
    if (kind === 'hunt' ? slots.length < 1 || slots.length > 5 : slots.length !== 3) fail(`activeRun.slots: unexpected length ${slots.length} for ${kind}`);
    for (const sl of slots) {
      const x = rec(sl, 'activeRun.slots[]');
      if (!characterIds.has(id(x.characterId, 'slot.characterId'))) fail('activeRun.slots: unknown character');
      oneOf(x.miniGameId, 'slot.miniGameId', MINI_GAMES);
      id(x.variantId, 'slot.variantId');
    }
    const done = arr(r.completedSlots, 'activeRun.completedSlots').map((n) => int(n, 'completedSlots[]', 0, slots.length - 1));
    if (new Set(done).size !== done.length) fail('activeRun.completedSlots: duplicate');
    const active = int(r.activeSlotIndex, 'activeRun.activeSlotIndex', 0, slots.length);
    let firstOpen = 0;
    while (done.includes(firstOpen)) firstOpen++;
    if (active !== firstOpen) fail('activeRun.activeSlotIndex: must be the first unfinished slot');
    oneOf(r.modePreference, 'activeRun.modePreference', ['ar', 'flat'] as const);
  }

  if (s.pendingReward !== null) {
    const p = rec(s.pendingReward, 'pendingReward');
    str(p.id, 'pendingReward.id');
    oneOf(p.kind, 'pendingReward.kind', ['story-decoration', 'petal-redemption', 'sticker'] as const);
    const cands = arr(p.candidateIds, 'pendingReward.candidateIds');
    if (cands.length === 0) fail('pendingReward.candidateIds: not empty');
    for (const c of cands) {
      const cid = id(c, 'pendingReward.candidateIds[]');
      if (p.kind !== 'sticker' && !decorationIds.has(cid)) fail(`pendingReward: unknown decoration ${cid}`);
    }
    if (p.originatingRunId !== undefined) str(p.originatingRunId, 'pendingReward.originatingRunId');
  }

  validatePhone(s.phone);

  for (const e of arr(s.appliedEventIds, 'appliedEventIds')) str(e, 'appliedEventIds[]');
  return s as unknown as SaveV1;
}

/** 폰 꾸미기: 알려진 항목만, 종류별 기본은 늘 열려 있고, 고른 것은 열려 있어야 한다. 중복·비정상적으로 긴 목록은 거부 */
const ALL_PHONE_ITEMS = new Set(STYLE_KINDS.flatMap((k) => STYLE_IDS[k].map((id) => styleItemId(k, id))));
const PHONE_MAX_UNLOCKED = ALL_PHONE_ITEMS.size;
function validatePhone(raw: unknown): void {
  const p = rec(raw, 'phone');
  const list = p.unlocked;
  if (!Array.isArray(list) || list.length > PHONE_MAX_UNLOCKED) fail(`phone.unlocked: array (≤${PHONE_MAX_UNLOCKED}) expected`);
  const seen = new Set<string>();
  for (const item of list as unknown[]) {
    const key = str(item, 'phone.unlocked[]');
    if (!ALL_PHONE_ITEMS.has(key)) fail(`phone.unlocked: unknown item ${key}`);
    if (seen.has(key)) fail(`phone.unlocked: duplicate ${key}`);
    seen.add(key);
  }
  for (const kind of STYLE_KINDS) {
    if (!seen.has(styleItemId(kind, DEFAULT_PHONE_STYLE[kind]))) fail(`phone.unlocked: default ${kind} must stay unlocked`);
    const chosen = str(p[kind], `phone.${kind}`);
    if (!seen.has(styleItemId(kind, chosen))) fail(`phone.${kind}: ${chosen} is not unlocked`);
  }
}

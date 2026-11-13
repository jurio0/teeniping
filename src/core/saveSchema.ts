import { initialSkillState } from './difficulty';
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
    pendingReward: null,
    appliedEventIds: [],
  };
}

/**
 * 과거 저장을 현재 모양으로 올린다. 데이터를 잃지 않는 것이 원칙이며 원본 객체는 바꾸지 않는다.
 * 숨바꼭질 이전에 만든 저장에는 huntLevel·huntRoundsCompleted가 없으므로 기본값으로 채운다.
 */
export function migrateSave(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return raw;
  const r = raw as Record<string, unknown>;
  if (r.huntLevel !== undefined && r.huntRoundsCompleted !== undefined) return raw;
  return { ...r, huntLevel: r.huntLevel ?? 1, huntRoundsCompleted: r.huntRoundsCompleted ?? 0 };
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
  const s = rec(migrateSave(raw), 'save');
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

  for (const e of arr(s.appliedEventIds, 'appliedEventIds')) str(e, 'appliedEventIds[]');
  return s as unknown as SaveV1;
}

import { describe, expect, test } from 'vitest';
import { CHARACTERS, COLLECTION_IDS, deriveAllowedMiniGames, EPISODES, DECORATIONS, WORLDS, ROSTER_SOURCES, SEASON_IDS, getContent } from '../../src/content';
import { LEGACY_APPEARANCE_IDS, LEGACY_IDS } from '../../src/content/legacyIds';
import { checkContent } from '../../src/content/checks';
import { GAME_CONFIG } from '../../src/core/config';
import { SHAPE_IDS } from '../../src/core/minigames/shapes';

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const TRACE_SHAPES: Record<string, string> = {
  hachuping: 'heart', limeping: 'leaf', lemonping: 'sun', cherryping: 'apple', museping: 'star', divaping: 'moon',
  nangnangping: 'cloud', nyanyangping: 'house', ppabamping: 'cupcake', sigoreuping: 'heart', ariaping: 'balloon', aseoping: 'crown',
  angangping: 'fish', ingingping: 'umbrella', kodiping: 'flower', takaping: 'gem', tikiping: 'star', pangpangping: 'drop', poljjakping: 'flower',
};

describe('옛 흐름용 모양(traceShape): 새 캐치에서는 쓰이지 않지만 값은 유효하다', () => {
  test('기존 19마리의 모양은 예전에 정한 표 그대로다 (옛 코드·테스트 동작 보존)', () => {
    for (const [id, shape] of Object.entries(TRACE_SHAPES)) expect(CHARACTERS.find((c) => c.id === id)!.traceShape, id).toBe(shape);
  });
  test('모든 캐릭터의 모양은 알려진 16종 중 하나다', () => {
    for (const c of CHARACTERS) expect(SHAPE_IDS as readonly string[], c.id).toContain(c.traceShape);
  });
  test('checkContent는 모양이 없거나 모르는 모양인 친구를 잡는다', () => {
    const c = getContent();
    const none = { ...c, characters: c.characters.map((ch) => (ch.id === 'limeping' ? { ...ch, traceShape: undefined as never } : ch)) };
    expect(checkContent(none).join('\n')).toMatch(/limeping.*trace/i);
    const bad = { ...c, characters: c.characters.map((ch) => (ch.id === 'limeping' ? { ...ch, traceShape: 'nope' as never } : ch)) };
    expect(checkContent(bad).join('\n')).toMatch(/limeping.*trace/i);
  });
});

describe('전 시즌 콘텐츠', () => {
  test('캐릭터는 전 시즌 약 175종이고 id가 유일하다', () => {
    expect(CHARACTERS.length).toBeGreaterThan(150);
    expect(new Set(CHARACTERS.map((c) => c.id)).size).toBe(CHARACTERS.length);
  });
  test('모든 시즌 id가 쓰이고 시즌별 합이 전체다', () => {
    const per = new Map<string, number>();
    for (const c of CHARACTERS) per.set(c.seasonId, (per.get(c.seasonId) ?? 0) + 1);
    for (const sid of SEASON_IDS) expect(per.get(sid), sid).toBeGreaterThan(0);
    expect([...per.values()].reduce((a, b) => a + b, 0)).toBe(CHARACTERS.length);
  });
  test('기존 19개는 id와 대표 모습이 그대로다 (저장 호환)', () => {
    for (const [name, id] of Object.entries(LEGACY_IDS)) {
      const c = CHARACTERS.find((x) => x.id === id)!;
      expect(c, id).toBeDefined();
      expect(c.nameKo).toBe(name);
      expect(c.primaryAppearanceId).toBe(LEGACY_APPEARANCE_IDS[id]);
    }
  });
  test('checkContent는 기존 19개가 사라지거나 대표 모습이 바뀐 콘텐츠를 잡는다', () => {
    const c = getContent();
    const gone = { ...c, characters: c.characters.filter((ch) => ch.id !== 'limeping') };
    expect(checkContent(gone).join('\n')).toMatch(/legacy character limeping/);
    const changed = { ...c, characters: c.characters.map((ch) => (ch.id === 'hachuping' ? { ...ch, primaryAppearanceId: 'hachuping-s1', appearanceIds: ['hachuping-s1'] } : ch)) };
    expect(checkContent(changed).join('\n')).toMatch(/hachuping.*primary appearance/);
  });
  test('checkContent는 모르는 시즌·등급·종류를 잡는다', () => {
    const c = getContent();
    const bad = { ...c, characters: c.characters.map((ch) => (ch.id === 'limeping' ? { ...ch, seasonId: 's9' as never, grade: '??' as never, kind: 'x' as never } : ch)) };
    const msg = checkContent(bad).join('\n');
    expect(msg).toMatch(/limeping.*season/);
    expect(msg).toMatch(/limeping.*grade/);
    expect(msg).toMatch(/limeping.*kind/);
  });
  test('쌍둥이 카드 캐릭터는 kind가 twin이다', () => {
    expect(CHARACTERS.filter((c) => c.kind === 'twin')).toHaveLength(3);
  });
  test('7기에는 뮤즈핑·디바핑을 포함한 7기 친구들이 있다', () => {
    const s7 = CHARACTERS.filter((c) => c.seasonId === 's7').map((c) => c.id);
    expect(s7).toEqual(expect.arrayContaining(['museping', 'divaping', 'limeping', 'lemonping']));
  });
  test('여러 시즌의 모습을 가진 캐릭터가 있다 (하츄핑 7장)', () => {
    expect(CHARACTERS.find((c) => c.id === 'hachuping')!.appearanceIds.length).toBeGreaterThanOrEqual(5);
  });
  test('도감 순서는 시즌 → 이름 가나다다', () => {
    const order = [...COLLECTION_IDS];
    expect(order).toEqual(CHARACTERS.map((c) => c.id));
    const seasonIdx = (id: string) => SEASON_IDS.indexOf(CHARACTERS.find((c) => c.id === id)!.seasonId);
    for (let i = 1; i < order.length; i++) expect(seasonIdx(order[i]!)).toBeGreaterThanOrEqual(seasonIdx(order[i - 1]!));
  });
});

describe('콘텐츠 (이야기 모험·장식)', () => {
  const w1 = EPISODES.filter((e) => e.worldId === 'w1').sort((a, b) => a.order - b.order);

  test('모든 모습 id는 kebab-case이고 유일하다', () => {
    const ids = ROSTER_SOURCES.map((r) => r.appearanceId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(KEBAB);
    expect(ROSTER_SOURCES.find((r) => r.characterId === 'hachuping' && r.appearanceId === 'hachuping-s7')!.sourcePath).toMatch(/하츄핑_07\.webp$/);
  });

  test('이야기 모험은 3개, 각 슬롯 3개 (옛 저장 복구용으로 남긴다)', () => {
    expect(w1.map((e) => e.id)).toEqual(['w1-e1', 'w1-e2', 'w1-e3']);
    for (const e of w1) expect(e.encounterSlots).toHaveLength(3);
  });

  test('모든 슬롯의 미니게임은 해당 캐릭터의 allowedMiniGames에 있다', () => {
    for (const e of w1)
      for (const s of e.encounterSlots) {
        const c = CHARACTERS.find((x) => x.id === s.characterId)!;
        expect(c.allowedMiniGames).toContain(s.miniGameId);
      }
  });

  test('기본 부탁 놀이는 gift·bubbles·bloom·echo 네 가지에 고르게 나뉜다', () => {
    const count: Record<string, number> = {};
    for (const c of CHARACTERS) count[c.defaultMiniGame] = (count[c.defaultMiniGame] ?? 0) + 1;
    expect(Object.keys(count).sort()).toEqual(['bloom', 'bubbles', 'echo', 'gift']);
    for (const n of Object.values(count)) expect(n).toBeGreaterThanOrEqual(3);
  });

  test('장식은 12개이며 고정 순서. 기존 6개의 id와 이름은 그대로다 (옛 저장 호환)', () => {
    expect(DECORATIONS.filter((d) => d.worldId === 'w1').map((d) => d.id)).toEqual([
      'w1-flower-pot', 'w1-heart-bench', 'w1-ribbon-tree', 'w1-petal-lamp', 'w1-tiny-gate', 'w1-picnic-mat',
      'w1-rainbow', 'w1-balloons', 'w1-fountain', 'w1-swing', 'w1-star-lamp', 'w1-mushroom-house',
    ]);
    expect(DECORATIONS.slice(0, 6).map((d) => d.nameKo)).toEqual(['꽃화분', '하트벤치', '리본나무', '꽃잎등', '작은문', '돗자리']);
    expect(DECORATIONS.slice(6).map((d) => d.nameKo)).toEqual(['무지개', '풍선', '분수', '그네', '별등', '버섯집']);
    expect(new Set(DECORATIONS.map((d) => d.nameKo)).size).toBe(12);
  });
  test('checkContent는 장식이 12개가 아니면 잡는다', () => {
    const c = getContent();
    const eleven = { ...c, decorations: c.decorations.slice(0, 11) };
    expect(checkContent(eleven).join('\n')).toMatch(/12 decorations/);
    expect(checkContent(c)).toEqual([]);
  });

  test('모든 ID는 kebab-case', () => {
    const all = [
      ...CHARACTERS.map((c) => c.id),
      ...EPISODES.map((e) => e.id),
      ...DECORATIONS.map((d) => d.id),
      ...WORLDS.map((w) => w.id),
      ...ROSTER_SOURCES.map((r) => r.appearanceId),
    ];
    for (const id of all) expect(id).toMatch(KEBAB);
  });

  test('world cap과 GAME_CONFIG 값', () => {
    expect(WORLDS.find((w) => w.id === 'w1')!.levelCap).toBe(1);
    expect(GAME_CONFIG.captureHoldMs).toBe(900);
    expect(GAME_CONFIG.petalsPerDecoration).toBe(3);
  });
});

describe('deriveAllowedMiniGames', () => {
  test('기본값은 [default, gift, bubbles, echo] 중복 제거', () => {
    expect(deriveAllowedMiniGames('bloom', [])).toEqual(['bloom', 'gift', 'bubbles', 'echo']);
    expect(deriveAllowedMiniGames('gift', [])).toEqual(['gift', 'bubbles', 'echo']);
  });
  test('이야기 미니게임을 합집합으로 넣는다', () => {
    expect(deriveAllowedMiniGames('gift', ['bloom'])).toEqual(['gift', 'bubbles', 'echo', 'bloom']);
  });
});

describe('checkContent', () => {
  test('현재 콘텐츠는 문제가 없다', () => {
    expect(checkContent(getContent())).toEqual([]);
  });

  test('슬롯 수가 틀리면 잡는다', () => {
    const c = getContent();
    const broken = { ...c, episodes: c.episodes.map((e) => (e.id === 'w1-e1' ? { ...e, encounterSlots: e.encounterSlots.slice(0, 2) as never } : e)) };
    expect(checkContent(broken).join('\n')).toMatch(/w1-e1/);
  });

  test('없는 캐릭터 참조를 잡는다', () => {
    const c = getContent();
    const broken = {
      ...c,
      episodes: c.episodes.map((e) =>
        e.id === 'w1-e1' ? { ...e, encounterSlots: [{ ...e.encounterSlots[0]!, characterId: 'nobody' }, e.encounterSlots[1]!, e.encounterSlots[2]!] as never } : e,
      ),
    };
    expect(checkContent(broken).join('\n')).toMatch(/nobody/);
  });

  test('allowedMiniGames에 없는 미니게임을 잡는다', () => {
    const c = getContent();
    const broken = {
      ...c,
      // 하츄핑의 기본 놀이는 gift이고 이야기 1회차도 gift를 시킨다. gift를 허용 목록에서 빼면 이야기가 허용되지 않은 놀이를 시키게 된다.
      characters: c.characters.map((ch) => (ch.id === 'hachuping' ? { ...ch, defaultMiniGame: 'bloom' as const, allowedMiniGames: ['bloom' as const] } : ch)),
    };
    expect(checkContent(broken).join('\n')).toMatch(/hachuping cannot play gift/);
  });

  test('없는 cue를 잡는다', () => {
    const c = getContent();
    expect(checkContent(c, new Set(['name-hachuping'])).join('\n')).toMatch(/cue/i);
  });
});

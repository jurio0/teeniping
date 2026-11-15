import { describe, expect, test } from 'vitest';
import { CHARACTERS, COLLECTION_IDS, deriveAllowedMiniGames, EPISODES, DECORATIONS, WORLDS, ROSTER_SOURCES, getContent } from '../../src/content';
import { checkContent } from '../../src/content/checks';
import { GAME_CONFIG } from '../../src/core/config';
import { SHAPE_IDS } from '../../src/core/minigames/shapes';

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const SEASON7_IDS = [
  'hachuping', 'limeping', 'lemonping', 'cherryping', 'museping', 'divaping',
  'nangnangping', 'nyanyangping', 'ppabamping', 'sigoreuping', 'ariaping', 'aseoping',
  'angangping', 'ingingping', 'kodiping', 'takaping', 'tikiping', 'pangpangping', 'poljjakping',
];

const TRACE_SHAPES: Record<string, string> = {
  hachuping: 'heart', limeping: 'leaf', lemonping: 'sun', cherryping: 'apple', museping: 'star', divaping: 'moon',
  nangnangping: 'cloud', nyanyangping: 'house', ppabamping: 'cupcake', sigoreuping: 'heart', ariaping: 'balloon', aseoping: 'crown',
  angangping: 'fish', ingingping: 'umbrella', kodiping: 'flower', takaping: 'gem', tikiping: 'star', pangpangping: 'drop', poljjakping: 'flower',
};

describe('친구별 따라 그릴 모양', () => {
  test('19마리의 모양이 표와 같다', () => {
    for (const c of CHARACTERS) expect(c.traceShape, c.id).toBe(TRACE_SHAPES[c.id]);
    expect(CHARACTERS).toHaveLength(Object.keys(TRACE_SHAPES).length);
  });
  test('16종 모양이 모두 최소 한 친구에게 쓰이고, 어느 모양도 3마리 이상이 쓰지 않는다', () => {
    const count = new Map<string, number>();
    for (const c of CHARACTERS) count.set(c.traceShape, (count.get(c.traceShape) ?? 0) + 1);
    expect([...count.keys()].sort()).toEqual([...SHAPE_IDS].sort());
    for (const [shape, n] of count) expect(n, shape).toBeLessThanOrEqual(2);
  });
  test('checkContent는 모양이 없거나 모르는 모양인 친구를 잡는다', () => {
    const c = getContent();
    const none = { ...c, characters: c.characters.map((ch) => (ch.id === 'limeping' ? { ...ch, traceShape: undefined as never } : ch)) };
    expect(checkContent(none).join('\n')).toMatch(/limeping.*trace/i);
    const bad = { ...c, characters: c.characters.map((ch) => (ch.id === 'limeping' ? { ...ch, traceShape: 'nope' as never } : ch)) };
    expect(checkContent(bad).join('\n')).toMatch(/limeping.*trace/i);
  });
  test('checkContent는 한 모양을 3마리가 쓰거나 쓰이지 않는 모양이 있으면 잡는다', () => {
    const c = getContent();
    const three = { ...c, characters: c.characters.map((ch) => (['limeping', 'lemonping', 'cherryping'].includes(ch.id) ? { ...ch, traceShape: 'leaf' as const } : ch)) };
    expect(checkContent(three).join('\n')).toMatch(/leaf/);
  });
});

describe('7기 콘텐츠', () => {
  const w1 = EPISODES.filter((e) => e.worldId === 'w1').sort((a, b) => a.order - b.order);

  test('도감은 7기 19마리이고 순서가 고정이다', () => {
    expect(CHARACTERS.map((c) => c.id)).toEqual(SEASON7_IDS);
    expect([...COLLECTION_IDS]).toEqual(SEASON7_IDS);
    expect(new Set(CHARACTERS.map((c) => c.id)).size).toBe(19);
  });

  test('옛 1기 친구는 더 이상 없다', () => {
    for (const old of ['chachaping', 'baroping', 'lalaping', 'bukkeuping', 'kikiping'])
      expect(CHARACTERS.some((c) => c.id === old)).toBe(false);
  });

  test('모든 그림은 7기 폴더에서 온다', () => {
    expect(ROSTER_SOURCES).toHaveLength(19);
    for (const r of ROSTER_SOURCES) expect(r.sourcePath).toMatch(/^characters\/07_7기_스테이지\//);
    expect(ROSTER_SOURCES.find((r) => r.characterId === 'hachuping')!.appearanceId).toBe('hachuping-s7');
    expect(ROSTER_SOURCES.find((r) => r.characterId === 'hachuping')!.sourcePath).toMatch(/하츄핑_07\.webp$/);
  });

  test('뮤즈핑·디바핑을 포함한다', () => {
    expect(CHARACTERS.map((c) => c.id)).toEqual(expect.arrayContaining(['museping', 'divaping']));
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

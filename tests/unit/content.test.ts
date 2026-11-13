import { describe, expect, test } from 'vitest';
import { CHARACTERS, deriveAllowedMiniGames, EPISODES, DECORATIONS, WORLDS, ROSTER_SOURCES, getContent } from '../../src/content';
import { checkContent } from '../../src/content/checks';
import { GAME_CONFIG } from '../../src/core/config';

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

describe('w1 콘텐츠', () => {
  const w1 = EPISODES.filter((e) => e.worldId === 'w1').sort((a, b) => a.order - b.order);

  test('w1은 모험 3개, 각 슬롯 3개', () => {
    expect(w1.map((e) => e.id)).toEqual(['w1-e1', 'w1-e2', 'w1-e3']);
    for (const e of w1) expect(e.encounterSlots).toHaveLength(3);
  });

  test('슬롯 캐릭터 순서는 A,B,C / D,E,A / B,D,F', () => {
    expect(w1.map((e) => e.encounterSlots.map((s) => s.characterId))).toEqual([
      ['hachuping', 'chachaping', 'baroping'],
      ['lalaping', 'bukkeuping', 'hachuping'],
      ['chachaping', 'lalaping', 'kikiping'],
    ]);
  });

  test('슬롯 미니게임은 설계서 6.3 표와 같다', () => {
    expect(w1.map((e) => e.encounterSlots.map((s) => s.miniGameId))).toEqual([
      ['gift', 'bloom', 'bubbles'],
      ['echo', 'gift', 'bloom'],
      ['bloom', 'echo', 'bubbles'],
    ]);
  });

  test('모든 슬롯의 미니게임은 해당 캐릭터의 allowedMiniGames에 있다', () => {
    for (const e of w1)
      for (const s of e.encounterSlots) {
        const c = CHARACTERS.find((x) => x.id === s.characterId)!;
        expect(c.allowedMiniGames).toContain(s.miniGameId);
      }
    const hachu = CHARACTERS.find((c) => c.id === 'hachuping')!;
    expect(hachu.allowedMiniGames).toEqual(expect.arrayContaining(['gift', 'bloom']));
  });

  test('w1 고유 친구는 6종, 장식은 6개이며 고정 순서', () => {
    const ids = new Set(w1.flatMap((e) => e.encounterSlots.map((s) => s.characterId)));
    expect(ids.size).toBe(6);
    expect(DECORATIONS.filter((d) => d.worldId === 'w1').map((d) => d.id)).toEqual([
      'w1-flower-pot', 'w1-heart-bench', 'w1-ribbon-tree', 'w1-petal-lamp', 'w1-tiny-gate', 'w1-picnic-mat',
    ]);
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

  test('w1 첫 모험의 첫 슬롯은 heart-first, 마지막 슬롯들은 flower 계열', () => {
    expect(w1[0]!.encounterSlots[0]!.variantId).toBe('heart-first');
    expect(w1[1]!.encounterSlots[1]!.variantId).toBe('flower-gift');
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
      characters: c.characters.map((ch) => (ch.id === 'hachuping' ? { ...ch, allowedMiniGames: ['gift' as const] } : ch)),
    };
    expect(checkContent(broken).join('\n')).toMatch(/hachuping/);
  });

  test('없는 cue를 잡는다', () => {
    const c = getContent();
    expect(checkContent(c, new Set(['name-hachuping'])).join('\n')).toMatch(/cue/i);
  });
});

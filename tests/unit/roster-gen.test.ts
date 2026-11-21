import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { buildRoster, renderRosterModule, type ManifestLike } from '../../scripts/lib/rosterGen';
import { LEGACY_APPEARANCE_IDS, LEGACY_IDS } from '../../src/content/legacyIds';
import { ROSTER_DATA } from '../../src/content/rosterData.generated';

const manifest = JSON.parse(readFileSync(join(process.cwd(), 'teenieping_images/manifest.json'), 'utf8')) as ManifestLike[];
const characters = manifest.filter((e) => e.category === 'characters');
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

describe('생성된 로스터가 커밋된 파일과 같다 (오래된 생성물 방지)', () => {
  test('manifest에서 지금 다시 만든 결과가 src/content/rosterData.generated.ts와 같다', () => {
    const fresh = renderRosterModule(buildRoster(manifest));
    const committed = readFileSync(join(process.cwd(), 'src/content/rosterData.generated.ts'), 'utf8');
    expect(committed).toBe(fresh);
  });
});

describe('ROSTER_DATA', () => {
  test('서로 다른 캐릭터 이름 수만큼 있다 (&가 든 이름도 한 캐릭터)', () => {
    expect(ROSTER_DATA.length).toBe(new Set(characters.map((e) => e.name.normalize('NFC').replace(/\s*\([^)]*\)\s*/g, '').trim())).size);
    expect(ROSTER_DATA.length).toBeGreaterThan(150);
  });
  test('id는 모두 유일하고 kebab-case다 (Review Focus 1)', () => {
    const ids = ROSTER_DATA.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(KEBAB);
  });
  test('모습 id도 모두 유일하고 kebab-case다', () => {
    const all = ROSTER_DATA.flatMap((r) => r.appearances.map((a) => a.id));
    expect(new Set(all).size).toBe(all.length);
    for (const id of all) expect(id).toMatch(KEBAB);
  });
  test('모든 원본 파일(199개)이 어느 캐릭터의 모습으로 한 번씩 들어 있다', () => {
    const used = ROSTER_DATA.flatMap((r) => r.appearances.map((a) => a.sourcePath.normalize('NFC')));
    expect(used.length).toBe(characters.length);
    expect(new Set(used).size).toBe(used.length);
    for (const e of characters) expect(used).toContain(e.path.normalize('NFC'));
  });
  test('기존 19개 id는 그대로이고 대표 모습 id도 그대로다 (저장 호환)', () => {
    for (const [name, id] of Object.entries(LEGACY_IDS)) {
      const row = ROSTER_DATA.find((r) => r.nameKo === name.normalize('NFC'))!;
      expect(row, name).toBeDefined();
      expect(row.id, name).toBe(id);
      expect(row.primaryAppearanceId, name).toBe(LEGACY_APPEARANCE_IDS[id]);
      expect(row.appearances.map((a) => a.id), name).toContain(LEGACY_APPEARANCE_IDS[id]);
    }
    expect(Object.keys(LEGACY_IDS)).toHaveLength(19);
  });
  test('하츄핑은 7기 대표 모습을 포함해 모습이 여러 장이다', () => {
    const h = ROSTER_DATA.find((r) => r.id === 'hachuping')!;
    expect(h.primaryAppearanceId).toBe('hachuping-s7');
    expect(h.appearances.length).toBeGreaterThanOrEqual(5);
  });
  test('쌍둥이(&) 이름 3종은 kind가 twin이고 한 캐릭터다', () => {
    const twins = ROSTER_DATA.filter((r) => r.kind === 'twin').map((r) => r.nameKo).sort();
    expect(twins).toEqual(['노라핑&노리핑', '아롱핑&다롱핑', '커핑&머핑'].sort());
  });
  test('시즌 id는 알려진 값이고, 시즌별 캐릭터 수의 합이 전체다', () => {
    const known = new Set(['s1', 's2', 's3', 's4', 's5', 's6', 's7', 'movie1', 'movie2', 'misc']);
    for (const r of ROSTER_DATA) expect(known.has(r.seasonId), r.id).toBe(true);
    const counts = new Map<string, number>();
    for (const r of ROSTER_DATA) counts.set(r.seasonId, (counts.get(r.seasonId) ?? 0) + 1);
    expect([...counts.values()].reduce((a, b) => a + b, 0)).toBe(ROSTER_DATA.length);
    expect(counts.get('s1')).toBeGreaterThan(30);
  });
  test('여러 시즌에 걸친 캐릭터의 seasonId는 가장 이른 시즌이다', () => {
    const h = ROSTER_DATA.find((r) => r.id === 'hachuping')!;
    expect(h.seasonId).toBe('s1');
  });
  test('등급은 파일 중 가장 높은 등급이다', () => {
    for (const r of ROSTER_DATA) {
      const clean = (n: string) => n.normalize('NFC').replace(/\s*\([^)]*\)\s*/g, '').trim();
      const grades = characters.filter((e) => clean(e.name) === r.nameKo).map((e) => e.grade);
      expect(grades.length, r.id).toBeGreaterThan(0);
      const rank = (g: string) => ['기타·미분류', '일반', '로열', '레전드'].indexOf(g);
      expect(r.grade, r.id).toBe(grades.sort((a, b) => rank(b) - rank(a))[0]);
    }
  });
  test('모든 sourcePath가 manifest에 있다', () => {
    const have = new Set(characters.map((e) => e.path.normalize('NFC')));
    for (const r of ROSTER_DATA) for (const a of r.appearances) expect(have.has(a.sourcePath.normalize('NFC')), a.sourcePath).toBe(true);
  });
  test('사진(알파 없음) 친구도 포함되고 괄호 표기는 이름에서 정리된다', () => {
    expect(ROSTER_DATA.some((r) => r.id === 'museping')).toBe(true);
    for (const r of ROSTER_DATA) expect(r.nameKo).not.toMatch(/[()]/);
  });
});

describe('buildRoster: 로마자 충돌 처리 (Review Focus 1)', () => {
  const mk = (name: string, over: Partial<ManifestLike> = {}): ManifestLike => ({
    name, path: `characters/01_1기_큐브/01_일반_티니핑/${name}.webp`, category: 'characters', season: 1, season_label: '1기', grade: '일반', width: 200, height: 200, alpha_flag: true, ...over,
  });
  test('로마자가 같아지는 서로 다른 이름 두 개가 모두 살아남고 id가 다르다', () => {
    // '가핑'과 '까핑'은 g/kk로 다르지만, 영문 이름 'gaping'을 가진 항목과 '가핑'은 같은 로마자를 만든다
    const rows = buildRoster([mk('가핑'), mk('gaping', { path: 'characters/01_1기_큐브/01_일반_티니핑/gaping.webp' })]);
    expect(rows).toHaveLength(2);
    const ids = rows.map((r) => r.id);
    expect(new Set(ids).size).toBe(2);
    for (const id of ids) expect(id).toMatch(KEBAB);
  });
  test('충돌 접미사는 한글 이름 정렬 순서로 정해져 입력 순서가 바뀌어도 같다', () => {
    const a = buildRoster([mk('가핑'), mk('gaping', { path: 'x/gaping.webp' })]).map((r) => `${r.nameKo}:${r.id}`).sort();
    const b = buildRoster([mk('gaping', { path: 'x/gaping.webp' }), mk('가핑')]).map((r) => `${r.nameKo}:${r.id}`).sort();
    expect(a).toEqual(b);
  });
  test('같은 이름의 여러 파일은 한 캐릭터의 여러 모습이 되고 시즌 오름차순이다', () => {
    const rows = buildRoster([
      mk('테스트핑', { season: 3, season_label: '3기', path: 'a/3.webp' }),
      mk('테스트핑', { season: 1, season_label: '1기', path: 'a/1.webp' }),
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.seasonId).toBe('s1');
    expect(rows[0]!.appearances.map((a) => a.sourcePath)).toEqual(['a/1.webp', 'a/3.webp']);
    expect(rows[0]!.primaryAppearanceId).toBe(rows[0]!.appearances[0]!.id);
  });
  test('같은 시즌에 같은 이름이 두 장이면 모습 id가 서로 다르다', () => {
    const rows = buildRoster([mk('중복핑', { path: 'a/1.webp' }), mk('중복핑', { path: 'a/2.webp' })]);
    const ids = rows[0]!.appearances.map((a) => a.id);
    expect(new Set(ids).size).toBe(2);
  });
  test('로마자로 바꿀 글자가 없는 이름은 던진다 (조용히 빈 id를 만들지 않는다)', () => {
    expect(() => buildRoster([mk('!!!')])).toThrow();
  });
  test('시즌 라벨이 극장판·기타면 시즌 id가 movie1·movie2·misc다', () => {
    const rows = buildRoster([
      mk('가가핑', { season: undefined as never, season_label: '극장판 1편', path: 'm/1.webp' }),
      mk('나나핑', { season: undefined as never, season_label: '극장판 2편', path: 'm/2.webp' }),
      mk('다다핑', { season: undefined as never, season_label: '기타·시즌미분류', path: 'm/3.webp' }),
    ]);
    expect(Object.fromEntries(rows.map((r) => [r.nameKo, r.seasonId]))).toEqual({ 가가핑: 'movie1', 나나핑: 'movie2', 다다핑: 'misc' });
  });
  test('모르는 시즌 라벨은 던진다', () => {
    expect(() => buildRoster([mk('이상핑', { season: undefined as never, season_label: '8기' })])).toThrow();
  });
  test('결과 순서는 시즌 → 이름 가나다순으로 결정적이다', () => {
    const rows = buildRoster([mk('나핑', { season: 2, season_label: '2기', path: 'a/1.webp' }), mk('가핑', { season: 2, season_label: '2기', path: 'a/2.webp' }), mk('다핑', { season: 1, season_label: '1기', path: 'a/3.webp' })]);
    expect(rows.map((r) => r.nameKo)).toEqual(['다핑', '가핑', '나핑']);
  });
});

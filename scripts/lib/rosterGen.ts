import { LEGACY_APPEARANCE_IDS, LEGACY_IDS } from '../../src/content/legacyIds';
import { romanize } from './romanize';

export type SeasonId = 's1' | 's2' | 's3' | 's4' | 's5' | 's6' | 's7' | 'movie1' | 'movie2' | 'misc';
export type Grade = '일반' | '로열' | '레전드' | '기타·미분류';

/** 생성에 필요한 manifest 항목의 최소 모양 */
export interface ManifestLike {
  name: string;
  path: string;
  category: string;
  season?: number | null;
  season_label: string;
  grade: string;
  width?: number;
  height?: number;
  alpha_flag?: boolean | null;
}

export interface RosterRowData {
  id: string;
  nameKo: string;
  seasonId: SeasonId;
  grade: Grade;
  kind: 'single' | 'twin';
  primaryAppearanceId: string;
  appearances: { id: string; sourcePath: string }[];
}

const SEASON_ORDER: SeasonId[] = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 'movie1', 'movie2', 'misc'];
const GRADE_RANK: Record<string, number> = { '기타·미분류': 0, 일반: 1, 로열: 2, 레전드: 3 };

function seasonOf(e: ManifestLike): SeasonId {
  if (typeof e.season === 'number' && e.season >= 1 && e.season <= 7) return `s${e.season}` as SeasonId;
  if (e.season_label === '극장판 1편') return 'movie1';
  if (e.season_label === '극장판 2편') return 'movie2';
  if (e.season_label === '기타·시즌미분류') return 'misc';
  throw new Error(`알 수 없는 시즌: ${e.season_label} (${e.name})`);
}

/** 표시용 이름: 작품 괄호 표기를 정리한다 ("미루아르(캐치! 티니핑 시리즈)" → "미루아르") */
const cleanName = (name: string): string => name.normalize('NFC').replace(/\s*\([^)]*\)\s*/g, '').trim();

/**
 * manifest의 캐릭터 항목 → 캐릭터 목록. 결정적이다(같은 입력 → 같은 출력, 입력 순서와 무관).
 * - 같은 이름의 파일은 한 캐릭터의 여러 모습(시즌 오름차순)
 * - 이름에 &가 있으면 쌍둥이 카드 한 캐릭터
 * - 기존 19개는 LEGACY_IDS/LEGACY_APPEARANCE_IDS를 따른다. 나머지는 romanize(이름), 충돌하면 한글 이름 정렬 순서로 -2, -3…
 */
export function buildRoster(manifest: readonly ManifestLike[]): RosterRowData[] {
  const byName = new Map<string, ManifestLike[]>();
  for (const e of manifest) {
    if (e.category !== 'characters') continue;
    const name = cleanName(e.name);
    (byName.get(name) ?? byName.set(name, []).get(name)!).push({ ...e, path: e.path.normalize('NFC') });
  }

  // id 배정: 한글 이름 정렬 순서로. 기존 19개를 먼저 확정해 새 이름이 그 id를 가로채지 못하게 한다
  const names = [...byName.keys()].sort((a, b) => a.localeCompare(b, 'ko'));
  const taken = new Set<string>(Object.values(LEGACY_IDS));
  const idOf = new Map<string, string>();
  for (const name of names) {
    const legacy = LEGACY_IDS[name];
    if (legacy) idOf.set(name, legacy);
  }
  for (const name of names) {
    if (idOf.has(name)) continue;
    const base = romanize(name);
    let id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
    taken.add(id);
    idOf.set(name, id);
  }

  const rows: RosterRowData[] = names.map((name) => {
    const files = byName.get(name)!.slice().sort((a, b) => {
      const sa = SEASON_ORDER.indexOf(seasonOf(a)), sb = SEASON_ORDER.indexOf(seasonOf(b));
      return sa - sb || a.path.localeCompare(b.path, 'ko');
    });
    const id = idOf.get(name)!;
    const seasonId = seasonOf(files[0]!);
    const grade = files.map((f) => f.grade as Grade).sort((a, b) => (GRADE_RANK[b] ?? 0) - (GRADE_RANK[a] ?? 0))[0]!;

    // 모습 id: 기존 대표 모습은 그대로, 나머지는 <id>-<시즌> (같은 시즌 중복은 -2…)
    const legacyPrimary = LEGACY_APPEARANCE_IDS[id];
    const used = new Set<string>(legacyPrimary ? [legacyPrimary] : []);
    const appearances = files.map((f, i) => {
      if (legacyPrimary && i === legacyPrimary_index(files, id)) return { id: legacyPrimary, sourcePath: f.path };
      const base = `${id}-${seasonOf(f)}`;
      let aid = base;
      for (let n = 2; used.has(aid); n++) aid = `${base}-${n}`;
      used.add(aid);
      return { id: aid, sourcePath: f.path };
    });
    return {
      id,
      nameKo: name,
      seasonId,
      grade,
      kind: name.includes('&') ? ('twin' as const) : ('single' as const),
      primaryAppearanceId: legacyPrimary ?? appearances[0]!.id,
      appearances,
    };
  });

  return rows.sort((a, b) => SEASON_ORDER.indexOf(a.seasonId) - SEASON_ORDER.indexOf(b.seasonId) || a.nameKo.localeCompare(b.nameKo, 'ko'));
}

/** 기존 캐릭터의 대표 모습이 되는 파일의 위치: 7기 파일(하츄핑은 하츄핑_07), 없으면 첫 파일 */
function legacyPrimary_index(files: ManifestLike[], id: string): number {
  if (id === 'hachuping') {
    const i = files.findIndex((f) => f.path.includes('/07_7기_스테이지/'));
    if (i >= 0) return i;
  }
  const seven = files.findIndex((f) => f.path.includes('/07_7기_스테이지/'));
  return seven >= 0 ? seven : 0;
}

/** 생성 파일(rosterData.generated.ts)의 전체 내용. 테스트가 커밋된 파일과 문자열로 비교한다 */
export function renderRosterModule(rows: readonly RosterRowData[]): string {
  const lines = rows.map((r) => `  ${JSON.stringify(r)},`);
  return `// 이 파일은 scripts/gen-roster.ts가 teenieping_images/manifest.json에서 만든다. 손으로 고치지 않는다 (npm run roster:gen).
import type { RosterRowData } from '../../scripts/lib/rosterGen';

export const ROSTER_DATA: readonly RosterRowData[] = [
${lines.join('\n')}
];
`;
}

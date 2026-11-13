import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { analyzeAlpha } from './alpha';
import { loadManifest, resolveOnDisk, type ManifestEntry } from './manifest';
import type { AppearanceDef, SourceGrade } from '../../src/core/types';

export interface RosterSource {
  appearanceId: string;
  characterId: string;
  sourcePath: string;
}

export interface BuildAssetsResult {
  appearances: AppearanceDef[];
  manifest: ManifestEntry[];
  generated: { appearanceId: string; sourceSha256: string; file: string }[];
}

const sha256 = (file: string): string => createHash('sha256').update(readFileSync(file)).digest('hex');

export async function buildAssets(opts: {
  imagesRoot: string;
  outDir: string;
  sources: RosterSource[];
}): Promise<BuildAssetsResult> {
  const manifest = loadManifest(opts.imagesRoot);
  const byPath = new Map(manifest.map((e) => [e.path, e] as const));
  mkdirSync(opts.outDir, { recursive: true });

  const appearances: AppearanceDef[] = [];
  const generated: BuildAssetsResult['generated'] = [];

  for (const src of opts.sources) {
    const entry = byPath.get(src.sourcePath.normalize('NFC'));
    if (!entry) throw new Error(`sourcePath not in manifest: ${src.sourcePath}`);

    const real = resolveOnDisk(opts.imagesRoot, entry.path);
    const actual = sha256(real);
    if (actual !== entry.sha256) throw new Error(`sha256 mismatch for ${entry.path}: manifest ${entry.sha256} vs disk ${actual}`);

    const dest = join(opts.outDir, `${src.appearanceId}.webp`);
    copyFileSync(real, dest);

    // alpha_flag가 true가 아니면(null 포함) 불투명 확정으로 보지 않되 안전하게 카드로 보여 준다.
    const analysis = await analyzeAlpha(real);
    const renderStyle = entry.alpha_flag === true ? analysis.renderStyle : 'card';

    appearances.push({
      id: src.appearanceId,
      characterId: src.characterId,
      sourcePath: entry.path,
      assetUrl: `/assets/characters/${src.appearanceId}.webp`,
      sourceSha256: entry.sha256,
      seasonKey: entry.season_key,
      grade: entry.grade as SourceGrade,
      classificationStatus: entry.classification_status,
      notes: entry.notes ?? [],
      width: entry.width,
      height: entry.height,
      renderStyle,
      alphaBounds: analysis.alphaBounds,
      footPivot: analysis.footPivot,
    });
    generated.push({ appearanceId: src.appearanceId, sourceSha256: entry.sha256, file: dest });
  }
  return { appearances, manifest, generated };
}

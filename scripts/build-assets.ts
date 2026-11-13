import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAssets } from './lib/buildAssets';
import { ROSTER_SOURCES } from '../src/content/roster';
import { getContent } from '../src/content';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const imagesRoot = join(root, 'teenieping_images');
const outDir = join(root, 'public/assets/characters');

const { appearances, manifest, generated } = await buildAssets({ imagesRoot, outDir, sources: ROSTER_SOURCES });

const contentVersion = createHash('sha256')
  .update(JSON.stringify(generated.map((g) => [g.appearanceId, g.sourceSha256])))
  .digest('hex')
  .slice(0, 12);

mkdirSync(join(root, 'public'), { recursive: true });
writeFileSync(join(root, 'public/game-content.json'), JSON.stringify(getContent(appearances, contentVersion), null, 2));
// 원본 출처 필드는 삭제하지 않고 그대로 보존한다 (설계서 12.1).
writeFileSync(join(root, 'public/source-catalog.json'), JSON.stringify(manifest, null, 2));

for (const g of generated) console.log(`${g.appearanceId}  sha256=${g.sourceSha256.slice(0, 12)}…  -> ${g.file.replace(root + '/', '')}`);
console.log(`assets:build ok (${generated.length} appearances, contentVersion ${contentVersion})`);

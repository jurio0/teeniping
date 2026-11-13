import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadManifest, resolveOnDisk } from './lib/manifest';
import { CUES } from '../src/audio/cues';
import { checkContent } from '../src/content/checks';
import type { GameContent } from '../src/core/types';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const imagesRoot = join(root, 'teenieping_images');
const errors: string[] = [];

// (a) 원본 전체의 SHA-256이 manifest와 일치 (읽기만 한다)
const manifest = loadManifest(imagesRoot);
for (const e of manifest) {
  try {
    const actual = createHash('sha256').update(readFileSync(resolveOnDisk(imagesRoot, e.path))).digest('hex');
    if (actual !== e.sha256) errors.push(`sha256 mismatch: ${e.path}`);
  } catch (err) {
    errors.push(`missing source: ${e.path} (${(err as Error).message})`);
  }
}

// (b)~(d) 생성된 콘텐츠 검사
const contentPath = join(root, 'public/game-content.json');
if (!existsSync(contentPath)) {
  errors.push('public/game-content.json 없음 — npm run assets:build 먼저 실행');
} else {
  const content = JSON.parse(readFileSync(contentPath, 'utf8')) as GameContent;
  for (const a of content.appearances) {
    const file = join(root, 'public', a.assetUrl);
    if (!existsSync(file)) errors.push(`built asset missing: ${a.assetUrl}`);
    else if (createHash('sha256').update(readFileSync(file)).digest('hex') !== a.sourceSha256) errors.push(`built asset sha mismatch: ${a.assetUrl}`);
  }
  errors.push(...checkContent(content, new Set(Object.keys(CUES))));
}

if (errors.length > 0) {
  console.error(`content:validate FAILED (${errors.length})\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
console.log(`content:validate ok (${manifest.length} source files verified)`);

import { writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadManifest } from './lib/manifest';
import { buildRoster, renderRosterModule, type ManifestLike } from './lib/rosterGen';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = loadManifest(join(root, 'teenieping_images')) as unknown as ManifestLike[];
const rows = buildRoster(manifest);
writeFileSync(join(root, 'src/content/rosterData.generated.ts'), renderRosterModule(rows));
console.log(`roster:gen ok (${rows.length} characters, ${rows.reduce((n, r) => n + r.appearances.length, 0)} appearances)`);

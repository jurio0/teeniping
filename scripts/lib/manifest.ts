import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface ManifestEntry {
  name: string;
  path: string;
  category: string;
  width: number;
  height: number;
  alpha_flag: boolean | null;
  bytes: number;
  sha256: string;
  season_key: string;
  grade: string;
  classification_status: string;
  notes: string[];
  [extra: string]: unknown;
}

const nfc = (s: string): string => s.normalize('NFC');

export function loadManifest(imagesRoot: string): ManifestEntry[] {
  const raw = JSON.parse(readFileSync(join(imagesRoot, 'manifest.json'), 'utf8')) as ManifestEntry[];
  return raw.map((e) => ({ ...e, path: nfc(e.path) }));
}

/** 경로의 각 구간을 NFC 비교로 디스크에서 찾아 실제 경로를 돌려준다. */
export function resolveOnDisk(imagesRoot: string, relPath: string): string {
  let current = imagesRoot;
  for (const segment of relPath.split('/').filter(Boolean)) {
    const direct = join(current, segment);
    if (existsSync(direct)) {
      current = direct;
      continue;
    }
    const match = readdirSync(current).find((entry) => nfc(entry) === nfc(segment));
    if (!match) throw new Error(`file not found on disk: ${relPath} (missing segment "${segment}")`);
    current = join(current, match);
  }
  if (!existsSync(current)) throw new Error(`file not found on disk: ${relPath}`);
  return current;
}

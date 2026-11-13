import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, test } from 'vitest';
import { loadManifest, resolveOnDisk } from '../../scripts/lib/manifest';
import { analyzeAlpha } from '../../scripts/lib/alpha';
import { buildAssets } from '../../scripts/lib/buildAssets';

function tmp(): string {
  return mkdtempSync(join(tmpdir(), 'tp-assets-'));
}

async function transparentWithSquare(file: string): Promise<void> {
  const base = sharp({ create: { width: 100, height: 100, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });
  const square = await sharp({ create: { width: 40, height: 20, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 1 } } })
    .png()
    .toBuffer();
  await base.composite([{ input: square, left: 30, top: 50 }]).webp({ lossless: true }).toFile(file);
}

describe('resolveOnDisk', () => {
  test('NFC 요청 경로를 NFD로 저장된 실제 파일에서 찾는다', () => {
    const root = tmp();
    const dir = '캐릭터'.normalize('NFD');
    mkdirSync(join(root, dir), { recursive: true });
    const real = join(root, dir, '하츄핑.webp'.normalize('NFD'));
    writeFileSync(real, 'x');
    const found = resolveOnDisk(root, '캐릭터/하츄핑.webp'.normalize('NFC'));
    expect(found.normalize('NFC')).toBe(real.normalize('NFC'));
    expect(existsSync(found)).toBe(true);
  });

  test('NFD 요청 경로도 NFC로 저장된 실제 파일에서 찾는다', () => {
    const root = tmp();
    mkdirSync(join(root, '캐릭터'.normalize('NFC')), { recursive: true });
    writeFileSync(join(root, '캐릭터'.normalize('NFC'), '차차핑.webp'.normalize('NFC')), 'x');
    const found = resolveOnDisk(root, '캐릭터/차차핑.webp'.normalize('NFD'));
    expect(existsSync(found)).toBe(true);
  });

  test('없는 경로는 throw', () => {
    expect(() => resolveOnDisk(tmp(), 'nope/없음.webp')).toThrow();
  });
});

describe('analyzeAlpha', () => {
  test('투명 배경 + 중앙 불투명 사각형은 cutout이고 bounds/footPivot이 일치', async () => {
    const dir = tmp();
    const f = join(dir, 'a.webp');
    await transparentWithSquare(f);
    const r = await analyzeAlpha(f);
    expect(r.renderStyle).toBe('cutout');
    expect(r.alphaBounds[0]).toBeCloseTo(0.3, 2);
    expect(r.alphaBounds[1]).toBeCloseTo(0.5, 2);
    expect(r.alphaBounds[2]).toBeCloseTo(0.4, 2);
    expect(r.alphaBounds[3]).toBeCloseTo(0.2, 2);
    expect(r.footPivot[0]).toBeCloseTo(0.5, 2);
    expect(r.footPivot[1]).toBeCloseTo(0.7, 2);
  });

  test('네 모서리가 모두 불투명이면 card', async () => {
    const dir = tmp();
    const f = join(dir, 'b.webp');
    await sharp({ create: { width: 50, height: 50, channels: 4, background: { r: 10, g: 20, b: 30, alpha: 1 } } })
      .webp({ lossless: true })
      .toFile(f);
    expect((await analyzeAlpha(f)).renderStyle).toBe('card');
  });
});

describe('loadManifest / buildAssets', () => {
  async function fixture() {
    const root = tmp();
    const dirNfd = '캐릭터'.normalize('NFD');
    mkdirSync(join(root, dirNfd), { recursive: true });
    const real = join(root, dirNfd, '하츄핑.webp'.normalize('NFD'));
    await transparentWithSquare(real);
    const bytes = readFileSync(real);
    const sha = createHash('sha256').update(bytes).digest('hex');
    const entry = {
      name: '하츄핑', path: '캐릭터/하츄핑.webp', category: 'characters', width: 100, height: 100,
      alpha_flag: true, bytes: bytes.length, sha256: sha, season_key: 's1', grade: '로열',
      classification_status: '페이지 분류', notes: [],
    };
    writeFileSync(join(root, 'manifest.json'), JSON.stringify([entry]));
    return { root, entry, real, sha };
  }

  test('manifest 전체 필드를 보존해 읽는다', async () => {
    const { root, entry } = await fixture();
    const m = loadManifest(root);
    expect(m).toHaveLength(1);
    expect(m[0]!.sha256).toBe(entry.sha256);
    expect(m[0]!.path.normalize('NFC')).toBe('캐릭터/하츄핑.webp'.normalize('NFC'));
  });

  test('NFD 디스크 파일을 ASCII 경로로 복사하고 AppearanceDef를 만든다. 원본은 불변', async () => {
    const { root, real, sha } = await fixture();
    const out = tmp();
    const before = readFileSync(real);
    const res = await buildAssets({
      imagesRoot: root,
      outDir: out,
      sources: [{ appearanceId: 'hachuping-s1', characterId: 'hachuping', sourcePath: '캐릭터/하츄핑.webp' }],
    });
    expect(readdirSync(out)).toEqual(['hachuping-s1.webp']);
    const a = res.appearances[0]!;
    expect(a.id).toBe('hachuping-s1');
    expect(a.assetUrl).toBe('/assets/characters/hachuping-s1.webp');
    expect(a.sourceSha256).toBe(sha);
    expect(a.grade).toBe('로열');
    expect(a.renderStyle).toBe('cutout');
    expect(Buffer.compare(readFileSync(real), before)).toBe(0);
  });

  test('manifest SHA가 실제 파일과 다르면 실패', async () => {
    const { root } = await fixture();
    const mp = join(root, 'manifest.json');
    const m = JSON.parse(readFileSync(mp, 'utf8'));
    m[0].sha256 = '0'.repeat(64);
    writeFileSync(mp, JSON.stringify(m));
    await expect(
      buildAssets({
        imagesRoot: root,
        outDir: tmp(),
        sources: [{ appearanceId: 'hachuping-s1', characterId: 'hachuping', sourcePath: '캐릭터/하츄핑.webp' }],
      }),
    ).rejects.toThrow(/sha/i);
  });

  test('manifest에 없는 sourcePath는 실패', async () => {
    const { root } = await fixture();
    await expect(
      buildAssets({
        imagesRoot: root,
        outDir: tmp(),
        sources: [{ appearanceId: 'x', characterId: 'x', sourcePath: '캐릭터/없음.webp' }],
      }),
    ).rejects.toThrow();
  });
});

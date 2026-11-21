import * as THREE from 'three';
import { beforeEach, describe, expect, test } from 'vitest';
import { HuntRenderer, type RenderFriend } from '../../src/render/HuntRenderer';
import type { AppearanceDef } from '../../src/core/types';
import type { V3 } from '../../src/core/hunt/types';
import { fakeSource, makeFakeCanvas, type FakeCanvas } from '../helpers/fakeCanvas';

const appearance = (id: string, renderStyle: 'cutout' | 'card' = 'cutout'): AppearanceDef => ({
  id, characterId: id, sourcePath: 'x', assetUrl: `/assets/characters/${id}.webp`, sourceSha256: 'x', seasonKey: 's1', grade: '로열',
  classificationStatus: 'x', notes: [], width: 300, height: 300, renderStyle, alphaBounds: [0.1, 0.1, 0.8, 0.8], footPivot: [0.5, 0.9],
});
const friend = (slot: number, mode: RenderFriend['mode'], over: Partial<RenderFriend> = {}): RenderFriend => ({
  slot, pos: [slot * 1.0, 0, -2], found: false, appearance: appearance(`f${slot}`), color: 0xf58ab5, mode, ...over,
});

const goodTexture = async () => {
  const t = new THREE.Texture();
  (t as unknown as { image: unknown }).image = fakeSource(32, 32, (x, y) => (x > 4 && x < 28 && y > 4 && y < 28 ? 255 : 0));
  return t;
};
const opaqueTexture = async () => {
  const t = new THREE.Texture();
  (t as unknown as { image: unknown }).image = fakeSource(32, 32, () => 255);
  return t;
};
const badTexture = async () => { throw new Error('load failed'); };
const settle = () => new Promise((r) => setTimeout(r, 5));
const make = (w: number, h: number) => makeFakeCanvas(w, h);

let scene: THREE.Scene;
const mk = (load: (u: string) => Promise<THREE.Texture> = goodTexture, makeCanvas: (w: number, h: number) => FakeCanvas = make) =>
  new HuntRenderer(THREE, scene, load, { makeCanvas });
beforeEach(() => { scene = new THREE.Scene(); });

const byName = (n: string) => scene.getObjectByName(n) as THREE.Mesh | undefined;
const upd = (r: HuntRenderer, over: Partial<Parameters<HuntRenderer['update']>[0]> = {}) =>
  r.update({ cam: [0, 1.2, 0], level: 1, inView: () => true, helped: () => 0, nowMs: 1000, phone: [0, 1, -0.45], ...over });
const root = (slot: number) => scene.getObjectByName(`hunt-friend-${slot}`)!;
const particles = () => scene.children.filter((c) => c.name.startsWith('hunt-particle')).length;
const opacity = (m: THREE.Mesh | undefined) => (m!.material as THREE.MeshBasicMaterial).opacity;

describe('그림자 / 드러난 모습', () => {
  test("mode 'shadow': 그림자 입간판만 보이고 원본 그림·반짝이·후광은 그리지 않는다 (도움 2회여도)", async () => {
    const r = mk();
    r.setFriends([friend(0, 'shadow')]);
    await settle();
    upd(r, { helped: () => 2, cam: [0, 1.2, 4] });
    expect(byName('hunt-shadow-0')!.visible).toBe(true);
    expect(byName('hunt-sprite-0')!.visible).toBe(false);
    expect(byName('hunt-sparkle-0')!.visible).toBe(false);
    expect(byName('hunt-halo-0')!.visible).toBe(false);
  });
  test('그림자는 불러온 그림의 윤곽이다: 원본 알파가 0인 모서리는 비고 몸통은 찬 보라색', async () => {
    const r = mk();
    r.setFriends([friend(0, 'shadow')]);
    await settle();
    const img = ((byName('hunt-shadow-0')!.material as THREE.MeshBasicMaterial).map!.image) as FakeCanvas;
    const a = (x: number, y: number) => img.pixels[(y * img.width + x) * 4 + 3]!;
    expect(a(0, 0)).toBe(0);
    expect(a(16, 16)).toBeGreaterThan(200);
    expect([...img.pixels.slice((16 * img.width + 16) * 4, (16 * img.width + 16) * 4 + 3)]).toEqual([0x3a, 0x2a, 0x52]);
  });
  test("mode 'revealed': 먼 거리(2.5m)에서도 원본 그림이 보이고 그림자는 숨는다", async () => {
    const r = mk();
    r.setFriends([friend(0, 'revealed')]);
    await settle();
    upd(r, { cam: [0, 0, 0.5] }); // 거리 2.5m: 옛 규칙이면 반짝이
    expect(byName('hunt-sprite-0')!.visible).toBe(true);
    expect(byName('hunt-shadow-0')!.visible).toBe(false);
    expect(byName('hunt-sparkle-0')!.visible).toBe(false);
  });
  test('mode를 생략하면 옛 동작(거리에 따라 반짝이/모습)이다', async () => {
    const r = mk();
    r.setFriends([friend(0, undefined)]);
    await settle();
    upd(r, { cam: [0, 0, 4] });
    expect(byName('hunt-sparkle-0')!.visible).toBe(true);
    expect(byName('hunt-shadow-0')!.visible).toBe(false);
  });
  test('그림자도 거리 비례 크기이고 시야 밖이면 보이지 않는다', async () => {
    const r = mk();
    r.setFriends([friend(0, 'shadow')]);
    await settle();
    upd(r, { cam: [0, 0, 5.5] });
    const far = root(0).scale.x;
    upd(r, { cam: [0, 0, -0.5] });
    expect(root(0).scale.x).toBeGreaterThan(far);
    upd(r, { inView: () => false });
    expect(root(0).visible).toBe(false);
  });
  test('그림자 둘레에 연기 입자가 있고, 모습이 드러나면 사라진다', async () => {
    const r = mk();
    r.setFriends([friend(0, 'shadow'), friend(1, 'revealed')]);
    await settle();
    upd(r);
    const smoke = (slot: number) => root(slot).children.filter((c) => c.name.startsWith('hunt-smoke')) as THREE.Mesh[];
    expect(smoke(0).length).toBeGreaterThanOrEqual(2);
    expect(smoke(0).every((m) => m.visible)).toBe(true);
    expect(smoke(1).every((m) => !m.visible)).toBe(true);
  });
  test('움직임 줄이기이면 연기 입자는 가만히 있다', async () => {
    const r = mk();
    r.setFriends([friend(0, 'shadow')]);
    await settle();
    const s0 = () => (root(0).children.find((c) => c.name.startsWith('hunt-smoke')) as THREE.Mesh).position.toArray();
    upd(r, { reducedMotion: true, nowMs: 1000 });
    const a = s0();
    upd(r, { reducedMotion: true, nowMs: 1500 });
    expect(s0()).toEqual(a);
    upd(r, { reducedMotion: false, nowMs: 1000 });
    const b = s0();
    upd(r, { reducedMotion: false, nowMs: 1500 });
    expect(s0()).not.toEqual(b);
  });
});

describe('moveFriend', () => {
  test('x·z만 바꾸고 바닥 높이(y)는 유지한다. 프로브 위치도 따라간다', async () => {
    const r = mk();
    r.setFriends([friend(0, 'revealed', { pos: [1, 0.3, -2] })]);
    await settle();
    r.moveFriend(0, [1.1, 9, -2.2]);
    expect(root(0).position.x).toBeCloseTo(1.1);
    expect(root(0).position.z).toBeCloseTo(-2.2);
    expect(r.worldProbes()[0]!.pos).toEqual([1.1, 0.3, -2.2]);
    upd(r);
    expect(root(0).position.y).toBeCloseTo(0.3, 1);
  });
  test('없는 slot이나 유한하지 않은 좌표는 무시한다', () => {
    const r = mk();
    r.setFriends([friend(0, 'revealed')]);
    expect(() => r.moveFriend(7, [0, 0, 0])).not.toThrow();
    r.moveFriend(0, [NaN, 0, 1]);
    expect(r.worldProbes()[0]!.pos).toEqual([0, 0, -2]);
  });
});

describe('reveal 효과', () => {
  test('0.4초 동안 그림자와 모습이 함께 보이며 서로 반대로 흐려지고, 끝나면 모습만 남는다', async () => {
    const r = mk();
    r.setFriends([friend(0, 'revealed')]);
    await settle();
    upd(r, { nowMs: 1000 });
    r.reveal(0);
    upd(r, { nowMs: 1000 });
    expect(byName('hunt-shadow-0')!.visible).toBe(true);
    expect(byName('hunt-sprite-0')!.visible).toBe(true);
    expect(opacity(byName('hunt-shadow-0'))).toBeCloseTo(1, 1);
    upd(r, { nowMs: 1200 });
    expect(opacity(byName('hunt-shadow-0'))).toBeCloseTo(0.5, 1);
    expect(opacity(byName('hunt-sprite-0'))).toBeCloseTo(0.5, 1);
    upd(r, { nowMs: 1450 });
    expect(byName('hunt-shadow-0')!.visible).toBe(false);
    expect(byName('hunt-sprite-0')!.visible).toBe(true);
    expect(opacity(byName('hunt-sprite-0'))).toBeCloseTo(1, 5);
  });
  test('반짝이 입자가 나오지만 24개를 넘지 않는다. 움직임 줄이기이면 입자 없이 페이드만', async () => {
    const r = mk();
    r.setFriends([friend(0, 'revealed')]);
    await settle();
    for (let i = 0; i < 10; i++) r.reveal(0);
    expect(particles()).toBeGreaterThan(0);
    expect(particles()).toBeLessThanOrEqual(24);
    const r2 = new HuntRenderer(THREE, (scene = new THREE.Scene()), goodTexture, { makeCanvas: make });
    r2.setFriends([friend(0, 'revealed')]);
    await settle();
    upd(r2, { reducedMotion: true });
    r2.reveal(0);
    expect(particles()).toBe(0);
  });
});

describe('absorb 효과 (폰으로 빨려 들어감)', () => {
  const dist = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
  const PHONE: V3 = [0, 1, -0.45];

  test('0.7초 동안 폰 쪽으로 다가가며 작아지고, 끝나면 숨겨진다', async () => {
    const r = mk();
    r.setFriends([friend(0, 'revealed', { pos: [0, 0, -2] })]);
    await settle();
    upd(r, { nowMs: 1000 });
    const s0 = root(0).scale.x;
    r.absorb(0, PHONE);
    upd(r, { nowMs: 1000 });
    const d0 = dist(root(0).position.toArray(), PHONE);
    upd(r, { nowMs: 1350 });
    const d1 = dist(root(0).position.toArray(), PHONE);
    expect(d1).toBeLessThan(d0);
    expect(root(0).scale.x).toBeLessThan(s0);
    expect(root(0).visible).toBe(true);
    upd(r, { nowMs: 1750 });
    expect(root(0).visible).toBe(false);
  });
  test('나선을 그린다: 가는 길이 직선에서 옆으로 벗어난다', async () => {
    const r = mk();
    r.setFriends([friend(0, 'revealed', { pos: [0, 1, -2] })]);
    await settle();
    r.absorb(0, PHONE);
    upd(r, { nowMs: 1000, phone: PHONE });
    upd(r, { nowMs: 1350, phone: PHONE });
    const p = root(0).position;
    // 시작(0,1,-2) → 폰(0,1,-0.45) 직선은 x=0. 나선이면 x가 0이 아니다
    expect(Math.abs(p.x)).toBeGreaterThan(0.01);
  });
  test('흡수 도중 setFriends로 목록이 다시 올라와도(찾은 것으로 표시) 연출이 끊기지 않고, 끝난 뒤 정리된다', async () => {
    const r = mk();
    r.setFriends([friend(0, 'revealed', { pos: [0, 0, -2] })]);
    await settle();
    upd(r, { nowMs: 1000 });
    r.absorb(0, PHONE);
    r.markFound(0);
    r.setFriends([friend(0, 'revealed', { pos: [0, 0, -2], found: true })]); // 컨트롤러가 곧바로 다시 올린다
    upd(r, { nowMs: 1200 });
    const moving = scene.children.filter((c) => c.name === 'hunt-friend-0' && c.visible);
    expect(moving).toHaveLength(1); // 떠나는 중인 친구가 보인다
    upd(r, { nowMs: 1800 });
    expect(scene.children.filter((c) => c.name === 'hunt-friend-0' && c.visible)).toHaveLength(0);
    r.dispose();
    expect(scene.children.filter((c) => c.name.startsWith('hunt-friend'))).toHaveLength(0);
  });
  test('폰 위치는 매 프레임 따라간다(카메라가 움직여도 폰으로 들어간다)', async () => {
    const r = mk();
    r.setFriends([friend(0, 'revealed', { pos: [0, 1, -2] })]);
    await settle();
    r.absorb(0, PHONE);
    upd(r, { nowMs: 1000, phone: PHONE });
    upd(r, { nowMs: 1600, phone: [3, 1, 0] });
    expect(dist(root(0).position.toArray(), [3, 1, 0])).toBeLessThan(dist(root(0).position.toArray(), PHONE));
  });
  test('움직임 줄이기이면 이동·축소 없이 제자리에서 페이드만 하고 0.4초 뒤 숨는다', async () => {
    const r = mk();
    r.setFriends([friend(0, 'revealed', { pos: [0, 0, -2] })]);
    await settle();
    upd(r, { nowMs: 1000, reducedMotion: true });
    const before = root(0).position.toArray();
    const sc = root(0).scale.x;
    r.absorb(0, PHONE);
    upd(r, { nowMs: 1000, reducedMotion: true });
    upd(r, { nowMs: 1200, reducedMotion: true });
    expect(root(0).position.x).toBeCloseTo(before[0]!, 5);
    expect(root(0).position.z).toBeCloseTo(before[2]!, 5);
    expect(root(0).scale.x).toBeCloseTo(sc, 5);
    expect(opacity(byName('hunt-sprite-0'))).toBeLessThan(1);
    upd(r, { nowMs: 1500, reducedMotion: true });
    expect(root(0).visible).toBe(false);
  });
  test('흡수·터짐·드러남을 되풀이해도 활성 입자는 24개 이하', async () => {
    const r = mk();
    r.setFriends([friend(0, 'revealed'), friend(1, 'revealed')]);
    await settle();
    for (let i = 0; i < 6; i++) { r.reveal(0); r.burst(1); r.absorb(0, PHONE); }
    expect(particles()).toBeLessThanOrEqual(24);
  });
});

describe('사진 카드·이미지 실패 (Review Focus 6)', () => {
  test('사진 카드(renderStyle card)의 그림자는 둥근 사각형이다 — 불투명한 원본이어도 모서리가 비어 있다', async () => {
    const r = mk(opaqueTexture);
    r.setFriends([friend(0, 'shadow', { appearance: appearance('card0', 'card') })]);
    await settle();
    const img = ((byName('hunt-shadow-0')!.material as THREE.MeshBasicMaterial).map!.image) as FakeCanvas;
    expect(img.pixels[3]).toBe(0);
    expect(img.pixels[(16 * img.width + 16) * 4 + 3]).toBeGreaterThan(200);
  });
  test('이미지를 못 불러오면 그림자가 물음표 그림이 되고, 던지지 않으며, 모습 모드는 반짝이로 계속한다', async () => {
    const r = mk(badTexture);
    r.setFriends([friend(0, 'shadow'), friend(1, 'revealed')]);
    await settle();
    expect(() => upd(r)).not.toThrow();
    const img = ((byName('hunt-shadow-0')!.material as THREE.MeshBasicMaterial).map!.image) as FakeCanvas;
    expect(img.texts).toEqual(['?']);
    expect(byName('hunt-shadow-0')!.visible).toBe(true);
    expect(byName('hunt-sparkle-1')!.visible).toBe(true); // 모습 이미지가 없으니 반짝이
  });
  test('물음표도 못 그리면(캔버스 없음) 단순한 도형 그림자로 대신한다 — 그림자는 항상 있다', async () => {
    const r = new HuntRenderer(THREE, scene, badTexture, { makeCanvas: (w, h) => makeFakeCanvas(w, h, { noContext: true }) });
    r.setFriends([friend(0, 'shadow')]);
    await settle();
    expect(() => upd(r)).not.toThrow();
    expect(byName('hunt-shadow-0')!.visible).toBe(true);
  });
  test('그림이 아직 안 왔어도(로딩 중) 단순한 도형 그림자가 먼저 보인다', () => {
    const r = new HuntRenderer(THREE, scene, () => new Promise(() => {}), { makeCanvas: make });
    r.setFriends([friend(0, 'shadow')]);
    upd(r);
    expect(byName('hunt-shadow-0')!.visible).toBe(true);
  });
  test('화소를 읽을 수 없는 원본(0×0)이면 물음표 그림자로 대신한다', async () => {
    const r = mk(async () => new THREE.Texture());
    r.setFriends([friend(0, 'shadow')]);
    await settle();
    const img = ((byName('hunt-shadow-0')!.material as THREE.MeshBasicMaterial).map?.image) as FakeCanvas | undefined;
    expect(img?.texts).toEqual(['?']);
  });
});

describe('정리', () => {
  test('clear는 떠나는 중인 친구와 입자까지 모두 지운다', async () => {
    const r = mk();
    r.setFriends([friend(0, 'revealed')]);
    await settle();
    r.absorb(0, [0, 1, 0]);
    r.markFound(0);
    r.setFriends([friend(0, 'revealed', { found: true })]);
    r.reveal(0);
    r.clear();
    expect(scene.children.filter((c) => c.name.startsWith('hunt-friend') || c.name.startsWith('hunt-particle'))).toHaveLength(0);
  });
});

import * as THREE from 'three';
import { beforeEach, describe, expect, test } from 'vitest';
import { HuntRenderer } from '../../src/render/HuntRenderer';
import type { AppearanceDef } from '../../src/core/types';

const appearance = (id: string): AppearanceDef => ({
  id, characterId: id, sourcePath: 'x', assetUrl: `/assets/characters/${id}.webp`, sourceSha256: 'x', seasonKey: 's1', grade: '로열',
  classificationStatus: 'x', notes: [], width: 300, height: 300, renderStyle: 'cutout', alphaBounds: [0.1, 0.1, 0.8, 0.8], footPivot: [0.5, 0.9],
});
const friends = (n = 5) =>
  Array.from({ length: n }, (_, i) => ({ slot: i, pos: [i * 1.0, 0, -2] as [number, number, number], found: false, appearance: appearance(`f${i}`), color: 0xf58ab5 }));

const okTexture = async () => new THREE.Texture();
const badTexture = async () => {
  throw new Error('load failed');
};
const camAt = (z: number): [number, number, number] => [0, 1.2, z];

let scene: THREE.Scene;
let r: HuntRenderer;
beforeEach(() => {
  scene = new THREE.Scene();
  r = new HuntRenderer(THREE, scene, okTexture);
});

const upd = (over: Partial<Parameters<HuntRenderer['update']>[0]> = {}) =>
  r.update({ cam: [0, 1.2, 0], level: 1, inView: () => true, helped: () => 0, nowMs: 1000, ...over });

/** 친구 slot의 루트 그룹 */
const root = (slot: number): THREE.Object3D => scene.getObjectByName(`hunt-friend-${slot}`)!;

describe('setFriends / worldProbes', () => {
  test('5마리를 등록하면 probe가 5개이고 좌표가 일치한다', () => {
    r.setFriends(friends());
    const p = r.worldProbes();
    expect(p).toHaveLength(5);
    expect(p.map((x) => x.slot)).toEqual([0, 1, 2, 3, 4]);
    expect(p[2]!.pos).toEqual([2, 0, -2]);
    expect(p.every((x) => !x.found)).toBe(true);
  });
  test('다시 setFriends하면 이전 친구가 정리된다 (누수 없음)', () => {
    r.setFriends(friends(5));
    r.setFriends(friends(3));
    expect(r.worldProbes()).toHaveLength(3);
    expect(scene.getObjectByName('hunt-friend-4')).toBeUndefined();
  });
  test('found 표시는 probe에 반영된다', () => {
    const f = friends();
    f[1]!.found = true;
    r.setFriends(f);
    expect(r.worldProbes().find((x) => x.slot === 1)!.found).toBe(true);
  });
  test('좌표는 월드에 고정된다: 카메라가 움직여도 친구 위치는 변하지 않는다', () => {
    r.setFriends(friends());
    const before = root(2).position.toArray();
    upd({ cam: camAt(5) });
    upd({ cam: camAt(-4) });
    expect(root(2).position.toArray()).toEqual(before.map((v, i) => (i === 1 ? expect.closeTo(v, 1) : v)) as number[]);
  });
});

describe('update: 보이는 방식 (visibilityAt)', () => {
  test('시야 밖이면 보이지 않는다', () => {
    r.setFriends(friends());
    upd({ inView: (s) => s !== 1 });
    expect(root(1).visible).toBe(false);
    expect(root(0).visible).toBe(true);
  });
  test('보이는 최대 거리를 넘으면 보이지 않는다 (1단계 8m)', () => {
    r.setFriends(friends());
    upd({ cam: [0, 1.2, 9.5] }); // slot 0은 z=-2 → 거리 11.5
    expect(root(0).visible).toBe(false);
  });
  test('먼 친구는 작은 반짝이(scale≈0.5), 1.5m 이내는 친구 모습(scale 1)', () => {
    r.setFriends(friends(1));
    upd({ cam: [0, 0, 6] }); // 거리 ≈ 8 (경계)
    const far = root(0).scale.x;
    upd({ cam: [0, 0, -1] }); // 거리 1
    const near = root(0).scale.x;
    expect(far).toBeLessThan(near);
    expect(near).toBeCloseTo(1, 5);
    expect(far).toBeGreaterThanOrEqual(0.5 - 1e-6);
  });
  test('멀 때는 후광이 보이고, 가까우면 후광이 꺼진다 (친구 모습만)', () => {
    r.setFriends(friends(1));
    upd({ cam: [0, 0, 4] });
    expect(scene.getObjectByName('hunt-halo-0')!.visible).toBe(true);
    upd({ cam: [0, 0, -1] });
    expect(scene.getObjectByName('hunt-halo-0')!.visible).toBe(false);
  });
  test('후광은 깊이 검사를 하지 않아 가구에 가려진 위치여도 보인다', () => {
    r.setFriends(friends(1));
    const halo = scene.getObjectByName('hunt-halo-0') as THREE.Mesh;
    expect((halo.material as THREE.MeshBasicMaterial).depthTest).toBe(false);
  });
  test('3단계는 후광이 없고, 도움 2회를 받으면 켜진다', () => {
    r.setFriends(friends(1));
    upd({ level: 3, cam: [0, 0, 1.5] }); // 거리 3.5
    expect(scene.getObjectByName('hunt-halo-0')!.visible).toBe(false);
    upd({ level: 3, cam: [0, 0, 1.5], helped: () => 2 });
    expect(scene.getObjectByName('hunt-halo-0')!.visible).toBe(true);
  });
  test('찾은 친구는 보이지 않는다', () => {
    const f = friends();
    f[2]!.found = true;
    r.setFriends(f);
    upd();
    expect(root(2).visible).toBe(false);
  });
  test('이미지 로딩에 실패해도 반짝이로 대체되고 예외가 없다', async () => {
    const bad = new HuntRenderer(THREE, scene, badTexture);
    bad.setFriends(friends(2));
    await new Promise((res) => setTimeout(res, 10));
    expect(() => bad.update({ cam: [0, 0, 0], level: 1, inView: () => true, helped: () => 0, nowMs: 5 })).not.toThrow();
    expect(scene.getObjectByName('hunt-friend-0')!.visible).toBe(true);
  });
});

describe('효과', () => {
  test('burst는 활성 파티클이 24개를 넘지 않는다 (여러 번 호출해도)', () => {
    r.setFriends(friends());
    for (let i = 0; i < 10; i++) r.burst(1);
    expect(scene.children.filter((c) => c.name.startsWith('hunt-particle')).length).toBeLessThanOrEqual(24);
  });
  test('파티클은 시간이 지나면 정리된다', () => {
    r.setFriends(friends());
    r.burst(0);
    for (let t = 0; t < 40; t++) upd({ nowMs: 1000 + t * 50 });
    expect(scene.children.filter((c) => c.name.startsWith('hunt-particle'))).toHaveLength(0);
  });
  test('bounce는 크기를 잠깐 키웠다가 원래대로 돌아온다', () => {
    r.setFriends(friends(1));
    upd({ cam: [0, 0, -1], nowMs: 1000 });
    const base = root(0).scale.x;
    r.bounce(0);
    upd({ cam: [0, 0, -1], nowMs: 1100 });
    expect(root(0).scale.x).toBeGreaterThan(base);
    for (let t = 0; t < 30; t++) upd({ cam: [0, 0, -1], nowMs: 1200 + t * 50 });
    expect(root(0).scale.x).toBeCloseTo(base, 3);
  });
  test('발자국은 목적지가 있으면 그려지고 null이면 지워진다', () => {
    r.showFootprints([0, 0, 0], [3, 0, -3]);
    expect(scene.getObjectByName('hunt-footprints')!.children.length).toBeGreaterThan(0);
    r.showFootprints([0, 0, 0], null);
    expect(scene.getObjectByName('hunt-footprints')?.children.length ?? 0).toBe(0);
  });
});

describe('정리', () => {
  test('clear는 모든 친구를 제거한다', () => {
    r.setFriends(friends());
    r.burst(0);
    r.clear();
    expect(r.worldProbes()).toEqual([]);
    // 친구·파티클은 모두 사라진다. 재사용하는 빈 발자국 컨테이너만 남는다.
    expect(scene.children.filter((c) => c.name.startsWith('hunt-') && c.name !== 'hunt-footprints')).toHaveLength(0);
    expect(scene.getObjectByName('hunt-footprints')!.children).toHaveLength(0);
  });
  test('dispose는 두 번 불러도 안전하다', () => {
    r.setFriends(friends());
    r.dispose();
    expect(() => r.dispose()).not.toThrow();
    expect(r.worldProbes()).toEqual([]);
  });
  test('dispose 후 update/setFriends는 아무 일도 하지 않는다', () => {
    r.dispose();
    expect(() => r.setFriends(friends())).not.toThrow();
    expect(() => upd()).not.toThrow();
    expect(r.worldProbes()).toEqual([]);
  });
  test('이미지가 늦게 도착해도 이미 정리된 뒤라면 장면에 붙지 않는다 (clear 뒤 도착)', async () => {
    let resolve!: (t: THREE.Texture) => void;
    const slow = new HuntRenderer(THREE, scene, () => new Promise<THREE.Texture>((r2) => (resolve = r2)));
    slow.setFriends(friends(1));
    const group = scene.getObjectByName('hunt-friend-0')!; // clear 전에 만든 그룹의 참조를 잡아 둔다
    slow.clear();
    resolve(new THREE.Texture());
    await new Promise((res) => setTimeout(res, 5));
    // 가드가 없으면 이미 버려진 그룹에 스프라이트가 뒤늦게 붙는다
    expect(group.getObjectByName('hunt-sprite-0')).toBeUndefined();
    expect(scene.children.filter((c) => c.name.startsWith('hunt-') && c.name !== 'hunt-footprints')).toHaveLength(0);
    expect(slow.worldProbes()).toEqual([]);
  });
  test('목록을 다시 설정한 뒤 도착한 옛 이미지는 (다른 친구가 된) 새 친구에 붙지 않는다', async () => {
    const resolvers: ((t: THREE.Texture) => void)[] = [];
    const slow = new HuntRenderer(THREE, scene, () => new Promise<THREE.Texture>((r2) => resolvers.push(r2)));
    slow.setFriends(friends(1)); // 요청 #0 (f0)
    const other = friends(1).map((f) => ({ ...f, appearance: appearance('other') }));
    slow.setFriends(other); // 같은 slot 0이 다른 친구로 바뀜 (요청 #1)
    const current = scene.getObjectByName('hunt-friend-0')!;
    resolvers[0]!(new THREE.Texture()); // 옛 요청이 먼저 도착
    await new Promise((res) => setTimeout(res, 5));
    expect(current.getObjectByName('hunt-sprite-0')).toBeUndefined();
    resolvers[1]!(new THREE.Texture()); // 새 요청이 도착하면 붙는다
    await new Promise((res) => setTimeout(res, 5));
    expect(current.getObjectByName('hunt-sprite-0')).toBeDefined();
  });
  test('같은 친구를 다시 설정하면 장면 객체를 이어 쓴다: 깜빡이지 않고 그림도 다시 받지 않는다', async () => {
    let loads = 0;
    const counting = new HuntRenderer(THREE, scene, async () => (loads++, new THREE.Texture()));
    counting.setFriends(friends(1));
    await new Promise((res) => setTimeout(res, 5));
    const before = scene.getObjectByName('hunt-friend-0')!;
    counting.setFriends(friends(1).map((f) => ({ ...f, pos: [2, 0, -3] as [number, number, number] })));
    expect(scene.getObjectByName('hunt-friend-0')).toBe(before);
    expect(before.getObjectByName('hunt-sprite-0')).toBeDefined();
    expect(loads).toBe(1);
    expect(counting.worldProbes()[0]!.pos).toEqual([2, 0, -3]);
  });
  test('dispose는 발자국 컨테이너까지 장면에서 완전히 지운다', () => {
    r.setFriends(friends());
    r.dispose();
    expect(scene.children.filter((c) => c.name.startsWith('hunt-'))).toHaveLength(0);
  });
});

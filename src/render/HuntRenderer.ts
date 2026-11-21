import type { Group, Mesh, MeshBasicMaterial, Scene, Texture } from 'three';
import type * as THREE_NS from 'three';
import { GAME_CONFIG } from '../core/config';
import { visibilityAt } from '../core/hunt/visibility';
import type { HuntLevel, V3 } from '../core/hunt/types';
import type { AppearanceDef } from '../core/types';
import type { WorldFriendProbe } from '../xr/worldPick';
import { footAnchoredCenter } from '../xr/footAnchor';

type Three = typeof THREE_NS;

const FRIEND_HEIGHT_M = 0.18;
const FOOT_LIFT_M = 0.01;
const SPARKLE_RADIUS_M = 0.09;
const HALO_RADIUS_M = 0.16;
const BOUNCE_MS = 450;
const PARTICLE_LIFE_MS = 900;

interface FriendEntry {
  slot: number;
  pos: V3;
  found: boolean;
  appearance: AppearanceDef | null;
  color: number;
  group: Group;
  sparkle: Mesh;
  halo: Mesh;
  sprite: Mesh | null;
  bounceAt: number | null;
}
export interface RenderFriend {
  slot: number;
  pos: V3;
  found: boolean;
  appearance: AppearanceDef | null;
  color: number;
  /** 'shadow': 검은 그림자만 보인다(종을 놓기 전). 'revealed': 모습이 드러났다. 생략하면 revealed(옛 동작) */
  mode?: 'shadow' | 'revealed';
}

/**
 * 월드에 숨은 친구를 그린다. 위치는 월드 좌표에 고정되며 카메라의 자식이 아니다(세션 중 움직이지 않는다).
 * - 멀리서는 같은 색의 작은 반짝이 + 흰 후광(깊이 검사를 하지 않아 가려진 위치여도 보인다)
 * - 1.5m 안에서는 제공 이미지를 입간판으로 보여 준다(원본 종횡비, 발 정렬)
 * 규칙(보이는지·크기·후광)은 core/hunt/visibility가 정하고 여기서는 표시만 한다.
 */
export class HuntRenderer {
  private readonly entries = new Map<number, FriendEntry>();
  private readonly footprints: Group;
  private particles: { mesh: Mesh; bornMs: number; v: V3 }[] = [];
  private lastNowMs = 0;
  private disposed = false;

  constructor(
    private readonly T: Three,
    private readonly scene: Scene,
    private readonly loadTexture: (url: string) => Promise<Texture>,
  ) {
    this.footprints = new T.Group();
    this.footprints.name = 'hunt-footprints';
    scene.add(this.footprints);
  }

  setFriends(friends: readonly RenderFriend[]): void {
    if (this.disposed) return;
    this.removeEntries();
    for (const f of friends) {
      const group = new this.T.Group();
      group.name = `hunt-friend-${f.slot}`;
      group.position.set(...f.pos);

      const sparkle = new this.T.Mesh(
        new this.T.SphereGeometry(SPARKLE_RADIUS_M, 20, 16),
        new this.T.MeshBasicMaterial({ color: f.color, transparent: true, opacity: 0.95 }),
      );
      sparkle.geometry.translate(0, SPARKLE_RADIUS_M, 0);
      sparkle.name = `hunt-sparkle-${f.slot}`;

      // 멀리서 눈에 띄도록 깊이 검사 없이 그린다 (가려진 것처럼 보이는 위치여도 보인다)
      const halo = new this.T.Mesh(
        new this.T.SphereGeometry(HALO_RADIUS_M, 16, 12),
        new this.T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthTest: false, depthWrite: false }),
      );
      halo.geometry.translate(0, SPARKLE_RADIUS_M, 0);
      halo.name = `hunt-halo-${f.slot}`;

      group.add(sparkle, halo);
      this.scene.add(group);
      const entry: FriendEntry = { ...f, group, sparkle, halo, sprite: null, bounceAt: null };
      this.entries.set(f.slot, entry);
      void this.attachSprite(entry);
    }
  }

  private async attachSprite(e: FriendEntry): Promise<void> {
    const a = e.appearance;
    if (!a) return;
    try {
      const tex = await this.loadTexture(a.assetUrl);
      // 그 사이 정리되었거나 다른 친구 목록으로 바뀌었다면 장면을 더럽히지 않는다
      if (this.disposed || this.entries.get(e.slot) !== e) {
        tex.dispose?.();
        return;
      }
      tex.colorSpace = this.T.SRGBColorSpace;
      const visibleFrac = a.alphaBounds?.[3] ?? 1;
      const h = FRIEND_HEIGHT_M / visibleFrac;
      const w = h * (a.width / a.height);
      const sprite = new this.T.Mesh(
        new this.T.PlaneGeometry(w, h),
        new this.T.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.02, depthWrite: false, side: this.T.DoubleSide }),
      );
      const at = footAnchoredCenter({ w, h, footPivot: a.footPivot }, FOOT_LIFT_M, 0);
      sprite.position.set(at.x, at.y, 0);
      sprite.name = `hunt-sprite-${e.slot}`;
      sprite.visible = false;
      e.sprite = sprite;
      e.group.add(sprite);
    } catch {
      /* 이미지 실패: 반짝이 모습으로 계속한다. 친구 찾기에는 영향이 없다 */
    }
  }

  update(args: { cam: V3; level: HuntLevel; inView: (slot: number) => boolean; helped: (slot: number) => 0 | 1 | 2; nowMs: number }): void {
    if (this.disposed) return;
    this.lastNowMs = args.nowMs;
    for (const e of this.entries.values()) {
      if (e.found) {
        e.group.visible = false;
        continue;
      }
      const d = Math.hypot(e.pos[0] - args.cam[0], e.pos[1] - args.cam[1], e.pos[2] - args.cam[2]);
      const v = visibilityAt(args.level, d, args.inView(e.slot), args.helped(e.slot));
      e.group.visible = v.visible;
      if (!v.visible) continue;

      let scale = v.scale;
      if (e.bounceAt !== null) {
        const t = (args.nowMs - e.bounceAt) / BOUNCE_MS;
        if (t >= 1) e.bounceAt = null;
        else scale *= 1 + 0.35 * Math.sin(t * Math.PI);
      }
      e.group.scale.setScalar(scale);

      const friendForm = v.form === 'friend' && e.sprite !== null;
      if (e.sprite) e.sprite.visible = friendForm;
      e.sparkle.visible = !friendForm;
      e.halo.visible = v.halo;
      (e.halo.material as MeshBasicMaterial).opacity = v.haloOpacity;
      // 위아래로 살짝 숨 쉬듯 흔들린다
      e.group.position.y = e.pos[1] + Math.sin(args.nowMs / 250 + e.slot) * 0.01;
    }
    this.stepParticles(args.nowMs);
  }

  worldProbes(): WorldFriendProbe[] {
    return [...this.entries.values()].map((e) => ({ slot: e.slot, pos: e.pos, found: e.found }));
  }

  /** 월드 위치만 바꾼다(붙잡는 동안 떠돈다). 바닥 높이는 유지된다. Task 4에서 그림자·드러남 표시와 함께 완성한다 */
  moveFriend(slot: number, pos: V3): void {
    const e = this.entries.get(slot);
    if (!e || pos.some((n) => !Number.isFinite(n))) return;
    e.pos = [pos[0], e.pos[1], pos[2]];
    e.group.position.set(e.pos[0], e.pos[1], e.pos[2]);
  }

  /** 그림자가 모습으로 바뀌는 효과 자리(Task 4에서 완성) */
  reveal(slot: number): void {
    this.bounce(slot);
  }

  /** 폰으로 빨려 들어가는 효과 자리(Task 4에서 완성) */
  absorb(slot: number, _to: V3): void {
    this.burst(slot);
  }

  markFound(slot: number): void {
    const e = this.entries.get(slot);
    if (e) e.found = true;
  }

  /** 찾았을 때의 반짝 터짐. 활성 파티클은 24개를 넘지 않는다 */
  burst(slot: number): void {
    const e = this.entries.get(slot);
    if (this.disposed || !e) return;
    const room = GAME_CONFIG.maxParticles - this.particles.length;
    const count = Math.max(0, Math.min(room, 12));
    for (let i = 0; i < count; i++) {
      const mat = new this.T.MeshBasicMaterial({ color: i % 2 ? 0xf58ab5 : 0xffe49a, transparent: true, opacity: 1, depthWrite: false });
      const mesh = new this.T.Mesh(new this.T.CircleGeometry(0.012, 8), mat);
      mesh.name = `hunt-particle-${slot}-${i}`;
      mesh.position.set(e.pos[0], e.pos[1] + 0.12, e.pos[2]);
      this.scene.add(mesh);
      const a = (i / count) * Math.PI * 2;
      this.particles.push({ mesh, bornMs: this.lastNowMs, v: [Math.cos(a) * 0.25, 0.18 + (i % 3) * 0.05, Math.sin(a) * 0.25] });
    }
  }

  bounce(slot: number): void {
    const e = this.entries.get(slot);
    if (e) e.bounceAt = this.lastNowMs;
  }

  /** 도움: 아이 쪽에서 목적지 방향으로 발자국 몇 개를 바닥에 깐다. to가 null이면 지운다 */
  showFootprints(from: V3, to: V3 | null): void {
    if (this.disposed) return;
    for (const c of [...this.footprints.children]) {
      this.footprints.remove(c);
      (c as Mesh).geometry?.dispose?.();
      ((c as Mesh).material as MeshBasicMaterial)?.dispose?.();
    }
    if (!to) return;
    const dx = to[0] - from[0];
    const dz = to[2] - from[2];
    const len = Math.hypot(dx, dz);
    if (len < 0.3) return;
    const steps = Math.min(8, Math.floor(len / 0.35));
    for (let i = 1; i <= steps; i++) {
      const t = i / (steps + 1);
      const m = new this.T.Mesh(
        new this.T.CircleGeometry(0.035, 12),
        new this.T.MeshBasicMaterial({ color: 0xf58ab5, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false }),
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(from[0] + dx * t, to[1] + 0.01, from[2] + dz * t);
      this.footprints.add(m);
    }
  }

  private stepParticles(nowMs: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      const age = nowMs - p.bornMs;
      if (age >= PARTICLE_LIFE_MS) {
        this.disposeParticle(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      const s = age / 1000;
      p.mesh.position.x += p.v[0] * 0.016;
      p.mesh.position.y += p.v[1] * 0.016 - 0.2 * s * 0.016;
      p.mesh.position.z += p.v[2] * 0.016;
      (p.mesh.material as MeshBasicMaterial).opacity = 1 - age / PARTICLE_LIFE_MS;
    }
  }

  private disposeParticle(m: Mesh): void {
    this.scene.remove(m);
    m.geometry.dispose();
    (m.material as MeshBasicMaterial).dispose();
  }

  private removeEntries(): void {
    for (const e of this.entries.values()) this.disposeEntry(e);
    this.entries.clear();
  }

  private disposeEntry(e: FriendEntry): void {
    this.scene.remove(e.group);
    e.group.traverse((o) => {
      const m = o as Mesh;
      m.geometry?.dispose?.();
      const mat = m.material as MeshBasicMaterial | undefined;
      mat?.map?.dispose?.();
      mat?.dispose?.();
    });
  }

  clear(): void {
    this.removeEntries();
    for (const p of this.particles) this.disposeParticle(p.mesh);
    this.particles = [];
    this.showFootprints([0, 0, 0], null);
  }

  dispose(): void {
    if (this.disposed) return;
    this.clear();
    this.scene.remove(this.footprints);
    this.disposed = true;
  }
}

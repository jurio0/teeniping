import type { Group, Mesh, MeshBasicMaterial, Scene, Texture } from 'three';
import type * as THREE_NS from 'three';
import { GAME_CONFIG } from '../core/config';
import { visibilityAt } from '../core/hunt/visibility';
import type { HuntLevel, V3 } from '../core/hunt/types';
import type { AppearanceDef } from '../core/types';
import type { WorldFriendProbe } from '../xr/worldPick';
import { footAnchoredCenter } from '../xr/footAnchor';
import { defaultMakeCanvas, questionShadow, silhouette, type MakeCanvas } from './shadowTexture';

type Three = typeof THREE_NS;

const FRIEND_HEIGHT_M = 0.18;
const FOOT_LIFT_M = 0.01;
const SPARKLE_RADIUS_M = 0.09;
const HALO_RADIUS_M = 0.16;
const BOUNCE_MS = 450;
const PARTICLE_LIFE_MS = 900;
const REVEAL_MS = 400;
const ABSORB_MS = 700;
/** 움직임 줄이기: 제자리에서 흐려지기만 한다 */
const ABSORB_REDUCED_MS = 400;
const SMOKE_COUNT = 3;
const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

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
  /** 어두운 실루엣 입간판. 그림이 오기 전에는 단순한 둥근 그림자 */
  shadow: Mesh;
  smoke: Mesh[];
  bounceAt: number | null;
  mode: 'shadow' | 'revealed' | undefined;
  /** 그림자→모습 크로스페이드. at이 null이면 다음 프레임에 시작한다 */
  reveal: { at: number | null } | null;
  /** 폰으로 빨려 드는 중. from은 시작 프레임의 위치 */
  absorb: { at: number | null; from: V3; to: V3 } | null;
  lastScale: number;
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
  private reducedMotion = false;
  private phone: V3 | null = null;
  private readonly makeCanvas: MakeCanvas;

  constructor(
    private readonly T: Three,
    private readonly scene: Scene,
    private readonly loadTexture: (url: string) => Promise<Texture>,
    opts: { makeCanvas?: MakeCanvas } = {},
  ) {
    this.makeCanvas = opts.makeCanvas ?? defaultMakeCanvas;
    this.footprints = new T.Group();
    this.footprints.name = 'hunt-footprints';
    scene.add(this.footprints);
  }

  setFriends(friends: readonly RenderFriend[]): void {
    if (this.disposed) return;
    // 같은 친구(같은 그림)는 다시 만들지 않고 이어 쓴다: 그림이 다시 올 때까지 깜빡이지 않고, 진행 중인 연출도 끊기지 않는다
    const old = new Map(this.entries);
    this.entries.clear();
    for (const f of friends) {
      const prev = old.get(f.slot);
      if (prev && prev.appearance?.id === f.appearance?.id) {
        old.delete(f.slot);
        prev.found = f.found;
        prev.color = f.color;
        prev.mode = f.mode;
        if (prev.absorb === null) prev.pos = f.pos;
        if (f.mode === 'shadow') {
          prev.reveal = null;
          if (!f.found) prev.absorb = null;
        }
        this.entries.set(f.slot, prev);
        continue;
      }
      this.entries.set(f.slot, this.createEntry(f));
    }
    for (const e of old.values()) this.disposeEntry(e);
  }

  private createEntry(f: RenderFriend): FriendEntry {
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

    // 그림이 오기 전의 그림자: 단순한 둥근 도형 (그림이 오면 윤곽 그림자로 바뀐다)
    const shadow = new this.T.Mesh(
      new this.T.CircleGeometry(0.075, 20),
      new this.T.MeshBasicMaterial({ color: 0x3a2a52, transparent: true, opacity: 0.85, depthWrite: false, side: this.T.DoubleSide }),
    );
    shadow.scale.set(1, 1.5, 1);
    shadow.position.set(0, 0.11, 0);
    shadow.name = `hunt-shadow-${f.slot}`;
    shadow.visible = false;

    const smoke: Mesh[] = [];
    for (let i = 0; i < SMOKE_COUNT; i++) {
      const m = new this.T.Mesh(
        new this.T.CircleGeometry(0.02, 10),
        new this.T.MeshBasicMaterial({ color: 0x6b5a8a, transparent: true, opacity: 0.45, depthWrite: false }),
      );
      m.name = `hunt-smoke-${f.slot}-${i}`;
      m.visible = false;
      smoke.push(m);
    }

    group.add(sparkle, halo, shadow, ...smoke);
    this.scene.add(group);
    const entry: FriendEntry = {
      slot: f.slot, pos: f.pos, found: f.found, appearance: f.appearance, color: f.color, mode: f.mode,
      group, sparkle, halo, sprite: null, shadow, smoke, bounceAt: null, reveal: null, absorb: null, lastScale: 1,
    };
    void this.attachSprite(entry);
    return entry;
  }

  private async attachSprite(e: FriendEntry): Promise<void> {
    const a = e.appearance;
    if (!a) {
      this.applyShadowArt(e, null);
      return;
    }
    let tex: Texture;
    try {
      tex = await this.loadTexture(a.assetUrl);
    } catch {
      /* 이미지 실패: 모습은 반짝이로 계속하고, 그림자는 물음표로 대신한다. 친구 찾기에는 영향이 없다 */
      if (!this.disposed && this.entries.get(e.slot) === e) this.applyShadowArt(e, null);
      return;
    }
    // 그 사이 정리되었거나 다른 친구 목록으로 바뀌었다면 장면을 더럽히지 않는다
    if (this.disposed || this.entries.get(e.slot) !== e) {
      tex.dispose?.();
      return;
    }
    try {
      tex.colorSpace = this.T.SRGBColorSpace;
      const { w, h } = this.spriteSize(a);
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
      /* 모습을 못 만들어도 반짝이로 계속한다 */
    }
    this.applyShadowArt(e, tex);
  }

  private spriteSize(a: AppearanceDef): { w: number; h: number } {
    const visibleFrac = a.alphaBounds?.[3] ?? 1;
    const h = FRIEND_HEIGHT_M / visibleFrac;
    return { w: h * (a.width / a.height), h };
  }

  /** 불러온 그림으로 윤곽 그림자를 만든다. 그림이 없거나 쓸 수 없으면 물음표 그림자, 그것도 안 되면 단순한 도형을 그대로 둔다 */
  private applyShadowArt(e: FriendEntry, tex: Texture | null): void {
    try {
      const a = e.appearance;
      let canvas = null;
      let w = 0, h = 0;
      if (tex && a) {
        const art = silhouette((tex as unknown as { image?: unknown }).image, { makeCanvas: this.makeCanvas, card: a.renderStyle === 'card' ? true : undefined });
        if (art.width > 1 && art.height > 1) {
          canvas = art;
          ({ w, h } = this.spriteSize(a));
        }
      }
      let center = a ? footAnchoredCenter({ ...this.spriteSize(a), footPivot: a.footPivot }, FOOT_LIFT_M, 0) : { x: 0, y: 0.11 };
      if (!canvas) {
        canvas = questionShadow({ makeCanvas: this.makeCanvas });
        if (!canvas) return; // 단순한 둥근 그림자를 그대로 쓴다
        h = FRIEND_HEIGHT_M;
        w = h * (canvas.width / canvas.height);
        center = { x: 0, y: FOOT_LIFT_M + h / 2 };
      }
      const map = new this.T.CanvasTexture(canvas as unknown as HTMLCanvasElement);
      map.colorSpace = this.T.SRGBColorSpace;
      const mat = e.shadow.material as MeshBasicMaterial;
      mat.map?.dispose?.();
      mat.map = map;
      mat.color.set(0xffffff);
      mat.opacity = 1;
      mat.needsUpdate = true;
      e.shadow.geometry.dispose();
      e.shadow.geometry = new this.T.PlaneGeometry(w, h);
      e.shadow.scale.set(1, 1, 1);
      e.shadow.position.set(center.x, center.y, 0);
    } catch {
      /* 그림자 그림을 못 만들어도 단순한 도형 그림자로 계속한다 */
    }
  }

  update(args: { cam: V3; level: HuntLevel; inView: (slot: number) => boolean; helped: (slot: number) => 0 | 1 | 2; nowMs: number; phone?: V3; reducedMotion?: boolean }): void {
    if (this.disposed) return;
    this.lastNowMs = args.nowMs;
    this.reducedMotion = args.reducedMotion ?? false;
    if (args.phone) this.phone = args.phone;
    for (const e of this.entries.values()) {
      if (e.absorb) {
        this.stepAbsorb(e, args.nowMs);
        continue;
      }
      if (e.found) {
        e.group.visible = false;
        continue;
      }
      const d = Math.hypot(e.pos[0] - args.cam[0], e.pos[1] - args.cam[1], e.pos[2] - args.cam[2]);
      const v = visibilityAt(args.level, d, args.inView(e.slot), args.helped(e.slot));
      e.group.visible = v.visible;
      if (!v.visible) continue;

      // 모양은 카메라 쪽을 본다(좌우로만 돈다)
      e.group.rotation.y = Math.atan2(args.cam[0] - e.pos[0], args.cam[2] - e.pos[2]);

      let scale = e.mode === 'revealed' ? 1 : v.scale;
      if (e.bounceAt !== null) {
        const t = (args.nowMs - e.bounceAt) / BOUNCE_MS;
        if (t >= 1) e.bounceAt = null;
        else scale *= 1 + 0.35 * Math.sin(t * Math.PI);
      }
      e.lastScale = scale;
      e.group.scale.setScalar(scale);
      e.group.position.set(e.pos[0], e.pos[1] + (this.reducedMotion ? 0 : Math.sin(args.nowMs / 250 + e.slot) * 0.01), e.pos[2]);

      if (e.mode === undefined) {
        // 옛 동작: 멀리서는 반짝이 + 후광, 1.5m 안에서는 모습
        const friendForm = v.form === 'friend' && e.sprite !== null;
        if (e.sprite) e.sprite.visible = friendForm;
        e.sparkle.visible = !friendForm;
        e.halo.visible = v.halo;
        (e.halo.material as MeshBasicMaterial).opacity = v.haloOpacity;
        e.shadow.visible = false;
        this.showSmoke(e, false, args.nowMs);
        continue;
      }

      e.halo.visible = false; // 쥬얼스타폰 흐름에서는 후광·반짝이로 위치를 알려 주지 않는다(종이 알려 준다)
      let k = 1; // 모습이 드러난 정도 0..1
      if (e.mode === 'shadow') {
        k = 0;
      } else if (e.reveal) {
        e.reveal.at ??= args.nowMs;
        k = clamp01((args.nowMs - e.reveal.at) / REVEAL_MS);
        if (k >= 1) e.reveal = null;
      }
      const showSprite = e.sprite !== null && e.mode === 'revealed'; // 크로스페이드 첫 프레임(k=0)에도 겹쳐 보인다
      if (e.sprite) {
        e.sprite.visible = showSprite;
        (e.sprite.material as MeshBasicMaterial).opacity = k;
      }
      e.sparkle.visible = e.mode === 'revealed' && e.sprite === null;
      e.shadow.visible = k < 1;
      (e.shadow.material as MeshBasicMaterial).opacity = e.shadow.material && (e.shadow.material as MeshBasicMaterial).map ? 1 - k : 0.85 * (1 - k);
      this.showSmoke(e, e.mode === 'shadow', args.nowMs);
    }
    this.stepParticles(args.nowMs);
  }

  /** 그림자 둘레에 떠도는 희미한 연기. 움직임 줄이기이면 가만히 있다 */
  private showSmoke(e: FriendEntry, on: boolean, nowMs: number): void {
    e.smoke.forEach((m, i) => {
      m.visible = on;
      if (!on) return;
      const phase = this.reducedMotion ? 0 : nowMs / 700;
      const a = phase + (i * Math.PI * 2) / SMOKE_COUNT;
      m.position.set(Math.cos(a) * 0.07, 0.06 + 0.05 * i + (this.reducedMotion ? 0 : Math.sin(a * 1.3) * 0.02), 0.01);
    });
  }

  /** 폰으로 빨려 드는 한 프레임. 끝나면 숨기고 찾은 것으로 표시한다 */
  private stepAbsorb(e: FriendEntry, nowMs: number): void {
    const ab = e.absorb!;
    if (ab.at === null) {
      ab.at = nowMs;
      ab.from = [e.pos[0], e.pos[1], e.pos[2]];
    }
    const reduced = this.reducedMotion;
    const t = clamp01((nowMs - ab.at) / (reduced ? ABSORB_REDUCED_MS : ABSORB_MS));
    if (t >= 1) {
      e.absorb = null;
      e.found = true;
      e.group.visible = false;
      return;
    }
    e.group.visible = true;
    e.shadow.visible = false;
    e.halo.visible = false;
    this.showSmoke(e, false, nowMs);
    const form = e.sprite ?? e.sparkle;
    e.sparkle.visible = e.sprite === null;
    if (e.sprite) e.sprite.visible = true;
    if (reduced) {
      // 제자리에서 흐려지기만 한다
      e.group.position.set(e.pos[0], e.pos[1], e.pos[2]);
      e.group.scale.setScalar(e.lastScale);
      (form.material as MeshBasicMaterial).opacity = 1 - t;
      return;
    }
    const to = this.phone ?? ab.to;
    const ease = t * t * (3 - 2 * t);
    const from = ab.from;
    const x = from[0] + (to[0] - from[0]) * ease;
    const y = from[1] + (to[1] - from[1]) * ease;
    const z = from[2] + (to[2] - from[2]) * ease;
    // 가는 길이 직선에서 옆으로 감기며 줄어든다 (나선)
    const dx = to[0] - from[0], dz = to[2] - from[2];
    const len = Math.hypot(dx, dz) || 1;
    const radius = 0.16 * (1 - ease);
    const angle = ease * Math.PI * 3;
    const side = Math.sin(angle) * radius;
    e.group.position.set(x + (-dz / len) * side, y + (1 - Math.cos(angle)) * radius * 0.5, z + (dx / len) * side);
    e.group.scale.setScalar(Math.max(0.05, e.lastScale * (1 - 0.85 * ease)));
    (form.material as MeshBasicMaterial).opacity = 1;
  }

  worldProbes(): WorldFriendProbe[] {
    return [...this.entries.values()].map((e) => ({ slot: e.slot, pos: e.pos, found: e.found }));
  }

  /** 월드 위치만 바꾼다(붙잡는 동안 떠돈다). 바닥 높이는 유지된다 */
  moveFriend(slot: number, pos: V3): void {
    const e = this.entries.get(slot);
    if (!e || pos.some((n) => !Number.isFinite(n))) return;
    e.pos = [pos[0], e.pos[1], pos[2]];
    e.group.position.set(e.pos[0], e.pos[1], e.pos[2]);
  }

  /** 그림자가 모습으로 바뀐다: 0.4초 크로스페이드 + 반짝 입자(움직임 줄이기이면 페이드만) */
  reveal(slot: number): void {
    const e = this.entries.get(slot);
    if (this.disposed || !e) return;
    e.reveal = { at: this.lastNowMs > 0 ? this.lastNowMs : null };
    e.bounceAt = this.lastNowMs;
    if (!this.reducedMotion) this.spawn(e, 8, 0.1, [0xffe49a, 0xffffff, 0xf58ab5]);
  }

  /** 폰으로 빨려 들어간다: 0.7초 동안 나선을 그리며 작아지고, 끝나면 숨겨진다. to는 처음 목적지이고 이후는 update의 phone을 따라간다 */
  absorb(slot: number, to: V3): void {
    const e = this.entries.get(slot);
    if (this.disposed || !e) return;
    e.absorb = { at: this.lastNowMs > 0 ? this.lastNowMs : null, from: [e.pos[0], e.pos[1], e.pos[2]], to };
    if (!this.reducedMotion) this.spawn(e, 6, 0.12, [0xf58ab5, 0xffe49a]);
  }

  markFound(slot: number): void {
    const e = this.entries.get(slot);
    if (e) e.found = true;
  }

  /** 찾았을 때의 반짝 터짐. 활성 파티클은 24개를 넘지 않는다 */
  burst(slot: number): void {
    const e = this.entries.get(slot);
    if (this.disposed || !e) return;
    this.spawn(e, 12, 0.12, [0xffe49a, 0xf58ab5]);
  }

  /** 입자를 최대 count개 만든다. 총수 상한(GAME_CONFIG.maxParticles)을 넘지 않는다 */
  private spawn(e: FriendEntry, want: number, lift: number, colors: readonly number[]): void {
    const room = GAME_CONFIG.maxParticles - this.particles.length;
    const count = Math.max(0, Math.min(room, want));
    for (let i = 0; i < count; i++) {
      const mat = new this.T.MeshBasicMaterial({ color: colors[i % colors.length]!, transparent: true, opacity: 1, depthWrite: false });
      const mesh = new this.T.Mesh(new this.T.CircleGeometry(0.012, 8), mat);
      mesh.name = `hunt-particle-${e.slot}-${i}`;
      mesh.position.set(e.pos[0], e.pos[1] + lift, e.pos[2]);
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

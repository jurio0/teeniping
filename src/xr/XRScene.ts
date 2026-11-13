import type { Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, Texture, WebGLRenderer } from 'three';
import type * as THREE_NS from 'three';
import { GAME_CONFIG } from '../core/config';
import type { EffectName, ScenePort, ScreenRect, StageModel } from '../render/ScenePort';
import { footAnchoredCenter } from './footAnchor';
import { yawToward } from './placement';
import { projectPoint } from './projection';

type Three = typeof THREE_NS;
type V3 = [number, number, number];

const CHARACTER_HEIGHT_M = 0.18; // 0.16~0.24m 허용
const FOOT_LIFT_M = 0.01;
const SIDE_RANGE_M = 0.1;
const MAX_PITCH_DEG = 12;

/**
 * 실제 AR 무대(Three.js). stageRoot는 현실 공간에 고정되며 카메라 자식으로 넣지 않는다.
 * 3D 모델 없이 제공 이미지를 입간판(PlaneGeometry)으로 세우고 그림자·소품으로 공간감을 만든다.
 * 이 클래스는 실기기에서만 검증할 수 있다(DEVICE_TEST_REPORT.md 참고).
 */
export class XRScene implements ScenePort {
  private readonly T: Three;
  private readonly scene: Scene;
  private readonly stageRoot: Group;
  private readonly reticle: Group;
  private readonly textures = new Map<string, Texture>();
  private readonly characterGroup: Group;
  private characterMesh: Mesh | null = null;
  private shadow: Mesh;
  private propMeshes = new Map<string, Mesh>();
  private camera: PerspectiveCamera | null = null;
  private placed = false;
  private reduced = false;
  private root: HTMLElement | null = null;
  private lastStage: StageModel | null = null;
  private particles: { mesh: Mesh; life: number; v: V3 }[] = [];
  private disposed = false;

  constructor(
    three: Three,
    readonly renderer: WebGLRenderer,
  ) {
    this.T = three;
    const T = three;
    this.scene = new T.Scene();
    this.stageRoot = new T.Group();
    this.stageRoot.visible = false;
    this.characterGroup = new T.Group();
    this.stageRoot.add(this.characterGroup);

    const shadowMat = new T.MeshBasicMaterial({ color: 0x49354f, transparent: true, opacity: 0.18, depthWrite: false });
    this.shadow = new T.Mesh(new T.CircleGeometry(0.07, 24), shadowMat);
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = FOOT_LIFT_M;
    this.shadow.scale.set(1, 0.6, 1);
    this.stageRoot.add(this.shadow);

    // 꽃 모양 배치 표시(reticle): 지름 0.45m
    this.reticle = new T.Group();
    const ringMat = new T.MeshBasicMaterial({ color: 0xf58ab5, transparent: true, opacity: 0.9, side: T.DoubleSide });
    const ring = new T.Mesh(new T.RingGeometry(GAME_CONFIG.stageDiameterM / 2 - 0.015, GAME_CONFIG.stageDiameterM / 2, 48), ringMat);
    ring.rotation.x = -Math.PI / 2;
    this.reticle.add(ring);
    for (let i = 0; i < 5; i++) {
      const petal = new T.Mesh(new T.CircleGeometry(0.035, 16), new T.MeshBasicMaterial({ color: 0xffe49a, transparent: true, opacity: 0.9 }));
      const a = (i / 5) * Math.PI * 2;
      petal.position.set(Math.cos(a) * 0.06, 0.002, Math.sin(a) * 0.06);
      petal.rotation.x = -Math.PI / 2;
      this.reticle.add(petal);
    }
    this.reticle.visible = false;
    this.scene.add(this.reticle, this.stageRoot);
  }

  // ───────── ScenePort ─────────
  mount(root: HTMLElement): void {
    this.root = root;
  }

  setReducedMotion(on: boolean): void {
    this.reduced = on;
  }

  setStage(model: StageModel): void {
    this.lastStage = model;
    this.syncProps(model);
    void this.syncCharacter(model);
  }

  playEffect(name: EffectName): void {
    if (this.reduced) return;
    const count = Math.min(GAME_CONFIG.maxParticles, name === 'sparkle' ? 12 : 24);
    for (let i = 0; i < count; i++) {
      const mat = new this.T.MeshBasicMaterial({ color: i % 2 ? 0xf58ab5 : 0xffe49a, transparent: true, opacity: 1, depthWrite: false });
      const mesh = new this.T.Mesh(new this.T.CircleGeometry(0.008, 8), mat);
      mesh.position.set(0, CHARACTER_HEIGHT_M * 0.6, 0);
      this.stageRoot.add(mesh);
      const a = (i / count) * Math.PI * 2;
      this.particles.push({ mesh, life: 0.9, v: [Math.cos(a) * 0.12, 0.08 + (i % 3) * 0.03, Math.sin(a) * 0.12] });
    }
  }

  anchorOf(targetId: string): ScreenRect | null {
    if (!this.camera || !this.root || !this.stageRoot.visible) return null;
    const mesh = targetId === 'character' ? this.characterMesh : this.propMeshes.get(targetId);
    if (!mesh) return null;
    const box = new this.T.Box3().setFromObject(mesh);
    const corners: V3[] = [];
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) corners.push([x, y, z]);
    const rect = this.root.getBoundingClientRect();
    const view = this.camera.matrixWorldInverse.elements;
    const proj = this.camera.projectionMatrix.elements;
    const pts = corners.map((c) => projectPoint(c, view, proj, { width: rect.width, height: rect.height }));
    if (pts.every((p) => !p.visible)) return null;
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.scene.traverse((obj) => {
      const m = obj as Mesh;
      m.geometry?.dispose?.();
      const mat = m.material as MeshBasicMaterial | MeshBasicMaterial[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
    });
    this.textures.forEach((t) => t.dispose());
    this.textures.clear();
    this.propMeshes.clear();
    this.particles = [];
    this.characterMesh = null;
    this.root = null;
  }

  // ───────── 프레임 루프(ARRuntime이 호출) ─────────
  setCamera(camera: PerspectiveCamera): void {
    this.camera = camera;
  }

  showReticle(pos: V3 | null): void {
    this.reticle.visible = pos !== null;
    if (pos) this.reticle.position.set(...pos);
  }

  /** `여기에 놓기` 확정. 이후 stageRoot는 현실 공간에 고정된다 */
  place(pos: V3, yaw: number): void {
    this.stageRoot.position.set(...pos);
    this.stageRoot.rotation.set(0, yaw, 0); // 법선의 미세 기울기는 무시: 무대 up = 월드 Y
    this.stageRoot.visible = true;
    this.reticle.visible = false;
    this.placed = true;
  }

  unplace(): void {
    this.stageRoot.visible = false;
    this.placed = false;
  }

  get isPlaced(): boolean {
    return this.placed;
  }

  update(dtSec: number, cameraPos: V3): void {
    if (this.placed && this.characterMesh) {
      // yaw만 카메라를 향하는 billboard. pitch는 복사하지 않고 최대 ±12도만 보정.
      const worldYaw = yawToward(this.stageRoot.position.toArray() as V3, cameraPos);
      this.characterGroup.rotation.y = worldYaw - this.stageRoot.rotation.y;
      const dy = cameraPos[1] - (this.stageRoot.position.y + CHARACTER_HEIGHT_M / 2);
      const dh = Math.hypot(cameraPos[0] - this.stageRoot.position.x, cameraPos[2] - this.stageRoot.position.z);
      const pitch = Math.max(-MAX_PITCH_DEG, Math.min(MAX_PITCH_DEG, (Math.atan2(dy, dh) * 180) / Math.PI));
      this.characterMesh.rotation.x = (-pitch * Math.PI) / 180 / 2;
      if (!this.reduced) this.characterGroup.position.y = Math.sin(performance.now() / 1000 / 2.8 * Math.PI * 2) * 0.004;
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.life -= dtSec;
      p.mesh.position.x += p.v[0] * dtSec;
      p.mesh.position.y += p.v[1] * dtSec;
      p.mesh.position.z += p.v[2] * dtSec;
      (p.mesh.material as MeshBasicMaterial).opacity = Math.max(0, p.life / 0.9);
      if (p.life <= 0) {
        this.stageRoot.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as MeshBasicMaterial).dispose();
        this.particles.splice(i, 1);
      }
    }
  }

  render(): Scene {
    return this.scene;
  }

  // ───────── 내부 ─────────
  private async texture(url: string): Promise<Texture> {
    const cached = this.textures.get(url);
    if (cached) return cached;
    const tex = await new this.T.TextureLoader().loadAsync(url);
    tex.colorSpace = this.T.SRGBColorSpace;
    this.textures.set(url, tex);
    return tex;
  }

  private async syncCharacter(model: StageModel): Promise<void> {
    const c = model.character;
    if (this.characterMesh) {
      this.characterGroup.remove(this.characterMesh);
      this.characterMesh.geometry.dispose();
      (this.characterMesh.material as MeshBasicMaterial).dispose();
      this.characterMesh = null;
    }
    if (!c || c.pose === 'hidden' || !c.appearance) return; // 이미지가 없으면 2D처럼 카드로 대체하지 않고 숨김 처리(이름은 HUD가 안내)
    const a = c.appearance;
    try {
      const tex = await this.texture(a.assetUrl);
      if (this.disposed || this.lastStage !== model) return; // 그 사이 무대가 바뀌었다
      const visibleFrac = a.alphaBounds?.[3] ?? 1;
      const h = CHARACTER_HEIGHT_M / visibleFrac;
      const w = h * (a.width / a.height);
      const mat = new this.T.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.02, depthWrite: false, side: this.T.DoubleSide });
      const mesh = new this.T.Mesh(new this.T.PlaneGeometry(w, h), mat);
      // bottom-center pivot: 발(footPivot)이 바닥 0.01m 위, 무대 중심선(±0.10m 이내)에 오도록 정렬
      const at = footAnchoredCenter({ w, h, footPivot: a.footPivot }, FOOT_LIFT_M, (c.nx - 0.5) * 2 * SIDE_RANGE_M);
      mesh.position.set(at.x, at.y, 0);
      this.characterMesh = mesh;
      this.characterGroup.add(mesh);
    } catch {
      /* 이미지 실패: 장면은 계속된다. 친구 획득에는 영향이 없다. */
    }
  }

  private syncProps(model: StageModel): void {
    const keep = new Set<string>();
    for (const p of model.props.slice(0, 6)) {
      keep.add(p.id);
      let mesh = this.propMeshes.get(p.id);
      if (!mesh) {
        const color = p.kind === 'flower' ? 0xf58ab5 : p.kind === 'bush' ? 0x8fd3b0 : p.kind === 'cloud' ? 0xffffff : p.kind === 'giftbox' ? 0xdad0f6 : 0xffe49a;
        mesh = new this.T.Mesh(new this.T.CircleGeometry(0.025, 16), new this.T.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false }));
        mesh.rotation.x = -Math.PI / 2;
        this.stageRoot.add(mesh);
        this.propMeshes.set(p.id, mesh);
      }
      const r = GAME_CONFIG.stageDiameterM / 2 - 0.04;
      mesh.position.set((p.nx - 0.5) * 2 * r, FOOT_LIFT_M + 0.02, (p.ny - 0.5) * 2 * r * 0.6);
      mesh.rotation.x = 0; // 입간판처럼 세운다
    }
    for (const [id, mesh] of this.propMeshes) {
      if (!keep.has(id)) {
        this.stageRoot.remove(mesh);
        mesh.geometry.dispose();
        (mesh.material as MeshBasicMaterial).dispose();
        this.propMeshes.delete(id);
      }
    }
  }
}

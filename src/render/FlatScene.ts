import { characterLayout, clampCharacterHeight } from './characterLayout';
import type { EffectName, ScenePort, ScreenRect, StageModel } from './ScenePort';

const SVG_NS = 'http://www.w3.org/2000/svg';
const HEART_PATH = 'M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.7 5 6 5c2 0 3.4 1.1 4 2.4h4C14.6 6.1 16 5 18 5c3.3 0 5.1 3.4 3.6 6.8C19.5 16.4 12 21 12 21z';

/** 이름이 있는 둥근 '마법 카드'. 이미지 실패/불투명 배경 때 쓰며 게임 진행에는 영향이 없다. */
export function createMagicCard(nameKo: string, img?: HTMLImageElement): HTMLElement {
  const card = document.createElement('div');
  card.className = 'magic-card';
  card.dataset.testid = 'magic-card';
  card.setAttribute('role', 'img');
  card.setAttribute('aria-label', nameKo);
  if (img) {
    card.appendChild(img);
  } else {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', HEART_PATH);
    path.setAttribute('fill', 'currentColor');
    svg.appendChild(path);
    card.appendChild(svg);
  }
  const label = document.createElement('span');
  label.className = 'magic-card-name';
  label.textContent = nameKo;
  card.appendChild(label);
  return card;
}

/** 카메라 없는 2D '그림 정원' 무대. DOM/CSS만 사용한다. */
export class FlatScene implements ScenePort {
  private root: HTMLElement | null = null;
  private stage: HTMLElement | null = null;
  private character: HTMLElement | null = null;
  private props = new Map<string, HTMLElement>();
  private reduced = false;
  private model: StageModel | null = null;

  mount(root: HTMLElement): void {
    this.root = root;
    const stage = document.createElement('div');
    stage.className = 'flat-stage';
    stage.dataset.testid = 'stage';
    root.appendChild(stage);
    this.stage = stage;
    this.applyMotion();
  }

  setStage(model: StageModel): void {
    if (!this.stage) return;
    this.model = model;
    this.stage.dataset.world = model.worldId;
    this.stage.setAttribute('data-changes', model.changes.join('|'));
    this.syncProps(model);
    this.syncCharacter(model);
  }

  playEffect(name: EffectName): void {
    if (!this.stage) return;
    this.stage.dataset.effect = name;
    const stage = this.stage;
    const clear = (): void => {
      if (stage.dataset.effect === name) delete stage.dataset.effect;
    };
    setTimeout(clear, this.reduced ? 150 : 800);
  }

  anchorOf(targetId: string): ScreenRect | null {
    const el = targetId === 'character' ? this.character : this.props.get(targetId);
    if (!el || !el.isConnected) return null;
    const r = el.getBoundingClientRect();
    const o = this.root?.getBoundingClientRect();
    return { x: r.x - (o?.x ?? 0), y: r.y - (o?.y ?? 0), w: r.width, h: r.height };
  }

  setReducedMotion(on: boolean): void {
    this.reduced = on;
    this.applyMotion();
    if (this.model) this.setStage(this.model);
  }

  dispose(): void {
    this.root?.replaceChildren();
    this.root = this.stage = this.character = null;
    this.props.clear();
    this.model = null;
  }

  private applyMotion(): void {
    if (this.root) this.root.dataset.reducedMotion = String(this.reduced);
  }

  private syncProps(model: StageModel): void {
    const stage = this.stage!;
    const seen = new Set<string>();
    for (const p of model.props) {
      seen.add(p.id);
      let el = this.props.get(p.id);
      if (!el) {
        el = document.createElement('div');
        el.className = `flat-prop prop-${p.kind}`;
        el.dataset.prop = p.id;
        stage.appendChild(el);
        this.props.set(p.id, el);
      }
      el.style.left = `${p.nx * 100}%`;
      el.style.top = `${p.ny * 100}%`;
    }
    for (const [id, el] of this.props) {
      if (!seen.has(id)) {
        el.remove();
        this.props.delete(id);
      }
    }
  }

  private syncCharacter(model: StageModel): void {
    const stage = this.stage!;
    this.character?.remove();
    this.character = null;
    const c = model.character;
    if (!c) return;

    const wrap = document.createElement('div');
    wrap.dataset.testid = 'character';
    wrap.className = `flat-character pose-${c.pose}${!this.reduced && c.pose !== 'hidden' ? ' idle' : ''}`;
    wrap.style.left = `${c.nx * 100}%`;
    wrap.style.setProperty('--exposure', String(c.exposure));
    const hidden = c.pose === 'hidden';
    wrap.hidden = hidden;
    if (hidden) wrap.setAttribute('aria-hidden', 'true');

    const a = c.appearance;
    if (!a) {
      wrap.appendChild(createMagicCard(c.nameKo));
    } else {
      const h = clampCharacterHeight(160);
      const l = characterLayout(a, h);
      const img = document.createElement('img');
      img.src = a.assetUrl;
      img.alt = c.nameKo;
      img.draggable = false;
      img.width = Math.round(l.w);
      img.height = Math.round(l.h);
      img.style.width = `${l.w}px`;
      img.style.height = `${l.h}px`;
      img.onerror = () => {
        const card = createMagicCard(c.nameKo);
        img.replaceWith(card);
      };
      if (a.renderStyle === 'card') {
        wrap.appendChild(createMagicCard(c.nameKo, img));
      } else {
        wrap.appendChild(img);
      }
      // 발 그림자: 반투명 타원, 캐릭터가 움직여도 고정
      const shadow = document.createElement('div');
      shadow.className = 'flat-shadow';
      wrap.appendChild(shadow);
    }
    stage.appendChild(wrap);
    this.character = wrap;
  }
}

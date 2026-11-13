import { describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { buildStage } from '../../src/render/StageBuilder';
import { characterLayout, clampCharacterHeight } from '../../src/render/characterLayout';

const content = getContent();

describe('characterLayout', () => {
  test('원본 종횡비를 보존한다 (정사각 300×300)', () => {
    const l = characterLayout({ width: 300, height: 300, alphaBounds: [0.1, 0.07, 0.79, 0.82], footPivot: [0.5, 0.89] }, 160);
    expect(l.h / l.w).toBeCloseTo(1, 5);
  });
  test('원본 종횡비를 보존한다 (348×352)', () => {
    const l = characterLayout({ width: 348, height: 352, alphaBounds: [0.1, 0.1, 0.8, 0.8], footPivot: [0.5, 0.9] }, 160);
    expect(l.h / l.w).toBeCloseTo(352 / 348, 5);
  });
  test('targetHeight는 그림에서 실제로 보이는(alpha bbox) 높이 기준', () => {
    const l = characterLayout({ width: 200, height: 200, alphaBounds: [0.2, 0.1, 0.6, 0.5], footPivot: [0.5, 0.6] }, 100);
    expect(l.h * 0.5).toBeCloseTo(100, 5);
  });
  test('footY는 alpha 하단(footPivot), footX는 중앙 pivot에 대응하는 px', () => {
    const l = characterLayout({ width: 200, height: 200, alphaBounds: [0.2, 0.1, 0.6, 0.5], footPivot: [0.5, 0.6] }, 100);
    expect(l.footY).toBeCloseTo(l.h * 0.6, 5);
    expect(l.footX).toBeCloseTo(l.w * 0.5, 5);
  });
  test('alphaBounds가 없으면 전체 이미지를 기준으로 한다', () => {
    const l = characterLayout({ width: 100, height: 200, footPivot: [0.5, 1] }, 150);
    expect(l.h).toBeCloseTo(150, 5);
    expect(l.w).toBeCloseTo(75, 5);
  });
  test('화면 높이는 120~190 CSS px로 제한한다', () => {
    expect(clampCharacterHeight(50)).toBe(120);
    expect(clampCharacterHeight(160)).toBe(160);
    expect(clampCharacterHeight(400)).toBe(190);
  });
});

describe('buildStage', () => {
  const base = { episodeId: 'w1-e1', variantId: 'flower-garden', phase: 'find' as const, completedEpisodeIds: [] as string[] };

  test('소품은 최대 6개, 좌표는 0..1', () => {
    for (const phase of ['find', 'request', 'capture', 'card'] as const) {
      const s = buildStage({ ...base, phase, completedEpisodeIds: ['w1-e1', 'w1-e2', 'w1-e3'] }, content);
      expect(s.props.length).toBeLessThanOrEqual(6);
      for (const p of s.props) {
        expect(p.nx).toBeGreaterThanOrEqual(0);
        expect(p.nx).toBeLessThanOrEqual(1);
        expect(p.ny).toBeGreaterThanOrEqual(0);
        expect(p.ny).toBeLessThanOrEqual(1);
      }
    }
  });

  test('소품 ID는 중복되지 않는다', () => {
    const s = buildStage({ ...base, completedEpisodeIds: ['w1-e1', 'w1-e2', 'w1-e3'] }, content);
    expect(new Set(s.props.map((p) => p.id)).size).toBe(s.props.length);
  });

  test('완료한 모험의 무대 변화가 changes에 반영되고, 완료 전에는 없다', () => {
    expect(buildStage(base, content).changes).toEqual([]);
    expect(buildStage({ ...base, completedEpisodeIds: ['w1-e1'] }, content).changes).toEqual(['꽃 3송이와 작은 길 등장']);
    expect(buildStage({ ...base, completedEpisodeIds: ['w1-e1', 'w1-e2'] }, content).changes).toEqual(['꽃 3송이와 작은 길 등장', '꽃길에 리본 묶임']);
    expect(buildStage({ ...base, completedEpisodeIds: ['w1-e1', 'w1-e2', 'w1-e3'] }, content).changes).toContain('꽃문 열리고 6명 사진 카드');
  });

  test('다른 정원의 완료는 이 정원 무대에 영향이 없다', () => {
    expect(buildStage({ ...base, completedEpisodeIds: ['w2-e1'] }, content).changes).toEqual([]);
  });

  test('모험 마감(card) 단계에서는 이번 모험의 변화가 미리 보인다', () => {
    const s = buildStage({ ...base, phase: 'card', completedEpisodeIds: [], finishing: true }, content);
    expect(s.changes).toEqual(['꽃 3송이와 작은 길 등장']);
  });

  test('같은 입력은 같은 무대 (결정적)', () => {
    expect(buildStage(base, content)).toEqual(buildStage(base, content));
  });

  test('알 수 없는 모험은 던진다', () => {
    expect(() => buildStage({ ...base, episodeId: 'nope' }, content)).toThrow();
  });
});

import { FlatScene } from '../../src/render/FlatScene';
import type { StageModel } from '../../src/render/ScenePort';

describe('FlatScene (DOM)', () => {
  const appearance = {
    id: 'hachuping-s1', characterId: 'hachuping', sourcePath: 'x', assetUrl: '/assets/characters/hachuping-s1.webp', sourceSha256: 'x',
    seasonKey: 's1', grade: '로열' as const, classificationStatus: 'x', notes: [], width: 300, height: 300,
    renderStyle: 'cutout' as const, alphaBounds: [0.1, 0.07, 0.79, 0.82] as [number, number, number, number], footPivot: [0.5, 0.89] as [number, number],
  };
  const model = (over: Partial<StageModel> = {}): StageModel => ({
    worldId: 'w1',
    character: { appearance, nameKo: '하츄핑', pose: 'idle', nx: 0.5, exposure: 1, hiddenBehind: null },
    props: [{ id: 'flower-left', kind: 'flower', nx: 0.2, ny: 0.6 }, { id: 'flower-right', kind: 'flower', nx: 0.8, ny: 0.6 }],
    changes: [],
    ...over,
  });
  const mounted = () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const scene = new FlatScene();
    scene.mount(root);
    return { root, scene };
  };

  test('캐릭터와 소품을 그린다', () => {
    const { root, scene } = mounted();
    scene.setStage(model());
    expect(root.querySelector('[data-testid="character"]')).not.toBeNull();
    expect(root.querySelectorAll('[data-prop]')).toHaveLength(2);
    expect(root.querySelector('img')?.getAttribute('src')).toBe('/assets/characters/hachuping-s1.webp');
    scene.dispose();
  });

  test('이미지 로딩에 실패하면 이름 있는 마법 카드로 대체된다', () => {
    const { root, scene } = mounted();
    scene.setStage(model());
    root.querySelector('img')!.dispatchEvent(new Event('error'));
    const card = root.querySelector('[data-testid="magic-card"]');
    expect(card).not.toBeNull();
    expect(card!.textContent).toContain('하츄핑');
    expect(root.querySelector('img')).toBeNull();
    scene.dispose();
  });

  test('card 렌더 스타일(불투명 배경)은 처음부터 마법 카드 프레임', () => {
    const { root, scene } = mounted();
    scene.setStage(model({ character: { ...model().character!, appearance: { ...appearance, renderStyle: 'card' } } }));
    expect(root.querySelector('[data-testid="magic-card"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="magic-card"] img')).not.toBeNull();
    scene.dispose();
  });

  test('appearance가 없어도 이름 카드로 표시한다', () => {
    const { root, scene } = mounted();
    scene.setStage(model({ character: { ...model().character!, appearance: null } }));
    expect(root.querySelector('[data-testid="magic-card"]')!.textContent).toContain('하츄핑');
    scene.dispose();
  });

  test('숨은 상태(hidden)에서는 캐릭터가 보이지 않는다', () => {
    const { root, scene } = mounted();
    scene.setStage(model({ character: { ...model().character!, pose: 'hidden', exposure: 0 } }));
    const c = root.querySelector<HTMLElement>('[data-testid="character"]');
    expect(c === null || c.hidden || c.style.visibility === 'hidden' || c.getAttribute('aria-hidden') === 'true').toBe(true);
    scene.dispose();
  });

  test('anchorOf는 소품/캐릭터의 위치를 돌려주고 없는 대상은 null', () => {
    const { scene } = mounted();
    scene.setStage(model());
    expect(scene.anchorOf('nope')).toBeNull();
    const a = scene.anchorOf('flower-left');
    expect(a).not.toBeNull();
    expect(a).toEqual(expect.objectContaining({ x: expect.any(Number), y: expect.any(Number), w: expect.any(Number), h: expect.any(Number) }));
    scene.dispose();
  });

  test('모션 줄이기: idle 애니메이션 클래스가 빠진다', () => {
    const { root, scene } = mounted();
    scene.setStage(model());
    expect(root.querySelector('[data-testid="character"]')!.classList.contains('idle')).toBe(true);
    scene.setReducedMotion(true);
    expect(root.querySelector('[data-testid="character"]')!.classList.contains('idle')).toBe(false);
    expect(root.dataset.reducedMotion).toBe('true');
    scene.dispose();
  });

  test('무대 변화(changes)가 data 속성으로 반영된다', () => {
    const { root, scene } = mounted();
    scene.setStage(model({ changes: ['꽃길에 리본 묶임'] }));
    expect(root.querySelector('[data-testid="stage"]')!.getAttribute('data-changes')).toBe('꽃길에 리본 묶임');
    scene.dispose();
  });

  test('dispose는 DOM을 비우고 두 번 호출해도 안전', () => {
    const { root, scene } = mounted();
    scene.setStage(model());
    scene.dispose();
    expect(root.children).toHaveLength(0);
    expect(() => scene.dispose()).not.toThrow();
    expect(scene.anchorOf('flower-left')).toBeNull();
  });
});

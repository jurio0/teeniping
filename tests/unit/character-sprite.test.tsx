import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { CharacterSprite } from '../../src/render/CharacterSprite';
import type { AppearanceDef } from '../../src/core/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const app = (over: Partial<AppearanceDef>): AppearanceDef => ({
  id: 'x-main', characterId: 'x', sourcePath: 'p', assetUrl: '/assets/characters/x-main.webp', sourceSha256: 's', seasonKey: 's7', grade: '일반',
  classificationStatus: 'c', notes: [], width: 200, height: 200, renderStyle: 'cutout', footPivot: [0.5, 1], ...over,
});
const q = (sel: string) => container.querySelector<HTMLElement>(sel);

describe('CharacterSprite', () => {
  test('투명 배경 그림(cutout)은 이름 카드 없이 그림만 보인다', () => {
    act(() => root.render(<CharacterSprite appearance={app({})} nameKo="라임핑" />));
    expect(q('img')).not.toBeNull();
    expect(q('[data-testid="photo-card"]')).toBeNull();
    expect(q('[data-testid="magic-card"]')).toBeNull();
  });

  test('사각 사진 그림(card, 뮤즈핑·디바핑)은 둥근 사진 카드 안에 그림으로 보이고, 이름은 그림의 대체 글(alt)로 읽힌다', () => {
    act(() => root.render(<CharacterSprite appearance={app({ renderStyle: 'card', width: 200, height: 183 })} nameKo="뮤즈핑" />));
    const card = q('[data-testid="photo-card"]');
    expect(card).not.toBeNull();
    expect(card!.querySelector('img')).not.toBeNull();
    expect(card!.querySelector('img')!.getAttribute('alt')).toBe('뮤즈핑');
    // 이름 글자는 호출하는 화면(도감·정원)이 자기 레이아웃에 맞게 따로 보여 준다. 카드 자체에는 넣지 않아 칸 크기를 늘리지 않는다.
    expect(card!.textContent).toBe('');
  });

  test('사진 카드는 그림 원본 비율과 상관없이 정사각 프레임이다 (세로로 긴 디바핑도 같은 모양)', () => {
    act(() => root.render(<CharacterSprite appearance={app({ renderStyle: 'card', width: 294, height: 502 })} nameKo="디바핑" heightPx={120} />));
    const card = q('[data-testid="photo-card"]')!;
    expect(card.style.width).toBe('120px');
    expect(card.style.height).toBe('120px');
  });

  test('사진 그림을 읽지 못하면 이름이 있는 마법 카드로 바뀐다 (친구 획득을 막지 않는다)', () => {
    act(() => root.render(<CharacterSprite appearance={app({ renderStyle: 'card' })} nameKo="뮤즈핑" />));
    act(() => { q('img')!.dispatchEvent(new Event('error')); });
    expect(q('[data-testid="photo-card"]')).toBeNull();
    expect(q('[data-testid="magic-card"]')).not.toBeNull();
    expect(container.textContent).toContain('뮤즈핑');
  });

  test('그림이 아예 없어도 이름 있는 마법 카드가 보인다', () => {
    act(() => root.render(<CharacterSprite appearance={null} nameKo="하츄핑" />));
    expect(q('[data-testid="magic-card"]')).not.toBeNull();
    expect(container.textContent).toContain('하츄핑');
  });

  test('cutout 그림을 읽지 못하면 마법 카드로 바뀐다', () => {
    act(() => root.render(<CharacterSprite appearance={app({})} nameKo="라임핑" />));
    act(() => { q('img')!.dispatchEvent(new Event('error')); });
    expect(q('[data-testid="magic-card"]')).not.toBeNull();
  });
});

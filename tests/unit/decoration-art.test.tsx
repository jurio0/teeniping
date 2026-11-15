import { renderToStaticMarkup } from 'react-dom/server';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { DECORATIONS } from '../../src/content';
import { STICKER_IDS } from '../../src/core/rewards';
import { DECORATION_ART_IDS, DecorationArt } from '../../src/ui/decorationArt';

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
const render = (node: React.ReactElement) => act(() => root.render(node));
const q = (sel: string) => container.querySelector<HTMLElement>(sel);

const WANT = [...DECORATIONS.map((d) => d.id), ...STICKER_IDS];

describe('장식 그림 (리뷰 포커스 4: 그림이 빠진 장식은 테스트가 먼저 실패한다)', () => {
  test('그림이 있는 id 집합이 장식 12개 + 스티커 3개와 정확히 같다', () => {
    expect([...DECORATION_ART_IDS].sort()).toEqual([...WANT].sort());
    expect(WANT).toHaveLength(15);
  });

  test.each(WANT)('%s: svg로 그려지고 data-deco가 id와 같다', (id) => {
    render(<DecorationArt id={id} />);
    const svg = q('svg');
    expect(svg).not.toBeNull();
    expect(q('[data-deco]')!.getAttribute('data-deco')).toBe(id);
    expect(q('[data-deco-fallback]')).toBeNull();
  });

  test('15개 그림의 마크업이 서로 모두 다르다 (같은 꽃 그림 복사 방지)', () => {
    const marks = WANT.map((id) => renderToStaticMarkup(<DecorationArt id={id} />).replace(/data-deco="[^"]*"/g, ''));
    expect(new Set(marks).size).toBe(15);
  });

  test('그림은 충분히 정교하다: 도형이 4개 이상이고 색이 3가지 이상', () => {
    for (const id of WANT) {
      const html = renderToStaticMarkup(<DecorationArt id={id} />);
      const shapes = (html.match(/<(path|circle|ellipse|rect|polygon|g)\b/g) ?? []).length;
      const colors = new Set((html.match(/#[0-9a-fA-F]{3,6}\b/g) ?? []).map((c) => c.toLowerCase()));
      expect(shapes, `${id} 도형 수`).toBeGreaterThanOrEqual(4);
      expect(colors.size, `${id} 색 수`).toBeGreaterThanOrEqual(3);
    }
  });

  test('모르는 id는 던지지 않고 대체 그림을 그리되 data-deco-fallback으로 표시한다', () => {
    render(<DecorationArt id="w9-unknown" />);
    expect(q('svg')).not.toBeNull();
    expect(q('[data-deco-fallback="true"]')).not.toBeNull();
  });

  test('animate가 켜져 있으면 흔들림 클래스가 붙고, 꺼져 있으면 없다', () => {
    render(<DecorationArt id="w1-flower-pot" animate />);
    expect(q('.deco-sway, .deco-twinkle')).not.toBeNull();
    act(() => root.unmount()); root = createRoot(container);
    render(<DecorationArt id="w1-flower-pot" animate={false} />);
    expect(q('.deco-sway')).toBeNull();
    expect(q('.deco-twinkle')).toBeNull();
  });

  test('size를 주면 그 크기로 그려진다', () => {
    render(<DecorationArt id="w1-rainbow" size={48} />);
    const el = q('[data-deco]') as HTMLElement;
    expect(el.style.width).toBe('48px');
    expect(el.style.height).toBe('48px');
  });

  test('접근성: 그림 자체는 장식이라 스크린리더가 읽지 않고(aria-hidden), 이름은 부르는 화면이 붙인다', () => {
    render(<DecorationArt id="w1-balloons" />);
    expect(q('svg')!.getAttribute('aria-hidden')).toBe('true');
  });
});

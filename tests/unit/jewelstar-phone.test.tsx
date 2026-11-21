import { createRoot, type Root } from 'react-dom/client';
import { act, type ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { JewelstarPhone } from '../../src/ui/JewelstarPhone';
import { GEM_IDS, RIBBON_IDS, DEFAULT_PHONE_STYLE } from '../../src/core/phoneStyle';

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

type Props = ComponentProps<typeof JewelstarPhone>;
const base: Props = { strength: 0, ringId: 0, faces: [null, null, null, null, null], style: DEFAULT_PHONE_STYLE };
const show = (over: Partial<Props> = {}) => act(() => root.render(<JewelstarPhone {...base} {...over} />));
const q = (s: string) => container.querySelector<SVGElement | HTMLElement>(s);
const qa = (s: string) => [...container.querySelectorAll(s)];
const html = () => container.innerHTML;

describe('JewelstarPhone — 그림', () => {
  test('인라인 SVG이고 접근성 이름이 있으며 글자가 없다', () => {
    show();
    const svg = q('svg.jewelstar-phone')!;
    expect(svg).not.toBeNull();
    expect(svg.getAttribute('aria-label')).toBe('쥬얼스타폰');
    expect(svg.getAttribute('role')).toBe('img');
    expect(container.textContent).toBe('');
    expect(qa('image, img').length).toBe(0); // 이미지 파일 없이 도형만
  });
  test('폰의 뼈대가 모두 있다: 왕관 하트 보석, 리본, 금빛 화면 테두리, 별 1·하트 2 버튼', () => {
    show();
    for (const id of ['phone-body', 'phone-crown', 'phone-gem', 'phone-ribbon', 'phone-screen-frame', 'phone-bell']) expect(q(`[data-testid="${id}"]`), id).not.toBeNull();
    expect(qa('[data-testid="phone-button-star"]')).toHaveLength(1);
    expect(qa('[data-testid^="phone-button-heart"]')).toHaveLength(2);
  });
});

describe('JewelstarPhone — 종소리 세기', () => {
  test('세기 0이면 조용하다: 파문이 없고 종이 흔들리지 않는다', () => {
    show({ strength: 0 });
    expect(q('svg.jewelstar-phone')!.getAttribute('data-strength')).toBe('0.00');
    expect(q('svg.jewelstar-phone')!.getAttribute('data-quiet')).toBe('true');
    expect(qa('.ring-pulse')).toHaveLength(0);
    expect(q('[data-testid="phone-bell"]')!.classList.contains('bell-shake')).toBe(false);
  });
  test('세기가 커질수록 파문 링이 늘어난다 (1 → 2 → 3)', () => {
    const counts = [0.2, 0.5, 0.9].map((strength) => {
      show({ strength });
      return qa('.ring-pulse').length;
    });
    expect(counts).toEqual([1, 2, 3]);
    show({ strength: 0.5 });
    expect(q('svg.jewelstar-phone')!.getAttribute('data-strength')).toBe('0.50');
    expect(q('svg.jewelstar-phone')!.getAttribute('data-quiet')).toBe('false');
  });
  test('종은 세기가 클수록 크게 흔들린다 (CSS 변수)', () => {
    const shake = (strength: number) => {
      show({ strength });
      const el = q('[data-testid="phone-bell"]') as unknown as HTMLElement;
      return { deg: parseFloat(el.style.getPropertyValue('--shake')), scale: parseFloat(el.style.getPropertyValue('--bell-scale')) };
    };
    const weak = shake(0.2), strong = shake(0.9);
    expect(strong.deg).toBeGreaterThan(weak.deg);
    expect(strong.scale).toBeGreaterThan(weak.scale);
  });
  test('울림 번호(ringId)가 바뀌면 파문이 새로 시작된다 (노드가 새로 만들어진다)', () => {
    show({ strength: 0.5, ringId: 1 });
    const before = qa('.ring-pulse')[0]!;
    show({ strength: 0.5, ringId: 1 });
    expect(qa('.ring-pulse')[0]).toBe(before); // 같은 울림이면 그대로
    show({ strength: 0.5, ringId: 2 });
    expect(qa('.ring-pulse')[0]).not.toBe(before);
  });
  test('움직임 줄이기에서는 흔들림·파문 애니메이션 클래스가 없다', () => {
    show({ strength: 0.9, reducedMotion: false });
    expect(q('[data-testid="phone-bell"]')!.classList.contains('bell-shake')).toBe(true);
    show({ strength: 0.9, reducedMotion: true });
    expect(q('[data-testid="phone-bell"]')!.classList.contains('bell-shake')).toBe(false);
    expect(qa('.ring-pulse.animate')).toHaveLength(0);
    expect(qa('.ring-pulse').length).toBeGreaterThan(0); // 링 자체는 보인다(정적)
  });
  test('상태(조용/약/중/강)마다 마크업이 서로 다르다 — 상태를 구별해서 그린다', () => {
    const seen = new Set<string>();
    for (const strength of [0, 0.2, 0.5, 0.9]) {
      show({ strength, ringId: 3 });
      seen.add(html());
    }
    expect(seen.size).toBe(4);
  });
});

describe('JewelstarPhone — 꾸미기·얼굴·종 끌기', () => {
  test('젬과 리본 색이 바뀌면 그림이 달라지고, 모든 종류가 서로 다르다', () => {
    const gems = new Set<string>(), ribbons = new Set<string>();
    for (const gem of GEM_IDS) { show({ style: { gem, ribbon: 'pink' } }); gems.add(q('[data-testid="phone-gem"]')!.outerHTML); }
    for (const ribbon of RIBBON_IDS) { show({ style: { gem: 'pink', ribbon } }); ribbons.add(q('[data-testid="phone-ribbon"]')!.outerHTML); }
    expect(gems.size).toBe(GEM_IDS.length);
    expect(ribbons.size).toBe(RIBBON_IDS.length);
  });
  test('알 수 없는 젬·리본 id여도 던지지 않고 기본 색으로 그린다', () => {
    expect(() => show({ style: { gem: 'nope' as never, ribbon: 'nope' as never } })).not.toThrow();
    const unknown = q('[data-testid="phone-gem"]')!.outerHTML;
    show({ style: DEFAULT_PHONE_STYLE });
    expect(unknown).toBe(q('[data-testid="phone-gem"]')!.outerHTML);
  });
  test('얼굴 5칸: 찾은 칸만 그림이 있다', () => {
    show({ faces: ['/a.webp', null, '/b.webp', null, null] });
    expect(qa('[data-testid^="phone-face-"]')).toHaveLength(5);
    expect(qa('[data-testid^="phone-face-"][data-found="true"]')).toHaveLength(2);
    expect(qa('[data-testid^="phone-face-"] image')).toHaveLength(2);
    expect(q('[data-testid="phone-face-0"] image')!.getAttribute('href')).toBe('/a.webp');
  });
  test('얼굴이 5칸보다 많거나 적어도 던지지 않는다', () => {
    expect(() => show({ faces: [] })).not.toThrow();
    expect(() => show({ faces: Array(9).fill('/x.webp') })).not.toThrow();
    expect(qa('[data-testid^="phone-face-"]').length).toBeLessThanOrEqual(5);
  });
  test('종에서 pointerdown하면 onBellPointerDown이 불리고, 끌고 있는 동안은 종이 비어 보인다(data-dragging)', () => {
    const onDown = vi.fn();
    show({ onBellPointerDown: onDown });
    const bell = q('[data-testid="phone-bell"]')!;
    act(() => { bell.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 20 })); });
    expect(onDown).toHaveBeenCalledTimes(1);
    expect(bell.getAttribute('data-dragging')).toBe('false');
    show({ onBellPointerDown: onDown, draggingBell: true });
    expect(q('[data-testid="phone-bell"]')!.getAttribute('data-dragging')).toBe('true');
  });
  test('종의 누르는 영역(phone-bell-hit)은 한 변 64px 이상으로 그려진다 (폰 폭 기준)', () => {
    show({ widthPx: 168 });
    const svg = q('svg.jewelstar-phone')!;
    const vbW = Number(svg.getAttribute('viewBox')!.split(' ')[2]);
    const hit = q('[data-testid="phone-bell-hit"]')!;
    const diameterPx = Number(hit.getAttribute('r')) * 2 * (168 / vbW);
    expect(diameterPx).toBeGreaterThanOrEqual(64);
  });
  test('종 끌기 핸들러가 없어도(읽기 전용) 던지지 않는다', () => {
    show({ onBellPointerDown: undefined });
    expect(() => act(() => { q('[data-testid="phone-bell"]')!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })); })).not.toThrow();
  });
});

describe('JewelstarPhone — 반짝임', () => {
  test('반짝임 자리는 g의 transform 속성이 정하고, 애니메이션 대상 path에는 자리 transform이 없다 (CSS 애니메이션이 자리를 덮어쓰지 않는다)', () => {
    show({ sparkle: true });
    const gs = qa('[data-testid^="phone-sparkle-"]');
    expect(gs).toHaveLength(5);
    for (const g of gs) {
      expect(g.getAttribute('transform')).toMatch(/^translate\(\d+ \d+\) scale\(/);
      expect(g.querySelector('path')!.hasAttribute('transform')).toBe(false);
    }
    const spots = new Set(gs.map((g) => g.getAttribute('transform')));
    expect(spots.size).toBe(5);
  });
  test('sparkle이 꺼져 있으면 반짝임이 없다', () => {
    show({ sparkle: false });
    expect(qa('[data-testid^="phone-sparkle-"]')).toHaveLength(0);
  });
});

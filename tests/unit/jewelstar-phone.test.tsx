import { createRoot, type Root } from 'react-dom/client';
import { act, type ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { JewelstarPhone } from '../../src/ui/JewelstarPhone';
import { DEFAULT_PHONE_STYLE, PHONE_CATALOG, STYLE_IDS, STYLE_KINDS } from '../../src/core/phoneStyle';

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
    for (const gem of STYLE_IDS.gem) { show({ style: { gem } }); gems.add(q('[data-testid="phone-gem"]')!.outerHTML); }
    for (const ribbon of STYLE_IDS.ribbon) { show({ style: { ribbon } }); ribbons.add(q('[data-testid="phone-ribbon"]')!.outerHTML); }
    expect(gems.size).toBe(STYLE_IDS.gem.length);
    expect(ribbons.size).toBe(STYLE_IDS.ribbon.length);
  });
  test('알 수 없는 젬·리본 id여도 던지지 않고 기본 색으로 그린다', () => {
    expect(() => show({ style: { gem: 'nope' as never, ribbon: 'nope' as never } })).not.toThrow();
    const unknown = q('[data-testid="phone-gem"]')!.outerHTML;
    show({ style: DEFAULT_PHONE_STYLE });
    expect(unknown).toBe(q('[data-testid="phone-gem"]')!.outerHTML);
    const fallback = html();
    show({ style: DEFAULT_PHONE_STYLE });
    expect(fallback.replace(/data-style-\w+="[^"]*"/g, '')).toBe(html().replace(/data-style-\w+="[^"]*"/g, ''));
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

const SIG_TARGETS = ['phone-body', 'phone-body-pattern', 'phone-screen-pattern', 'phone-crown', 'phone-charm', 'phone-sticker'];
/** 폰 그림 중 꾸미기가 바꿀 수 있는 부분의 마크업. useId가 다른 렌더끼리 달라지므로 id는 걷어낸다 */
const signature = (): string => {
  const svg = q('svg.jewelstar-phone')!;
  const parts = SIG_TARGETS.map((t) => svg.querySelector(`[data-testid="${t}"]`)?.outerHTML ?? '');
  const gradients = [...svg.querySelectorAll('linearGradient')].map((g) => g.innerHTML);
  return [svg.getAttribute('viewBox'), ...parts, ...gradients, svg.querySelector('[data-testid="phone-gem"]')!.outerHTML, svg.querySelector('[data-testid="phone-ribbon"]')!.outerHTML]
    .join('|')
    .replace(/(?:url\(#|id=")[^)"]*[-]/g, '');
};

describe('JewelstarPhone — 7종류 꾸미기', () => {
  test('모든 종류에서 기본이 아닌 모든 항목이 기본과도, 같은 종류의 다른 항목과도 다르게 그려진다 (색만 바꾼 게 아니라 마크업이 다르다)', () => {
    for (const kind of STYLE_KINDS) {
      const seen = new Map<string, string>();
      for (const id of STYLE_IDS[kind]) {
        show({ style: { ...DEFAULT_PHONE_STYLE, [kind]: id } });
        const sig = signature();
        expect(seen.get(sig), `${kind}:${id}가 ${seen.get(sig)}와 같다`).toBeUndefined();
        seen.set(sig, id);
      }
      expect(seen.size).toBe(STYLE_IDS[kind].length);
    }
    expect(PHONE_CATALOG).toHaveLength(35);
  });
  test('본체·화면·왕관 항목은 색뿐 아니라 도형 구성이 다르다 (기본 대비 무늬가 더해지거나 모양이 바뀐다)', () => {
    const shapes = (over: object): string => {
      show({ style: { ...DEFAULT_PHONE_STYLE, ...over } });
      const tag = (t: string) => [...q(`[data-testid="${t}"]`)!.querySelectorAll('*')].map((e) => e.tagName).join(',');
      return `${tag('phone-body-pattern')}/${tag('phone-screen-pattern')}/${tag('phone-crown')}`;
    };
    const base = shapes({});
    for (const [kind, ids] of [['body', STYLE_IDS.body], ['screen', STYLE_IDS.screen], ['crown', STYLE_IDS.crown]] as const) {
      for (const id of ids.slice(1)) {
        const dist = new Set<string>();
        dist.add(base);
        dist.add(shapes({ [kind]: id }));
        expect(dist.size, `${kind}:${id}`).toBe(2);
      }
    }
  });
  test('폰줄은 있을 때만 그려지고, 있으면 그림이 아래로 길어진다', () => {
    show({ style: { ...DEFAULT_PHONE_STYLE, charm: 'none' } });
    expect(q('[data-testid="phone-charm"]')).toBeNull();
    const h0 = Number(q('svg.jewelstar-phone')!.getAttribute('viewBox')!.split(' ')[3]);
    show({ style: { ...DEFAULT_PHONE_STYLE, charm: 'bunny' } });
    expect(q('[data-testid="phone-charm"]')).not.toBeNull();
    expect(Number(q('svg.jewelstar-phone')!.getAttribute('viewBox')!.split(' ')[3])).toBeGreaterThan(h0);
  });
  test('스티커는 있을 때만 그려지고 여러 장 붙는다', () => {
    show({ style: { ...DEFAULT_PHONE_STYLE, sticker: 'none' } });
    expect(q('[data-testid="phone-sticker"]')).toBeNull();
    show({ style: { ...DEFAULT_PHONE_STYLE, sticker: 'stars' } });
    expect(q('[data-testid="phone-sticker"]')!.children.length).toBeGreaterThanOrEqual(5);
  });
  test('고른 7가지가 data-style-* 속성에 드러난다', () => {
    show({ style: { gem: 'rose', ribbon: 'sky', body: 'galaxy', screen: 'aurora', crown: 'cat', charm: 'moon', sticker: 'rainbow' } });
    const svg = q('svg.jewelstar-phone')!;
    expect(STYLE_KINDS.map((k) => svg.getAttribute(`data-style-${k}`))).toEqual(['rose', 'sky', 'galaxy', 'aurora', 'cat', 'moon', 'rainbow']);
  });
  test('기본 항목은 예전 그림과 같다: 보라→분홍 본체, 금빛 왕관, 별빛 점 화면, 폰줄·스티커 없음', () => {
    show();
    expect(q('[data-testid="phone-body"]')!.getAttribute('stroke')).toBe('#a98be0');
    const stops = [...q('svg.jewelstar-phone')!.querySelectorAll('linearGradient')[0]!.querySelectorAll('stop')].map((e) => e.getAttribute('stop-color'));
    expect(stops).toEqual(['#dccbff', '#f3c6e6', '#f9a9cc']);
    const crown = q('[data-testid="phone-crown"] path')!;
    expect(crown.getAttribute('d')).toBe('M30 46 L35 26 L48 36 L60 18 L72 36 L85 26 L90 46 Z');
    expect(q('[data-testid="phone-screen-pattern"]')!.querySelectorAll('circle')).toHaveLength(4);
    expect(q('[data-testid="phone-charm"]')).toBeNull();
    expect(q('[data-testid="phone-sticker"]')).toBeNull();
    expect(q('svg.jewelstar-phone')!.getAttribute('viewBox')).toBe('0 0 120 192');
  });
});

describe('JewelstarPhone — 꾸미기의 움직임', () => {
  const all = { ...DEFAULT_PHONE_STYLE, body: 'galaxy', screen: 'ocean', charm: 'bunny' } as const;
  const animated = (): number => qa('[class*="style-"], .phone-charm-swing').length;
  test('움직임 줄이기이면 화면·본체·폰줄의 움직임 클래스가 하나도 없다', () => {
    show({ style: all, reducedMotion: true });
    expect(animated()).toBe(0);
  });
  test('움직임이 허락되면 폰줄이 흔들리고 화면 무늬가 움직인다', () => {
    show({ style: all, reducedMotion: false });
    expect(qa('.phone-charm-swing')).toHaveLength(1);
    expect(qa('.style-sway').length).toBeGreaterThan(0);
    expect(qa('.style-twinkle').length).toBeGreaterThan(0);
  });
  test('같은 항목이라도 움직임 줄이기와 아닐 때 모양(도형 수)은 같다', () => {
    for (const screen of STYLE_IDS.screen) {
      show({ style: { ...DEFAULT_PHONE_STYLE, screen }, reducedMotion: false });
      const on = q('[data-testid="phone-screen-pattern"]')!.querySelectorAll('*').length;
      show({ style: { ...DEFAULT_PHONE_STYLE, screen }, reducedMotion: true });
      expect(q('[data-testid="phone-screen-pattern"]')!.querySelectorAll('*').length, screen).toBe(on);
    }
  });
});

describe('JewelstarPhone — 가벼움', () => {
  test('가장 복잡한 조합이어도 도형 수가 일정 한도 안이다 (캐치 화면에서 매 프레임 그려도 무겁지 않다)', () => {
    let max = 0;
    for (const item of PHONE_CATALOG) {
      show({ style: { ...DEFAULT_PHONE_STYLE, [item.kind]: item.id }, sparkle: true });
      max = Math.max(max, qa('svg.jewelstar-phone *').length);
    }
    show({ style: { ...DEFAULT_PHONE_STYLE, body: 'galaxy', screen: 'starry', crown: 'flower', charm: 'bunny', sticker: 'flowers' }, sparkle: true });
    max = Math.max(max, qa('svg.jewelstar-phone *').length);
    expect(max).toBeLessThan(260);
  });
});

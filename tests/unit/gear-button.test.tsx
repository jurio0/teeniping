import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { GearButton } from '../../src/ui/Home';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});
const q = (sel: string) => container.querySelector<HTMLElement>(sel);
const ev = (el: Element, type: string) =>
  act(() => {
    if (type === 'pointerleave') {
      // React의 onPointerLeave는 버튼 밖으로 나가는 pointerout에서 합성된다
      el.dispatchEvent(new MouseEvent('pointerout', { bubbles: true, relatedTarget: document.body }));
    } else el.dispatchEvent(new MouseEvent(type, { bubbles: true }));
  });
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const mount = (onOpen: () => void) => act(() => root.render(<GearButton onOpen={onOpen} />));

describe('GearButton: 눌러도 반응이 없는 것처럼 보이지 않는다', () => {
  test('2초 누르면 열린다 (기존 동작)', () => {
    const open = vi.fn();
    mount(open);
    ev(q('[data-testid="gear"]')!, 'pointerdown');
    wait(1990);
    expect(open).not.toHaveBeenCalled();
    wait(20);
    expect(open).toHaveBeenCalledTimes(1);
  });

  test('누르는 동안 진행 링이 보이고, 열리면 사라진다', () => {
    mount(() => {});
    expect(q('[data-testid="gear-progress"]')).toBeNull();
    ev(q('[data-testid="gear"]')!, 'pointerdown');
    expect(q('[data-testid="gear-progress"]')).not.toBeNull();
    wait(2100);
    expect(q('[data-testid="gear-progress"]')).toBeNull();
  });

  test('0.5초만 누르고 떼면 열리지 않고 안내가 나타나 2초 뒤 사라진다', () => {
    const open = vi.fn();
    mount(open);
    const g = q('[data-testid="gear"]')!;
    ev(g, 'pointerdown');
    wait(500);
    ev(g, 'pointerup');
    expect(open).not.toHaveBeenCalled();
    expect(q('[data-testid="gear-progress"]')).toBeNull();
    expect(q('[data-testid="gear-hint"]')!.textContent).toContain('꾹');
    wait(1900);
    expect(q('[data-testid="gear-hint"]')).not.toBeNull();
    wait(200);
    expect(q('[data-testid="gear-hint"]')).toBeNull();
  });

  test('누른 채 버튼 밖으로 나가면 취소되고 안내가 나온다', () => {
    const open = vi.fn();
    mount(open);
    const g = q('[data-testid="gear"]')!;
    ev(g, 'pointerdown');
    wait(800);
    ev(g, 'pointerleave');
    expect(q('[data-testid="gear-hint"]')).not.toBeNull(); // 나가는 순간 안내가 나온다
    expect(q('[data-testid="gear-progress"]')).toBeNull();
    wait(3000);
    expect(open).not.toHaveBeenCalled();
  });

  test('누르지 않은 채 포인터가 버튼 위를 지나가기만 해도(leave) 안내가 뜨지 않는다', () => {
    mount(() => {});
    ev(q('[data-testid="gear"]')!, 'pointerleave');
    expect(q('[data-testid="gear-hint"]')).toBeNull();
  });

  test('포인터 취소(전화 수신 등)도 열리지 않는다', () => {
    const open = vi.fn();
    mount(open);
    const g = q('[data-testid="gear"]')!;
    ev(g, 'pointerdown');
    wait(1000);
    ev(g, 'pointercancel');
    wait(3000);
    expect(open).not.toHaveBeenCalled();
  });

  test('손을 떼지 않고 정확히 2초가 되기 전에 떼면 열리지 않고, 열린 뒤 떼도 두 번 열리지 않는다', () => {
    const open = vi.fn();
    mount(open);
    const g = q('[data-testid="gear"]')!;
    ev(g, 'pointerdown');
    wait(2100);
    ev(g, 'pointerup');
    wait(3000);
    expect(open).toHaveBeenCalledTimes(1);
    expect(q('[data-testid="gear-hint"]')).toBeNull(); // 열렸으니 안내는 필요 없다
  });

  test('연속으로 짧게 두 번 눌러도 안내가 겹쳐 쌓이지 않고 하나만 있다', () => {
    mount(() => {});
    const g = q('[data-testid="gear"]')!;
    for (let i = 0; i < 2; i++) {
      ev(g, 'pointerdown');
      wait(100);
      ev(g, 'pointerup');
      wait(300);
    }
    expect(container.querySelectorAll('[data-testid="gear-hint"]')).toHaveLength(1);
    wait(2100);
    expect(container.querySelectorAll('[data-testid="gear-hint"]')).toHaveLength(0);
  });

  test('다시 누르면 남아 있던 안내가 바로 사라지고 진행 링이 나타난다', () => {
    mount(() => {});
    const g = q('[data-testid="gear"]')!;
    ev(g, 'pointerdown');
    wait(100);
    ev(g, 'pointerup');
    expect(q('[data-testid="gear-hint"]')).not.toBeNull();
    ev(g, 'pointerdown');
    expect(q('[data-testid="gear-hint"]')).toBeNull();
    expect(q('[data-testid="gear-progress"]')).not.toBeNull();
  });

  test('키보드 Enter는 즉시 열린다 (접근성)', () => {
    const open = vi.fn();
    mount(open);
    act(() => { q('[data-testid="gear"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    expect(open).toHaveBeenCalledTimes(1);
  });

  test('언마운트되면 타이머가 정리되어 나중에 열리지 않는다', () => {
    const open = vi.fn();
    mount(open);
    ev(q('[data-testid="gear"]')!, 'pointerdown');
    wait(500);
    act(() => root.unmount());
    root = createRoot(container);
    wait(3000);
    expect(open).not.toHaveBeenCalled();
  });
});

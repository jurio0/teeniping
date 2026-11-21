import { describe, expect, test } from 'vitest';
import { questionShadow, shadowPixels, silhouette, SHADOW_COLOR, SHADOW_OPACITY } from '../../src/render/shadowTexture';
import { fakeSource, makeFakeCanvas, type FakeCanvas } from '../helpers/fakeCanvas';

const make = (w: number, h: number) => makeFakeCanvas(w, h);
const px = (c: FakeCanvas, x: number, y: number): number[] => {
  const i = (y * c.width + x) * 4;
  return [...c.pixels.slice(i, i + 4)];
};
const [R, G, B] = [0x3a, 0x2a, 0x52];

describe('shadowPixels — 알파는 유지하고 색은 단색', () => {
  test('알파가 있는 그림: 알파는 0.85배, 색은 모두 #3a2a52', () => {
    const w = 4, h = 2;
    const data = new Uint8ClampedArray(w * h * 4);
    const alphas = [0, 40, 128, 255, 255, 200, 10, 0];
    alphas.forEach((a, i) => data.set([200, 100, 50, a], i * 4));
    shadowPixels(data, w, h, {});
    alphas.forEach((a, i) => expect([...data.slice(i * 4, i * 4 + 4)], `화소 ${i}`).toEqual([R, G, B, Math.round(a * SHADOW_OPACITY)]));
  });
  test('색과 불투명도를 바꿀 수 있다', () => {
    const data = new Uint8ClampedArray([1, 2, 3, 200, 9, 9, 9, 0]);
    shadowPixels(data, 2, 1, { color: '#ff0000', opacity: 0.5 });
    expect([...data]).toEqual([255, 0, 0, 100, 255, 0, 0, 0]);
  });
  test('전부 불투명한 사진 카드는 둥근 사각형 실루엣이 된다: 모서리는 투명, 가운데는 채움', () => {
    const w = 50, h = 50;
    const data = new Uint8ClampedArray(w * h * 4).fill(255);
    shadowPixels(data, w, h, {});
    const a = (x: number, y: number) => data[(y * w + x) * 4 + 3]!;
    expect(a(0, 0)).toBe(0);
    expect(a(w - 1, 0)).toBe(0);
    expect(a(0, h - 1)).toBe(0);
    expect(a(w - 1, h - 1)).toBe(0);
    expect(a(25, 25)).toBe(Math.round(255 * SHADOW_OPACITY));
    expect(a(25, 0)).toBeGreaterThan(0); // 변의 가운데는 모서리가 아니라서 채워진다
    expect(a(0, 25)).toBeGreaterThan(0);
  });
  test('모서리 반지름은 짧은 변의 12%다: 반지름 6(50px)이면 (1,1)은 비고 (6,6)은 찬다', () => {
    const w = 50, h = 50;
    const data = new Uint8ClampedArray(w * h * 4).fill(255);
    shadowPixels(data, w, h, {});
    const a = (x: number, y: number) => data[(y * w + x) * 4 + 3]!;
    expect(a(1, 1)).toBe(0);
    expect(a(6, 6)).toBeGreaterThan(0);
  });
  test('card:true로 강제하면 알파가 있어도 둥근 사각형이고, card:false이면 전부 불투명이어도 알파를 따른다', () => {
    const w = 20, h = 20;
    const withAlpha = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) withAlpha.set([1, 1, 1, i % 2 ? 255 : 100], i * 4);
    shadowPixels(withAlpha, w, h, { card: true });
    expect(withAlpha[3]).toBe(0); // (0,0) 모서리
    expect(withAlpha[(10 * w + 10) * 4 + 3]).toBe(Math.round(255 * SHADOW_OPACITY)); // 가운데는 원래 알파(100)와 무관하게 채움
    const opaque = new Uint8ClampedArray(w * h * 4).fill(255);
    shadowPixels(opaque, w, h, { card: false });
    expect(opaque[3]).toBe(Math.round(255 * SHADOW_OPACITY)); // 모서리도 채워진 그대로
  });
  test('화소가 없는 입력은 던지지 않는다', () => {
    expect(() => shadowPixels(new Uint8ClampedArray(0), 0, 0, {})).not.toThrow();
  });
});

describe('silhouette — 캔버스로 만든다', () => {
  test('원본의 알파를 유지한 단색 캔버스를 돌려주고, 원본은 바꾸지 않는다', () => {
    const src = fakeSource(6, 6, (x, y) => ((x + y) % 2 ? 255 : 30));
    const before = new Uint8ClampedArray(src.pixels);
    const out = silhouette(src, { makeCanvas: make }) as FakeCanvas;
    expect(out.width).toBe(6);
    expect(out.height).toBe(6);
    expect(px(out, 1, 0)).toEqual([R, G, B, Math.round(255 * SHADOW_OPACITY)]);
    expect(px(out, 0, 0)).toEqual([R, G, B, Math.round(30 * SHADOW_OPACITY)]);
    expect(src.pixels).toEqual(before); // 원본 화소 그대로
    expect(out).not.toBe(src as unknown);
  });
  test('0×0 입력과 없는 입력은 던지지 않고 1×1을 돌려준다', () => {
    for (const s of [fakeSource(0, 0, () => 0), undefined, null, { width: 0, height: 5 }]) {
      const out = silhouette(s as never, { makeCanvas: make });
      expect([out.width, out.height]).toEqual([1, 1]);
    }
  });
  test('큰 그림은 긴 변이 256px로 줄어 만들어진다 (메모리·시간을 아낀다)', () => {
    const out = silhouette(fakeSource(512, 256, () => 200), { makeCanvas: make });
    expect([out.width, out.height]).toEqual([256, 128]);
  });
  test('작은 그림은 늘리지 않는다', () => {
    const out = silhouette(fakeSource(10, 20, () => 200), { makeCanvas: make });
    expect([out.width, out.height]).toEqual([10, 20]);
  });
  test('사진 카드(알파 없음)를 넣으면 모서리가 비어 있다 — 또는 card:true를 넘기면 항상 그렇다', () => {
    const auto = silhouette(fakeSource(40, 40, () => 255), { makeCanvas: make }) as FakeCanvas;
    expect(px(auto, 0, 0)[3]).toBe(0);
    expect(px(auto, 20, 20)[3]).toBeGreaterThan(0);
    const forced = silhouette(fakeSource(40, 40, (x) => (x === 0 ? 0 : 200)), { makeCanvas: make, card: true }) as FakeCanvas;
    expect(px(forced, 0, 0)[3]).toBe(0);
    expect(px(forced, 20, 20)[3]).toBeGreaterThan(0);
  });
  test('2D 컨텍스트를 못 얻으면 던지지 않고 1×1(실패 표시)을 돌려준다 — 원본 모습이 그대로 새지 않는다', () => {
    const out = silhouette(fakeSource(8, 8, () => 255), { makeCanvas: (w, h) => makeFakeCanvas(w, h, { noContext: true }) });
    expect([out.width, out.height]).toEqual([1, 1]);
  });
  test('그리는 도중 예외가 나도(보안상 읽기 금지 등) 던지지 않고 1×1을 돌려준다', () => {
    const bad = (w: number, h: number) => {
      const c = makeFakeCanvas(w, h);
      const ctx = c.getContext('2d')!;
      ctx.getImageData = () => { throw new Error('tainted'); };
      return c;
    };
    expect(() => silhouette(fakeSource(8, 8, () => 255), { makeCanvas: bad })).not.toThrow();
    expect(silhouette(fakeSource(8, 8, () => 255), { makeCanvas: bad }).width).toBe(1);
  });
  test('색 기본값은 #3a2a52, 불투명도 기본값은 0.85', () => {
    expect(SHADOW_COLOR).toBe('#3a2a52');
    expect(SHADOW_OPACITY).toBe(0.85);
  });
});

describe('questionShadow — 이미지를 못 불러왔을 때의 물음표 그림자', () => {
  test('"?"를 그린 캔버스를 돌려준다', () => {
    const out = questionShadow({ makeCanvas: make }) as FakeCanvas;
    expect(out).not.toBeNull();
    expect(out.texts).toEqual(['?']);
  });
  test('컨텍스트가 없거나 글자를 못 그리면 null이다 (호출한 쪽이 단순한 도형으로 대신한다)', () => {
    expect(questionShadow({ makeCanvas: (w, h) => makeFakeCanvas(w, h, { noContext: true }) })).toBeNull();
    expect(questionShadow({ makeCanvas: (w, h) => makeFakeCanvas(w, h, { noText: true }) })).toBeNull();
  });
});

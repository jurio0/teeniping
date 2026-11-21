import type { CanvasLike, Ctx2DLike, PixelsLike } from '../../src/render/shadowTexture';

/** 화소를 가진 가짜 원본 그림 (이미지/캔버스 대신). RGBA, 한 줄 4*width 바이트 */
export interface FakeSource {
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
}
export function fakeSource(width: number, height: number, alphaAt: (x: number, y: number) => number, rgb: [number, number, number] = [200, 100, 50]): FakeSource {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      pixels[i] = rgb[0];
      pixels[i + 1] = rgb[1];
      pixels[i + 2] = rgb[2];
      pixels[i + 3] = alphaAt(x, y);
    }
  }
  return { width, height, pixels };
}

export interface FakeCanvas extends CanvasLike {
  pixels: Uint8ClampedArray;
  texts: string[];
}
/** 메모리 안의 캔버스. drawImage는 FakeSource를 최근접 방식으로 늘이거나 줄여 그린다 */
export function makeFakeCanvas(width: number, height: number, opts: { noContext?: boolean; noText?: boolean } = {}): FakeCanvas {
  const pixels = new Uint8ClampedArray(width * height * 4);
  const texts: string[] = [];
  const ctx: Ctx2DLike = {
    drawImage(image: unknown, _dx: number, _dy: number, dw?: number, dh?: number): void {
      const src = image as Partial<FakeSource>;
      if (!src.pixels || !src.width || !src.height) return;
      const w = dw ?? width, h = dh ?? height;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const sx = Math.min(src.width - 1, Math.floor((x / w) * src.width));
          const sy = Math.min(src.height - 1, Math.floor((y / h) * src.height));
          const si = (sy * src.width + sx) * 4;
          const di = (y * width + x) * 4;
          for (let k = 0; k < 4; k++) pixels[di + k] = src.pixels[si + k]!;
        }
      }
    },
    getImageData(): PixelsLike {
      return { data: new Uint8ClampedArray(pixels), width, height };
    },
    putImageData(img: PixelsLike): void {
      pixels.set(img.data);
    },
    fillStyle: '',
    font: '',
    textAlign: '',
    textBaseline: '',
    ...(opts.noText ? {} : { fillText: (t: string) => void texts.push(t) }),
  };
  return {
    width,
    height,
    pixels,
    texts,
    getContext: () => (opts.noContext ? null : ctx),
  } as FakeCanvas;
}

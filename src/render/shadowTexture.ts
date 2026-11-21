/**
 * 그림자 실루엣 만들기. 원본 그림의 알파는 유지하고 색만 단색으로 칠한다(원본은 바꾸지 않는다).
 * 알파가 없는 사진 카드는 둥근 사각형 그림자가 된다. 캔버스 접근은 모두 얇은 인터페이스를 거쳐
 * 테스트에서 메모리 캔버스를 주입할 수 있다.
 */

export interface PixelsLike {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}
export interface Ctx2DLike {
  drawImage(image: unknown, dx: number, dy: number, dw?: number, dh?: number): void;
  getImageData(x: number, y: number, w: number, h: number): PixelsLike;
  putImageData(img: PixelsLike, x: number, y: number): void;
  fillStyle: string;
  font: string;
  textAlign: string;
  textBaseline: string;
  fillText?(text: string, x: number, y: number): void;
}
export interface CanvasLike {
  width: number;
  height: number;
  getContext(type: '2d'): Ctx2DLike | null;
}
export type MakeCanvas = (width: number, height: number) => CanvasLike;

export const SHADOW_COLOR = '#3a2a52';
export const SHADOW_OPACITY = 0.85;
/** 그림자 그림의 긴 변 상한(px). 더 큰 원본은 줄여서 만든다 */
const MAX_SIDE = 256;
/** 사진 카드 모서리 반지름: 짧은 변의 12% */
const CARD_CORNER = 0.12;

export interface ShadowOpts {
  color?: string;
  opacity?: number;
  /** true: 알파를 무시하고 둥근 사각형 / false: 항상 알파를 따른다 / 생략: 모든 화소가 불투명하면 카드로 본다 */
  card?: boolean;
}

export const defaultMakeCanvas: MakeCanvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c as unknown as CanvasLike;
};

function parseColor(color: string): [number, number, number] {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color.trim());
  return m ? [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)] : [0x3a, 0x2a, 0x52];
}

/** 화소 배열을 제자리에서 그림자로 바꾼다 */
export function shadowPixels(data: Uint8ClampedArray, width: number, height: number, opts: ShadowOpts): void {
  if (width <= 0 || height <= 0 || data.length < width * height * 4) return;
  const [r, g, b] = parseColor(opts.color ?? SHADOW_COLOR);
  const opacity = opts.opacity ?? SHADOW_OPACITY;
  let card = opts.card;
  if (card === undefined) {
    card = true;
    for (let i = 3; i < width * height * 4; i += 4) {
      if (data[i]! < 255) {
        card = false;
        break;
      }
    }
  }
  const rad = Math.min(width, height) * CARD_CORNER;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      let a = data[i + 3]!;
      if (card) a = insideRoundRect(x + 0.5, y + 0.5, width, height, rad) ? 255 : 0;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = Math.round(a * opacity);
    }
  }
}

function insideRoundRect(px: number, py: number, w: number, h: number, rad: number): boolean {
  const cx = px < rad ? rad : px > w - rad ? w - rad : px;
  const cy = py < rad ? rad : py > h - rad ? h - rad : py;
  return Math.hypot(px - cx, py - cy) <= rad;
}

/**
 * 원본(이미지·캔버스)의 그림자 캔버스. 만들 수 없으면(빈 입력, 2D 컨텍스트 없음, 보안상 읽기 금지 등)
 * 1×1 캔버스를 돌려 준다 — 원본 모습이 그대로 새어 나가지 않는다. 호출한 쪽은 폭이 1 이하이면 실패로 본다.
 */
export function silhouette(source: unknown, opts: ShadowOpts & { makeCanvas?: MakeCanvas } = {}): CanvasLike {
  const make = opts.makeCanvas ?? defaultMakeCanvas;
  const s = source as { width?: number; height?: number } | null | undefined;
  const sw = s?.width ?? 0, sh = s?.height ?? 0;
  if (!(sw > 0) || !(sh > 0)) return make(1, 1);
  const scale = Math.min(1, MAX_SIDE / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * scale)), h = Math.max(1, Math.round(sh * scale));
  const canvas = make(w, h);
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) return make(1, 1);
    ctx.drawImage(source, 0, 0, w, h);
    const img = ctx.getImageData(0, 0, w, h);
    shadowPixels(img.data, w, h, opts);
    ctx.putImageData(img, 0, 0);
    return canvas;
  } catch {
    return make(1, 1);
  }
}

/** 이미지를 못 불러왔을 때의 물음표 그림자. 글자를 그릴 수 없으면 null (호출한 쪽이 단순한 도형으로 대신한다) */
export function questionShadow(opts: { makeCanvas?: MakeCanvas } = {}): CanvasLike | null {
  const make = opts.makeCanvas ?? defaultMakeCanvas;
  try {
    const canvas = make(96, 128);
    const ctx = canvas.getContext('2d');
    if (!ctx || !ctx.fillText) return null;
    ctx.fillStyle = SHADOW_COLOR;
    ctx.font = 'bold 96px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 48, 64);
    return canvas;
  } catch {
    return null;
  }
}

import sharp from 'sharp';

export interface AlphaAnalysis {
  alphaBounds: [number, number, number, number];
  renderStyle: 'cutout' | 'card';
  footPivot: [number, number];
}

const VISIBLE = 16;
const OPAQUE = 240;

/** alpha>16 픽셀의 bbox(정규화)와 렌더 스타일을 계산한다. 원본은 읽기만 한다. */
export async function analyzeAlpha(file: string): Promise<AlphaAnalysis> {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const a = (x: number, y: number): number => data[(y * width + x) * 4 + 3]!;

  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (a(x, y) > VISIBLE) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return { alphaBounds: [0, 0, 1, 1], renderStyle: 'card', footPivot: [0.5, 1] };

  const corners = [a(0, 0), a(width - 1, 0), a(0, height - 1), a(width - 1, height - 1)];
  const renderStyle = corners.every((v) => v > OPAQUE) ? 'card' : 'cutout';
  const bx = minX / width;
  const by = minY / height;
  const bw = (maxX - minX + 1) / width;
  const bh = (maxY - minY + 1) / height;
  return { alphaBounds: [bx, by, bw, bh], renderStyle, footPivot: [bx + bw / 2, by + bh] };
}

import { describe, expect, test } from 'vitest';
import { characterLayout, clampCharacterHeight } from '../../src/render/characterLayout';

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

/** 쥬얼스타폰 꾸미기 종류. 저장·잠금 규칙은 Task 6에서 더한다. 여기서는 그림이 쓰는 id와 기본값만 정한다 */
export const GEM_IDS = ['pink', 'mint', 'sky', 'lavender', 'yellow', 'rose'] as const;
export const RIBBON_IDS = ['pink', 'white', 'mint', 'sky', 'lavender', 'yellow'] as const;
export type GemId = (typeof GEM_IDS)[number];
export type RibbonId = (typeof RIBBON_IDS)[number];
export interface PhoneStyle {
  gem: GemId;
  ribbon: RibbonId;
}
export const DEFAULT_PHONE_STYLE: PhoneStyle = { gem: 'pink', ribbon: 'pink' };

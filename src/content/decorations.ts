import type { DecorationDef } from '../core/types';

/** 설계서 7.3. 배열 순서가 "고정 ID 순서"다. */
export const DECORATIONS: DecorationDef[] = [
  { id: 'w1-flower-pot', worldId: 'w1', nameKo: '꽃화분' },
  { id: 'w1-heart-bench', worldId: 'w1', nameKo: '하트벤치' },
  { id: 'w1-ribbon-tree', worldId: 'w1', nameKo: '리본나무' },
  { id: 'w1-petal-lamp', worldId: 'w1', nameKo: '꽃잎등' },
  { id: 'w1-tiny-gate', worldId: 'w1', nameKo: '작은문' },
  { id: 'w1-picnic-mat', worldId: 'w1', nameKo: '돗자리' },
  // 아래 6개는 그림과 함께 새로 늘린 장식. 위 6개는 옛 저장 호환을 위해 id·이름·순서를 바꾸지 않는다.
  { id: 'w1-rainbow', worldId: 'w1', nameKo: '무지개' },
  { id: 'w1-balloons', worldId: 'w1', nameKo: '풍선' },
  { id: 'w1-fountain', worldId: 'w1', nameKo: '분수' },
  { id: 'w1-swing', worldId: 'w1', nameKo: '그네' },
  { id: 'w1-star-lamp', worldId: 'w1', nameKo: '별등' },
  { id: 'w1-mushroom-house', worldId: 'w1', nameKo: '버섯집' },
];

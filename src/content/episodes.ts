import type { EpisodeDef, VariantDef } from '../core/types';

/** 설계서 6.3의 w1 세 모험을 그대로 옮긴다. variantId는 소품/아이콘 token만 고른다. */
export const VARIANTS: VariantDef[] = [
  { id: 'heart-first', propSet: 'flower-garden', giftShape: 'heart' },
  { id: 'flower-garden', propSet: 'flower-garden' },
  { id: 'flower-gift', propSet: 'flower-garden', giftShape: 'flower' },
];

export const EPISODES: EpisodeDef[] = [
  {
    id: 'w1-e1',
    worldId: 'w1',
    order: 1,
    titleKo: '첫 친구가 왔어',
    introCueId: 'intro-w1-e1',
    introKo: '작은 꽃밭에 친구들을 초대하자!',
    decorationPoolId: 'w1-decorations',
    stageChange: '꽃 3송이와 작은 길 등장',
    encounterSlots: [
      { characterId: 'hachuping', miniGameId: 'gift', variantId: 'heart-first' },
      { characterId: 'limeping', miniGameId: 'gift', variantId: 'flower-garden' },
      { characterId: 'lemonping', miniGameId: 'bubbles', variantId: 'flower-garden' },
    ],
  },
  {
    id: 'w1-e2',
    worldId: 'w1',
    order: 2,
    titleKo: '수줍은 인사',
    introCueId: 'intro-w1-e2',
    introKo: '꽃 뒤에 누가 숨어 있을까?',
    decorationPoolId: 'w1-decorations',
    stageChange: '꽃길에 리본 묶임',
    encounterSlots: [
      { characterId: 'cherryping', miniGameId: 'bloom', variantId: 'flower-garden' },
      { characterId: 'museping', miniGameId: 'echo', variantId: 'flower-garden' },
      { characterId: 'hachuping', miniGameId: 'bloom', variantId: 'flower-gift' },
    ],
  },
  {
    id: 'w1-e3',
    worldId: 'w1',
    order: 3,
    titleKo: '꽃문을 열자',
    introCueId: 'intro-w1-e3',
    introKo: '친구들이 지나갈 꽃문을 꾸미자!',
    decorationPoolId: 'w1-decorations',
    stageChange: '꽃문 열리고 6명 사진 카드',
    encounterSlots: [
      { characterId: 'nangnangping', miniGameId: 'gift', variantId: 'flower-garden' },
      { characterId: 'nyanyangping', miniGameId: 'echo', variantId: 'flower-garden' },
      { characterId: 'ppabamping', miniGameId: 'bubbles', variantId: 'flower-garden' },
    ],
  },
];

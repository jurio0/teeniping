import { CHARACTERS, EPISODES } from '../content';

/** 설계서 8.5 cue 문구. 음성 파일이 없어도 이 문구가 자막으로 표시된다. */
const BASE_CUES: Record<string, string> = {
  start: '티니핑 친구들을 만나러 가자!',
  place: '빈 곳에 꽃을 놓아 줘.',
  peek: '반짝이는 곳을 눌러 볼까?',
  gift: '같은 그림을 골라 줘.',
  bubbles: '방울을 톡톡 눌러 줘.',
  memory: '반짝이는 순서를 보고 눌러 줘.',
  bloom: '물방울을 꾹 눌러 줘.',
  echo: '친구와 같은 그림을 눌러 줘.',
  capture: '모양을 따라 그려 줘!',
  bell: '종이 울리면 친구가 가까이 있어!',
  reveal: '톡톡 눌러서 잡아 봐!',
  success: '도와줘서 고마워!',
  hint: '같이 해 볼까?',
  pauseTracking: '친구가 잘 보이게 잠깐 기다려 줘.',
  rest: '친구들과 정원에서 쉴까?',
  'new-friend': '새 친구야',
  again: '또 만나서 반가워',
  'back-to-garden': '정원으로 돌아가자',
};

export const CUES: Record<string, string> = {
  ...BASE_CUES,
  ...Object.fromEntries(EPISODES.map((e) => [e.introCueId, e.introKo])),
  ...Object.fromEntries(CHARACTERS.map((c) => [c.nameCueId, c.nameKo])),
};

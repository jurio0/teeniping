import type { EncounterPlan } from '../types';
import { createBloom } from './bloom';
import { createBubbles } from './bubbles';
import { createEcho } from './echo';
import { createGift } from './gift';
import type { MiniSession } from './types';

export * from './types';
export { createGift, createBubbles, createBloom, createEcho };
export { createPeek } from './peek';
export { createCapture } from './capture';
export { createHeartDraw, heartPoints } from './heartDraw';
export { SHAPE_IDS, SHAPE_NAME_KO, shapePoints, type ShapeId } from './shapes';

/** 계획(EncounterPlan)에서 부탁 놀이 세션을 만든다. memory는 단계 3에서 구현한다. */
export function createMiniGame(plan: EncounterPlan): MiniSession<unknown> {
  const params = { level: plan.level, seed: plan.seed, shape: plan.shape, demo: plan.demo };
  switch (plan.miniGameId) {
    case 'gift':
      return createGift(params);
    case 'bubbles':
      return createBubbles(params);
    case 'bloom':
      return createBloom(params);
    case 'echo':
      return createEcho(params);
    case 'memory':
      throw new Error('memory minigame is not implemented in stage 0-2 (planned for stage 3)');
  }
}

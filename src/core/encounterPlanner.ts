import { VARIANTS } from '../content/episodes';
import { resolveLevel } from './difficulty';
import { hashSeed, mulberry32 } from './rng';
import type { EncounterPlan, EncounterSlot, Level, RunSave, SaveV1, Shape } from './types';

export function planEncounter(i: { slot: EncounterSlot; slotIndex: number; save: SaveV1; run: RunSave; worldCap: Level }): EncounterPlan {
  const { slot, slotIndex, save, run, worldCap } = i;
  const seed = hashSeed(run.seed, slotIndex);
  const rng = mulberry32(seed);
  const variant = VARIANTS.find((v) => v.id === slot.variantId);
  const skill = save.skills[slot.miniGameId];

  // heart-first: 첫 생애 encounter에서만 하트 하나·캐치 700ms·숨지 않는 친구를 강제한다.
  const firstLife = slot.variantId === 'heart-first' && Object.keys(save.friends).length === 0;
  if (firstLife) {
    return {
      miniGameId: slot.miniGameId,
      level: 0,
      demo: true,
      seed,
      variantId: slot.variantId,
      shape: variant?.giftShape ?? 'heart',
      captureHoldMs: 700,
      peekRevealed: true,
      peekPropCount: 0,
    };
  }

  const intro = skill.completedCount === 0;
  const echoShapes: Shape[] = ['star', 'heart'];
  const shape: Shape =
    slot.miniGameId === 'bloom'
      ? 'flower'
      : slot.miniGameId === 'echo'
        ? echoShapes[Math.floor(rng() * echoShapes.length)]!
        : (variant?.giftShape ?? 'heart');

  return {
    miniGameId: slot.miniGameId,
    level: intro ? 0 : resolveLevel(skill, worldCap, save.settings.comfortMode),
    demo: intro,
    seed,
    variantId: slot.variantId,
    shape,
    captureHoldMs: 900,
    peekRevealed: false,
    peekPropCount: 1 + Math.floor(rng() * 3),
  };
}

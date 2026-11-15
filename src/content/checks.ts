import type { GameContent } from '../core/types';
import { SHAPE_IDS } from '../core/minigames/shapes';

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * 콘텐츠 불변식 검사. 월드 개수와 무관하게 모든 월드에 적용되어 단계 3에서 그대로 확장된다.
 * @param knownCues 존재하는 cue ID 집합. 주어지면 참조되는 cue가 모두 있는지 검사한다.
 */
export function checkContent(c: GameContent, knownCues?: ReadonlySet<string>): string[] {
  const errs: string[] = [];
  const chars = new Map(c.characters.map((x) => [x.id, x] as const));
  const worlds = new Set(c.worlds.map((w) => w.id));

  for (const id of [...c.characters.map((x) => x.id), ...c.episodes.map((x) => x.id), ...c.decorations.map((x) => x.id), ...c.worlds.map((x) => x.id)])
    if (!KEBAB.test(id)) errs.push(`id not kebab-case: ${id}`);
  for (const [name, list] of [['character', c.characters], ['episode', c.episodes], ['decoration', c.decorations], ['world', c.worlds]] as const) {
    const ids = list.map((x) => x.id);
    if (new Set(ids).size !== ids.length) errs.push(`duplicate ${name} id`);
  }

  for (const w of c.worlds) {
    const eps = c.episodes.filter((e) => e.worldId === w.id).sort((a, b) => a.order - b.order);
    if (eps.length !== 3) errs.push(`world ${w.id}: expected 3 episodes, got ${eps.length}`);
    if (c.decorations.filter((d) => d.worldId === w.id).length !== 12) errs.push(`world ${w.id}: expected 12 decorations`);
    const letters = eps.flatMap((e) => e.encounterSlots.map((s) => s.characterId));
    const worldChars = c.characters.filter((x) => x.worldId === w.id).map((x) => x.id);
    // 숨바꼭질 전용 친구는 이야기에 나오지 않는다. 이야기에 나오는 친구는 모두 이 월드 소속이어야 한다.
    for (const id of letters) if (!worldChars.includes(id)) errs.push(`world ${w.id}: story character ${id} is not in the world roster`);
  }

  for (const e of c.episodes) {
    if (!worlds.has(e.worldId)) errs.push(`episode ${e.id}: unknown world ${e.worldId}`);
    if (e.encounterSlots.length !== 3) errs.push(`episode ${e.id}: expected 3 slots, got ${e.encounterSlots.length}`);
    for (const s of e.encounterSlots) {
      const ch = chars.get(s.characterId);
      if (!ch) {
        errs.push(`episode ${e.id}: unknown character ${s.characterId}`);
        continue;
      }
      if (!ch.allowedMiniGames.includes(s.miniGameId)) errs.push(`episode ${e.id}: ${ch.id} cannot play ${s.miniGameId}`);
    }
    if (knownCues && !knownCues.has(e.introCueId)) errs.push(`episode ${e.id}: missing cue ${e.introCueId}`);
  }

  const shapeUse = new Map<string, number>();
  for (const ch of c.characters) {
    if (!(SHAPE_IDS as readonly string[]).includes(ch.traceShape as string)) errs.push(`character ${ch.id}: unknown trace shape ${String(ch.traceShape)}`);
    else shapeUse.set(ch.traceShape, (shapeUse.get(ch.traceShape) ?? 0) + 1);
  }
  for (const [shape, n] of shapeUse) if (n > 2) errs.push(`trace shape ${shape} is used by ${n} characters (max 2)`);
  for (const id of SHAPE_IDS) if (!shapeUse.has(id)) errs.push(`trace shape ${id} is not used by any character`);

  for (const ch of c.characters) {
    if (!worlds.has(ch.worldId)) errs.push(`character ${ch.id}: unknown world ${ch.worldId}`);
    if (!ch.allowedMiniGames.includes(ch.defaultMiniGame)) errs.push(`character ${ch.id}: default game not allowed`);
    if (!ch.appearanceIds.includes(ch.primaryAppearanceId)) errs.push(`character ${ch.id}: primary appearance missing from list`);
    if (c.appearances.length > 0) {
      for (const a of ch.appearanceIds) if (!c.appearances.some((x) => x.id === a)) errs.push(`character ${ch.id}: appearance ${a} not built`);
    }
    if (knownCues && !knownCues.has(ch.nameCueId)) errs.push(`character ${ch.id}: missing cue ${ch.nameCueId}`);
  }

  for (const d of c.decorations) if (!worlds.has(d.worldId)) errs.push(`decoration ${d.id}: unknown world ${d.worldId}`);
  return errs;
}

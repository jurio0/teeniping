import type { GameContent } from '../core/types';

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
    if (c.decorations.filter((d) => d.worldId === w.id).length !== 6) errs.push(`world ${w.id}: expected 6 decorations`);
    const letters = eps.flatMap((e) => e.encounterSlots.map((s) => s.characterId));
    const worldChars = c.characters.filter((x) => x.worldId === w.id).map((x) => x.id);
    for (const id of worldChars) if (!letters.includes(id)) errs.push(`world ${w.id}: character ${id} never appears in a story`);
    if (new Set(letters).size !== worldChars.length) errs.push(`world ${w.id}: story characters != world roster`);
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

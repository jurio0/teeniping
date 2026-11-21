import { describe, expect, test } from 'vitest';
import { getContent } from '../../src/content';
import { collectionProgress } from '../../src/core/collection';
import { createDefaultSave } from '../../src/core/saveSchema';
import type { SaveV1 } from '../../src/core/types';

const content = getContent();
const withFriends = (ids: string[]): SaveV1 => {
  const s = createDefaultSave('T', content);
  for (const id of ids) {
    const ch = content.characters.find((c) => c.id === id)!;
    s.friends[id] = { firstCaughtAt: 'T', friendshipPoints: 1, unlockedAppearanceIds: [ch.primaryAppearanceId], activeAppearanceId: ch.primaryAppearanceId };
  }
  return s;
};

describe('collectionProgress', () => {
  test('빈 저장은 0/전체, 모두 못 만남', () => {
    const p = collectionProgress(content, createDefaultSave('T', content));
    expect(p).toMatchObject({ total: content.characters.length, met: 0 });
    expect(p.total).toBeGreaterThan(150);
    expect(p.entries).toHaveLength(content.characters.length);
    expect(p.entries.every((e) => !e.met)).toBe(true);
  });
  test('친구 2마리를 저장하면 met=2이고 해당 칸만 true', () => {
    const p = collectionProgress(content, withFriends(['limeping', 'museping']));
    expect(p.met).toBe(2);
    expect(p.entries.filter((e) => e.met).map((e) => e.characterId).sort()).toEqual(['limeping', 'museping']);
  });
  test('entries는 content.characters 순서다', () => {
    const p = collectionProgress(content, createDefaultSave('T', content));
    expect(p.entries.map((e) => e.characterId)).toEqual(content.characters.map((c) => c.id));
  });
  test('19마리 모두 만나면 met===total', () => {
    const p = collectionProgress(content, withFriends(content.characters.map((c) => c.id)));
    expect(p.met).toBe(p.total);
  });
  test('콘텐츠에 없는 친구는 세지 않는다', () => {
    const s = withFriends(['limeping']);
    (s.friends as Record<string, unknown>)['ghost'] = s.friends['limeping'];
    expect(collectionProgress(content, s).met).toBe(1);
  });
});

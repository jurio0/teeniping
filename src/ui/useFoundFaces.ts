import { useApp, useUi } from '../app/store';

/** 폰의 얼굴 5칸: 이번 판에서 찾은 친구의 그림 주소(못 찾은 칸은 null) */
export function useFoundFaces(): (string | null)[] {
  const { content } = useApp();
  const ui = useUi();
  const slots = ui.hunt?.slots ?? [];
  return Array.from({ length: 5 }, (_, i) => {
    const id = slots[i];
    const ch = id ? content.characters.find((c) => c.id === id) : null;
    if (!ch) return null;
    const a = content.appearances.find((x) => x.id === (ui.save.friends[ch.id]?.activeAppearanceId ?? ch.primaryAppearanceId));
    return a?.assetUrl ?? null;
  });
}

import type { GameContent } from '../core/types';
import type { StageProp } from './ScenePort';

export interface StageInput {
  episodeId: string;
  variantId: string;
  phase: 'find' | 'request' | 'capture' | 'card';
  completedEpisodeIds: string[];
  /** 모험 마감 화면: 이번 모험의 무대 변화를 미리 보여 준다 */
  finishing?: boolean;
}

const MAX_PROPS = 6;

/** w1 하트 꽃밭의 소품 배치. 좌표는 무대 정규화 0..1이며, 캐릭터는 가운데에 선다. */
const FLOWER_GARDEN: StageProp[] = [
  { id: 'flower-left', kind: 'flower', nx: 0.18, ny: 0.62 },
  { id: 'flower-right', kind: 'flower', nx: 0.82, ny: 0.6 },
  { id: 'bush-left', kind: 'bush', nx: 0.1, ny: 0.8 },
  { id: 'cloud-right', kind: 'cloud', nx: 0.78, ny: 0.22 },
  { id: 'giftbox', kind: 'giftbox', nx: 0.3, ny: 0.84 },
  { id: 'butterfly', kind: 'butterfly', nx: 0.62, ny: 0.78 },
];

export function buildStage(i: StageInput, content: GameContent): { props: StageProp[]; changes: string[] } {
  const ep = content.episodes.find((e) => e.id === i.episodeId);
  if (!ep) throw new Error(`unknown episode ${i.episodeId}`);

  const done = new Set(i.completedEpisodeIds);
  if (i.finishing) done.add(ep.id);
  const changes = content.episodes
    .filter((e) => e.worldId === ep.worldId && done.has(e.id))
    .sort((a, b) => a.order - b.order)
    .map((e) => e.stageChange);

  return { props: FLOWER_GARDEN.slice(0, MAX_PROPS).map((p) => ({ ...p })), changes };
}

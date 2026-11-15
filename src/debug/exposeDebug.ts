import type { GameController } from '../app/GameController';
import type { FakeArHandle } from './fakeArRuntime';
import { shapePoints, type ShapeId } from '../core/minigames/shapes';
import { HEART_DRAW } from '../core/config';

/**
 * 개발 서버에서만 e2e/수동 확인용 시임을 노출한다. 프로덕션 빌드에서는 호출되지 않는다.
 * - autoSolve(): 현재 부탁·캐치 단계를 끝내는 행동을 실행한다
 * - fakeAr: 데스크톱에서 숨바꼭질을 진행하기 위한 가짜 AR (?fakear=1 일 때만 주입)
 */
export function exposeDebug(controller: GameController, fakeAr?: FakeArHandle): void {
  if (!import.meta.env.DEV) return;
  (window as unknown as { __tp: unknown }).__tp = {
    state: () => controller.getState(),
    autoSolve: () => controller.debugSolveStep(),
    flush: () => controller.flush(),
    fakeAr,
    controller,
    /** E2E/눈 확인용: 지정한 친구들을 이미 만난 것으로 저장한다(정원 칸에도 앞의 3마리를 배치). 새로고침 뒤 반영된다 */
    seedFriends: async (ids: string[]) => {
      const d = (controller as unknown as { d: { content: { characters: { id: string; primaryAppearanceId: string }[] }; repo: { load(): Promise<{ kind: string; save?: any }>; commit(s: unknown): Promise<void> } } }).d;
      // 저장소에 이미 있는 최신 저장 위에 쓴다(없으면 지금 메모리의 저장). revision은 저장된 값 + 1이어야 한다
      const r = await d.repo.load();
      const cur = r.kind === 'ok' ? r.save : controller.getState().save;
      const friends = Object.fromEntries(ids.map((id) => {
        const ch = d.content.characters.find((c) => c.id === id)!;
        return [id, { firstCaughtAt: 'T', friendshipPoints: 1, unlockedAppearanceIds: [ch.primaryAppearanceId], activeAppearanceId: ch.primaryAppearanceId }];
      }));
      const revision = r.kind === 'ok' ? cur.revision + 1 : Math.max(1, cur.revision + 1);
      await d.repo.commit({ ...cur, revision, friends, garden: { ...cur.garden, friendSlots: [ids[0] ?? null, ids[1] ?? null, ids[2] ?? null] } });
    },
    /** E2E/눈 확인용: 장식을 소유하고 앞의 `placed`개를 정원 칸에 놓는다. 친구 기록(seedFriends)은 그대로 둔다. 새로고침 뒤 반영된다 */
    seedDecorations: async (ids: string[], placed = 6) => {
      const d = (controller as unknown as { d: { repo: { load(): Promise<{ kind: string; save?: any }>; commit(s: unknown): Promise<void> } } }).d;
      const r = await d.repo.load();
      if (r.kind !== 'ok') throw new Error('먼저 seedFriends 등으로 저장을 만들어야 한다');
      const cur = r.save;
      const slots = Array(6).fill(null).map((_, i) => (i < placed ? (ids[i] ?? null) : null));
      await d.repo.commit({ ...cur, revision: cur.revision + 1, ownedDecorationIds: ids, garden: { ...cur.garden, decorationSlots: slots } });
    },
    /** E2E용: 지금 판의 첫 친구를 지정한 친구로 바꾸고 모두 아직 못 찾은 상태로 되돌려 저장한다(새로고침 뒤 이어하기로 반영). 친구 기록은 비운다 */
    setFirstFriend: async (characterId: string) => {
      const d = (controller as unknown as { d: { repo: { load(): Promise<{ kind: string; save?: any }>; commit(s: unknown): Promise<void> } } }).d;
      const r = await d.repo.load();
      if (r.kind !== 'ok' || !r.save?.activeRun) throw new Error('no active run');
      const cur = r.save;
      await d.repo.commit({
        ...cur, revision: cur.revision + 1, friends: {},
        activeRun: { ...cur.activeRun, completedSlots: [], activeSlotIndex: 0, slots: cur.activeRun.slots.map((s: any, i: number) => (i === 0 ? { ...s, characterId } : s)) },
      });
    },
    /** E2E에서 실제 포인터로 하트를 그리기 위한 하트 선의 점들 (0~1) */
    /** 지금 캐치 중인 모양(없으면 지정한 모양, 그것도 없으면 하트)의 점열 */
    heartPoints: (shape?: string) => shapePoints((shape ?? controller.getState().capture?.shape ?? 'heart') as ShapeId, HEART_DRAW.samples),
  };
}

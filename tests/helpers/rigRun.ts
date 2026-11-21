import type { GameController } from '../../src/app/GameController';

/**
 * 시작한 판의 슬롯 친구를 지정한 id로 바꾼다 (숨기기 전에 부른다). 친구 구성이 시드에 기대면
 * 콘텐츠가 늘어날 때마다 테스트가 깨지므로, 어떤 친구로 시험하는지를 테스트가 직접 정한다.
 * 부탁 놀이는 친구의 기본 놀이를 따르므로, 놀이 종류가 필요하면 `games`로 슬롯별 놀이를 함께 정한다.
 */
export async function rigRun(
  controller: GameController,
  ids: readonly string[],
  games: readonly ('gift' | 'bubbles' | 'bloom' | 'echo')[] = [],
): Promise<void> {
  const c = controller as unknown as { update(fn: (cur: any) => any): Promise<boolean> };
  const ok = await c.update((cur) => {
    if (!cur.activeRun) throw new Error('rigRun: 활성 판이 없다 (startHuntRound 뒤에 불러야 한다)');
    const slots = cur.activeRun.slots.map((s: any, i: number) => ({
      ...s,
      characterId: ids[i] ?? s.characterId,
      miniGameId: games[i] ?? s.miniGameId,
    }));
    return { ...cur, revision: cur.revision + 1, activeRun: { ...cur.activeRun, slots } };
  });
  if (!ok) throw new Error('rigRun: 저장에 실패했다');
}

import type { FakeAR } from './fakeAR';
import { fakeCamera } from './fakeAR';
import { projectPoint } from '../../src/xr/projection';
import type { V3 } from '../../src/core/hunt/types';

/**
 * i번째로 숨긴 친구 앞 1m에 서서 그 그림자 위에 종을 놓아 만남(붙잡기)을 시작한다.
 * 숨기기 도우미가 x = i*1.2, z = -3 에 숨긴다고 가정한다. 반환값은 dropBell의 결과.
 */
export function beginEncounterAt(c: GameController, ar: FakeAR, i: number, at: V3 = [i * 1.2, 0, -3]): 'revealed' | 'too-far' | 'miss' {
  ar.camera = fakeCamera([at[0], 0, at[2] + 2]);
  const cam = ar.camera;
  const p = projectPoint([at[0], at[1] + 0.09, at[2]], cam.viewInverse, cam.projection, cam.viewport);
  return c.dropBell({ x: p.x, y: p.y }, c.getState().epoch);
}

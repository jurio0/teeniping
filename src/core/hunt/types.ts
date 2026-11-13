export type V3 = [number, number, number];
export type HuntLevel = 1 | 2 | 3 | 4;

export interface HuntLevelDef {
  level: HuntLevel;
  /** 이 거리 안에서만 보인다 (m) */
  visibleM: number;
  /** 이 거리 안에서만 눌러서 "찾았다"가 된다 (m). visibleM 이하 */
  tapM: number;
  /** 후광 크기 배율 0..1. 0이면 후광이 없다 */
  haloScale: number;
  /** 항상 방향 화살표를 보여 주는가 (아니면 도움 버튼으로만) */
  alwaysArrow: boolean;
  /** 섞이는 가짜 반짝이(꽃잎·방울) 개수. 단계 3부터. 렌더링은 후속 작업 */
  decoys: number;
  /** 숨기기 안내 문구. 앱이 막지는 않는다 */
  hint: string;
}

export interface HiddenFriend {
  slot: number;
  characterId: string;
  pos: V3;
  found: boolean;
}

export interface HuntView {
  level: HuntLevel;
  friends: { slot: number; characterId: string; found: boolean }[];
  foundCount: number;
  total: 5;
}

import { StabilityTracker, placementGuidance, yawToward, type HitCandidate } from './placement';

type V3 = [number, number, number];
export type PlacementEvent = 'placement-ready' | 'placement-lost';

export interface Placed {
  pos: V3;
  yaw: number;
}

/**
 * 배치 모드의 상태. Three.js와 무관한 순수 로직이다.
 * 확정 후에는 hit-test 결과로 무대를 움직이지 않으며, 결과가 사라져도 이미 놓은 무대는 유지한다.
 */
export class PlacementFlow {
  private tracker = new StabilityTracker();
  private ready = false;
  private startedAt = 0;
  private _placed: Placed | null = null;
  private _placing = false;

  constructor(private readonly emit: (e: PlacementEvent) => void) {}

  get placing(): boolean {
    return this._placing;
  }
  get placed(): Placed | null {
    return this._placed;
  }

  begin(tMs: number): void {
    this._placing = true;
    this._placed = null;
    this.ready = false;
    this.startedAt = tMs;
    this.tracker.reset();
  }

  /** 다시 놓기: 게임 진행은 그대로 두고 배치 모드로만 돌아간다 */
  restart(tMs: number): void {
    this.begin(tMs);
  }

  onHit(tMs: number, candidate: HitCandidate | null): void {
    if (!this._placing) return;
    this.tracker.push(tMs, candidate);
    const stable = this.tracker.stable() !== null;
    if (stable && !this.ready) {
      this.ready = true;
      this.emit('placement-ready');
    } else if (!stable && this.ready) {
      this.ready = false;
      this.emit('placement-lost');
    }
  }

  /** `여기에 놓기`. 안정 후보가 없으면 null(버튼이 비활성이어야 한다). */
  confirm(cameraPos: V3): Placed | null {
    if (!this._placing) return null;
    const stable = this.tracker.stable();
    if (!stable) return null;
    this._placed = { pos: [...stable.pos] as V3, yaw: yawToward(stable.pos, cameraPos) };
    this._placing = false;
    this.ready = false;
    return this._placed;
  }

  guidance(nowMs: number): 'none' | 'hint' | 'offer-2d' {
    return placementGuidance(nowMs - this.startedAt);
  }
}

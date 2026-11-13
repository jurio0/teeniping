import { GAME_CONFIG } from '../core/config';

type Event = 'lost' | 'recovered' | 'fallback-offer' | 'discontinuity';
export interface PoseSample {
  valid: boolean;
  pos?: [number, number, number];
}

const DISCONTINUITY_M = 0.5;

/**
 * getViewerPose() 결과로 추적 상태를 판정한다. WebXR 표준에 없는 범용 trackingstate 이벤트를 쓰지 않는다.
 * lost: 유효 pose가 500ms 사라짐 / recovered: 복귀 후 500ms 안정 / fallback-offer: 10초 지속 /
 * discontinuity: 한 프레임에 0.5m 초과 이동(실기기에서 튜닝). 각 이벤트는 한 번만 낸다.
 */
export class TrackingMonitor {
  private invalidSince: number | null = null;
  private validSince: number | null = null;
  private lost = false;
  private offered = false;
  private lastPos: [number, number, number] | null = null;

  constructor(private readonly emit: (e: Event) => void) {}

  onFrame(tMs: number, pose: PoseSample): void {
    if (!pose.valid) {
      this.validSince = null;
      this.lastPos = null;
      if (this.invalidSince === null) this.invalidSince = tMs;
      const gone = tMs - this.invalidSince;
      if (!this.lost && gone >= GAME_CONFIG.trackingNoticeMs) {
        this.lost = true;
        this.emit('lost');
      }
      if (this.lost && !this.offered && gone >= GAME_CONFIG.trackingFallbackOfferMs) {
        this.offered = true;
        this.emit('fallback-offer');
      }
      return;
    }

    this.invalidSince = null;
    if (this.lost) {
      if (this.validSince === null) this.validSince = tMs;
      if (tMs - this.validSince >= GAME_CONFIG.trackingRecoveryStableMs) {
        this.lost = false;
        this.offered = false;
        this.validSince = null;
        this.emit('recovered');
      }
      this.lastPos = pose.pos ?? null;
      return;
    }

    if (pose.pos && this.lastPos) {
      const d = Math.hypot(pose.pos[0] - this.lastPos[0], pose.pos[1] - this.lastPos[1], pose.pos[2] - this.lastPos[2]);
      if (d > DISCONTINUITY_M) this.emit('discontinuity');
    }
    this.lastPos = pose.pos ?? null;
  }
}

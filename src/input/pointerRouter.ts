/** 탭으로 인정하는 포인터 이동 한계 (CSS px). 설계서 4.1 */
export const TAP_SLOP_PX = 18;

export interface PointerSample {
  x: number;
  y: number;
}

export const isTap = (down: PointerSample, up: PointerSample): boolean => Math.hypot(up.x - down.x, up.y - down.y) <= TAP_SLOP_PX;

export interface PressHandlers {
  onPress(): void;
  onRelease(): void;
  onCancel(): void;
}

/**
 * 누르기(hold) 상태기계. 한 번의 누름에 대해 release/cancel 중 정확히 하나만 호출한다.
 * pointercancel, lostpointercapture, 탭 숨김, 창 blur는 모두 cancel로 모인다.
 */
export class PressTracker {
  private activePointer: number | null = null;

  constructor(private readonly h: PressHandlers) {}

  get pressed(): boolean {
    return this.activePointer !== null;
  }

  down(pointerId: number): void {
    if (this.activePointer !== null) return;
    this.activePointer = pointerId;
    this.h.onPress();
  }

  up(pointerId: number): void {
    if (this.activePointer !== pointerId) return;
    this.activePointer = null;
    this.h.onRelease();
  }

  /** 시스템이 포인터를 가져가거나 화면이 가려질 때. 다른 포인터의 cancel은 무시한다. */
  cancel(pointerId?: number): void {
    if (this.activePointer === null) return;
    if (pointerId !== undefined && this.activePointer !== pointerId) return;
    this.activePointer = null;
    this.h.onCancel();
  }
}

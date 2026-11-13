export interface HoldOptions {
  targetMs: number;
  /** 짧은 탭 한 번이 최소로 주는 진행 */
  tapMinMs: number;
  /** 한 번의 누름이 기여할 수 있는 최대 */
  maxPerPressMs: number;
}

/**
 * 누적 hold. 떼어도 감소하지 않는다.
 * 한 번의 누름은 max(실제 hold, tapMin) 만 더한다(큰 값만, 중복 가산 없음).
 * cancel은 쌓인 hold만 보존하고 탭 보너스를 주지 않는다.
 * dt 제한(clampDt)은 호출자 책임이다.
 */
export class HoldAccumulator {
  private banked = 0;
  private pressed = false;
  private currentMs = 0;
  private finished = false;

  constructor(private readonly o: HoldOptions) {}

  get progressMs(): number {
    if (this.finished) return this.o.targetMs;
    const live = this.pressed ? Math.min(this.currentMs, this.o.maxPerPressMs) : 0;
    return Math.min(this.o.targetMs, this.banked + live);
  }

  get done(): boolean {
    return this.finished;
  }

  press(): void {
    if (this.finished || this.pressed) return;
    this.pressed = true;
    this.currentMs = 0;
  }

  tick(dtMs: number): void {
    if (this.finished || !this.pressed || dtMs <= 0) return;
    this.currentMs += dtMs;
    this.checkDone();
  }

  release(): void {
    if (this.finished || !this.pressed) return;
    const held = Math.min(this.currentMs, this.o.maxPerPressMs);
    this.banked += Math.max(held, this.o.tapMinMs);
    this.endPress();
    this.checkDone();
  }

  cancel(): void {
    if (this.finished || !this.pressed) return;
    this.banked += Math.min(this.currentMs, this.o.maxPerPressMs);
    this.endPress();
    this.checkDone();
  }

  reset(): void {
    this.banked = 0;
    this.currentMs = 0;
    this.pressed = false;
    this.finished = false;
  }

  private endPress(): void {
    this.pressed = false;
    this.currentMs = 0;
  }

  private checkDone(): void {
    if (this.progressMs >= this.o.targetMs) {
      this.finished = true;
      this.banked = this.o.targetMs;
      this.endPress();
    }
  }
}

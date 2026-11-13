/** 무응답 시간 추적. 지난 임계값의 개수가 stage. 설명·시범·음성·보상 연출 동안은 setCounting(false). */
export class InactivityTracker {
  private elapsed = 0;
  private counting = true;

  constructor(private readonly thresholdsMs: readonly number[]) {}

  get stage(): number {
    let n = 0;
    for (const t of this.thresholdsMs) if (this.elapsed >= t) n++;
    return n;
  }

  tick(dtMs: number): void {
    if (this.counting && dtMs > 0) this.elapsed += dtMs;
  }

  reset(): void {
    this.elapsed = 0;
  }

  setCounting(on: boolean): void {
    this.counting = on;
  }
}

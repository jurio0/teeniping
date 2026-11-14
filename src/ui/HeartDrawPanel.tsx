import { useMemo, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { heartPoints } from '../core/minigames/heartDraw';
import { HEART_DRAW } from '../core/config';
import { useApp, useUi } from '../app/store';

const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

/**
 * 마법 하트 그리기. 점선 하트를 손가락으로 따라 그린다. 틀릴 수 없다(규칙은 core/minigames/heartDraw.ts).
 * 입력은 이 영역의 Pointer Events 한 경로뿐이다(AR dom-overlay에서도 같다). 좌표는 영역 안 0~1로 바꿔 넘기며,
 * 영역 밖으로 나가도 포인터 캡처로 끝까지 받는다.
 */
export function HeartDrawPanel({ epoch }: { epoch: number }) {
  const { controller } = useApp();
  const ui = useUi();
  const view = ui.capture!;
  const areaRef = useRef<HTMLDivElement>(null);
  const active = useRef(false);
  const line = useMemo(() => heartPoints(HEART_DRAW.samples), []);

  const toLocal = (e: ReactPointerEvent): { x: number; y: number } => {
    const r = areaRef.current!.getBoundingClientRect();
    return { x: clamp01((e.clientX - r.left) / (r.width || 1)), y: clamp01((e.clientY - r.top) / (r.height || 1)) };
  };
  const send = (e: ReactPointerEvent, phase: 'start' | 'move' | 'end'): void => {
    const p = toLocal(e);
    controller.draw(p.x, p.y, phase, epoch);
  };

  const covered = view.covered.filter(Boolean).length;
  // 덮인 구간을 이어진 호로 그린다 (끊겨 있으면 여러 개)
  const segments: string[] = [];
  let run: string[] = [];
  const flush = (): void => {
    if (run.length > 0) segments.push(run.join(' '));
    run = [];
  };
  view.covered.forEach((c, i) => {
    const p = line[i]!;
    if (c) run.push(`${run.length === 0 ? 'M' : 'L'}${(p.x * 100).toFixed(2)},${(p.y * 100).toFixed(2)}`);
    else flush();
  });
  flush();
  const outline = `M${line.map((p) => `${(p.x * 100).toFixed(2)},${(p.y * 100).toFixed(2)}`).join(' L')} Z`;

  return (
    <div
      ref={areaRef}
      className={`heart-draw${view.helpStage >= 1 ? ` help-${view.helpStage}` : ''}${view.demo ? ' demo' : ''}${view.drawing ? ' drawing' : ''}${view.done ? ' done' : ''}`}
      data-testid="heart-draw"
      data-covered={covered}
      data-progress={view.progress.toFixed(2)}
      style={{ touchAction: 'none' }}
      aria-label="점선 하트를 손가락으로 따라 그려 줘"
      role="img"
      onPointerDown={(e) => {
        active.current = true;
        try {
          e.currentTarget.setPointerCapture?.(e.pointerId);
        } catch {
          /* 포인터 캡처를 못 해도 그리기는 된다 */
        }
        send(e, 'start');
      }}
      onPointerMove={(e) => {
        if (active.current) send(e, 'move');
      }}
      onPointerUp={(e) => {
        if (!active.current) return;
        active.current = false;
        send(e, 'end');
      }}
      onPointerCancel={(e) => {
        if (!active.current) return;
        active.current = false;
        send(e, 'end');
      }}
    >
      <svg viewBox="0 0 100 100" className="heart-draw-svg" aria-hidden="true">
        <path d={outline} className="heart-outline" data-testid="heart-outline" />
        {segments.map((d, i) => (
          <path key={i} d={d} className="heart-covered" data-testid="heart-covered" />
        ))}
        {view.demo && <circle r="3.2" className="heart-demo-finger" />}
      </svg>
    </div>
  );
}

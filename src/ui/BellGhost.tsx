import { useId } from 'react';
import { bellPath } from './JewelstarPhone';
import type { BellGhost as Ghost } from './useBellDrag';

/** 끌고 다니는 종 복제. 손가락 위쪽에 떠 있고, 그림자 위에서는 빛난다. 입력을 가로채지 않는다 */
export function BellGhost({ ghost }: { ghost: Ghost }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg
      className="bell-ghost"
      data-testid="bell-ghost"
      data-over={ghost.over}
      data-returning={ghost.returning}
      style={{ left: `${ghost.x}px`, top: `${ghost.y}px` }}
      viewBox="20 40 80 60"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${uid}-g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff2b8" />
          <stop offset="0.5" stopColor="#f6c85a" />
          <stop offset="1" stopColor="#d99a2b" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="65" r="2.6" fill={`url(#${uid}-g)`} stroke="#c98a22" strokeWidth="0.8" />
      <path d={bellPath(60, 82)} fill={`url(#${uid}-g)`} stroke="#c98a22" strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx="60" cy="96.5" r="3.6" fill={`url(#${uid}-g)`} stroke="#c98a22" strokeWidth="1" />
    </svg>
  );
}

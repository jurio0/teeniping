import { useUi } from '../app/store';

/** 시야 밖 친구의 방향을 화면 가장자리에 보여 주는 화살표. 글자 힌트 대신 쓴다. */
export function HuntArrow() {
  const a = useUi().hunt?.arrow;
  if (!a || !a.show) return null;
  return (
    <div
      className="hunt-arrow"
      data-testid="hunt-arrow"
      aria-label={`친구가 저쪽에 있어요, ${a.distM.toFixed(1)}미터`}
      style={{ left: a.xPx, top: a.yPx, width: 64, height: 64 }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" style={{ transform: `rotate(${a.rotationDeg}deg)` }}>
        <path d="M4 12h13m0 0-5-5m5 5-5 5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <small className="hunt-arrow-dist">{a.distM.toFixed(1)}m</small>
    </div>
  );
}

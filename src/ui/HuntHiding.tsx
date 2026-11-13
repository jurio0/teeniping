import { useApp, useUi } from '../app/store';

/** 보호자가 친구를 숨기는 화면. 글을 읽는 건 보호자이므로 안내 문장이 있다. */
export function HuntHiding() {
  const { controller } = useApp();
  const ui = useUi();
  const h = ui.hunt;
  if (!h) return null;
  const left = h.totalToHide - h.hiddenCount;
  const resumed = h.totalToHide < 5;

  return (
    <div className="hunt-hiding" data-testid="hunt-hiding">
      <header className="hud-top">
        <button type="button" className="btn hud-btn" data-testid="rest" onClick={() => void controller.quit()}>
          나가기
        </button>
        <p className="badge" data-testid="hide-progress" aria-live="polite">
          숨김 {h.hiddenCount}/{h.totalToHide}
        </p>
      </header>

      <div className="ar-hud hunt-hiding-panel">
        <p className="instruction">아이는 눈을 감아 주세요! 숨길 자리에 고리를 맞추고 눌러 주세요</p>
        <p className="sub">{resumed ? `아직 못 찾은 친구 ${h.totalToHide}마리를 다시 숨겨요. ` : ''}{h.levelHint}</p>
        {h.message && (
          <p className="notice" role="status" data-testid="hide-message">
            {h.message}
          </p>
        )}
        {!h.surfaceReady && !h.message && (
          <p className="notice" role="status">
            바닥이나 탁자를 비춰 주세요
          </p>
        )}
        <button type="button" className="btn btn-primary" data-testid="hide-here" disabled={!h.surfaceReady || left <= 0} onClick={() => controller.hideHere()}>
          여기 숨기기
        </button>
        <div className="row">
          <button type="button" className="btn" data-testid="undo-hide" disabled={h.hiddenCount === 0} onClick={() => controller.undoHide()}>
            되돌리기
          </button>
          <button type="button" className="btn btn-soft" data-testid="begin-seeking" disabled={!h.canStartSeeking} onClick={() => controller.beginSeeking()}>
            찾기 시작
          </button>
        </div>
      </div>
    </div>
  );
}

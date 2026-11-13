import { useEffect, useRef, useState } from 'react';
import { useApp, useUi, guardianConfirm } from '../app/store';
import { FlowerIcon, HeartIcon } from './icons';

export function ModeSelect() {
  const { controller, getOverlayRoot } = useApp();
  const ui = useUi();
  const [needGuardian, setNeedGuardian] = useState(false);
  const [ready, setReady] = useState(false);
  const preload = useRef(false);

  // XR 모듈은 사용자 제스처 전에 미리 읽어 둔다 (제스처 직후 requestSession이 바로 불려야 한다)
  useEffect(() => {
    if (preload.current || !ui.arSupport.supported) return;
    preload.current = true;
    void controller.preloadAR().then(() => setReady(true));
  }, [controller, ui.arSupport.supported]);

  const arOk = ui.arSupport.supported;

  function startAR(): void {
    void controller.chooseMode('ar', getOverlayRoot());
  }

  return (
    <div className="screen" data-testid="mode-select">
      <h1 className="title">어디서 만날까?</h1>
      <div className="mode-cards">
        {needGuardian ? (
          <div className="card" data-testid="guardian-confirm">
            <p className="instruction">보호자가 확인해 주세요</p>
            <p className="sub">주변이 비어 있는 자리에서 제자리로 놀아요.</p>
            <button
              type="button"
              className="btn btn-primary"
              data-testid="guardian-ok"
              onClick={() => {
                guardianConfirm.set();
                setNeedGuardian(false);
                startAR();
              }}
            >
              주변이 비어 있는 자리를 골랐어요
            </button>
            <button type="button" className="btn" onClick={() => setNeedGuardian(false)}>
              뒤로
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              className="mode-card ar"
              data-testid="mode-ar"
              disabled={!arOk || !ready}
              onClick={() => (guardianConfirm.get() ? startAR() : setNeedGuardian(true))}
            >
              <HeartIcon />
              <span>
                우리 집에서 만나기(AR)
                {!arOk && <small>여기서는 그림 정원에서 만날 수 있어!</small>}
              </span>
            </button>
            <button type="button" className="mode-card flat" data-testid="mode-flat" onClick={() => void controller.chooseMode('flat')}>
              <FlowerIcon />
              <span>그림 정원에서 만나기</span>
            </button>
          </>
        )}
      </div>
      {!needGuardian && (
        <button type="button" className="btn" onClick={() => controller.goHome()}>
          뒤로
        </button>
      )}
    </div>
  );
}

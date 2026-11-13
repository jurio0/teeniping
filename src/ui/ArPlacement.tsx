import { useEffect, useState } from 'react';
import { useApp, useUi } from '../app/store';
import { FlowerIcon } from './icons';

/** AR 배치 화면: 카메라 위에 투명 HUD. 안정 후보가 있을 때만 `여기에 놓기`가 켜진다. */
export function ArPlacement() {
  const { controller, audio } = useApp();
  const ui = useUi();
  const [ready, setReady] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    void audio.playCue('place');
    return controller.onARPlacement((e) => {
      if (e === 'placement-ready') setReady(true);
      if (e === 'placement-lost') setReady(false);
    });
  }, [audio, controller]);

  useEffect(() => {
    const t0 = Date.now();
    const id = setInterval(() => setElapsed(Date.now() - t0), 500);
    return () => clearInterval(id);
  }, []);

  const hint = elapsed >= 8000;
  const offer = elapsed >= 15000;

  return (
    <div className="ar-placement" data-testid="ar-placement">
      <header className="hud-top">
        <button type="button" className="btn hud-btn" onClick={() => void controller.quit()}>
          나가기
        </button>
      </header>
      <div className="ar-hud">
        <p className="instruction hud-instruction">
          <FlowerIcon style={{ width: 28, height: 28, color: 'var(--pink)' }} /> 빈 곳에 꽃을 놓아 줘
        </p>
        {hint && <p className="sub ar-hint" data-testid="placement-hint">무늬가 있는 밝은 바닥이나 탁자를 비춰 줘</p>}
        <button type="button" className="btn btn-primary" data-testid="place-here" disabled={!ready} onClick={() => controller.confirmPlacement()}>
          여기에 놓기
        </button>
        <button type="button" className={`btn${offer ? ' btn-soft emphasize' : ''}`} data-testid="to-2d" onClick={() => void controller.switchTo2D()}>
          그림 정원에서 계속
        </button>
      </div>
      {ui.notice === 'tracking' && <p className="notice">친구가 잘 보이게 잠깐 기다려 줘.</p>}
    </div>
  );
}

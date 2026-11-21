import { useApp, useUi } from '../app/store';
import { useFoundFaces } from './useFoundFaces';
import { PhoneDock } from './PhoneDock';

/**
 * 붙잡는 화면. 친구는 AR 월드에서 떠돌고, 아이는 그 친구를 직접 톡톡 누른다(월드 입력 층).
 * 화면에는 글자·숫자 없이 폰의 시간 링과 터치 칸만 있다. 쉬기·도와줘·소리는 찾는 화면과 같은 자리에 있다.
 */
export function CatchHud() {
  const { controller, content } = useApp();
  const ui = useUi();
  const h = ui.hunt;
  const c = h?.catch;
  const faces = useFoundFaces();
  if (!h || !c) return null;
  const epoch = ui.epoch;
  const v = c.view;
  const meter = { needed: v.needed, touches: v.touches, progress: v.totalSeconds > 0 ? v.secondsLeft / v.totalSeconds : 0 };
  const ch = content.characters.find((x) => x.id === ui.lastCaughtId);

  return (
    <div className="hunt-hud catch-hud" data-testid="catch-hud" data-stage={h.encounterStage ?? 'catch'}>
      <div className="hunt-tap-layer" data-testid="hunt-tap-layer" onPointerDown={(e) => controller.tapWorld({ x: e.clientX, y: e.clientY }, epoch)} />
      <header className="hud-top hunt-top">
        <button type="button" className="btn hud-btn" data-testid="rest" onClick={() => void controller.quit()}>
          쉬기
        </button>
        {ui.newFriend && ch && (
          <span className={`new-friend-stamp${ui.save.settings.reducedMotion ? '' : ' animate'}`} data-testid="new-friend-stamp">
            새 친구!
          </span>
        )}
      </header>
      <PhoneDock onHelp={() => controller.help()} phone={{ strength: 0, ringId: h.phone.ringId, faces, meter }} />
    </div>
  );
}

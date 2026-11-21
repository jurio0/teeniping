import { CharacterSprite } from '../render/CharacterSprite';
import { useApp, useUi } from '../app/store';
import { HuntArrow } from './HuntArrow';
import { PhoneDock } from './PhoneDock';
import { BellGhost } from './BellGhost';
import { useBellDrag } from './useBellDrag';
import { useFoundFaces } from './useFoundFaces';

/**
 * 찾는 동안의 화면. 점수·타이머·글자 힌트 없음.
 * 화면 아래의 쥬얼스타폰이 가까운 친구를 종소리로 알려 주고, 아이는 그 종을 끌어다 그림자 위에 놓는다.
 * 월드 입력은 투명한 층이 받고, 버튼 영역은 월드가 받지 않는다.
 */
export function HuntHud() {
  const { controller, content } = useApp();
  const ui = useUi();
  const h = ui.hunt;
  const faces = useFoundFaces();
  const { ghost, dragging, onBellPointerDown } = useBellDrag();
  if (!h) return null;
  const epoch = ui.epoch;

  return (
    <div className="hunt-hud" data-testid="hunt-hud">
      {/* 월드 입력 층: HUD 버튼 아래에 깔린다. 그림자를 직접 눌러도 드러나지 않고 "종을 놓아 봐" 안내만 나온다 */}
      <div
        className="hunt-tap-layer"
        data-testid="hunt-tap-layer"
        onPointerDown={(e) => controller.tapWorld({ x: e.clientX, y: e.clientY }, epoch)}
      />
      <header className="hud-top hunt-top">
        <button type="button" className="btn hud-btn" data-testid="rest" onClick={() => void controller.quit()}>
          쉬기
        </button>
        <div className="hunt-slots" aria-label={`친구 ${h.foundCount}마리를 찾았어요`}>
          {h.slots.map((id, i) => {
            const ch = id ? content.characters.find((c) => c.id === id) : null;
            const a = ch ? (content.appearances.find((x) => x.id === (ui.save.friends[ch.id]?.activeAppearanceId ?? ch.primaryAppearanceId)) ?? null) : null;
            return (
              <span key={i} className={`hunt-slot${ch ? ' found' : ''}`} data-testid={`hud-slot-${i}`} data-photo={a?.renderStyle === 'card'}>
                {ch ? <CharacterSprite appearance={a} nameKo={ch.nameKo} heightPx={36} /> : '?'}
              </span>
            );
          })}
        </div>
      </header>

      <HuntArrow />

      {h.message && (h.feedback === 'too-far' || h.message.includes('종')) && (
        <p className="hunt-nudge" role="status" data-testid="hunt-nudge">
          {h.message}
        </p>
      )}

      <PhoneDock
        onHelp={() => controller.requestHuntHelp()}
        phone={{ strength: h.phone.strength, ringId: h.phone.ringId, faces, draggingBell: dragging, onBellPointerDown }}
      />
      {ghost && <BellGhost ghost={ghost} />}
    </div>
  );
}

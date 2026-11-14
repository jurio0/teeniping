import { CharacterSprite } from '../render/CharacterSprite';
import { useApp, useUi } from '../app/store';
import { HuntArrow } from './HuntArrow';
import { SpeakerIcon } from './icons';

/**
 * 찾는 동안의 화면. 점수·타이머·글자 힌트 없음.
 * 상단 5칸: 찾은 친구는 얼굴, 못 찾은 칸은 `?`. 월드 입력은 투명한 층이 받고, 버튼 영역은 월드가 받지 않는다.
 */
export function HuntHud() {
  const { controller, content } = useApp();
  const ui = useUi();
  const h = ui.hunt;
  if (!h) return null;
  const epoch = ui.epoch;

  return (
    <div className="hunt-hud" data-testid="hunt-hud">
      {/* 월드 입력 층: HUD 버튼 아래에 깔리고, 버튼이 있는 곳은 blockers로 월드 입력을 받지 않는다 */}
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

      {h.message && h.feedback === 'too-far' && (
        <p className="hunt-nudge" role="status" data-testid="hunt-nudge">
          {h.message}
        </p>
      )}

      <footer className="hunt-bottom">
        <button type="button" className="btn btn-soft hud-btn" data-testid="help" onClick={() => controller.requestHuntHelp()}>
          도와줘
        </button>
        <button
          type="button"
          className="btn hud-btn hunt-sound"
          data-testid="sound"
          aria-label={ui.save.settings.sound ? '소리 끄기' : '소리 켜기'}
          aria-pressed={!ui.save.settings.sound}
          onClick={() => void controller.saveSettings({ sound: !ui.save.settings.sound, voice: !ui.save.settings.sound })}
        >
          <SpeakerIcon muted={!ui.save.settings.sound} />
        </button>

      </footer>
    </div>
  );
}

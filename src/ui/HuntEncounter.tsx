import { CharacterSprite } from '../render/CharacterSprite';
import { CUES } from '../audio/cues';
import { useApp, useUi } from '../app/store';
import { RequestPanel } from './Encounter';
import { HeartDrawPanel } from './HeartDrawPanel';

/**
 * 친구를 찾은 뒤의 놀이. 친구는 월드의 숨은 자리에 그대로 서 있고(AR 장면),
 * 이 화면은 위쪽에 큰 초상을 보여 주어 아이가 몇 m 떨어져 있어도 누구와 노는지 크게 보게 한다.
 * 부탁 놀이와 하트 캐치는 기존 패널을 그대로 쓴다.
 */
export function HuntEncounter() {
  const { controller, content, audio } = useApp();
  const ui = useUi();
  const h = ui.hunt;
  const plan = ui.plan;
  if (!h || !plan) return null;

  const stage = h.encounterStage ?? 'request';
  const run = ui.save.activeRun;
  const slotIdx = run?.slots.findIndex((s) => s.characterId === ui.lastCaughtId) ?? -1;
  const characterId = ui.lastCaughtId ?? (slotIdx >= 0 ? run!.slots[slotIdx]!.characterId : null);
  const ch = content.characters.find((c) => c.id === characterId);
  const a = ch ? (content.appearances.find((x) => x.id === (ui.save.friends[ch.id]?.activeAppearanceId ?? ch.primaryAppearanceId)) ?? null) : null;
  const cue = stage === 'capture' ? 'capture' : plan.miniGameId;

  return (
    <div className="hunt-encounter" data-testid="hunt-encounter" data-stage={stage}>
      <header className="hud-top">
        <button type="button" className="btn hud-btn" data-testid="rest" onClick={() => void controller.quit()}>
          쉬기
        </button>
        <p className="badge">{ch?.nameKo}</p>
      </header>

      <div className={`hunt-portrait${ui.save.settings.reducedMotion ? '' : ' pop-in'}`} data-testid="hunt-portrait">
        {ch && <CharacterSprite appearance={a} nameKo={ch.nameKo} heightPx={150} />}
        {ui.newFriend && (
          <span className={`new-friend-stamp${ui.save.settings.reducedMotion ? '' : ' animate'}`} data-testid="new-friend-stamp">
            새 친구!
          </span>
        )}
      </div>

      <p className="instruction hud-instruction" data-testid="instruction" role="status">
        {CUES[cue]}
      </p>

      <div className="hud-bottom" key={ui.epoch}>
        {stage === 'request' && ui.mini !== null && <RequestPanel kind={plan.miniGameId} view={ui.mini} epoch={ui.epoch} demo={plan.demo} />}
        {stage === 'capture' && ui.capture && <HeartDrawPanel epoch={ui.epoch} />}
        <div className="row hud-help">
          <button type="button" className="btn" data-testid="listen-again" onClick={() => void audio.playCue(cue)}>
            다시 듣기
          </button>
          <button type="button" className="btn btn-soft" data-testid="help" onClick={() => controller.help()}>
            도와줘
          </button>
        </div>
      </div>
    </div>
  );
}

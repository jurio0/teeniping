import { CharacterSprite } from '../render/CharacterSprite';
import { useApp, useUi } from '../app/store';

export function FriendCard() {
  const { controller, content, audio } = useApp();
  const ui = useUi();
  const id = ui.lastCaughtId;
  const ch = content.characters.find((c) => c.id === id);
  if (!ch) return null;
  const appearance = content.appearances.find((a) => a.id === (ui.save.friends[ch.id]?.activeAppearanceId ?? ch.primaryAppearanceId)) ?? null;
  const points = ui.save.friends[ch.id]?.friendshipPoints ?? 1;
  const run = ui.save.activeRun;
  const remaining = run ? 3 - run.completedSlots.length : 0;

  return (
    <div className="screen" data-testid="friend-card">
      <div className="card friend-card center">
        {ui.newFriend ? <span className="badge" data-testid="new-badge">새 친구!</span> : <span className="sub">또 만나서 반가워!</span>}
        <CharacterSprite appearance={appearance} nameKo={ch.nameKo} heightPx={190} />
        <p className="friend-name">{ch.nameKo}</p>
        <button type="button" className="btn" aria-label={`${ch.nameKo} 이름 다시 듣기`} onClick={() => void audio.playCue(ch.nameCueId)}>
          다시 듣기
        </button>
        <p className="sub" aria-label={`친밀도 꽃 ${Math.min(3, [1, 3, 6].filter((t) => points >= t).length)}개`}>
          {'꽃 '.repeat([1, 3, 6].filter((t) => points >= t).length).trim()}
        </p>
      </div>
      {ui.notice === 'rest' && (
        <div className="card" data-testid="rest-card">
          <p className="instruction">친구들과 정원에서 쉴까?</p>
          <div className="row" style={{ marginTop: 12 }}>
            <button type="button" className="btn" onClick={() => { controller.dismissNotice(); void controller.nextFriend(); }}>
              이 친구까지만
            </button>
            <button type="button" className="btn btn-soft" data-testid="rest-garden" onClick={() => void controller.quit().then(() => controller.openGarden())}>
              정원으로
            </button>
          </div>
        </div>
      )}
      <div className="spacer" />
      <button type="button" className="btn btn-primary" data-testid="primary-action" onClick={() => void controller.nextFriend()}>
        {remaining > 0 ? '다음 친구' : '모험 마치기'}
      </button>
    </div>
  );
}

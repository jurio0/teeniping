import { CharacterSprite } from '../render/CharacterSprite';
import { collectionProgress } from '../core/collection';
import { useApp, useUi } from '../app/store';

/**
 * 도감. 7기 19마리 칸. 만난 친구는 그림과 이름, 못 만난 친구는 실루엣과 `?` (이름은 보이지 않는다).
 * 다 만나면 "도감 완성!". 아이는 글을 못 읽을 수 있으므로 숫자와 그림이 주(主)다.
 */
export function Collection() {
  const { controller, content } = useApp();
  const ui = useUi();
  const p = collectionProgress(content, ui.save);
  const complete = p.met === p.total;

  return (
    <div className="screen collection-screen" data-testid="collection">
      <header className="hud-top">
        <button type="button" className="btn hud-btn" data-testid="close-collection" onClick={() => controller.closeCollection()}>
          돌아가기
        </button>
        <p className="badge" data-testid="collection-count" aria-live="polite">
          {p.met}/{p.total}
        </p>
      </header>
      <h1 className="title">티니핑 도감</h1>
      {complete && (
        <p className="instruction collection-complete" data-testid="collection-complete" role="status">
          도감 완성! 모두 친구가 되었어요
        </p>
      )}
      <div className="dex-grid" data-testid="collection-grid">
        {p.entries.map((e) => {
          const ch = content.characters.find((c) => c.id === e.characterId)!;
          const a = content.appearances.find((x) => x.id === (ui.save.friends[ch.id]?.activeAppearanceId ?? ch.primaryAppearanceId)) ?? null;
          return (
            <div
              key={ch.id}
              className={`dex-cell${e.met ? '' : ' silhouette'}`}
              data-testid={`dex-${ch.id}`}
              data-met={e.met}
              role="img"
              aria-label={e.met ? ch.nameKo : '아직 못 만난 친구'}
            >
              {e.met ? (
                <>
                  <CharacterSprite appearance={a} nameKo={ch.nameKo} heightPx={64} />
                  <span className="dex-name">{ch.nameKo}</span>
                </>
              ) : (
                <>
                  <span className="dex-shadow" aria-hidden="true">
                    {a && <img src={a.assetUrl} alt="" draggable={false} style={{ height: 64, width: 'auto' }} />}
                  </span>
                  <span className="dex-name">?</span>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

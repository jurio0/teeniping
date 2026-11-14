import { CharacterSprite } from '../render/CharacterSprite';
import { collectionProgress } from '../core/collection';
import { useApp, useUi } from '../app/store';

/** 5마리를 모두 찾은 뒤. AR을 끝내기 전의 짧은 축하 화면(2D 카드). 다음 판을 자동으로 시작하지 않는다. */
export function HuntComplete() {
  const { controller, content } = useApp();
  const ui = useUi();
  const level = ui.save.huntLevel;
  const run = ui.save.activeRun;
  const ids = [...new Set((run?.kind === 'hunt' ? run.slots : []).map((s) => s.characterId))];
  const dex = collectionProgress(content, ui.save);
  const reduced = ui.save.settings.reducedMotion;

  return (
    <div className="screen" data-testid="hunt-complete">
      <h1 className="title">다 찾았다!</h1>
      <p className="badge complete-dex" data-testid="complete-dex" aria-live="polite">
        도감 {dex.met}/{dex.total}
      </p>
      <div className="complete-stage">
        <div className="friends-row">
          {ids.map((id, i) => {
            const ch = content.characters.find((c) => c.id === id)!;
            const a = content.appearances.find((x) => x.id === (ui.save.friends[id]?.activeAppearanceId ?? ch.primaryAppearanceId)) ?? null;
            // 5마리가 차례로 뛰어나온다(움직임 줄이기이면 지연 없이 한꺼번에)
            return <CharacterSprite key={id} appearance={a} nameKo={ch.nameKo} heightPx={96} className={reduced ? '' : 'pop-in'} delayMs={reduced ? undefined : i * 120} />;
          })}
        </div>
      </div>
      <div className="spacer" />
      <button
        type="button"
        className="btn btn-primary"
        data-testid="next-level"
        onClick={() => void (level < 4 ? controller.nextHuntLevel() : Promise.resolve()).then(() => controller.finishHunt())}
      >
        {level < 4 ? '다음 단계' : '한 번 더'}
      </button>
      <button type="button" className="btn" data-testid="to-garden" onClick={() => void controller.finishHunt()}>
        정원에서 쉬기
      </button>
    </div>
  );
}

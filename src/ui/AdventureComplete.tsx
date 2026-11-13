import { CharacterSprite } from '../render/CharacterSprite';
import { buildStage } from '../render/StageBuilder';
import { useApp, useUi } from '../app/store';

export function AdventureComplete() {
  const { controller, content } = useApp();
  const ui = useUi();
  const run = ui.save.activeRun;
  const episode = content.episodes.find((e) => e.id === run?.episodeId);
  const stage = episode ? buildStage({ episodeId: episode.id, variantId: 'flower-garden', phase: 'card', completedEpisodeIds: ui.save.completedEpisodeIds, finishing: true }, content) : null;
  const friendIds = [...new Set(run?.slots.map((s) => s.characterId) ?? [])];
  const first = !!run && run.kind === 'story' && !ui.save.completedEpisodeIds.includes(run.episodeId ?? '');

  return (
    <div className="screen" data-testid="adventure-complete">
      <h1 className="title">{episode?.titleKo ?? '모험 완료'}</h1>
      <div className="complete-stage">
        {stage?.changes.map((c) => (
          <span className="change" key={c}>{c}</span>
        ))}
        <div className="friends-row" style={{ marginTop: 12 }}>
          {friendIds.map((id) => {
            const ch = content.characters.find((c) => c.id === id)!;
            const a = content.appearances.find((x) => x.id === (ui.save.friends[id]?.activeAppearanceId ?? ch.primaryAppearanceId)) ?? null;
            return <CharacterSprite key={id} appearance={a} nameKo={ch.nameKo} heightPx={96} />;
          })}
        </div>
      </div>
      <div className="spacer" />
      <button type="button" className="btn btn-primary" data-testid="primary-action" onClick={() => void controller.finishAdventure()}>
        {first ? '선물 고르기' : '정원으로'}
      </button>
    </div>
  );
}

import { useApp, useUi } from '../app/store';
import { FlowerIcon } from './icons';

export function AdventureSelect() {
  const { controller, content } = useApp();
  const ui = useUi();
  const episode = content.episodes.find((e) => e.id === ui.episodeId) ?? content.episodes[0]!;
  const world = content.worlds.find((w) => w.id === episode.worldId)!;
  const done = ui.save.completedEpisodeIds.includes(episode.id);

  return (
    <div className="screen" data-testid="adventure-select">
      <h1 className="title">{world.nameKo}</h1>
      <div className="card adventure-card" data-testid="episode-card">
        <div className="progress-flowers" aria-label="이번 모험의 친구 세 명">
          {[0, 1, 2].map((i) => (
            <FlowerIcon key={i} data-done={done} />
          ))}
        </div>
        <h2 className="episode-title">{episode.titleKo}</h2>
        <p className="episode-intro">{episode.introKo}</p>
      </div>
      <div className="spacer" />
      <button type="button" className="btn btn-primary" data-testid="primary-action" onClick={() => void controller.confirmAdventure(episode.id)}>
        시작
      </button>
      <button type="button" className="btn" onClick={() => controller.goHome()}>
        뒤로
      </button>
    </div>
  );
}

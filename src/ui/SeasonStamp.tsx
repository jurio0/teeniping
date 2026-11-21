import { SEASON_NAME_KO, type SeasonId } from '../content/roster';
import { SEASON_STYLE } from '../core/phoneStyle';
import { HeartIcon, StarIcon } from './icons';

/**
 * 한 시즌의 친구를 모두 만났을 때의 도장. 새 폰 꾸미기가 열렸다는 뜻이다.
 * 입력을 막지 않는다(pointer-events: none). 다음 만남이 시작되면 컨트롤러가 거둔다.
 */
export function SeasonStamp({ season, reducedMotion }: { season: SeasonId; reducedMotion: boolean }) {
  const name = SEASON_NAME_KO[season];
  const reward = SEASON_STYLE[season];
  return (
    <div
      className={`season-stamp${reducedMotion ? '' : ' animate'}`}
      data-testid="season-stamp"
      data-season={season}
      data-reward={`${reward.kind}:${reward.id}`}
      role="status"
      aria-label={`${name} 친구를 모두 만났어요! 폰 꾸미기가 열렸어요`}
    >
      <StarIcon className="season-stamp-star" />
      <span className="season-stamp-name">{name}</span>
      <span className="season-stamp-sub">
        <HeartIcon className="season-stamp-heart" /> 완성!
      </span>
    </div>
  );
}

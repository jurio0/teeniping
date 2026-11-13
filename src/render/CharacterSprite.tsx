import { useState } from 'react';
import type { AppearanceDef } from '../core/types';
import { HeartIcon } from '../ui/icons';

interface Props {
  appearance: AppearanceDef | null;
  nameKo: string;
  heightPx?: number;
  className?: string;
}

/**
 * 카드/도감 등 React 화면용 캐릭터 그림. 이미지가 없거나 실패해도 이름 있는 마법 카드로 대신해
 * 친구 획득을 막지 않는다. FlatScene과 같은 규칙이다.
 */
export function CharacterSprite({ appearance, nameKo, heightPx = 160, className }: Props) {
  const [failed, setFailed] = useState(false);
  const asCard = !appearance || failed || appearance.renderStyle === 'card';
  const img =
    appearance && !failed ? (
      <img
        src={appearance.assetUrl}
        alt={nameKo}
        draggable={false}
        onError={() => setFailed(true)}
        style={{ height: heightPx, width: 'auto', aspectRatio: `${appearance.width} / ${appearance.height}` }}
      />
    ) : null;

  if (!asCard) return <span className={className}>{img}</span>;
  return (
    <span className={`magic-card ${className ?? ''}`} role="img" aria-label={nameKo} data-testid="magic-card">
      {img ?? <HeartIcon className="magic-card-heart" />}
      <span className="magic-card-name">{nameKo}</span>
    </span>
  );
}

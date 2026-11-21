import { useState } from 'react';
import type { AppearanceDef } from '../core/types';
import { HeartIcon } from '../ui/icons';

interface Props {
  appearance: AppearanceDef | null;
  nameKo: string;
  heightPx?: number;
  className?: string;
  /** 등장 애니메이션 시작을 늦춘다(ms). 순차 등장용 */
  delayMs?: number;
  /** 화면 밖의 많은 칸(도감)용: 이미지를 지연 로딩·비동기 디코딩한다 */
  lazy?: boolean;
}

/**
 * 카드/도감 등 React 화면용 캐릭터 그림. 이미지가 없거나 실패해도 이름 있는 마법 카드로 대신해
 * 친구 획득을 막지 않는다. FlatScene과 같은 규칙이다.
 */
export function CharacterSprite({ appearance, nameKo, heightPx = 160, className, delayMs, lazy = false }: Props) {
  const delay = delayMs === undefined ? undefined : { animationDelay: `${delayMs / 1000}s` };
  const [failed, setFailed] = useState(false);
  const loaded = !!appearance && !failed;
  // 투명 배경이 없는 사각 사진(뮤즈핑·디바핑 등)은 원본을 건드리지 않고 정사각 "사진 카드"로 보여 준다.
  // 그림이 없거나 읽지 못하면 이름 있는 마법 카드로 대신한다.
  const photo = loaded && appearance.renderStyle === 'card';
  const img = loaded ? (
    <img
      src={appearance.assetUrl}
      alt={nameKo}
      draggable={false}
      {...(lazy ? { loading: 'lazy' as const, decoding: 'async' as const } : {})}
      onError={() => setFailed(true)}
      style={photo ? undefined : { height: heightPx, width: 'auto', aspectRatio: `${appearance.width} / ${appearance.height}` }}
    />
  ) : null;

  if (loaded && !photo) return <span className={className} style={delay}>{img}</span>;
  if (photo) {
    return (
      <span className={`photo-card ${className ?? ''}`} data-testid="photo-card" style={{ width: heightPx, height: heightPx, ...delay }}>
        {img}
      </span>
    );
  }
  return (
    <span className={`magic-card ${className ?? ''}`} role="img" aria-label={nameKo} data-testid="magic-card" style={delay}>
      <HeartIcon className="magic-card-heart" />
      <span className="magic-card-name">{nameKo}</span>
    </span>
  );
}

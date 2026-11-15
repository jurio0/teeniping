import { useState } from 'react';
import { useApp, useUi } from '../app/store';
import { DecorationArt } from './decorationArt';

const STICKER_LABEL: Record<string, string> = { 'sticker-star': '별 스티커', 'sticker-heart': '하트 스티커', 'sticker-flower': '꽃 스티커' };

export function RewardChoice() {
  const { controller, content } = useApp();
  const ui = useUi();
  const [picked, setPicked] = useState<string | null>(null);
  const pending = ui.save.pendingReward;
  if (!pending) return null;

  const isSticker = pending.kind === 'sticker';
  const redemption = pending.kind === 'petal-redemption';
  const label = (id: string): string => (isSticker ? (STICKER_LABEL[id] ?? id) : (content.decorations.find((d) => d.id === id)?.nameKo ?? id));

  return (
    <div className="screen" data-testid="reward-choice">
      <h1 className="title">{redemption ? '꽃잎으로 고르기' : '선물을 골라 봐'}</h1>
      <div className={`reward-grid${!redemption && pending.candidateIds.length <= 2 ? ' big' : ''}`}>
        {pending.candidateIds.map((id) => {
          return (
            <button
              key={id}
              type="button"
              className="reward-option"
              data-testid={`reward-option-${id}`}
              aria-pressed={picked === id}
              onClick={() => setPicked(id)}
            >
              <DecorationArt id={id} size={pending.candidateIds.length > 3 ? 64 : 88} animate={!ui.save.settings.reducedMotion} />
              <span>{label(id)}</span>
            </button>
          );
        })}
      </div>
      <div className="spacer" />
      <button
        type="button"
        className="btn btn-primary"
        data-testid="confirm-reward"
        disabled={!picked}
        onClick={() => picked && void controller.pickReward(picked).then(() => setPicked(null))}
      >
        이걸로 할래
      </button>
      {redemption && (
        <button type="button" className="btn" data-testid="cancel-reward" onClick={() => void controller.cancelReward()}>
          나중에 고르기
        </button>
      )}
    </div>
  );
}

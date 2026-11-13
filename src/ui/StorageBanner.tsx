import { useApp, useUi } from '../app/store';

/**
 * 저장소 문제를 놀이 화면이 아닌 곳에서도 보여 주는 얇은 배너.
 * 아이 화면에는 기술 용어를 쓰지 않고, 보호자를 부르는 문구와 다시 저장 버튼만 둔다.
 * 놀이 중에는 방해하지 않도록 숨기고(일시정지 화면이 대신 안내), 보호자 설정에서 자세히 본다.
 */
export function StorageBanner({ onParent }: { onParent: () => void }) {
  const { controller } = useApp();
  const ui = useUi();
  const issue = ui.storageIssue;
  const playing = ['FIND', 'REQUEST', 'CAPTURE', 'PAUSED', 'AR_PLACEMENT', 'INTRO'].includes(ui.app.phase);
  if (!issue || playing) return null;
  if (issue === 'unavailable' && ui.app.phase !== 'HOME') return null;

  const text =
    issue === 'save-failed'
      ? '친구를 기억할 시간이 필요해.'
      : issue === 'corrupt'
        ? '기록을 읽지 못했어요. 보호자에게 알려 주세요.'
        : issue === 'read-only'
          ? '다른 창에서 놀고 있어요.'
          : '이 기기에서는 기록을 남길 수 없어요. 놀이는 계속할 수 있어요.';

  return (
    <div className="storage-banner notice" role="status" data-testid="storage-banner" data-issue={issue}>
      <span>{text}</span>
      {issue === 'save-failed' && (
        <button type="button" className="btn btn-soft" data-testid="retry-save-banner" onClick={() => void controller.retrySave()}>
          다시 저장
        </button>
      )}
      {(issue === 'corrupt' || issue === 'save-failed') && (
        <button type="button" className="btn" data-testid="open-parent-banner" onClick={onParent}>
          보호자
        </button>
      )}
    </div>
  );
}

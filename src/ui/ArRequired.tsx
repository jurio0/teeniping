import { useApp } from '../app/store';

/**
 * AR을 쓸 수 없을 때(미지원, 권한 거부, 세션 실패)의 안내. 아이 화면에는 기술 용어를 쓰지 않는다.
 * 정원 꾸미기는 AR 없이도 쓸 수 있어 막다른 화면이 되지 않는다. 이유는 보호자 설정의 기기 상태에서 본다.
 */
export function ArRequired({ retry = false, onRetry }: { retry?: boolean; onRetry?: () => void }) {
  const { controller } = useApp();
  return (
    <div className="screen center" data-testid="ar-required">
      <h1 className="title">AR이 되는 기기에서 열어 주세요</h1>
      <p className="instruction">숨바꼭질은 방 안을 걸어 다니며 친구를 찾는 놀이예요.</p>
      <div className="spacer" />
      {retry && (
        <button type="button" className="btn btn-primary" data-testid="retry-ar" onClick={onRetry}>
          다시 해 보기
        </button>
      )}
      <button type="button" className={`btn${retry ? '' : ' btn-primary'}`} data-testid="open-garden" onClick={() => controller.openGarden()}>
        정원 꾸미기
      </button>
      <button type="button" className="btn" data-testid="back-home" onClick={() => controller.goHome()}>
        뒤로
      </button>
    </div>
  );
}

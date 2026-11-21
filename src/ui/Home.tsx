import { useEffect, useRef, useState } from 'react';
import { guardianConfirm } from '../app/store';
import { ArRequired } from './ArRequired';
import { CharacterSprite } from '../render/CharacterSprite';
import { useApp, useUi } from '../app/store';
import { GearIcon } from './icons';

const HOLD_MS = 2000;
const HINT_MS = 2000;

/**
 * 보호자 메뉴 진입: 톱니 버튼을 2초 동안 누른다. 실수 방지용이며 인증/보안 기능이 아니다.
 * 짧게 눌렀을 때 아무 반응이 없으면 "고장 난 버튼"처럼 보이므로 두 가지를 보여 준다:
 * 누르는 동안 차오르는 진행 링, 그리고 일찍 떼면 "꾹 눌러 주세요" 안내.
 */
export function GearButton({ onOpen }: { onOpen: () => void }) {
  const [holding, setHolding] = useState(false);
  const [hint, setHint] = useState(false);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopHold = (): boolean => {
    const was = holdTimer.current !== null;
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
    setHolding(false);
    return was;
  };
  const clearHint = (): void => {
    if (hintTimer.current) clearTimeout(hintTimer.current);
    hintTimer.current = null;
    setHint(false);
  };
  const showHint = (): void => {
    clearHint(); // 겹쳐 쌓이지 않게 하나만 둔다
    setHint(true);
    hintTimer.current = setTimeout(() => {
      hintTimer.current = null;
      setHint(false);
    }, HINT_MS);
  };
  /** 2초가 차기 전에 끝난 누름(뗌·벗어남·취소)이면 안내를 보인다 */
  const cancel = (): void => {
    if (stopHold()) showHint();
  };
  useEffect(
    () => () => {
      if (holdTimer.current) clearTimeout(holdTimer.current);
      if (hintTimer.current) clearTimeout(hintTimer.current);
    },
    [],
  );

  return (
    <>
      <button
        type="button"
        className="gear-btn"
        aria-label="보호자 설정 (2초 동안 누르기)"
        data-testid="gear"
        data-holding={holding}
        onPointerDown={() => {
          clearHint();
          stopHold();
          setHolding(true);
          holdTimer.current = setTimeout(() => {
            holdTimer.current = null;
            setHolding(false);
            onOpen();
          }, HOLD_MS);
        }}
        onPointerUp={cancel}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onKeyDown={(e) => {
          // 키보드 사용자는 Enter 한 번이면 열린다 (접근성)
          if (e.key === 'Enter') onOpen();
        }}
      >
        <GearIcon />
        {holding && (
          <svg className="gear-ring" viewBox="0 0 40 40" data-testid="gear-progress" aria-hidden="true">
            <circle cx="20" cy="20" r="17" className="gear-ring-track" />
            <circle cx="20" cy="20" r="17" className="gear-ring-fill" />
          </svg>
        )}
      </button>
      {hint && (
        <p className="gear-hint" role="status" data-testid="gear-hint">
          꾹 눌러 주세요 (2초)
        </p>
      )}
    </>
  );
}

export function Home({ onParent }: { onParent: () => void }) {
  const { controller, content, getOverlayRoot } = useApp();
  const ui = useUi();
  const first = Object.keys(ui.save.friends).length === 0 && !ui.canResume;
  const hachu = content.appearances.find((a) => a.id === 'hachuping-s7') ?? null;
  const placed = ui.save.garden.friendSlots.filter((f): f is string => !!f);
  const [step, setStep] = useState<'home' | 'guardian' | 'unavailable'>('home');

  /** AR을 쓸 수 없으면 안내로, 되면 (최초 1회) 보호자 확인을 거쳐 AR 세션을 연다. 세션은 사용자 클릭 안에서 요청한다. */
  function start(): void {
    if (!ui.arSupport.supported) return setStep('unavailable');
    if (!guardianConfirm.get()) return setStep('guardian');
    void begin();
  }
  async function begin(): Promise<void> {
    await controller.startHuntRound(getOverlayRoot());
    if (controller.getState().huntStartFailed) setStep('unavailable');
  }

  // 누른 직후 눈에 보이는 반응: AR을 여는 동안 안내를 보여 주고 버튼을 없앤다
  if (ui.huntStarting) {
    return (
      <div className="screen center" data-testid="ar-opening" role="status">
        <h1 className="title">AR을 여는 중이에요</h1>
        <p className="instruction">카메라 사용을 물어보면 허용해 주세요</p>
      </div>
    );
  }
  if (step === 'unavailable' || ui.huntStartFailed) {
    return <ArRequired retry={ui.arSupport.supported} onRetry={() => void begin()} />;
  }
  if (step === 'guardian') {
    return (
      <div className="screen" data-testid="guardian-confirm">
        <h1 className="title">보호자가 확인해 주세요</h1>
        <p className="instruction">주변이 비어 있는 자리에서 놀아요. 아이와 함께 방 안을 걸어 다녀요.</p>
        <div className="spacer" />
        <button
          type="button"
          className="btn btn-primary"
          data-testid="guardian-ok"
          onClick={() => {
            guardianConfirm.set();
            setStep('home');
            void begin();
          }}
        >
          주변이 비어 있는 자리를 골랐어요
        </button>
        <button type="button" className="btn" data-testid="guardian-back" onClick={() => setStep('home')}>
          뒤로
        </button>
      </div>
    );
  }

  return (
    <div className="screen" data-testid="home">
      <GearButton onOpen={onParent} />
      <h1 className="title">티니핑 반짝 정원</h1>
      <div className="home-hero">
        {first ? (
          <CharacterSprite appearance={hachu} nameKo="하츄핑" heightPx={180} />
        ) : (
          <div className="garden-preview" aria-label="내 정원">
            {placed.length === 0 && <p className="sub">정원에서 친구를 기다려요</p>}
            {placed.map((id) => {
              const ch = content.characters.find((c) => c.id === id)!;
              const a = content.appearances.find((x) => x.id === (ui.save.friends[id]?.activeAppearanceId ?? ch.primaryAppearanceId)) ?? null;
              return <CharacterSprite key={id} appearance={a} nameKo={ch.nameKo} heightPx={110} />;
            })}
          </div>
        )}
      </div>
      <div className="stack" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <button type="button" className="btn btn-primary" data-testid="primary-action" onClick={start}>
          {ui.canResume ? '이어서 놀기' : '숨바꼭질 하자'}
        </button>
        {!first && (
          <div className="row">
            <button type="button" className="btn" data-testid="open-collection" onClick={() => controller.openCollection()}>
              도감
            </button>
            <button type="button" className="btn" data-testid="open-garden" onClick={() => controller.openGarden()}>
              꾸미기
            </button>
          </div>
        )}
        {!first && (
          <button type="button" className="btn btn-soft" data-testid="open-phone-style" onClick={() => controller.openPhoneStyle()}>
            폰 꾸미기
          </button>
        )}
      </div>
    </div>
  );
}

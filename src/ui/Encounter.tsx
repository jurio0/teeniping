import { useRef } from 'react';
import type { ReactNode } from 'react';
import type { BloomView } from '../core/minigames/bloom';
import type { CaptureView } from '../core/minigames/capture';
import type { BubblesView } from '../core/minigames/bubbles';
import type { EchoView } from '../core/minigames/echo';
import type { GiftView } from '../core/minigames/gift';
import type { Shape } from '../core/types';
import { useApp, useUi } from '../app/store';
import { DropIcon, FlowerIcon, HeartIcon, ShapeIcon } from './icons';
import { usePress } from './usePress';

const SHAPE_NAME: Record<Shape, string> = { heart: '하트', star: '별', flower: '꽃', note: '음표' };

export function RequestPanel({ kind, view, epoch, demo }: { kind: string; view: unknown; epoch: number; demo: boolean }) {
  switch (kind) {
    case 'gift':
      return <GiftPanel view={view as GiftView} epoch={epoch} />;
    case 'bubbles':
      return <BubblesPanel view={view as BubblesView} epoch={epoch} />;
    case 'bloom':
      return <BloomPanel view={view as BloomView} epoch={epoch} demo={demo} />;
    case 'echo':
      return <EchoPanel view={view as EchoView} epoch={epoch} />;
    default:
      return null;
  }
}

function OptionButton({ shape, onChoose, enlarged, hint, disabled, children }: { shape: Shape; onChoose: () => void; enlarged?: boolean; hint?: boolean; disabled?: boolean; children?: ReactNode }) {
  return (
    <button
      type="button"
      className={`option${enlarged ? ' enlarged' : ''}${hint ? ' hint' : ''}`}
      data-testid={`option-${shape}`}
      aria-label={SHAPE_NAME[shape]}
      disabled={disabled}
      onClick={onChoose}
    >
      <ShapeIcon shape={shape} />
      {children}
    </button>
  );
}

function GiftPanel({ view, epoch }: { view: GiftView; epoch: number }) {
  const { controller } = useApp();
  const request = view.requests[view.index]!;
  return (
    <div className="gift-panel" data-testid="gift">
      <div className={`speech${view.pulse ? ' pulse' : ''}`} aria-label={`${SHAPE_NAME[request]} 선물을 찾아요`} data-testid="speech">
        <ShapeIcon shape={request} />
      </div>
      {view.prompt && <p className="sub">{view.prompt}</p>}
      <div className="options">
        {view.options.map((o) => (
          <OptionButton
            key={o.id}
            shape={o.id}
            hint={view.hintTarget === o.id || (view.demoing && o.id === request)}
            disabled={view.demoing}
            onChoose={() => controller.act({ type: 'choose', optionId: o.id }, epoch)}
          />
        ))}
      </div>
    </div>
  );
}

function EchoPanel({ view, epoch }: { view: EchoView; epoch: number }) {
  const { controller } = useApp();
  return (
    <div className="echo-panel" data-testid="echo">
      <div className={`speech phase-${view.phase}`} data-testid="echo-shown" aria-label={view.shown ? `친구가 ${SHAPE_NAME[view.shown]}을 보여 줘요` : ''}>
        {view.shown && view.phase !== 'input' && <ShapeIcon shape={view.shown} />}
      </div>
      <div className="options">
        {view.options.map((o) => (
          <OptionButton
            key={o.id}
            shape={o.id}
            enlarged={o.enlarged}
            disabled={view.phase !== 'input'}
            onChoose={() => controller.act({ type: 'choose', optionId: o.id }, epoch)}
          />
        ))}
      </div>
    </div>
  );
}

function BubblesPanel({ view, epoch }: { view: BubblesView; epoch: number }) {
  const { controller } = useApp();
  return (
    <div className="bubbles-field" data-testid="bubbles" onPointerUp={(e) => e.target === e.currentTarget && controller.missTap(epoch)}>
      {view.bubbles.map((b) => (
        <BubbleButton key={b.id} bubble={b} scale={view.hitScale} epoch={epoch} onDown={() => controller.act({ type: 'down', targetId: b.id }, epoch)} onTap={() => controller.act({ type: 'tap', targetId: b.id }, epoch)} />
      ))}
    </div>
  );
}

function BubbleButton({ bubble, scale, onDown, onTap }: { bubble: BubblesView['bubbles'][number]; scale: number; epoch: number; onDown: () => void; onTap: () => void }) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const size = bubble.diameterPx * scale;
  return (
    <button
      type="button"
      className={`bubble${bubble.highlight ? ' highlight' : ''}`}
      data-testid={`bubble-${bubble.id}`}
      aria-label="방울"
      style={{ left: `${bubble.nx * 100}%`, top: `${bubble.ny * 100}%`, width: size, height: size, transform: `translate(calc(-50% + ${bubble.dx}px), calc(-50% + ${bubble.dy}px))` }}
      onPointerDown={(e) => {
        start.current = { x: e.clientX, y: e.clientY };
        onDown();
      }}
      onPointerUp={(e) => {
        const s = start.current;
        start.current = null;
        if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) <= 18) onTap();
      }}
      onPointerCancel={() => (start.current = null)}
      onPointerLeave={() => (start.current = null)}
    >
      <HeartIcon />
    </button>
  );
}

function BloomPanel({ view, epoch, demo }: { view: BloomView; epoch: number; demo: boolean }) {
  const { controller } = useApp();
  const handlers = usePress(epoch, {
    press: (e) => controller.press(e),
    release: (e) => controller.release(e),
    cancel: () => controller.cancelPress(),
  });
  return (
    <div className="bloom-panel" data-testid="bloom">
      <div className="flowers" aria-label={`꽃 ${view.current + 1}/${view.flowers}`}>
        {Array.from({ length: view.flowers }, (_, i) => (
          <span key={i} className="flower-slot" data-done={i < view.current} style={{ opacity: i < view.current ? 1 : i === view.current ? 0.35 + 0.65 * view.progress : 0.25 }}>
            <FlowerIcon />
          </span>
        ))}
      </div>
      <button type="button" className={`water-btn${view.hintStage >= 2 || demo ? ' show-finger' : ''}`} data-testid="water" aria-label="물방울 꾹 누르기" {...handlers}>
        <DropIcon />
      </button>
    </div>
  );
}

/**
 * 하트 꾹 누르기(옛 캐치). 지금 캐치는 마법 하트 그리기(HeartDrawPanel)이고, 이 패널은 그리기가 어려운 아이를 위한
 * 대체 입력으로 남겨 둔 것이다. 화면에는 연결되어 있지 않다. 쓰려면 `createCapture`의 뷰를 `view`로 넘긴다.
 */
export function CapturePanel({ epoch, view }: { epoch: number; view: CaptureView }) {
  const { controller } = useApp();
  const handlers = usePress(epoch, {
    press: (e) => controller.press(e),
    release: (e) => controller.release(e),
    cancel: () => controller.cancelPress(),
  });
  return (
    <div className="capture-panel" data-testid="capture">
      <div className="petal-gauge" data-petals={view.petals} aria-label={`꽃잎 ${view.petals}/3`}>
        {[1, 2, 3].map((n) => (
          <span key={n} className={`petal p${n}${view.petals >= n ? ' on' : ''}`} />
        ))}
        <button type="button" className={`heart-btn${view.pressed ? ' down' : ''}`} data-testid="capture-heart" aria-label="하트 누르기" {...handlers}>
          <HeartIcon />
        </button>
      </div>
    </div>
  );
}

export function PauseOverlay() {
  const { controller } = useApp();
  const ui = useUi();
  const reason = ui.app.pauseReason;
  const offerRehide = !!ui.hunt?.offerRehide;
  const text =
    reason === 'tracking'
      ? '친구가 잘 보이게 잠깐 기다려 줘.'
      : reason === 'save-failed'
        ? '친구를 기억할 시간이 필요해.'
        : reason === 'inactive'
          ? ''
          : '잠깐 쉬는 중이야.';
  return (
    <div className="pause-overlay" role="dialog" aria-live="polite" data-testid="pause-overlay" data-reason={reason ?? ''}>
      {text && <p className="instruction">{text}</p>}
      {reason === 'save-failed' ? (
        <button type="button" className="btn btn-primary" data-testid="retry-save" onClick={() => void controller.retrySave()}>
          다시 저장
        </button>
      ) : (
        <button type="button" className="btn btn-primary" data-testid="resume" onClick={() => controller.resume()}>
          {reason === 'inactive' ? '다시 놀자' : '계속 놀자'}
        </button>
      )}
      {offerRehide && reason !== 'save-failed' && (
        <>
          <p className="sub" data-testid="rehide-hint">친구들이 있던 자리가 조금 달라졌을 수 있어요.</p>
          <button type="button" className="btn btn-soft" data-testid="rehide" onClick={() => { controller.resume(); controller.rehide(); }}>
            다시 숨기기
          </button>
        </>
      )}
      <button type="button" className="btn" data-testid="quit" onClick={() => void controller.quit()}>
        그만 놀기
      </button>
    </div>
  );
}

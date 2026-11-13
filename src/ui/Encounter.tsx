import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type { BloomView } from '../core/minigames/bloom';
import type { BubblesView } from '../core/minigames/bubbles';
import type { EchoView } from '../core/minigames/echo';
import type { GiftView } from '../core/minigames/gift';
import type { PeekView } from '../core/minigames/peek';
import type { Shape } from '../core/types';
import { CUES } from '../audio/cues';
import { FlatScene } from '../render/FlatScene';
import { useApp, useUi } from '../app/store';
import { DropIcon, FlowerIcon, GearIcon, HeartIcon, ShapeIcon, SpeakerIcon } from './icons';
import { usePress } from './usePress';

const SHAPE_NAME: Record<Shape, string> = { heart: '하트', star: '별', flower: '꽃', note: '음표' };

/** 놀이 중 화면: 2D 무대(또는 AR 위 투명 HUD) + 큰 입력 요소. 모든 입력은 Pointer Events 한 경로. */
export function Encounter() {
  const { controller, content, audio } = useApp();
  const ui = useUi();
  const stageRoot = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<FlatScene | null>(null);
  const isAR = ui.app.mode === 'ar';

  // 2D에서는 FlatScene으로 무대를 그린다. AR에서는 카메라 위에 투명 HUD만 올린다.
  useEffect(() => {
    if (isAR || !stageRoot.current) return;
    const scene = new FlatScene();
    scene.mount(stageRoot.current);
    sceneRef.current = scene;
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, [isAR]);

  useEffect(() => {
    if (ui.stage) sceneRef.current?.setStage(ui.stage);
  }, [ui.stage, ui.epoch, ui.mini]);

  useEffect(() => {
    sceneRef.current?.setReducedMotion(ui.save.settings.reducedMotion);
  }, [ui.save.settings.reducedMotion]);

  const phase = ui.app.phase;
  const run = ui.save.activeRun;
  const doneCount = run?.completedSlots.length ?? 0;
  const epoch = ui.epoch;

  const instructionCue = phase === 'FIND' ? 'peek' : phase === 'CAPTURE' ? 'capture' : (ui.plan?.miniGameId ?? 'gift');
  const instruction = CUES[instructionCue] ?? '';

  return (
    <div className="encounter" data-testid="encounter" data-phase={phase}>
      <header className="hud-top">
        <button type="button" className="btn hud-btn" data-testid="rest" onClick={() => void controller.quit()}>
          쉬기
        </button>
        <div className="progress-flowers" aria-label={`친구 ${doneCount}명 만났어요`}>
          {[0, 1, 2].map((i) => (
            <FlowerIcon key={i} data-done={i < doneCount} />
          ))}
        </div>
        <button
          type="button"
          className="btn hud-btn"
          aria-label={ui.save.settings.sound ? '소리 끄기' : '소리 켜기'}
          aria-pressed={!ui.save.settings.sound}
          onClick={() => void controller.saveSettings({ sound: !ui.save.settings.sound, voice: !ui.save.settings.sound })}
        >
          <SpeakerIcon muted={!ui.save.settings.sound} />
        </button>
      </header>

      <p className="instruction hud-instruction" data-testid="instruction" role="status">
        {instruction}
      </p>

      {!isAR && <div className="stage-slot" ref={stageRoot} />}
      {/* 안내문과 같은 문구는 중복이라 숨기고, 이름·인사 같은 다른 음성 자막만 무대 위에 얹는다 */}
      {ui.caption && ui.caption !== instruction && (
        <div className="caption in-stage" role="status" data-testid="caption">
          {ui.caption}
        </div>
      )}

      <div className="hud-bottom" key={epoch}>
        {phase === 'FIND' && <PeekPanel view={ui.mini === null ? (ui.stage && (controller.peekView() as PeekView)) : null} epoch={epoch} />}
        {phase === 'REQUEST' && ui.plan && <RequestPanel kind={ui.plan.miniGameId} view={ui.mini} epoch={epoch} demo={ui.plan.demo} />}
        {phase === 'CAPTURE' && ui.capture && <CapturePanel epoch={epoch} />}
        <div className="row hud-help">
          <button type="button" className="btn" data-testid="listen-again" onClick={() => void audio.playCue(instructionCue)}>
            다시 듣기
          </button>
          <button type="button" className="btn btn-soft" data-testid="help" onClick={() => controller.help()}>
            도와줘
          </button>
        </div>
      </div>
    </div>
  );
}

function PeekPanel({ view, epoch }: { view: PeekView | null | undefined | false; epoch: number }) {
  const { controller } = useApp();
  if (!view) return null;
  return (
    <div className="peek-panel" data-testid="peek">
      {view.props.map((p) => (
        <button
          key={p.id}
          type="button"
          className={`peek-prop${view.sparkleId === p.id ? ' sparkle' : ''}${view.shakeId === p.id ? ' shake' : ''}${view.opening === p.id ? ' opening' : ''}`}
          data-testid={`peek-${p.id}`}
          aria-label="반짝이는 곳"
          onClick={() => controller.act({ type: 'tap', targetId: p.id }, epoch)}
        >
          <FlowerIcon />
        </button>
      ))}
      {view.revealed && (
        <button type="button" className="btn btn-primary" data-testid="peek-friend" onClick={() => controller.act({ type: 'tap', targetId: 'friend' }, epoch)}>
          여기 있네!
        </button>
      )}
    </div>
  );
}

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

export function CapturePanel({ epoch }: { epoch: number }) {
  const { controller } = useApp();
  const ui = useUi();
  const view = ui.capture!;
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
  const text =
    reason === 'tracking'
      ? '친구가 잘 보이게 잠깐 기다려 줘.'
      : reason === 'save-failed'
        ? '친구를 기억할 시간이 필요해.'
        : reason === 'inactive'
          ? ''
          : '잠깐 쉬는 중이야.';
  const isAR = ui.app.mode === 'ar';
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
      {isAR && reason === 'tracking' && (
        <>
          <button type="button" className="btn" data-testid="to-2d" onClick={() => void controller.switchTo2D()}>
            그림 정원으로
          </button>
        </>
      )}
      <button type="button" className="btn" data-testid="quit" onClick={() => void controller.quit()}>
        그만 놀기
      </button>
      <GearIcon style={{ display: 'none' }} />
    </div>
  );
}

import { useApp, useUi } from '../app/store';
import { SpeakerIcon } from './icons';
import { JewelstarPhone, type JewelstarPhoneProps } from './JewelstarPhone';

/** 화면 아래: 도와줘 · 쥬얼스타폰 · 소리. 찾는 화면과 붙잡는 화면이 함께 쓴다. 빈 곳은 월드 입력을 막지 않는다 */
export function PhoneDock({ onHelp, phone }: { onHelp: () => void; phone: JewelstarPhoneProps }) {
  const { controller } = useApp();
  const ui = useUi();
  const soundOn = ui.save.settings.sound;
  return (
    <footer className="phone-dock">
      <button type="button" className="btn btn-soft hud-btn dock-help" data-testid="help" onClick={onHelp}>
        도와줘
      </button>
      <JewelstarPhone reducedMotion={ui.save.settings.reducedMotion} widthPx={DOCK_PHONE_WIDTH_PX} style={ui.save.phone} sparkle={ui.hunt?.phone.sparkle ?? false} {...phone} />
      <button
        type="button"
        className="btn hud-btn hunt-sound dock-sound"
        data-testid="sound"
        aria-label={soundOn ? '소리 끄기' : '소리 켜기'}
        aria-pressed={!soundOn}
        onClick={() => void controller.saveSettings({ sound: !soundOn, voice: !soundOn })}
      >
        <SpeakerIcon muted={!soundOn} />
      </button>
    </footer>
  );
}

export const DOCK_PHONE_WIDTH_PX = 128;

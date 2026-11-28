import { useRef, useState, type ReactElement } from 'react';
import { Garden } from '../ui/Garden';
import { ParentPanel } from '../ui/ParentPanel';
import { Collection } from '../ui/Collection';
import { Home } from '../ui/Home';
import { PauseOverlay } from '../ui/Encounter';
import { RewardChoice } from '../ui/RewardChoice';
import { useApp, useUi } from './store';
import { StorageBanner } from '../ui/StorageBanner';
import { ArRequired } from '../ui/ArRequired';
import { HuntComplete } from '../ui/HuntComplete';
import { HuntEncounter } from '../ui/HuntEncounter';
import { CatchHud } from '../ui/CatchHud';
import { PhoneStyleScreen } from '../ui/PhoneStyleScreen';
import { SeasonStamp } from '../ui/SeasonStamp';
import { StyleUnlockStamp } from '../ui/StyleUnlockStamp';
import { HuntHiding } from '../ui/HuntHiding';
import { HuntHud } from '../ui/HuntHud';

/** 단계(phase)에 맞는 화면 하나를 보여 준다. 놀이 중 화면(Encounter)과 정원/보호자는 이후 태스크에서 연결한다. */
export function App() {
  const ui = useUi();
  const root = useRef<HTMLDivElement>(null);
  const [parentOpen, setParentOpen] = useState(false);

  const { phase } = ui.app;
  let screen: ReactElement;
  switch (phase) {
    case 'BOOT':
      screen = <div className="screen center"><p className="title">티니핑 반짝 정원</p></div>;
      break;
    case 'HOME':
      screen = <Home onParent={() => setParentOpen(true)} />;
      break;
    case 'COLLECTION':
      screen = <Collection />;
      break;
    case 'PHONE_STYLE':
      screen = <PhoneStyleScreen />;
      break;
    case 'REWARD_CHOICE':
      screen = <RewardChoice />;
      break;
    case 'HUNT_HIDING':
      screen = <HuntHiding />;
      break;
    case 'HUNT_SEEKING':
      screen = <HuntHud />;
      break;
    case 'HUNT_ENCOUNTER':
      // 새 붙잡기는 CatchHud. 옛 부탁·그리기 화면(HuntEncounter)은 나중에 다시 쓸 수 있게 남겨 두었고 지금은 연결하지 않는다
      screen = ui.hunt?.catch ? <CatchHud /> : <HuntEncounter />;
      break;
    case 'HUNT_DONE':
      screen = <HuntComplete />;
      break;
    case 'GARDEN':
      screen = <Garden onParent={() => setParentOpen(true)} />;
      break;
    case 'PAUSED': {
      const back = ui.app.returnState?.phase;
      screen = (
        <>
          {back === 'HUNT_SEEKING' ? <HuntHud /> : back === 'HUNT_ENCOUNTER' ? (ui.hunt?.catch ? <CatchHud /> : <HuntEncounter />) : <HuntHiding />}
          <PauseOverlay />
        </>
      );
      break;
    }
    default:
      screen = <div className="screen center"><p className="instruction" data-testid="phase-placeholder">{phase}</p></div>;
  }

  return (
    <div className="app" ref={root} data-ar={ui.app.mode === 'ar'} data-phase={phase} data-reduced-motion={ui.save.settings.reducedMotion}>
      {screen}
      <StorageBanner onParent={() => setParentOpen(true)} />
      {parentOpen && <ParentPanel onClose={() => setParentOpen(false)} />}
      {ui.seasonComplete && <SeasonStamp season={ui.seasonComplete} reducedMotion={ui.save.settings.reducedMotion} />}
      {ui.styleUnlocked && <StyleUnlockStamp items={ui.styleUnlocked} phone={ui.save.phone} reducedMotion={ui.save.settings.reducedMotion} />}
      {ui.celebrating && (
        <div className="confetti-layer" data-testid="confetti" aria-hidden="true">
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} className="confetti" style={{ left: `${6 + i * 8}%`, animationDelay: `${(i % 4) * 0.08}s`, background: ['#f58ab5', '#ffe49a', '#8fd3b0', '#9fd8ff'][i % 4] }} />
          ))}
        </div>
      )}
      {ui.caption && !['HUNT_SEEKING', 'HUNT_ENCOUNTER', 'PAUSED', 'COLLECTION', 'PHONE_STYLE'].includes(phase) && (
        <div className="caption" role="status" data-testid="caption">{ui.caption}</div>
      )}
    </div>
  );
}

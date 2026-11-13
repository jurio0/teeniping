import { useRef, useState, type ReactElement } from 'react';
import { AdventureComplete } from '../ui/AdventureComplete';
import { AdventureSelect } from '../ui/AdventureSelect';
import { FriendCard } from '../ui/FriendCard';
import { Garden } from '../ui/Garden';
import { ParentPanel } from '../ui/ParentPanel';
import { Home } from '../ui/Home';
import { Encounter, PauseOverlay } from '../ui/Encounter';
import { ModeSelect } from '../ui/ModeSelect';
import { ArPlacement } from '../ui/ArPlacement';
import { RewardChoice } from '../ui/RewardChoice';
import { useApp, useUi } from './store';
import { StorageBanner } from '../ui/StorageBanner';
import { ArRequired } from '../ui/ArRequired';
import { HuntComplete } from '../ui/HuntComplete';
import { HuntEncounter } from '../ui/HuntEncounter';
import { HuntHiding } from '../ui/HuntHiding';
import { HuntHud } from '../ui/HuntHud';

function IntroScreen() {
  const { controller, content } = useApp();
  const ui = useUi();
  const ep = content.episodes.find((e) => e.id === ui.save.activeRun?.episodeId);
  return (
    <div className="screen" data-testid="intro">
      <h1 className="title">{ep?.titleKo}</h1>
      <p className="instruction">{ep?.introKo}</p>
      <div className="spacer" />
      <button type="button" className="btn btn-primary" data-testid="primary-action" onClick={() => controller.startTap()}>
        시작
      </button>
    </div>
  );
}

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
    case 'ADVENTURE_SELECT':
      screen = <AdventureSelect />;
      break;
    case 'MODE_SELECT':
    case 'AR_REQUEST':
      screen = <ModeSelect />;
      break;
    case 'FRIEND_CARD':
      screen = <FriendCard />;
      break;
    case 'ADVENTURE_COMPLETE':
      screen = <AdventureComplete />;
      break;
    case 'REWARD_CHOICE':
      screen = <RewardChoice />;
      break;
    case 'AR_PLACEMENT':
      screen = <ArPlacement />;
      break;
    case 'HUNT_HIDING':
      screen = <HuntHiding />;
      break;
    case 'HUNT_SEEKING':
      screen = <HuntHud />;
      break;
    case 'HUNT_ENCOUNTER':
      screen = <HuntEncounter />;
      break;
    case 'HUNT_DONE':
      screen = <HuntComplete />;
      break;
    case 'GARDEN':
      screen = <Garden onParent={() => setParentOpen(true)} />;
      break;
    case 'INTRO':
      screen = <IntroScreen />;
      break;
    case 'FIND':
    case 'REQUEST':
    case 'CAPTURE':
      screen = <Encounter />;
      break;
    case 'PAUSED': {
      const back = ui.app.returnState?.phase;
      screen = (
        <>
          {back === 'FRIEND_CARD' ? <FriendCard /> : back === 'FIND' || back === 'REQUEST' || back === 'CAPTURE' ? <Encounter /> : back === 'AR_PLACEMENT' ? <ArPlacement /> : back === 'HUNT_HIDING' ? <HuntHiding /> : back === 'HUNT_SEEKING' ? <HuntHud /> : back === 'HUNT_ENCOUNTER' ? <HuntEncounter /> : <IntroScreen />}
          <PauseOverlay />
        </>
      );
      break;
    }
    default:
      screen = <div className="screen center"><p className="instruction" data-testid="phase-placeholder">{phase}</p></div>;
  }

  return (
    <div className="app" ref={root} data-ar={ui.app.mode === 'ar'} data-phase={phase}>
      {screen}
      <StorageBanner onParent={() => setParentOpen(true)} />
      {parentOpen && <ParentPanel onClose={() => setParentOpen(false)} />}
      {ui.caption && !['FIND', 'REQUEST', 'CAPTURE'].includes(phase) && (
        <div className="caption" role="status" data-testid="caption">{ui.caption}</div>
      )}
    </div>
  );
}

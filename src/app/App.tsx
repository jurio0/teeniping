import { useRef, useState, type ReactElement } from 'react';
import { AdventureComplete } from '../ui/AdventureComplete';
import { AdventureSelect } from '../ui/AdventureSelect';
import { FriendCard } from '../ui/FriendCard';
import { Home } from '../ui/Home';
import { ModeSelect } from '../ui/ModeSelect';
import { RewardChoice } from '../ui/RewardChoice';
import { useApp, useUi } from './store';

/** 단계(phase)에 맞는 화면 하나를 보여 준다. 놀이 중 화면(Encounter)과 정원/보호자는 이후 태스크에서 연결한다. */
export function App() {
  const ui = useUi();
  const { audio } = useApp();
  const root = useRef<HTMLDivElement>(null);
  const [parentOpen, setParentOpen] = useState(false);
  void audio;
  void parentOpen;
  void setParentOpen;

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
    default:
      screen = <div className="screen center"><p className="instruction" data-testid="phase-placeholder">{phase}</p></div>;
  }

  return (
    <div className="app" ref={root} data-ar={ui.app.mode === 'ar'} data-phase={phase}>
      {screen}
      {ui.caption && <div className="caption" role="status" data-testid="caption">{ui.caption}</div>}
    </div>
  );
}

import { useRef, useState } from 'react';
import { CharacterSprite } from '../render/CharacterSprite';
import { useApp, useUi } from '../app/store';
import { GearIcon } from './icons';

const HOLD_MS = 2000;

/** 보호자 메뉴 진입: 작은 톱니 버튼 2초 누르기. 실수 방지용이며 인증/보안 기능이 아니다. */
export function GearButton({ onOpen }: { onOpen: () => void }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clear = (): void => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  };
  return (
    <button
      type="button"
      className="gear-btn"
      aria-label="보호자 설정 (2초 동안 누르기)"
      data-testid="gear"
      data-holding={holding}
      onPointerDown={() => {
        setHolding(true);
        timer.current = setTimeout(() => {
          clear();
          onOpen();
        }, HOLD_MS);
      }}
      onPointerUp={clear}
      onPointerLeave={clear}
      onPointerCancel={clear}
      onKeyDown={(e) => {
        // 키보드 사용자는 Enter 한 번이면 열린다 (접근성)
        if (e.key === 'Enter') onOpen();
      }}
    >
      <GearIcon />
    </button>
  );
}

export function Home({ onParent }: { onParent: () => void }) {
  const { controller, content } = useApp();
  const ui = useUi();
  const first = Object.keys(ui.save.friends).length === 0 && !ui.canResume;
  const hachu = content.appearances.find((a) => a.id === 'hachuping-s1') ?? null;

  const placed = ui.save.garden.friendSlots.filter((f): f is string => !!f);

  return (
    <div className="screen" data-testid="home">
      <GearButton onOpen={onParent} />
      <h1 className="title">티니핑 반짝 정원</h1>
      {ui.notice === 'storage-unavailable' && (
        <p className="notice" role="status">이 기기에서는 기록을 남길 수 없어요. 놀이는 계속할 수 있어요.</p>
      )}
      {ui.notice === 'corrupt' && (
        <p className="notice" role="status">저장된 기록을 읽지 못했어요. 보호자에게 알려 주세요.</p>
      )}
      {ui.notice === 'read-only' && (
        <p className="notice" role="status">다른 창에서 놀고 있어요.</p>
      )}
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
        <button
          type="button"
          className="btn btn-primary"
          data-testid="primary-action"
          onClick={() => void (first ? controller.confirmAdventure() : ui.canResume ? controller.confirmAdventure() : controller.openAdventures())}
        >
          {first ? '같이 놀자' : ui.canResume ? '이어서 놀기' : '모험 가자'}
        </button>
        {!first && (
          <button type="button" className="btn" data-testid="open-garden" onClick={() => controller.openGarden()}>
            꾸미기
          </button>
        )}
      </div>
    </div>
  );
}

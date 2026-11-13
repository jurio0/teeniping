import { useRef, useState } from 'react';
import { isAdjacentPairTap, storage } from '../core/garden';
import { reactionLevel } from '../core/progression';
import type { SaveV1 } from '../core/types';
import { CharacterSprite } from '../render/CharacterSprite';
import { useApp, useUi } from '../app/store';
import { FlowerIcon, HeartIcon, StarIcon } from './icons';
import { GearButton } from './Home';

type Selected = { kind: 'decoration'; id: string } | { kind: 'friend'; id: string } | null;

const GREETING: Record<number, string> = { 0: '', 1: '안녕!', 2: '안녕! 반가워!', 3: '우리 최고의 친구야!' };
const TINTS = ['var(--pink)', 'var(--mint)', 'var(--lavender)', 'var(--yellow)', 'var(--pink)', 'var(--mint)'];

export function Garden({ onParent }: { onParent: () => void }) {
  const { controller, content, audio } = useApp();
  const ui = useUi();
  const save = ui.save;
  const [selected, setSelected] = useState<Selected>(null);
  const [undo, setUndo] = useState<SaveV1['garden'] | null>(null);
  const [viewOnly, setViewOnly] = useState(false);
  const [bubble, setBubble] = useState<{ slot: number; text: string; level: number } | null>(null);
  const [wiggle, setWiggle] = useState<number[]>([]);
  const lastTap = useRef<{ slot: number; at: number } | null>(null);

  const owned = storage(save);
  const friends = Object.keys(save.friends);
  const unplacedFriends = friends.filter((f) => !save.garden.friendSlots.includes(f));
  const decoName = (id: string): string => content.decorations.find((d) => d.id === id)?.nameKo ?? id;

  async function placeHere(kind: 'decoration' | 'friend', slot: number): Promise<void> {
    if (!selected || selected.kind !== kind) return;
    setUndo(save.garden);
    if (kind === 'decoration') await controller.garden.placeDecoration(slot, selected.id);
    else await controller.garden.placeFriend(slot, selected.id);
    setSelected(null);
  }

  function tapFriend(slot: number, id: string): void {
    const level = reactionLevel(save.friends[id]?.friendshipPoints ?? 0);
    const ch = content.characters.find((c) => c.id === id)!;
    setBubble({ slot, text: GREETING[level] || '안녕!', level });
    void audio.playCue(ch.nameCueId);
    const now = Date.now();
    if (isAdjacentPairTap(lastTap.current, { slot, at: now })) {
      setWiggle([lastTap.current!.slot, slot]);
      setTimeout(() => setWiggle([]), 1000);
    }
    lastTap.current = { slot, at: now };
    setTimeout(() => setBubble((b) => (b && b.slot === slot ? null : b)), level >= 3 ? 1500 : 1200);
  }

  const bg = save.garden.backgroundWorldId;
  const worldName = content.worlds.find((w) => w.id === bg)?.nameKo ?? '';

  return (
    <div className={`screen garden-screen${viewOnly ? ' garden-view-only' : ''}`} data-testid="garden" onClick={(e) => e.target === e.currentTarget && setSelected(null)}>
      <GearButton onOpen={onParent} />
      <h1 className="title">내 정원</h1>
      <p className="sub">{worldName}</p>

      <div className="garden-stage" data-world={bg} data-testid="garden-stage">
        {save.garden.friendSlots.map((id, slot) => {
          const ch = id ? content.characters.find((c) => c.id === id) : null;
          const a = ch ? (content.appearances.find((x) => x.id === (save.friends[ch.id]?.activeAppearanceId ?? ch.primaryAppearanceId)) ?? null) : null;
          const target = selected?.kind === 'friend';
          return (
            <button
              key={slot}
              type="button"
              className={`slot${wiggle.includes(slot) ? ' pair-wiggle' : ''}`}
              data-testid={`friend-slot-${slot}`}
              data-target={target}
              aria-label={ch ? `${ch.nameKo}` : '친구 자리'}
              onClick={() => (target ? void placeHere('friend', slot) : ch ? tapFriend(slot, ch.id) : undefined)}
            >
              {ch ? <CharacterSprite appearance={a} nameKo={ch.nameKo} heightPx={84} className={bubble?.slot === slot ? 'friend-bounce' : ''} /> : <HeartIcon style={{ width: 28, height: 28, opacity: 0.3 }} />}
              {bubble?.slot === slot && (
                <span className="sub" data-testid="greeting" data-level={bubble.level} role="status">
                  {bubble.text}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="garden-stage deco-stage" data-testid="deco-stage" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        {save.garden.decorationSlots.map((id, slot) => {
          const target = selected?.kind === 'decoration';
          return (
            <button
              key={slot}
              type="button"
              className="slot"
              data-testid={`deco-slot-${slot}`}
              data-target={target}
              aria-label={id ? decoName(id) : '장식 자리'}
              onClick={() => target && void placeHere('decoration', slot)}
            >
              {id ? (
                <span className="deco-art" style={{ background: TINTS[slot % TINTS.length] }}>
                  <FlowerIcon />
                </span>
              ) : (
                <StarIcon style={{ width: 28, height: 28, opacity: 0.3 }} />
              )}
              {id && <span className="sub">{decoName(id)}</span>}
            </button>
          );
        })}
      </div>

      <div className="editor">
        <h2 className="sub" style={{ fontWeight: 800 }}>{selected ? '빛나는 자리를 눌러 줘' : '꾸미기'}</h2>
        <div className="reward-grid" data-testid="inventory">
          {owned.map((id) => (
            <button key={id} type="button" className="reward-option" aria-pressed={selected?.kind === 'decoration' && selected.id === id} data-testid={`inv-${id}`} onClick={() => setSelected({ kind: 'decoration', id })}>
              {decoName(id)}
            </button>
          ))}
          {unplacedFriends.map((id) => (
            <button key={id} type="button" className="reward-option" aria-pressed={selected?.kind === 'friend' && selected.id === id} data-testid={`inv-friend-${id}`} onClick={() => setSelected({ kind: 'friend', id })}>
              {content.characters.find((c) => c.id === id)?.nameKo}
            </button>
          ))}
          {owned.length === 0 && unplacedFriends.length === 0 && <p className="sub">보관함이 비어 있어요</p>}
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          {selected && (
            <button type="button" className="btn" data-testid="cancel-select" onClick={() => setSelected(null)}>
              취소
            </button>
          )}
          <button
            type="button"
            className="btn"
            data-testid="undo"
            disabled={!undo}
            onClick={() => {
              if (undo) void controller.garden.restore(undo).then(() => setUndo(null));
            }}
          >
            되돌리기
          </button>
        </div>
      </div>

      {save.petals >= 3 && (
        <button type="button" className="btn btn-soft" data-testid="redeem" onClick={() => void controller.startPetalRedemption()}>
          장식 고르기
        </button>
      )}
      <div className="spacer" />
      <div className="row">
        <button type="button" className="btn" data-testid="view-toggle" onClick={() => setViewOnly((v) => !v)}>
          {viewOnly ? '꾸미기' : '정원 보기'}
        </button>
        <button type="button" className="btn btn-primary" data-testid="primary-action" onClick={() => controller.goHome()} style={{ minHeight: 72 }}>
          정원에서 쉬기
        </button>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { isAdjacentPairTap, storage } from '../core/garden';
import { reactionLevel } from '../core/progression';
import type { SaveV1 } from '../core/types';
import { CharacterSprite } from '../render/CharacterSprite';
import { useApp, useUi } from '../app/store';
import { DecorationArt } from './decorationArt';
import { GardenScene, appearanceOf, type SceneInteraction } from './GardenScene';
import { GearButton } from './Home';

type Selected = { kind: 'decoration'; id: string } | { kind: 'friend'; id: string } | null;

const GREETING: Record<number, string> = { 0: '', 1: '안녕!', 2: '안녕! 반가워!', 3: '우리 최고의 친구야!' };

const HEARTS_MS = 1500;
const SPARKLE_MS = 850;
const DECO_POP_MS = 1500;
const WIGGLE_MS = 1000;

export function Garden({ onParent }: { onParent: () => void }) {
  const { controller, content, audio } = useApp();
  const ui = useUi();
  const save = ui.save;
  const [selected, setSelected] = useState<Selected>(null);
  const [undo, setUndo] = useState<SaveV1['garden'] | null>(null);
  const [viewOnly, setViewOnly] = useState(false);
  const [bubble, setBubble] = useState<SceneInteraction['bubble']>(null);
  const [wiggle, setWiggle] = useState<number[]>([]);
  const [hop, setHop] = useState<SceneInteraction['hop']>(null);
  const [hearts, setHearts] = useState<SceneInteraction['hearts']>([]);
  const [decoPop, setDecoPop] = useState<SceneInteraction['decoPop']>(null);
  const [sparkles, setSparkles] = useState<SceneInteraction['sparkles']>([]);
  const lastTap = useRef<{ slot: number; at: number } | null>(null);
  const keySeq = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  const later = useCallback((fn: () => void, ms: number) => {
    const t = setTimeout(() => {
      timers.current.delete(t);
      fn();
    }, ms);
    timers.current.add(t);
  }, []);
  useEffect(() => {
    const live = timers.current;
    return () => {
      for (const t of live) clearTimeout(t);
      live.clear();
    };
  }, []);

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

  function greet(slot: number): void {
    const id = save.garden.friendSlots[slot];
    const ch = id ? content.characters.find((c) => c.id === id) : null;
    if (!id || !ch) return;
    const level = reactionLevel(save.friends[id]?.friendshipPoints ?? 0);
    const key = ++keySeq.current;
    setBubble({ slot, text: GREETING[level] || '안녕!', level });
    setHop({ key, slot });
    setHearts((h) => [...h.slice(-2), { key, slot, count: Math.max(1, level) }]);
    void audio.playCue(ch.nameCueId);
    const now = Date.now();
    if (isAdjacentPairTap(lastTap.current, { slot, at: now })) {
      const pair = [lastTap.current!.slot, slot];
      setWiggle(pair);
      later(() => setWiggle([]), WIGGLE_MS);
    }
    lastTap.current = { slot, at: now };
    later(() => setBubble((b) => (b && b.slot === slot ? null : b)), level >= 3 ? 1500 : 1200);
    later(() => setHearts((h) => h.filter((x) => x.key !== key)), HEARTS_MS);
  }

  function tapFriend(slot: number): void {
    if (selected?.kind === 'friend') void placeHere('friend', slot);
    else greet(slot);
  }

  function tapDeco(slot: number): void {
    if (selected?.kind === 'decoration') return void placeHere('decoration', slot);
    if (!save.garden.decorationSlots[slot]) return;
    const key = ++keySeq.current;
    setDecoPop({ key, slot });
    audio.sfx('pop');
    later(() => setDecoPop((p) => (p && p.key === key ? null : p)), DECO_POP_MS);
  }

  function tapLawn(x: number, y: number): void {
    const key = ++keySeq.current;
    setSparkles((s) => [...s.slice(-3), { key, x, y }]);
    audio.sfx('pop');
    later(() => setSparkles((s) => s.filter((p) => p.key !== key)), SPARKLE_MS);
  }

  const interact: SceneInteraction = {
    targetKind: selected?.kind ?? null,
    editing: selected !== null,
    bubble,
    wiggle,
    hop,
    hearts,
    decoPop,
    sparkles,
    onFriend: tapFriend,
    onDeco: tapDeco,
    onLawn: tapLawn,
  };

  return (
    <div className={`screen garden-screen${viewOnly ? ' garden-view-only' : ''}`} data-testid="garden" onClick={(e) => e.target === e.currentTarget && setSelected(null)}>
      <GearButton onOpen={onParent} />
      <h1 className="title">내 정원</h1>

      <GardenScene save={save} content={content} interact={interact} />

      <div className="g-editor editor">
        <div className="g-editor-head">
          <h2>{selected ? '빛나는 자리를 눌러 줘' : '꾸미기'}</h2>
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
        <div className="g-inv" data-testid="inventory">
          {owned.map((id) => (
            <button key={id} type="button" className="g-inv-item" aria-pressed={selected?.kind === 'decoration' && selected.id === id} data-testid={`inv-${id}`} onClick={() => setSelected({ kind: 'decoration', id })}>
              <DecorationArt id={id} size={56} />
              <span>{decoName(id)}</span>
            </button>
          ))}
          {unplacedFriends.map((id) => {
            const ch = content.characters.find((c) => c.id === id);
            return (
              <button key={id} type="button" className="g-inv-item" aria-label={ch?.nameKo ?? id} aria-pressed={selected?.kind === 'friend' && selected.id === id} data-testid={`inv-friend-${id}`} onClick={() => setSelected({ kind: 'friend', id })}>
                <span className="g-inv-face">{ch && <CharacterSprite appearance={appearanceOf(save, content, id)} nameKo={ch.nameKo} heightPx={64} />}</span>
              </button>
            );
          })}
          {save.petals >= 3 && (
            <button type="button" className="g-inv-item soft" data-testid="redeem" onClick={() => void controller.startPetalRedemption()}>
              <span>장식</span>
              <span>고르기</span>
            </button>
          )}
          {owned.length === 0 && unplacedFriends.length === 0 && save.petals < 3 && <p className="sub g-inv-empty">보관함이 비어 있어요</p>}
        </div>
      </div>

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

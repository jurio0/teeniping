import { memo, useEffect, useId, useState, type CSSProperties, type MouseEvent, type ReactElement, type ReactNode } from 'react';
import {
  BUTTERFLY_SPOTS,
  CLOUD_LANES,
  DECO_ANCHORS,
  FENCE_Y,
  FIREFLY_SPOTS,
  FLOWER_BEDS,
  FLOWER_SPOTS,
  FRIEND_ANCHORS,
  FRIEND_STROLL,
  LAWN_STRIPES,
  PATH_STONES,
  PETAL_LANES,
  STAR_SPOTS,
  TREE_SPOTS,
  TUFT_SPOTS,
  depthZ,
  entityPct,
  gardenGrowth,
  pathCenterX,
  pathHalfWidth,
  skyPhase,
  type Anchor,
  type EntityKind,
  type SkyPhase,
} from '../core/gardenScene';
import type { AppearanceDef, GameContent, SaveV1 } from '../core/types';
import { CharacterSprite } from '../render/CharacterSprite';
import { DecorationArt } from './decorationArt';
import { BushArt, ButterflyArt, CloudArt, FlowerArt, MoonArt, PetalArt, RainbowArt, StarArt, SunArt, TreeArt } from './gardenArt';
import { HeartIcon, StarIcon } from './icons';

type Vars = CSSProperties & { [k: `--${string}`]: string | number };

const place = (a: Anchor, kind: EntityKind, extra: Vars = {}): Vars => ({ '--x': a.xPct, '--y': a.yPct, '--s': entityPct(kind, a.scale), '--z': depthZ(a.yPct), ...extra });

export function appearanceOf(save: Pick<SaveV1, 'friends'>, content: GameContent, characterId: string): AppearanceDef | null {
  const ch = content.characters.find((c) => c.id === characterId);
  if (!ch) return null;
  const wanted = save.friends[characterId]?.activeAppearanceId ?? ch.primaryAppearanceId;
  return content.appearances.find((x) => x.id === wanted) ?? null;
}

export interface SceneInteraction {
  /** 보관함에서 고른 종류. 맞는 자리가 빛난다 */
  targetKind: 'friend' | 'decoration' | null;
  editing: boolean;
  bubble: { slot: number; text: string; level: number } | null;
  wiggle: readonly number[];
  /** 방금 눌린 친구. key가 바뀔 때마다 통통 뛰기가 처음부터 다시 시작한다 */
  hop: { key: number; slot: number } | null;
  hearts: readonly { key: number; slot: number; count: number }[];
  decoPop: { key: number; slot: number } | null;
  sparkles: readonly { key: number; x: number; y: number }[];
  onFriend(slot: number): void;
  onDeco(slot: number): void;
  onLawn(xPct: number, yPct: number): void;
}

interface Props {
  save: Pick<SaveV1, 'friends' | 'garden' | 'settings'>;
  content: GameContent;
  interact?: SceneInteraction;
  /** 홈 미리보기처럼 작게 보여 줄 때 */
  compact?: boolean;
  /** 테스트와 화면 확인용으로 시각을 고정한다 */
  hour?: number;
  children?: ReactNode;
}

function useSky(hourOverride?: number): SkyPhase {
  const [phase, setPhase] = useState<SkyPhase>(() => skyPhase(hourOverride ?? new Date().getHours()));
  useEffect(() => {
    if (hourOverride !== undefined) return;
    const t = setInterval(() => setPhase(skyPhase(new Date().getHours())), 60_000);
    return () => clearInterval(t);
  }, [hourOverride]);
  return hourOverride !== undefined ? skyPhase(hourOverride) : phase;
}

const Y = (pct: number): number => Math.round(pct * 11) / 10;

const FAR_HILL = `M0 ${Y(41)} C14 ${Y(34)} 30 ${Y(35.5)} 46 ${Y(38)} S82 ${Y(32.5)} 100 ${Y(37)} L100 ${Y(70)} L0 ${Y(70)} Z`;
const MID_HILL = `M0 ${Y(47)} C18 ${Y(40.5)} 34 ${Y(43.5)} 52 ${Y(45)} S86 ${Y(41)} 100 ${Y(43.5)} L100 ${Y(70)} L0 ${Y(70)} Z`;
const LAWN = `M0 ${Y(53)} C22 ${Y(47.5)} 44 ${Y(50.5)} 64 ${Y(49.5)} S92 ${Y(46.5)} 100 ${Y(49.5)} L100 110 L0 110 Z`;

const PATH_Y_SAMPLES = Array.from({ length: 20 }, (_, i) => 47 + i * 3);
const PATH_D = (() => {
  const left = PATH_Y_SAMPLES.map((y) => `${(pathCenterX(y) - pathHalfWidth(y)).toFixed(2)} ${Y(y)}`);
  const right = [...PATH_Y_SAMPLES].reverse().map((y) => `${(pathCenterX(y) + pathHalfWidth(y)).toFixed(2)} ${Y(y)}`);
  return `M${left.join(' L')} L${right.join(' L')} Z`;
})();

const FENCE_GAP = { from: pathCenterX(FENCE_Y) - pathHalfWidth(FENCE_Y) - 3, to: pathCenterX(FENCE_Y) + pathHalfWidth(FENCE_Y) + 3 };
const PICKET_XS = Array.from({ length: 23 }, (_, i) => 1.4 + i * 4.5).filter((x) => x < FENCE_GAP.from - 1 || x > FENCE_GAP.to + 1);

const GardenLand = memo(function GardenLand(): ReactElement {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const clip = `lawn-${uid}`;
  return (
    <svg className="g-land" viewBox="0 0 100 110" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={clip}>
          <path d={LAWN} />
        </clipPath>
      </defs>
      <path d={FAR_HILL} className="g-hill-far" />
      <path d={MID_HILL} className="g-hill-mid" />
      <path d={LAWN} className="g-lawn" />
      <g clipPath={`url(#${clip})`}>
        {LAWN_STRIPES.slice(0, -1).map((y, i) =>
          i % 2 === 1 ? <rect key={y} x={0} y={Y(y)} width={100} height={Y(LAWN_STRIPES[i + 1]!) - Y(y)} className="g-lawn-alt" /> : null,
        )}
        <path d={PATH_D} className="g-path" />
        <path d={PATH_D} className="g-path-edge" />
      </g>
      <path d={LAWN} className="g-lawn-edge" />
      {FLOWER_BEDS.map((b) => (
        <g key={b.xPct}>
          <ellipse cx={b.xPct} cy={Y(b.yPct)} rx={b.rx} ry={b.ry * 1.1} className="g-bed-rim" />
          <ellipse cx={b.xPct} cy={Y(b.yPct) + 0.4} rx={b.rx - 1.2} ry={b.ry * 1.1 - 0.9} className="g-bed" />
        </g>
      ))}
      {TUFT_SPOTS.map((t, i) => {
        const y = Y(t.yPct);
        const k = 0.6 + t.scale * 0.5;
        return <path key={i} d={`M${t.xPct - k} ${y} l${-0.2 * k} ${-2 * k} M${t.xPct} ${y} l0 ${-2.8 * k} M${t.xPct + k} ${y} l${0.3 * k} ${-1.9 * k}`} className="g-tuft" />;
      })}
      {PATH_STONES.map((s, i) => (
        <ellipse key={i} cx={s.xPct} cy={Y(s.yPct)} rx={2.1 * s.scale} ry={0.95 * s.scale} className="g-stone" />
      ))}
    </svg>
  );
});

const GardenFence = memo(function GardenFence(): ReactElement {
  const base = Y(FENCE_Y);
  const rail = (x1: number, x2: number): ReactElement => (
    <g>
      <rect x={x1} y={base - 5} width={x2 - x1} height={1} rx={0.4} className="g-fence-rail" />
      <rect x={x1} y={base - 2.4} width={x2 - x1} height={1} rx={0.4} className="g-fence-rail" />
    </g>
  );
  return (
    <svg className="g-fence" style={{ zIndex: depthZ(FENCE_Y) }} viewBox="0 0 100 110" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {rail(0, FENCE_GAP.from)}
      {rail(FENCE_GAP.to, 100)}
      {PICKET_XS.map((x) => (
        <path key={x} d={`M${x - 1.1} ${base} L${x - 1.1} ${base - 5.2} Q${x} ${base - 7} ${x + 1.1} ${base - 5.2} L${x + 1.1} ${base} Z`} className="g-picket" />
      ))}
      {[FENCE_GAP.from, FENCE_GAP.to].map((x) => (
        <g key={x}>
          <rect x={x - 1.2} y={base - 8} width={2.4} height={8.4} rx={0.8} className="g-post" />
          <circle cx={x} cy={base - 8.2} r={1.5} className="g-post-cap" />
        </g>
      ))}
    </svg>
  );
});

function Sky({ phase, growth }: { phase: SkyPhase; growth: ReturnType<typeof gardenGrowth> }): ReactElement {
  return (
    <div className="g-sky">
      {phase === 'night' && STAR_SPOTS.map((s, i) => (
        <span key={i} className="g-twinkle" data-size={s.size} style={{ '--x': s.xPct, '--y': s.yPct, '--delay': `${s.delayS}s` } as Vars}>
          <StarArt />
        </span>
      ))}
      <div className={`g-celestial g-${phase === 'night' ? 'moon' : 'sun'}`} data-phase={phase}>
        {phase === 'night' ? <MoonArt /> : <SunArt />}
      </div>
      {growth.rainbow && phase !== 'night' && (
        <div className="g-rainbow">
          <RainbowArt />
        </div>
      )}
      {CLOUD_LANES.slice(0, growth.clouds).map((c, i) => (
        <span key={i} className="g-cloud-lane" style={{ '--x': c.xPct, '--y': c.yPct, '--sc': c.scale, '--delay': `${c.delayS}s`, '--dur': `${c.durS}s` } as Vars}>
          <CloudArt />
        </span>
      ))}
    </div>
  );
}

/** 풍경 한 장. 위치·크기·겹침은 모두 core/gardenScene의 표에서 읽는다. interact가 없으면 눌리지 않는 그림이다 */
export function GardenScene({ save, content, interact, compact = false, hour, children }: Props): ReactElement {
  const phase = useSky(hour);
  const metFriends = Object.keys(save.friends).length;
  const growth = gardenGrowth(metFriends);
  const calm = save.settings.reducedMotion;
  const editing = interact?.editing ?? false;
  const decoName = (id: string): string => content.decorations.find((d) => d.id === id)?.nameKo ?? id;

  function onSceneClick(e: MouseEvent<HTMLDivElement>): void {
    if (!interact || (e.target as HTMLElement).closest('button')) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = r.width > 0 ? ((e.clientX - r.left) / r.width) * 100 : 50;
    const y = r.height > 0 ? ((e.clientY - r.top) / r.height) * 100 : 70;
    interact.onLawn(Math.min(96, Math.max(4, x)), Math.min(98, Math.max(46, y)));
  }

  return (
    <div
      className={`g-scene${calm ? ' calm' : ''}${compact ? ' compact' : ''}${interact ? '' : ' readonly'}${editing ? ' editing' : ''}`}
      data-testid={interact ? 'garden-stage' : undefined}
      data-sky={phase}
      data-tier={growth.tier}
      data-world={save.garden.backgroundWorldId}
      data-calm={calm}
      onClick={onSceneClick}
    >
      <Sky phase={phase} growth={growth} />
      <GardenLand />
      <GardenFence />

      {TREE_SPOTS.slice(0, growth.trees).map((t, i) => (
        <span key={i} className={`g-ent g-${t.kind}`} style={place(t, t.kind)}>
          <span className="g-shadow" />
          {t.kind === 'tree' ? <TreeArt tone={i % 2 === 1 ? 1 : 0} /> : <BushArt />}
        </span>
      ))}

      {FLOWER_SPOTS.slice(0, growth.flowers).map((f, i) => (
        <span key={i} className="g-ent g-flower" style={place(f, 'flower', { '--delay': `${-(i * 0.7) % 4}s` })}>
          <FlowerArt hue={f.hue} />
        </span>
      ))}

      <div className="g-layer" data-testid={interact ? 'deco-stage' : undefined}>
        {DECO_ANCHORS.map((a, slot) => {
          const id = save.garden.decorationSlots[slot] ?? null;
          const target = interact?.targetKind === 'decoration';
          const popped = interact?.decoPop?.slot === slot;
          const art = id ? (
            <span className={`g-deco-art${popped ? ` pop-${interact.decoPop!.key % 2}` : ''}`}>
              <DecorationArt id={id} size={64} animate={!calm} />
            </span>
          ) : (
            <span className="g-ring" aria-hidden="true">
              <StarIcon />
            </span>
          );
          return (
            <span key={slot} className="g-ent g-spot-ent" data-empty={!id} style={place(a, 'decoration', { '--pad': '12px', ...(popped ? { '--z': depthZ(a.yPct) + 5000 } : {}) })}>
              {id && <span className="g-shadow" />}
              {interact ? (
                <button type="button" className="g-spot" data-testid={`deco-slot-${slot}`} data-target={target} aria-label={id ? decoName(id) : '장식 자리'} onClick={() => (target ? interact.onDeco(slot) : id ? interact.onDeco(slot) : undefined)}>
                  {art}
                </button>
              ) : (
                <span className="g-spot">{art}</span>
              )}
              {popped && id && (
                <span className="g-label" data-testid="deco-label" role="status">
                  {decoName(id)}
                </span>
              )}
              {popped && (
                <span className="g-glints" aria-hidden="true">
                  <StarArt /><StarArt /><StarArt />
                </span>
              )}
            </span>
          );
        })}
      </div>

      {FRIEND_ANCHORS.map((a, slot) => {
        const id = save.garden.friendSlots[slot] ?? null;
        const ch = id ? content.characters.find((c) => c.id === id) ?? null : null;
        const target = interact?.targetKind === 'friend';
        const bubble = interact?.bubble?.slot === slot ? interact.bubble : null;
        const hearts = interact?.hearts.filter((h) => h.slot === slot) ?? [];
        const stroll = FRIEND_STROLL[slot]!;
        const edge = a.xPct < 33 ? 'l' : a.xPct > 67 ? 'r' : 'c';
        const sprite = ch ? (
          <span className="g-sprite" style={{ animationDelay: `${stroll.breatheDelayS}s` }}>
            <span className={`g-hop${interact?.wiggle.includes(slot) ? ' wiggle' : ''}${interact?.hop?.slot === slot ? ` hop-${interact.hop.key % 2}` : ''}`}>
              <CharacterSprite appearance={appearanceOf(save, content, ch.id)} nameKo={ch.nameKo} heightPx={84} />
            </span>
          </span>
        ) : (
          <span className="g-ring" aria-hidden="true">
            <HeartIcon />
          </span>
        );
        return (
          <span
            key={slot}
            className="g-ent g-spot-ent g-friend"
            data-empty={!ch}
            data-edge={edge}
            style={place(a, 'friend', {
              '--pad': '12px',
              '--range': stroll.rangePct,
              '--stroll': `${stroll.durS}s`,
              '--delay': `${stroll.delayS}s`,
              ...(bubble || hearts.length ? { '--z': depthZ(a.yPct) + 5000 } : {}),
            })}
          >
            {ch && <span className="g-shadow" />}
            {interact ? (
              <button type="button" className="g-spot" data-testid={`friend-slot-${slot}`} data-target={target} aria-label={ch ? ch.nameKo : '친구 자리'} onClick={() => (target ? interact.onFriend(slot) : ch ? interact.onFriend(slot) : undefined)}>
                {sprite}
              </button>
            ) : (
              <span className="g-spot">{sprite}</span>
            )}
            {bubble && (
              <span className="g-bubble" data-testid="greeting" data-level={bubble.level} role="status">
                {bubble.text}
              </span>
            )}
            {hearts.map((h) => (
              <span key={h.key} className="g-hearts" aria-hidden="true">
                {Array.from({ length: h.count }, (_, i) => (
                  <HeartIcon key={i} style={{ '--i': i } as CSSProperties} />
                ))}
              </span>
            ))}
          </span>
        );
      })}

      {BUTTERFLY_SPOTS.slice(0, phase === 'night' ? 0 : growth.butterflies).map((b, i) => (
        <span
          key={i}
          className="g-ent g-butterfly"
          data-route={b.route}
          style={place({ xPct: b.xPct, yPct: b.yPct, scale: 1 }, 'butterfly', { '--z': 3000, '--delay': `${b.delayS}s`, '--dur': `${b.durS}s` })}
        >
          <ButterflyArt hue={b.hue} />
        </span>
      ))}

      {PETAL_LANES.slice(0, growth.petals).map((p, i) => (
        <span key={i} className="g-petal" style={{ '--x': p.xPct, '--delay': `${p.delayS}s`, '--dur': `${p.durS}s`, '--drift': p.driftPct * (i % 2 ? -1 : 1) } as Vars}>
          <PetalArt />
        </span>
      ))}

      {phase === 'night' && FIREFLY_SPOTS.slice(0, growth.fireflies).map((f, i) => (
        <span key={i} className="g-firefly" style={{ '--x': f.xPct, '--y': f.yPct, '--delay': `${f.delayS}s`, '--dur': `${f.durS}s` } as Vars} />
      ))}

      <div className="g-tint" aria-hidden="true" />

      {interact?.sparkles.map((s) => (
        <span key={s.key} className="g-spark" data-testid="lawn-spark" style={{ '--x': s.x, '--y': s.y } as Vars} aria-hidden="true">
          <StarArt /><StarArt /><StarArt />
        </span>
      ))}
      {children}
    </div>
  );
}

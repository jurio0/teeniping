import { useEffect, useMemo, useRef, useState } from 'react';
import { CharacterSprite } from '../render/CharacterSprite';
import { collectionProgress, isSeasonComplete } from '../core/collection';
import { SEASON_IDS, SEASON_NAME_KO, type SeasonId } from '../content/roster';
import { SEASON_STYLE } from '../core/phoneStyle';
import type { CharacterDef, SourceGrade } from '../core/types';
import { useApp, useUi } from '../app/store';
import { JewelstarPhone } from './JewelstarPhone';
import { StarIcon } from './icons';
import { useWindowedGrid } from './useWindowedGrid';

/** 칸 배치. CSS(.dex-grid / .dex-cell)와 같은 값을 쓴다 */
const COLUMNS = 4;
const ROW_HEIGHT = 112;
const GAP = 8;
/** 크기를 아직 못 잰 첫 렌더에도 이만큼은 그린다 */
const VIEWPORT_FALLBACK = 560;

const GRADE_CLASS: Record<SourceGrade, string> = { 일반: 'grade-common', 로열: 'grade-royal', 레전드: 'grade-legend', '기타·미분류': 'grade-etc' };

/** 가장 최근에 만난 친구의 시즌. 아무도 없으면 1기 */
function latestSeason(characters: readonly CharacterDef[], friends: Record<string, { firstCaughtAt: string }>): SeasonId {
  let best: { at: string; season: SeasonId } | null = null;
  for (const c of characters) {
    const f = Object.hasOwn(friends, c.id) ? friends[c.id] : undefined;
    if (f && (!best || f.firstCaughtAt > best.at)) best = { at: f.firstCaughtAt, season: c.seasonId };
  }
  return best?.season ?? 's1';
}

/** 쌍둥이 이름("노라핑&노리핑")은 &에서 줄을 나눌 수 있게 한다. &가 없으면 그대로 */
function twinName(name: string): React.ReactNode {
  const parts = name.split('&');
  if (parts.length !== 2) return name;
  return (
    <>
      {parts[0]}&amp;<wbr />
      {parts[1]}
    </>
  );
}

/** 처음 만난 날을 "2026년 11월 20일"처럼. 읽을 수 없으면 빈 문자열 */
function dateKo(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
}

/**
 * 도감. 시즌 탭 + 4열 칸(보이는 행만 그림) + 칸을 누르면 상세 시트.
 * 만난 친구는 컬러 카드(등급 테두리), 못 만난 친구는 실루엣과 `?`이고 이름·등급이 새지 않는다.
 * 시즌을 모두 만나면 탭에 별, 그 시즌을 열면 완성 띠와 폰 꾸미기 보상 미리보기가 나온다.
 */
export function Collection() {
  const { controller, content } = useApp();
  const ui = useUi();
  const p = collectionProgress(content, ui.save);
  const complete = p.met === p.total;
  const [season, setSeason] = useState<SeasonId>(() => latestSeason(content.characters, ui.save.friends));
  const [openId, setOpenId] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const list = useMemo(() => content.characters.filter((c) => c.seasonId === season), [content.characters, season]);
  const win = useWindowedGrid(scroller, { itemCount: list.length, columns: COLUMNS, rowHeight: ROW_HEIGHT, gap: GAP, overscanRows: 2, viewportFallback: VIEWPORT_FALLBACK });
  const seasonDone = isSeasonComplete(content, ui.save, season);

  // 탭을 바꾸면 시트를 닫고 맨 위로 돌아간다
  useEffect(() => {
    setOpenId(null);
    if (scroller.current) scroller.current.scrollTop = 0;
  }, [season]);

  const metOf = (id: string): boolean => Object.hasOwn(ui.save.friends, id);
  const visible = list.slice(win.firstIndex, Math.max(win.firstIndex, win.lastIndex + 1));
  const opened = openId ? (content.characters.find((c) => c.id === openId) ?? null) : null;

  return (
    <div className="screen collection-screen" data-testid="collection">
      <header className="hud-top">
        <button type="button" className="btn hud-btn" data-testid="close-collection" onClick={() => controller.closeCollection()}>
          돌아가기
        </button>
        <p className="badge" data-testid="collection-count" aria-live="polite">
          {p.met}/{p.total}
        </p>
      </header>
      <h1 className="title">티니핑 도감</h1>
      {complete && (
        <p className="instruction collection-complete" data-testid="collection-complete" role="status">
          도감 완성! 모두 친구가 되었어요
        </p>
      )}

      <div className="season-tabs" role="tablist" aria-label="시즌">
        {SEASON_IDS.map((s) => {
          const b = p.bySeason[s];
          const done = b.total > 0 && b.met === b.total;
          return (
            <button
              key={s}
              type="button"
              role="tab"
              className={`season-tab${s === season ? ' selected' : ''}${done ? ' complete' : ''}`}
              data-testid={`season-tab-${s}`}
              data-complete={done}
              aria-selected={s === season}
              onClick={() => setSeason(s)}
            >
              <span className="season-tab-name">{SEASON_NAME_KO[s]}</span>
              <span className="season-tab-count">
                {done && <StarIcon className="season-star" data-testid="season-star" />}
                {b.met}/{b.total}
              </span>
            </button>
          );
        })}
      </div>

      {seasonDone && <SeasonBanner season={season} />}

      <div className="dex-scroll" ref={scroller} data-testid="collection-grid">
        <div className="dex-sizer" style={{ height: win.totalHeight }}>
          <div className="dex-grid" style={{ transform: `translateY(${win.offsetTop}px)` }}>
            {visible.map((ch) => {
              const met = metOf(ch.id);
              const a = content.appearances.find((x) => x.id === (ui.save.friends[ch.id]?.activeAppearanceId ?? ch.primaryAppearanceId)) ?? null;
              return (
                <button
                  key={ch.id}
                  type="button"
                  className={`dex-cell${met ? ` ${GRADE_CLASS[ch.grade]}` : ' silhouette'}${ch.kind === 'twin' ? ' twin' : ''}`}
                  data-testid={`dex-${ch.id}`}
                  data-met={met}
                  data-kind={ch.kind}
                  aria-label={met ? ch.nameKo : '아직 못 만난 친구'}
                  onClick={() => setOpenId(ch.id)}
                >
                  {met ? (
                    <>
                      <CharacterSprite appearance={a} nameKo={ch.nameKo} heightPx={64} lazy />
                      <span className="dex-name">{ch.kind === 'twin' ? twinName(ch.nameKo) : ch.nameKo}</span>
                    </>
                  ) : (
                    <>
                      <span className="dex-shadow" aria-hidden="true">
                        {a && <img src={a.assetUrl} alt="" draggable={false} loading="lazy" decoding="async" style={{ height: 64, width: 'auto' }} />}
                      </span>
                      <span className="dex-name">?</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {opened && <DexDetail character={opened} onClose={() => setOpenId(null)} />}
    </div>
  );
}

/** 시즌 완성 띠: 별 + 이름 + 열린 폰 꾸미기 미리보기 */
function SeasonBanner({ season }: { season: SeasonId }) {
  const ui = useUi();
  const reward = SEASON_STYLE[season];
  const reduced = ui.save.settings.reducedMotion;
  const style = {
    gem: reward.kind === 'gem' ? (reward.id as typeof ui.save.phone.gem) : ui.save.phone.gem,
    ribbon: reward.kind === 'ribbon' ? (reward.id as typeof ui.save.phone.ribbon) : ui.save.phone.ribbon,
  };
  return (
    <div className={`season-banner${reduced ? '' : ' animate'}`} data-testid="season-complete-banner" role="status">
      <StarIcon className="season-banner-star" />
      <span className="season-banner-text">{SEASON_NAME_KO[season]} 친구를 모두 만났어요!</span>
      <JewelstarPhone strength={0} ringId={0} faces={[null, null, null, null, null]} style={style} reducedMotion={reduced} widthPx={44} />
    </div>
  );
}

/** 상세 시트. 못 만난 칸은 이름도 등급도 보이지 않는다 */
function DexDetail({ character: ch, onClose }: { character: CharacterDef; onClose: () => void }) {
  const { content } = useApp();
  const ui = useUi();
  const friend = Object.hasOwn(ui.save.friends, ch.id) ? ui.save.friends[ch.id] : undefined;
  const met = !!friend;
  const forms = ch.appearanceIds;
  const unlocked = new Set(friend?.unlockedAppearanceIds ?? []);
  const appearanceOf = (id: string) => content.appearances.find((x) => x.id === id) ?? null;
  const active = appearanceOf(friend?.activeAppearanceId ?? ch.primaryAppearanceId);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  // 큰 그림은 원본을 넘겨 키우지 않는다: 최대 min(원본 높이, 200px)
  const big = Math.min(200, active?.height ?? 200);

  return (
    <div className="dex-sheet-backdrop" onClick={onClose}>
      <div
        className={`dex-sheet${met ? ` ${GRADE_CLASS[ch.grade]}` : ' silhouette'}`}
        data-testid="dex-detail"
        role="dialog"
        aria-modal="true"
        aria-label={met ? ch.nameKo : '아직 못 만난 친구'}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dex-sheet-art">
          {met ? (
            <CharacterSprite appearance={active} nameKo={ch.nameKo} heightPx={big} />
          ) : (
            <span className="dex-shadow" aria-hidden="true">
              {active && <img src={active.assetUrl} alt="" draggable={false} style={{ height: big, width: 'auto' }} />}
            </span>
          )}
        </div>
        {met ? (
          <>
            <h2 className="dex-sheet-name">{ch.nameKo}</h2>
            <p className="dex-sheet-meta">
              {SEASON_NAME_KO[ch.seasonId]} · {ch.grade}
            </p>
            {dateKo(friend.firstCaughtAt) && <p className="dex-sheet-date" data-testid="dex-detail-date">처음 만난 날 {dateKo(friend.firstCaughtAt)}</p>}
            {forms.length > 1 && (
              <div className="dex-sheet-forms" data-testid="dex-detail-forms">
                <p className="dex-sheet-forms-count">
                  다른 모습 {forms.filter((f) => unlocked.has(f)).length}/{forms.length}
                </p>
                <div className="dex-form-row">
                  {forms.map((f) => {
                    const open = unlocked.has(f);
                    const a = appearanceOf(f);
                    return (
                      <span key={f} className={`dex-form${open ? '' : ' silhouette'}`} data-testid={`dex-form-${f}`} data-unlocked={open}>
                        {a && (
                          <img
                            src={a.assetUrl}
                            alt={open ? ch.nameKo : ''}
                            draggable={false}
                            loading="lazy"
                            decoding="async"
                            style={open ? undefined : { filter: 'brightness(0) opacity(0.35)' }}
                          />
                        )}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        ) : (
          <p className="dex-sheet-unknown">아직 못 만났어</p>
        )}
        <button ref={closeRef} type="button" className="btn dex-sheet-close" data-testid="dex-detail-close" onClick={onClose}>
          닫기
        </button>
      </div>
    </div>
  );
}

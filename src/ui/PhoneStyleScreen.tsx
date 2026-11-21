import { useApp, useUi } from '../app/store';
import { SEASON_IDS, SEASON_NAME_KO, type SeasonId } from '../content/roster';
import { GEM_IDS, RIBBON_IDS, SEASON_STYLE, isStyleUnlocked, type GemId, type RibbonId, type StyleKind } from '../core/phoneStyle';
import { JewelstarPhone } from './JewelstarPhone';
import { HeartIcon } from './icons';

function BowIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 12 C7 5 2 7 3 12 C4 17 9 16 12 12 Z" fill="#f58ab5" />
      <path d="M12 12 C17 5 22 7 21 12 C20 17 15 16 12 12 Z" fill="#fff" stroke="#f58ab5" strokeWidth="1.4" />
      <circle cx="12" cy="12" r="2.4" fill="#f6c85a" />
    </svg>
  );
}

const GEM_SWATCH: Record<GemId, string> = { pink: '#f58ab5', mint: '#7fd3ae', sky: '#7fc6f2', lavender: '#b9a2f0', yellow: '#ffd75e', rose: '#f06a8c' };
const RIBBON_SWATCH: Record<RibbonId, string> = { pink: '#f58ab5', white: '#ffffff', mint: '#8fd9b6', sky: '#8fcdf5', lavender: '#c3aff2', yellow: '#ffdf7a' };

/** 어느 시즌을 모두 만나면 이 색이 열리는가. 기본 색이면 null */
function seasonFor(kind: StyleKind, id: string): SeasonId | null {
  return SEASON_IDS.find((s) => SEASON_STYLE[s].kind === kind && SEASON_STYLE[s].id === id) ?? null;
}

function LockIcon() {
  return (
    <svg className="style-lock" data-testid="style-lock" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="5" y="11" width="14" height="10" rx="3" fill="#8b7aa8" stroke="#5d4a7c" strokeWidth="1.4" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="#5d4a7c" strokeWidth="2" strokeLinecap="round" />
      <circle cx="12" cy="16" r="1.6" fill="#fff" />
    </svg>
  );
}

function Swatch({ kind, id, color }: { kind: StyleKind; id: GemId | RibbonId; color: string }) {
  const { controller } = useApp();
  const ui = useUi();
  const phone = ui.save.phone;
  const open = isStyleUnlocked(phone, kind, id);
  const chosen = (kind === 'gem' ? phone.gem : phone.ribbon) === id;
  const season = seasonFor(kind, id);
  const name = kind === 'gem' ? '보석' : '리본';
  const label = open ? `${name} ${id}` : `${name} ${id}, ${season ? SEASON_NAME_KO[season] : ''} 친구를 모두 만나면 열려요`;
  return (
    <button
      type="button"
      className={`style-swatch${chosen ? ' chosen' : ''}${open ? '' : ' locked'}`}
      data-testid={`style-${kind}-${id}`}
      data-locked={!open}
      data-unlock-season={open ? undefined : (season ?? undefined)}
      aria-pressed={chosen}
      aria-disabled={!open}
      aria-label={label}
      onClick={() => {
        if (!open) return; // 잠긴 색은 눌러도 아무 일도 없다
        void controller.selectPhoneStyle(kind === 'gem' ? { gem: id as GemId } : { ribbon: id as RibbonId });
      }}
    >
      <span className="style-dot" style={{ background: color, border: color === '#ffffff' ? '2px solid #e2b8cf' : undefined }} />
      {!open && <LockIcon />}
      {!open && season && <span className="style-season">{SEASON_NAME_KO[season]}</span>}
    </button>
  );
}

/** 폰 꾸미기: 보석과 리본 색을 고른다. 시즌의 친구를 모두 만나면 그 시즌 색이 열린다 */
export function PhoneStyleScreen() {
  const { controller } = useApp();
  const ui = useUi();
  const phone = ui.save.phone;
  return (
    <div className="screen phone-style-screen" data-testid="phone-style">
      <header className="hud-top">
        <button type="button" className="btn hud-btn" data-testid="close-phone-style" onClick={() => controller.closePhoneStyle()}>
          돌아가기
        </button>
      </header>
      <h1 className="title">폰 꾸미기</h1>
      <div className="style-preview" data-testid="style-preview">
        <JewelstarPhone strength={0} ringId={0} faces={[null, null, null, null, null]} style={{ gem: phone.gem, ribbon: phone.ribbon }} reducedMotion={ui.save.settings.reducedMotion} widthPx={104} />
      </div>
      <section aria-label="보석" className="style-group" data-testid="style-group-gem">
        <h2 className="style-heading"><HeartIcon className="style-heading-icon" /> 보석</h2>
        <div className="style-row">
          {GEM_IDS.map((g) => (
            <Swatch key={g} kind="gem" id={g} color={GEM_SWATCH[g]} />
          ))}
        </div>
      </section>
      <section aria-label="리본" className="style-group" data-testid="style-group-ribbon">
        <h2 className="style-heading"><BowIcon className="style-heading-icon" /> 리본</h2>
        <div className="style-row">
          {RIBBON_IDS.map((r) => (
            <Swatch key={r} kind="ribbon" id={r} color={RIBBON_SWATCH[r]} />
          ))}
        </div>
      </section>
    </div>
  );
}

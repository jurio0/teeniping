import { useState, type ReactNode } from 'react';
import { useApp, useUi } from '../app/store';
import {
  DEFAULT_PHONE_STYLE, FRIENDS_PER_UNLOCK, STYLE_IDS, STYLE_KINDS, isStyleUnlocked, itemRequiredFriends, nextUnlock, styleNameKo,
  type PhoneStyle, type StyleKind,
} from '../core/phoneStyle';
import { JewelstarPhone } from './JewelstarPhone';
import { HeartIcon, StarIcon } from './icons';

const KIND_LABEL: Record<StyleKind, string> = { gem: '보석', ribbon: '리본', body: '본체', screen: '화면', crown: '왕관', charm: '폰줄', sticker: '스티커' };

/** 탭 그림. 글자는 작은 라벨이 맡고 그림이 주(主)다 */
const KIND_ICON: Record<StyleKind, ReactNode> = {
  gem: <HeartIcon />,
  ribbon: (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 12 C7 5 2 7 3 12 C4 17 9 16 12 12 Z" fill="#f58ab5" />
      <path d="M12 12 C17 5 22 7 21 12 C20 17 15 16 12 12 Z" fill="#fff" stroke="#f58ab5" strokeWidth="1.4" />
      <circle cx="12" cy="12" r="2.4" fill="#f6c85a" />
    </svg>
  ),
  body: (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="5" y="2.5" width="14" height="19" rx="4.5" fill="#f3c6e6" stroke="#a98be0" strokeWidth="1.6" />
      <rect x="7.6" y="6" width="8.8" height="9" rx="2.4" fill="#fff" opacity=".7" />
    </svg>
  ),
  screen: (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="3.5" y="4" width="17" height="16" rx="4" fill="#4b3a8f" stroke="#f6c85a" strokeWidth="1.8" />
      <path d="M12 7.6l1.2 2.5 2.7.4-2 1.9.5 2.7-2.4-1.3-2.4 1.3.5-2.7-2-1.9 2.7-.4z" fill="#fff6b8" />
    </svg>
  ),
  crown: (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M3.5 18.5 L4.8 7.5 L9.2 12 L12 5 L14.8 12 L19.2 7.5 L20.5 18.5 Z" fill="#f6c85a" stroke="#c98a22" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="12" cy="13.4" r="1.7" fill="#f58ab5" />
    </svg>
  ),
  charm: (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 2.5 C12 6 11 8 11 10" fill="none" stroke="#c98a22" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="11" cy="11.6" r="1.8" fill="#fff" stroke="#e8a0c0" strokeWidth="1.1" />
      <path d="M11 22 C5 18 5.5 13.6 8.2 13.6 C9.6 13.6 10.6 14.5 11 15.4 C11.4 14.5 12.4 13.6 13.8 13.6 C16.5 13.6 17 18 11 22Z" fill="#f58ab5" stroke="#d9628f" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  ),
  sticker: (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 2.8l2.6 5.4 5.9.8-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.2 5.9-.8z" fill="#ffd75e" stroke="#fff" strokeWidth="2.2" strokeLinejoin="round" paintOrder="stroke" />
      <path d="M12 2.8l2.6 5.4 5.9.8-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.2 5.9-.8z" fill="#ffd75e" stroke="#e0a82a" strokeWidth="1.1" strokeLinejoin="round" />
    </svg>
  ),
};

function LockIcon() {
  return (
    <svg className="style-lock" data-testid="style-lock" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="5" y="11" width="14" height="10" rx="3" fill="#8b7aa8" stroke="#5d4a7c" strokeWidth="1.4" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="#5d4a7c" strokeWidth="2" strokeLinecap="round" />
      <circle cx="12" cy="16" r="1.6" fill="#fff" />
    </svg>
  );
}

/** 맨 위 띠: 만난 친구 수, 다음 선물까지 남은 수, 다음 항목의 흐린 미리보기 */
function ProgressStrip({ met }: { met: number }) {
  const next = nextUnlock(met);
  const filled = met % FRIENDS_PER_UNLOCK;
  return (
    <div className="style-progress" data-testid="style-progress" data-next={next ? `${next.item.kind}:${next.item.id}` : undefined}>
      <div className="style-progress-text">
        <span className="style-progress-friends">
          <HeartIcon className="style-progress-heart" /> 친구 {met}마리
        </span>
        {next ? (
          <>
            <span className="style-progress-next">다음 선물까지 {next.friendsNeeded}마리</span>
            <span className="style-pips" aria-hidden="true">
              {Array.from({ length: FRIENDS_PER_UNLOCK }, (_, i) => (
                <StarIcon key={i} className={`style-pip${i < filled ? ' on' : ''}`} />
              ))}
            </span>
          </>
        ) : (
          <span className="style-progress-next done">
            <StarIcon className="style-progress-star" /> 꾸미기를 모두 모았어요!
          </span>
        )}
      </div>
      {next && (
        <div className="style-progress-gift" aria-hidden="true">
          <JewelstarPhone strength={0} ringId={0} faces={[]} style={{ ...DEFAULT_PHONE_STYLE, [next.item.kind]: next.item.id }} reducedMotion widthPx={34} />
        </div>
      )}
    </div>
  );
}

/** 폰 꾸미기: 종류 탭에서 항목을 고른다. 친구를 5마리 만날 때마다 항목이 하나씩 열린다 */
export function PhoneStyleScreen() {
  const { controller } = useApp();
  const ui = useUi();
  const phone = ui.save.phone;
  const reduced = ui.save.settings.reducedMotion;
  const met = Object.keys(ui.save.friends).length;
  const [kind, setKind] = useState<StyleKind>('gem');
  return (
    <div className="screen phone-style-screen" data-testid="phone-style">
      <header className="style-head">
        <button type="button" className="btn hud-btn" data-testid="close-phone-style" onClick={() => controller.closePhoneStyle()}>
          돌아가기
        </button>
        <h1 className="title">폰 꾸미기</h1>
      </header>
      <ProgressStrip met={met} />
      <div className="style-preview" data-testid="style-preview">
        <JewelstarPhone strength={0} ringId={0} faces={[null, null, null, null, null]} style={phone} reducedMotion={reduced} widthPx={84} />
      </div>
      <div className="style-tabs" role="tablist" aria-label="꾸미기 종류">
        {STYLE_KINDS.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            className={`style-tab${k === kind ? ' selected' : ''}`}
            data-testid={`style-tab-${k}`}
            aria-selected={k === kind}
            onClick={() => setKind(k)}
          >
            <span className="style-tab-icon">{KIND_ICON[k]}</span>
            <span className="style-tab-label">{KIND_LABEL[k]}</span>
          </button>
        ))}
      </div>
      <div className="style-scroll">
        <div className="style-grid" role="tabpanel" aria-label={KIND_LABEL[kind]} data-testid={`style-group-${kind}`}>
          {STYLE_IDS[kind].map((id) => {
            const open = isStyleUnlocked(phone, kind, id);
            const chosen = phone[kind] === id;
            const need = open ? null : itemRequiredFriends(kind, id);
            const name = styleNameKo(kind, id);
            return (
              <button
                key={id}
                type="button"
                className={`style-item${chosen ? ' chosen' : ''}${open ? '' : ' locked'}`}
                data-testid={`style-${kind}-${id}`}
                data-locked={!open}
                data-unlock-friends={need ?? undefined}
                aria-pressed={chosen}
                aria-disabled={!open}
                aria-label={open ? name : `${name}, 친구 ${need}마리를 만나면 열려요`}
                onClick={() => {
                  if (!open) return; // 잠긴 항목은 눌러도 아무 일도 없다
                  void controller.selectPhoneStyle({ [kind]: id } as Partial<PhoneStyle>);
                }}
              >
                <span className="style-thumb">
                  <JewelstarPhone strength={0} ringId={0} faces={[]} style={{ ...DEFAULT_PHONE_STYLE, [kind]: id }} reducedMotion widthPx={52} />
                  {!open && <LockIcon />}
                </span>
                <span className="style-item-name">{open ? name : `친구 ${need}마리`}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

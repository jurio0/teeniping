import { DEFAULT_PHONE_STYLE, type PhoneStyle, type StyleItem } from '../core/phoneStyle';
import { JewelstarPhone } from './JewelstarPhone';

/**
 * 폰 꾸미기가 새로 열렸을 때의 도장: 그 항목을 입힌 폰과 이름.
 * 입력을 막지 않는다(pointer-events: none). 다음 만남이 시작되면 컨트롤러가 거둔다.
 */
export function StyleUnlockStamp({ items, phone, reducedMotion }: { items: readonly StyleItem[]; phone: PhoneStyle; reducedMotion: boolean }) {
  const first = items[0];
  if (!first) return null;
  const more = items.length - 1;
  const name = more > 0 ? `${first.nameKo} 외 ${more}개` : first.nameKo;
  return (
    <div
      className={`style-stamp${reducedMotion ? '' : ' animate'}`}
      data-testid="style-unlock-stamp"
      data-item={`${first.kind}:${first.id}`}
      role="status"
      aria-label={`새 꾸미기가 열렸어요! ${name}`}
    >
      <JewelstarPhone
        strength={0}
        ringId={0}
        faces={[]}
        style={{ ...DEFAULT_PHONE_STYLE, ...phone, [first.kind]: first.id }}
        reducedMotion={reducedMotion}
        widthPx={58}
      />
      <span className="style-stamp-text">
        <span className="style-stamp-title">새 꾸미기!</span>
        <span className="style-stamp-name">{name}</span>
      </span>
    </div>
  );
}

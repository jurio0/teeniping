# 폰 꾸미기 확장 + 살아 있는 정원 설계

목표: (1) 폰 꾸미기를 종류도 많고 보기에도 화려하게. 친구를 **5마리 만날 때마다 꾸미기 한 개**가 열린다.
(2) "내 정원"을 목록이 아니라 진짜 정원 풍경으로.

## A. 폰 꾸미기

### 도메인 모양 (`src/core/phoneStyle.ts`가 유일한 주인)

꾸미기는 **종류(kind)별로 하나씩** 고른다. 7종류. 종류마다 기본 항목이 있고 항상 열려 있다.

| kind | 기본 id | 열리는 항목 수 | 그림이 바꾸는 곳 |
|---|---|---|---|
| gem 보석 | pink | 5 (mint sky lavender yellow rose, 기존 id 유지) | 왕관 가운데 하트 보석 색 |
| ribbon 리본 | pink | 5 (white mint sky lavender yellow, 기존 id 유지) | 오른쪽 윗 나비매듭 색 |
| body 본체 | dream | 6 | 본체 그라데이션과 테두리 |
| screen 화면 | night | 5 | 화면 배경(그라데이션 + 무늬) |
| crown 왕관 | classic | 4 | 왕관 모양 |
| charm 폰줄 | none | 5 | 폰 아래로 달랑거리는 장식 |
| sticker 스티커 | none | 5 | 본체 빈 곳에 붙는 스티커 |

열리는 항목 합계 = 5+5+6+5+4+5+5 = **35**. 친구는 175마리라 5마리마다 1개씩이면 정확히 35개가 모두 열린다.

```ts
export const STYLE_KINDS = ['gem','ribbon','body','screen','crown','charm','sticker'] as const;
export type StyleKind = typeof STYLE_KINDS[number];
export const STYLE_IDS: { readonly [K in StyleKind]: readonly string[] } // 종류별 id 전체(기본 첫째). 타입은 as const 리터럴 유니언으로
export interface PhoneStyle { gem: GemId; ribbon: RibbonId; body: BodyId; screen: ScreenId; crown: CrownId; charm: CharmId; sticker: StickerId }
export interface PhoneSave extends PhoneStyle { unlocked: string[] }   // 'gem:mint' 형식 항목 id. 평평한 필드 유지(옛 저장 호환)

export interface StyleItem { kind: StyleKind; id: string; nameKo: string }
/** 해금 순서 표. 35개. n번째 항목은 친구 5n마리를 만나면 열린다. 이 표가 해금 규칙의 유일한 원천. */
export const PHONE_CATALOG: readonly StyleItem[]
export const FRIENDS_PER_UNLOCK = 5
export function unlockedCountFor(metFriends: number): number            // min(35, floor(met/5))
export function nextUnlock(metFriends: number): { item: StyleItem; friendsNeeded: number } | null  // 다 열었으면 null
export function unlockMilestones(phone: PhoneSave, metFriends: number): PhoneSave // 카탈로그 앞에서 N개를 합집합으로 연다. 이미 열렸으면 같은 객체(멱등). 옛 저장의 시즌 보상은 그대로 남는다(절대 줄이지 않는다)
export function itemRequiredFriends(kind: StyleKind, id: string): number | null    // 이 항목이 열리는 친구 수(5의 배수). 기본이면 null
export function newlyUnlockedItems(before: PhoneSave, after: PhoneSave): StyleItem[] // 카탈로그 순서
selectPhoneStyle(phone, pick: Partial<PhoneStyle>) // 지금처럼 하나라도 잠겼거나 모르는 id면 전체 거부, 바뀐 게 없으면 같은 객체
```

카탈로그 순서는 종류가 골고루 섞이게 라운드로빈에 가깝게 정한다(첫 열쇠부터 새 종류를 만나게). 이름은 한글로, 아이가 읽기 쉬운 짧은 말(`별왕관`, `무지개 본체`).
후보: body `sunset 노을` `mint 민트` `sky 하늘` `cream 크림` `galaxy 은하` `rainbow 무지개` / screen `starry 별밤` `candy 사탕` `ocean 바다` `forest 숲` `aurora 오로라` / crown `tiara 티아라` `flower 꽃관` `cat 고양이귀` `star 별왕관` / charm `heart-bead 하트구슬` `star-dangle 별방울` `bunny 토끼` `cherry 체리` `moon 달` / sticker `stars 별` `hearts 하트` `flowers 꽃` `sparkle 반짝이` `rainbow 무지개`. 더 좋은 이름이 있으면 바꿔도 된다. id는 영문 소문자 kebab.

**삭제:** `SEASON_STYLE`과 시즌 완성 → 보상 연결(`unlockSeasonReward`). 시즌 완성 자체는 계속 축하하지만(도장, 도감 띠) 더는 꾸미기를 열지 않는다.

### 저장·진행

- `migrateSave`(순수): `phone`이 없으면 기본값, 있으면 **없는 종류 필드를 기본으로 채우고**, 그다음 `unlockMilestones(phone, friends 수)`를 적용한다. `friends` 수는 `dropUnknownFriends` 뒤의 값. 그래서 이미 친구가 많은 옛 저장도 열어 보면 바로 N개가 열려 있다. `validatePhone`은 7종류와 `STYLE_IDS`로 일반화: 모르는 항목·중복·너무 긴 목록 거부, 종류별 기본 항목은 항상 열려 있어야 하고, 고른 것은 열려 있어야 한다.
- `applyCatch`(progression.ts): 새 친구가 생기면 `unlockMilestones(save.phone, 새 friends 수)`. 이미 있던 친구를 다시 만나면 수는 그대로라 변화 없음. 시즌 보상 호출은 지운다.
- `collection.ts`의 `newlyUnlockedSeason`은 이제 `isSeasonComplete`의 before/after 비교로 바꾼다(`(content, before, after)`). 시즌 도장은 계속 나온다.

### 화면

- `JewelstarPhone.tsx`: 7종류가 모두 그림에 반영된다. 인라인 SVG, 글자 없음, 기존 `data-testid`(`phone-body` `phone-crown` `phone-gem` `phone-ribbon` …) 유지. 새 종류도 `data-style-<kind>` 속성이나 `phone-charm`/`phone-sticker` 같은 test id를 단다. 기본 항목은 지금 그림과 같아야 한다(시각 회귀 없음). 각 항목의 그림은 눈에 띄게 달라야 한다(색만 바꾸지 말고 모양·무늬·질감까지). 화면 무늬와 폰줄 달랑거림은 `reducedMotion`이면 가만히 있는다. 이 컴포넌트가 캐치 화면에도 쓰이니 성능을 가볍게 유지하고, 데이터는 표(레코드)로 두고 분기 사슬을 쓰지 않는다. `useId`로 만든 id를 그라데이션에 쓰는 지금 방식 유지.
- `PhoneStyleScreen.tsx`: 큰 폰 미리보기 + **종류 탭 7개**(아이콘 위주, 작은 글자 라벨) + 항목 격자. 항목 썸네일은 그 항목만 바꾼 작은 `JewelstarPhone`(widthPx 약 52)로 그려서 따로 그림 파일이 필요 없게 한다. 잠긴 항목은 흐리게 + 자물쇠 + "친구 N마리"(필요한 만남 수). 맨 위에 **진행 띠**: "친구 24마리 · 다음 선물까지 1마리"와 다음 항목의 흐린 미리보기, 다 열었으면 축하 문구. 눌러서 고르면 미리보기가 즉시 바뀐다. 터치 영역 64px 이상. 기존 test id 중 의미가 살아 있는 것은 유지(`phone-style` `close-phone-style` `style-preview` `style-<kind>-<id>` …).
- 해금 축하: 새로 열린 항목이 있으면(`newlyUnlockedItems`) 캐치 직후 `StyleUnlockStamp`(새 컴포넌트, 새 폰 미리보기 + "새 꾸미기!" + 항목 이름)이 `SeasonStamp`처럼 잠깐 뜬다. 입력을 막지 않는다(`pointer-events: none`). `GameController`의 `seasonComplete` / `seasonStampLeftMs` 흐름을 본떠서 `styleUnlocked: StyleItem[] | null`을 같은 시간표로 관리한다. 시즌 도장 문구에서 "폰 꾸미기가 열렸어요"는 뺀다. 도감의 `SeasonBanner`는 보상 폰 대신 글만(또는 별 장식)으로.

### A의 소유 파일
`src/core/phoneStyle.ts` `src/core/saveSchema.ts`(phone 부분) `src/core/progression.ts` `src/core/collection.ts` `src/core/types.ts`(필요 시) `src/app/GameController.ts` `src/app/App.tsx` `src/ui/JewelstarPhone.tsx` `src/ui/PhoneStyleScreen.tsx` `src/ui/SeasonStamp.tsx` `src/ui/StyleUnlockStamp.tsx`(새) `src/ui/Collection.tsx`(SeasonBanner만) `src/styles/screens.css`(`style-*`, `season-*` 구역만) 그리고 phone 관련 테스트 전부(`tests/unit/phone-*` `save-phone` `jewelstar-phone` `collection-*` `progression*` 중 영향 받는 것). **정원 파일은 건드리지 않는다.**

## B. 살아 있는 정원

화면 하나가 한 장의 풍경이다. 위 그림처럼 풍경 안에 친구 3명과 장식 6개가 자리한다. 저장 모양(슬롯 개수 3/6, `garden` 필드)은 바꾸지 않는다.

### 순수 모델 (`src/core/gardenScene.ts`, 새)
```ts
export type SkyPhase = 'day' | 'dusk' | 'night'
export function skyPhase(hour: number): SkyPhase            // 6–17 day, 17–20 dusk, 그 밖 night
export interface Anchor { xPct: number; yPct: number; scale: number }   // 풍경 안 위치(0–100), 깊이에 따른 크기
export const FRIEND_ANCHORS: readonly Anchor[]  // 길이 3, 앞쪽 잔디
export const DECO_ANCHORS: readonly Anchor[]    // 길이 6, 멀리(언덕·울타리 뒤, 작게)~가까이(크게)가 섞이게
export interface GardenGrowth { tier: 0|1|2|3|4|5; flowers: number; butterflies: number; ... } // 만난 친구 수 → 장면의 풍성함. 표(임계값 배열)로
export function gardenGrowth(metFriends: number): GardenGrowth
```
앵커의 y가 클수록 앞이다. 그리기 순서와 z-index는 y에서 유도한다(한 곳에서 계산).

### 화면 (`src/ui/GardenScene.tsx` 새, `src/ui/Garden.tsx` 수정, `src/styles/garden.css` 새)
- 층층이 쌓은 SVG/CSS 풍경: 하늘(시간대 그라데이션, 해/달/별) · 흘러가는 구름 · 먼 언덕과 가까운 언덕(나무 몇 그루) · 줄무늬 잔디 · 구불구불한 돌길 · 하얀 울타리 · 꽃밭. 시간대는 `new Date().getHours()` → `data-sky`.
- 살아 있는 느낌: 나비(성장 단계에 따라 마리 수 증가), 흩날리는 꽃잎, 밤엔 반딧불, 별 반짝임, 친구는 가만히 서 있지 않고 숨 쉬듯 살짝 오르내리며 가끔 좌우로 거닌다, 그림자 타원. 풍경의 풍성함(꽃·나비·나무)은 `gardenGrowth(만난 친구 수)`로 정해져서 친구를 모을수록 정원이 자란다.
- 상호작용(보기 모드): 친구를 누르면 통통 뛰고 하트가 떠오르며 인사 말풍선(지금 `GREETING` 규칙·이름 소리 `playCue` 유지, 인접한 두 친구를 3초 안에 누르면 함께 흔들리는 규칙 `isAdjacentPairTap` 유지). 장식을 누르면 장식마다 흔들리며 반짝임. 빈 잔디를 누르면 작은 반짝임이 퐁.
- 편집 모드(지금처럼 보관함에서 고른 뒤 자리를 누른다): 비어 있는 앵커에 부드럽게 맥박치는 표시(점선 원 + 아이콘), 고른 종류와 맞는 자리는 빛난다. 자리 버튼은 보이는 그림이 작아도 **터치 영역 64px 이상**. 보관함 / 되돌리기 / 취소 / 꽃잎 교환(`redeem`) / 정원 보기 토글 / `primary-action` 흐름과 `data-testid`(`garden` `garden-stage` `friend-slot-N` `deco-slot-N` `inv-<id>` `inv-friend-<id>` `undo` `cancel-select` `view-toggle` `redeem` `primary-action` `greeting` `deco-stage`)는 유지. 보관함에 친구는 이름 글자 대신 얼굴 그림(`CharacterSprite`)으로.
- `reducedMotion`이면 움직임은 모두 멈추고(`calm` 클래스) 정지한 그림만 남는다. 레이아웃은 작은 폰 화면(360×640)에서 세로 스크롤 없이 `primary-action`까지 보여야 하고, e2e `layout.spec.ts`의 garden 검사를 통과해야 한다. 글자 크기는 읽을 수 있게(최소 16px).
- 홈의 `garden-preview`(내 정원 미리보기, `Home.tsx`)도 같은 풍경을 작게 읽기 전용으로 보여 준다(`GardenScene`에 `compact`/`readOnly`). 친구가 없으면 지금처럼 안내 문구.

### B의 소유 파일
`src/core/gardenScene.ts`(새) `src/ui/GardenScene.tsx`(새) `src/ui/Garden.tsx` `src/ui/Home.tsx`(`garden-preview` 부분만) `src/styles/garden.css`(새) `src/main.tsx`(css import 한 줄) `src/styles/screens.css`에서 **정원 관련 죽은 규칙만 지울 수 있지만 A와 겹치지 않게 `style-*`/`season-*` 구역은 건드리지 않는다.** 정원·홈 관련 테스트(`tests/unit/garden*.test.ts` `decoration-screens` `hunt-home` `hunt-ui`의 영향 받는 부분, `tests/e2e/layout.spec.ts`). **폰 파일은 건드리지 않는다.**

## 검증 (둘 다)
- 단위: `npm test`(vitest) 전체 통과, `npm run typecheck` 통과.
- 새 순수 로직은 테스트 먼저(실패 확인 → 통과). 동작을 단언하고 구현 세부는 단언하지 않는다.
- 주석은 비자명한 *왜*만. 단계 설명 주석 금지.

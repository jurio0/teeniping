# 따라 그릴 모양 16종 + 장식 그림 12종 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (사용자가 Native 실행을 이미 골랐다). Steps use checkbox (`- [ ]`) syntax.

**Goal:** 하트 하나뿐이던 캐치 모양을 16종으로 늘려 친구마다 고정하고, 모두 같은 꽃 그림이던 장식을 알아볼 수 있는 그림 12종(+스티커 3종)으로 바꾼다.

**Architecture:** `heartDraw.ts`의 진행 규칙은 그대로 두고 "선(점열)"만 모양별로 바꿔 끼운다(`shapes.ts`가 16종 곡선을 호 길이 균등 96점으로 만든다). 장식 그림은 `src/ui/decorationArt.tsx`의 인라인 SVG 컴포넌트 12+3개로, 정원·보관함·선물 화면이 한 곳(`<DecorationArt id>`)에서 그린다.

**Tech Stack:** Vite + TypeScript(strict) + React 19 + Vitest(happy-dom) + Playwright(390×844, 360×740). 새 라이브러리 없음.

**Spec:** `docs/superpowers/specs/2026-11-15-draw-shapes-decoration-art-design.md` (충돌하면 설계서가 이긴다)

## Global Constraints

- 난이도를 올리지 않는다. `HEART_DRAW`(toleranceRatio 0.18, completeRatio 0.85, samples 96, demoAfterMs 15000, autoSecondsMs 2000) 값과 진행 규칙은 모든 모양에 똑같이 적용한다.
- 틀릴 수 없다: 선에서 벗어나면 멈출 뿐 지워지지 않는다. 결과는 항상 `errors: 0`.
- **지름길로 가로질러도 완성되면 안 된다**(모양 가운데를 가로지르는 선으로 진행률 85%를 못 넘긴다).
- 정원 자리 수(장식 6, 친구 3)와 저장 형식(`SaveV1`)은 바뀌지 않는다. 장식 id 6개(`w1-flower-pot` 등)는 id·이름 그대로.
- 시스템 이모지·글꼴 글리프·외부 이미지를 쓰지 않는다. 인라인 SVG만.
- 모든 터치 목표 ≥ 64px. 폰 390×844, 360×740에서 잘리거나 겹치지 않는다(`tests/e2e/layout.spec.ts`).
- 설정 "움직임 줄이기"가 켜지면 새 장식 애니메이션을 멈춘다.
- 새 라이브러리 추가 금지. 한국어 문구.
- 테스트: 단위 `npx vitest run`, E2E `npx playwright test`. 통과 수를 임의로 줄이지 않는다. 기존 단언을 지우지 말고 같은 의도의 값으로 고친다.

## Review Focus

1. 모양을 **가로질러 그어서** 85%를 넘기는 지름길이 있다 → 완성되지 않는다. (Task 1, 모양 16종 모두)
2. 같은 모양을 쓰는 두 친구, 그리고 **옛 저장의 친구**(모양 필드가 없던 시절) → 모양은 친구 id로 찾으므로 어느 쪽도 깨지지 않는다. (Task 2)
3. **옛 저장에 장식 6개**(예: 꽃화분을 정원에 놓은 상태)가 있는데 콘텐츠가 12개로 늘었다 → 그대로 열리고 놓인 자리가 유지된다. (Task 3)
4. 장식이 12개가 되어 **그림 없는 id**가 생긴다(누군가 장식을 추가하고 그림을 빠뜨림) → 빈 칸이 아니라 테스트가 먼저 실패한다. (Task 3)
5. 뮤즈핑·디바핑 같은 사각 사진 친구와 **새 모양**(뾰족한 별·왕관)이 만나는 화면 → 잘리지 않는다. (Task 1 UI)

---

## 친구별 모양 표 (설계서 5절 "구현 계획에 둔다")

19마리에 16종을 고르게 나눈다. 아래 3종(하트·별·꽃)은 두 친구가 쓴다. **내가 정한 값이며 원작 설정이 아니다.**

| characterId | 모양 id | | characterId | 모양 id |
|---|---|---|---|---|
| `hachuping` | `heart` | | `ariaping` | `balloon` |
| `limeping` | `leaf` | | `aseoping` | `crown` |
| `lemonping` | `sun` | | `angangping` | `fish` |
| `cherryping` | `apple` | | `ingingping` | `umbrella` |
| `museping` | `star` | | `kodiping` | `flower` |
| `divaping` | `moon` | | `takaping` | `gem` |
| `nangnangping` | `cloud` | | `tikiping` | `star` |
| `nyanyangping` | `house` | | `pangpangping` | `drop` |
| `ppabamping` | `cupcake` | | `poljjakping` | `flower` |
| `sigoreuping` | `heart` | | | |

모양 id 16개: `heart star flower cloud moon drop leaf house cupcake crown gem sun balloon umbrella apple fish` (나비·리본은 지름길 검사를 통과하지 못해 예비안 집·컵케이크로 교체했다 — ledger Ruling 참고). 한국어 이름(같은 순서): 하트 별 꽃 구름 초승달 물방울 잎사귀 집 컵케이크 왕관 보석 해님 풍선 우산 사과 물고기.

## 장식 12종 표

| id | 이름 | 기존/신규 | 그림 설명 |
|---|---|---|---|
| `w1-flower-pot` | 꽃화분 | 기존 | 분홍 토분에 꽃 세 송이 |
| `w1-heart-bench` | 하트벤치 | 기존 | 하트 등받이가 있는 벤치 |
| `w1-ribbon-tree` | 리본나무 | 기존 | 둥근 나무에 큰 리본 |
| `w1-petal-lamp` | 꽃잎등 | 기존 | 꽃잎 모양 갓의 가로등 |
| `w1-tiny-gate` | 작은문 | 기존 | 아치 모양 작은 문과 꽃 |
| `w1-picnic-mat` | 돗자리 | 기존 | 체크무늬 돗자리와 바구니 |
| `w1-rainbow` | 무지개 | 신규 | 일곱 색 아치와 구름 |
| `w1-balloons` | 풍선 | 신규 | 세 개의 풍선 묶음 |
| `w1-fountain` | 분수 | 신규 | 2단 분수와 물방울 |
| `w1-swing` | 그네 | 신규 | 나무 틀에 매단 그네 |
| `w1-star-lamp` | 별등 | 신규 | 별 모양 등과 줄 |
| `w1-mushroom-house` | 버섯집 | 신규 | 빨간 버섯 지붕의 작은 집 |

스티커 3종(`sticker-star` `sticker-heart` `sticker-flower`)도 같은 방식으로 그린다.

---

### Task 1: 모양 16종과 모양을 받는 그리기 세션

**Files:**
- Create: `src/core/minigames/shapes.ts`
- Modify: `src/core/minigames/heartDraw.ts`, `src/core/minigames/index.ts`
- Test: `tests/unit/shapes.test.ts` (신규), `tests/unit/heart-draw.test.ts` (호출 시그니처 갱신)

**Interfaces:**
- Produces:
  - `export type ShapeId = 'heart' | 'star' | 'flower' | 'cloud' | 'moon' | 'drop' | 'leaf' | 'butterfly' | 'ribbon' | 'crown' | 'gem' | 'sun' | 'balloon' | 'umbrella' | 'apple' | 'fish'`
  - `export const SHAPE_IDS: readonly ShapeId[]` (위 순서), `export const SHAPE_NAME_KO: Record<ShapeId, string>`
  - `export function shapePoints(id: ShapeId, n: number): Pt[]` — 0~1 상자 안, 호 길이가 거의 균등한 n개 점의 **닫힌 선**(마지막 점과 첫 점 사이가 한 간격). 결과는 (id, n)별로 캐시.
  - `heartDraw.ts`의 `heartPoints(n)`은 **`shapePoints('heart', n)`의 별칭**으로 남긴다(기존 호출부·테스트 호환). `Pt` 타입은 `shapes.ts`로 옮기고 `heartDraw.ts`가 다시 export.
  - `createHeartDraw(p?: { shape?: ShapeId }): MiniSession<HeartDrawView>` — 기본 `'heart'`. `HeartDrawView`에 `shape: ShapeId` 추가. 진행 규칙·도움·시범은 그대로, 선(점열)만 `shapePoints(shape, N)`.
  - `debugSolution()`은 그 모양의 점열을 따라간다.
- Consumes: 없음 (순수).

각 모양은 매개변수 곡선 또는 제어점(베지에/다각형 + 둥글게)으로 정의한다. 가늘고 긴 부분을 두지 않는다. 별은 5각 별, 왕관은 뾰족한 3봉우리 + 평평한 밑단, 나비는 위아래 날개 4장이 한 번에 이어진 윤곽이다(날개 사이 안쪽 홈은 반경 0.18 안에서 건너뛰어지지 않도록 얕게).

- [ ] **Step 1: 테스트(RED)** — `tests/unit/shapes.test.ts`. `describe.each(SHAPE_IDS)`로 **16종 모두에 같은 검사를 돌린다**:
  - `shapePoints(id, 96)`: 길이 96, 모든 좌표 [0,1], 서로 다른 점 96개.
  - 호 길이 간격 최대/최소 비 ≤ 1.5 (닫힌 선이므로 마지막→첫 간격 포함).
  - 모양이 상자를 채운다: 가로 폭과 세로 높이 중 큰 쪽 ≥ 0.8, 작은 쪽 ≥ 0.4.
  - **완성**: 어느 인덱스에서 시작해도(0, 24, 48, 71 네 곳), 정방향·역방향 모두 `createHeartDraw({shape: id})`가 `done === true`, `errors === 0`.
  - **손떨림**: 선에서 매번 ±0.05 안팎으로 흔들리며 따라가도 `done`.
  - **지름길 금지 (Review Focus 1)**: 모양의 무게중심을 지나는 가로선, 세로선, 두 대각선(각각 시작 → 끝 직선을 촘촘히 따라 걷는 입력)을 그은 뒤 `progress < 0.85`이고 `done === false`. 또 모양의 바운딩 박스 한 변을 따라 둘레를 한 바퀴 도는 입력(상자 테두리)도 `done === false`.
  - 같은 모양을 반경 3배 밖에서 따라 그으면 진행되지 않는다.
  - `shapePoints`가 같은 인자에 같은 값(결정적)이고 반환 배열을 바꿔도 다음 호출에 영향이 없다(캐시 오염 방지: 호출자가 복사본을 받는다).
  - 16종의 점열은 서로 **구별된다**: 모든 쌍에 대해 같은 인덱스 점들의 평균 거리 > 0.03 (같은 모양이 복사되어 있지 않다).
  - `SHAPE_NAME_KO`의 값이 모두 한국어 비어 있지 않은 문자열, 서로 다름.
  `tests/unit/heart-draw.test.ts`: 기존 테스트는 `createHeartDraw()`(기본 하트)로 그대로 통과해야 한다. `view().shape === 'heart'` 단언 1개 추가, `createHeartDraw({shape:'star'}).view().shape === 'star'`.
  **변이 확인 한 개**: 별의 안쪽 오목한 꼭짓점을 바깥으로 밀어 별을 거의 원에 가깝게 만들면 "지름길 금지" 또는 "구별된다" 중 하나가 실패해야 한다(실행해 보고 되돌린다).

- [ ] **Step 2: RED 확인** — `npx vitest run tests/unit/shapes.test.ts` → 모듈 없음.

- [ ] **Step 3: 구현** — `shapes.ts`에 16종을 정의하고 `shapePoints`는 고해상도(4000점)로 샘플링한 뒤 누적 호 길이로 n개를 균등 재추출(현재 `heartPoints`의 방식). 0~1 상자 중앙 정렬, 긴 쪽 기준 정규화(하트와 같은 규칙). `heartDraw.ts`는 `heartPoints`를 별칭으로 교체하고 `createHeartDraw`가 `shape` 인자를 받게 한다. 진행 규칙은 한 줄도 바꾸지 않는다.

- [ ] **Step 4: GREEN + 전체** — `npx vitest run`, `npx tsc --noEmit`.

- [ ] **Step 5: 눈으로 확인** — 16종을 한 장에 그린 스크린샷(임시 E2E 또는 노드 스크립트로 SVG→PNG)을 만들어 읽고, 알아볼 수 있는지 모양마다 한 줄로 ledger에 적는다. 알아볼 수 없는 모양은 곡선을 고치거나 예비(집·컵케이크·아이스크림 중 하나)로 바꾼다.

- [ ] **Step 6: Commit** — `feat(minigame): 16 trace shapes; heart-draw takes a shape`

---

### Task 2: 친구별 모양 연결과 그리기 UI

**Files:**
- Modify: `src/content/roster.ts`, `src/core/types.ts` (`CharacterDef.traceShape`), `src/content/checks.ts`, `src/app/GameController.ts` (`afterHuntRequest`), `src/ui/HeartDrawPanel.tsx`, `src/ui/HuntEncounter.tsx`, `src/audio/cues.ts`, `src/styles/screens.css`, `src/debug/exposeDebug.ts`
- Test: `tests/unit/content.test.ts`, `tests/unit/hunt-controller.test.ts`, `tests/unit/heart-draw-ui.test.tsx`, `tests/e2e/hunt.spec.ts`

**Interfaces:**
- Produces:
  - `CharacterDef.traceShape: ShapeId` (필수). `ROSTER_ROWS`에 위 표대로 추가, `buildCharacters`가 채운다.
  - `checkContent`: 모든 캐릭터가 알려진 `traceShape`을 가진다; 쓰이지 않는 모양 id가 없다(16종 모두 최소 한 친구); 한 모양을 쓰는 친구는 최대 2마리.
  - `GameController.afterHuntRequest`: `createHeartDraw({ shape: character.traceShape })` (캐치하는 친구 = `run.slots[huntSlot].characterId`).
  - `HeartDrawPanel`: 선과 시범 손가락 경로를 `view.shape`의 점열에서 만든다(`outline`은 기존처럼 점열 → path). 시범 손가락의 `offset-path`는 CSS의 하트 상수 대신 **인라인 style `offsetPath: path('M…')`** 로 주입한다. 영역에 `data-shape={view.shape}`.
  - 안내 문구: `HuntEncounter`가 캡처 단계에서 `"{모양 이름}을 따라 그려 줘!"` (`SHAPE_NAME_KO` 사용; 받침에 따라 `을/를`을 고른다). `CUES.capture`는 `'모양을 따라 그려 줘!'`로 바꾸고 `audio.test.ts`를 갱신한다.
  - `window.__tp.heartPoints()`는 `(shape?: string) => Pt[]`로 바꾼다(기본: 지금 캡처 중인 모양).
- Consumes: Task 1의 `ShapeId`, `shapePoints`, `SHAPE_NAME_KO`, `createHeartDraw({shape})`.

- [ ] **Step 1: 테스트(RED)**
  - `content.test.ts`: 위 표 19줄이 그대로(`traceShape` 값 일치); 16종이 모두 최소 한 친구에게 쓰인다; 어떤 모양도 3마리 이상이 쓰지 않는다; `checkContent(getContent())`가 `[]`; `traceShape`을 빼거나 모르는 값으로 바꾼 콘텐츠를 `checkContent`가 잡는다.
  - `hunt-controller.test.ts`: 캐치 단계의 `capture.shape`가 지금 찾은 친구의 `traceShape`과 같다. 시드를 바꿔 서로 다른 모양의 친구 3명에 대해 확인한다. 그 친구의 모양을 따라 그려야 완성된다(다른 모양 점열을 따라 그으면 완성되지 않는다). `debugSolveStep()`이 모양과 상관없이 캐치를 끝낸다.
  - `heart-draw-ui.test.tsx`: 별을 쓰는 친구(`museping`)의 캡처 단계에서 `data-shape="star"`, 윤곽 path가 하트 윤곽 path와 **다르다**; 안내 문구에 "별"이 들어간다; `hachuping`에서는 "하트". `을/를` 선택이 맞다("별을", "하트를", "구름을", "리본을", "나비를", "사과를" — 받침 유무).
  - E2E `hunt.spec.ts`: 실제 포인터 그리기 시나리오가 `__tp.heartPoints()`의 모양 점열을 따라 그려 완성한다(하트가 아닌 모양의 친구가 걸리도록 판의 친구를 지정하거나 시드를 고정). `layout.spec.ts`: 16종 모양 각각에서 그리기 화면이 잘리거나 겹치지 않는다(친구를 바꿔 가며 최소 별·왕관·나비·물고기 4종 + 뮤즈핑·디바핑 포함).

- [ ] **Step 2: RED 확인**

- [ ] **Step 3: 구현** — 위 인터페이스대로. `types.ts`의 `CharacterDef` 필드 추가는 저장 형식(`SaveV1`)과 무관하다. 모양 이름의 받침 판정은 한글 유니코드 종성으로 한 곳(`src/ui/josa.ts`의 `eulReul(word)`)에 둔다.

- [ ] **Step 4: 눈으로 확인** — 별·왕관·나비·물고기·구름 그리기 화면 스크린샷(390, 360)을 읽고 윤곽이 영역 안에 들어오는지, 시범 손가락이 윤곽을 따라 도는지(애니메이션 중간 프레임) 확인한다. 결과를 ledger에 적는다.

- [ ] **Step 5: GREEN + 전체** — `npx vitest run`, `npx tsc --noEmit`, `npx playwright test`, `npx vite build`.

- [ ] **Step 6: Commit** — `feat(hunt): each friend traces its own favorite shape`

---

### Task 3: 장식 12종 콘텐츠와 그림

**Files:**
- Modify: `src/content/decorations.ts`, `src/content/checks.ts`, `src/core/rewards.ts`, `src/ui/Garden.tsx`, `src/ui/RewardChoice.tsx`, `src/styles/screens.css`
- Create: `src/ui/decorationArt.tsx`
- Test: `tests/unit/content.test.ts`, `tests/unit/progression.test.ts`, `tests/unit/garden.test.ts`, `tests/unit/decoration-art.test.tsx` (신규), `tests/unit/save-migrate-roster.test.ts`, `tests/e2e/hunt.spec.ts`, `tests/e2e/layout.spec.ts`

**Interfaces:**
- Produces:
  - `DECORATIONS`: 위 12종 표 순서(고정 id 순서). 기존 6개는 앞 6개로 순서·id·이름 그대로.
  - `checkContent`: "월드마다 장식 6개" → "장식 12개".
  - `export const STICKER_IDS = ['sticker-star', 'sticker-heart', 'sticker-flower'] as const;` 유지.
  - `export function DecorationArt(props: { id: string; size?: number; animate?: boolean }): ReactElement` — `src/ui/decorationArt.tsx`. 장식 12종 + 스티커 3종 id에 그림이 있다. 모르는 id는 이름 대신 `<span data-testid="deco-missing">` 이 아니라 **throw 하지 않고** 단순한 하트 아이콘으로 대신하되, 테스트가 이를 실패로 잡는다(아래). `animate`가 true이면 `.deco-sway` 클래스(살짝 흔들림/반짝임). 루트 요소에 `data-deco={id}`.
  - `export const DECORATION_ART_IDS: readonly string[]` — 그림이 있는 id 목록(테스트가 `DECORATIONS`·`STICKER_IDS`와 비교).
  - `Garden.tsx`: 정원 칸과 **보관함 버튼**(그림 + 이름), `RewardChoice.tsx`: 장식·스티커 모두 `DecorationArt`. `움직임 줄이기`가 켜지면 `animate={false}`.
- Consumes: 없음.

- [ ] **Step 1: 테스트(RED)**
  - `content.test.ts`: `DECORATIONS`가 12개이고 id 순서가 표와 같다; 앞 6개의 id·이름이 옛 값 그대로; 모두 kebab-case; `checkContent(getContent())`가 `[]`; 장식이 11개인 콘텐츠를 `checkContent`가 잡는다.
  - `decoration-art.test.tsx` (**Review Focus 4**): `DECORATION_ART_IDS`가 `[...DECORATIONS.map(id), ...STICKER_IDS]`와 **정확히 같은 집합**이다(그림이 빠진 장식이 있으면 이 테스트가 실패한다); 각 id의 `<DecorationArt>`가 `svg`를 렌더하고 `data-deco`가 id와 같다; **15개 SVG의 마크업이 서로 모두 다르다**(같은 꽃 그림 복사 방지); 모르는 id는 throw하지 않고 대체 그림을 그리되 `data-deco-fallback="true"`; `animate={false}`면 `.deco-sway`가 없다; 각 SVG는 `aria-hidden` 또는 `role="img"`+이름을 가진다(접근성: 이름은 호출하는 화면이 `aria-label`로 준다).
  - `progression.test.ts`/`garden.test.ts`: "장식 6개" 가정을 12개 기준으로 고친다 — 의도 유지(예: "모든 장식을 가졌으면 스티커" → `content.decorations` 전체를 소유). 3판마다 후보 2개는 **고정 id 순서의 미소유 앞 2개**라서 처음 선택지는 여전히 `w1-flower-pot`·`w1-heart-bench`. 12개를 모두 모으려면 후보가 줄어드는 순서(12→…→1개)로 나오고, 마지막에 후보가 1개일 때도 선택 화면이 열린다. 정원 자리는 여전히 6칸이고 7번째 놓기는 거부.
  - `save-migrate-roster.test.ts` (**Review Focus 3**): 옛 저장(`ownedDecorationIds:['w1-flower-pot']`, `garden.decorationSlots[0]='w1-flower-pot'`)이 12개 콘텐츠에서 그대로 열리고 자리가 유지된다; `offeredDecorationIds`에 옛 id 2개가 있어도 후보 계산이 깨지지 않는다.
  - E2E `hunt.spec.ts`: 3판째 선물 화면에서 두 장식 버튼 안에 서로 **다른** 그림(`data-deco`)이 있다; 하나를 고르면 정원 칸과 보관함에 같은 그림이 보인다. `layout.spec.ts`: 정원(장식 12개 중 일부 소유)·보관함·선물 화면이 잘리거나 겹치지 않는다(보관함에 12개가 쌓여도 화면 밖으로 밀리지 않고 스크롤된다).

- [ ] **Step 2: RED 확인**

- [ ] **Step 3: 구현** — `DECORATIONS`와 `checkContent` 갱신. `decorationArt.tsx`에 15개 SVG를 그린다(viewBox `0 0 64 64`, 굵은 외곽선 없이 면 색 3~5가지, 기존 파스텔 토큰과 어울리게). 애니메이션은 CSS 클래스(`.deco-sway` 흔들림, 별등·분수는 `.deco-twinkle` 반짝임)만 쓰고 `[data-reduced-motion='true']`·`prefers-reduced-motion`에서 끈다. `Garden.tsx`의 `TINTS` 배경색 꾸밈은 제거한다.

- [ ] **Step 4: 눈으로 확인 (가장 중요)** — 15개 그림을 한 장(큰 크기 + 실제 칸 크기 64px 두 줄)에 그린 스크린샷을 읽고, 장식마다 "무엇처럼 보이는지" 한 줄씩 ledger에 적는다. 알아볼 수 없는 것은 다시 그린다. 정원 화면(칸 6개 가득 놓은 상태)과 선물 고르기 화면 스크린샷도 읽는다. **예쁜지는 판단하지 않고 알아볼 수 있는지만 쓴다**(사용자가 판단한다).

- [ ] **Step 5: GREEN + 전체** — `npx vitest run`, `npx tsc --noEmit`, `npx playwright test`, `npx vite build`; 프로덕션 번들에 디버그 코드 0개 재확인.

- [ ] **Step 6: Commit** — `feat(garden): 12 drawn decorations and 3 stickers`

---

### Task 4: 문서와 마무리

**Files:**
- Modify: `README.md`, `docs/DEVICE_TEST_REPORT.md`
- Test: 전체

- [ ] **Step 1: `DEVICE_TEST_REPORT.md`** — 0-1b에 "모양 16종 중 아이가 어려워하는 모양"을 추가하고(특히 별·왕관·나비의 뾰족한 모서리), 0-3 도감 표에 "장식 12종이 정원·보관함·선물 화면에서 알아볼 수 있는가"를 추가한다. 자동 테스트 수를 최신으로. "알려진 제한"에 장식 그림은 코드로 그린 것이며 전문 일러스트가 아님, 12개를 모으는 데 약 18판이 걸림, 친구↔모양 매핑은 게임용 설정임을 적는다.
- [ ] **Step 2: `README.md`** — 놀이 흐름의 "마법 하트 그리기"를 "마법 모양 그리기(16종, 친구마다 좋아하는 모양)"로, 상태 표에 장식 12종·스티커 3종, 검증 기록의 개수를 실제 실행 결과로 갱신.
- [ ] **Step 3: 최종 검증** — `npx tsc --noEmit`, `npx vitest run`, `npx playwright test`, `npx vite build`, `git status` 깨끗. 출력된 개수를 그대로 최종 보고에 쓴다.
- [ ] **Step 4: Commit** — `docs: trace shapes and decoration art status`

---

## Self-Review

- **설계서 커버리지:** 4절 16종 + 5개 검사 → Task 1(검사 전부 테스트). 5절 친구별 고정·19마리에 16종 → 표 + Task 2. 6절 장식 12종·id 보존·6칸 유지·세 곳 그림·움직임 줄이기·그림 존재 검사 → Task 3. 7절 `checkContent` 6→12, 테스트 개수 가정 → Task 3. 9절 한계 → Task 4 문서. **빠진 것 없음.** "모양 이름이 한국어로 보인다"는 Task 2.
- **타입 일관성:** `ShapeId`·`shapePoints`·`SHAPE_NAME_KO`는 Task 1이 정의하고 Task 2가 같은 이름으로 쓴다. `DecorationArt`·`DECORATION_ART_IDS`는 Task 3 안에서 정의·사용. `heartPoints`는 별칭으로 남아 기존 호출부(`exposeDebug`, 기존 테스트)가 깨지지 않는다.
- **비율:** 설계서보다 길지만 곡선 식·SVG 본문 없이 시그니처·단언 중심.
- **Review Focus 대응:** 1→Task 1, 2→Task 2(id로 조회), 3→Task 3 migrate 테스트, 4→Task 3 `DECORATION_ART_IDS` 집합 비교, 5→Task 2 layout.
- **알려진 위험:** (1) Task 1에서 16종 중 일부(나비·물고기·왕관)는 곡선을 여러 번 고쳐야 "지름길 금지"를 통과할 수 있다. 통과하지 못하는 모양은 예비(집·컵케이크·아이스크림)로 바꾸고 ledger에 Ruling을 남긴다. (2) Task 3의 "알아볼 수 있는가"는 스크린샷을 눈으로 읽는 판단이라 자동화할 수 없다. 사용자가 최종 확인한다.

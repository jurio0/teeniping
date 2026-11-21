# 쥬얼스타폰으로 잡기 + 전 시즌 도감 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (사용자가 Native 실행을 이미 골랐다). Steps use checkbox (`- [ ]`) syntax.

**Goal:** 캐치를 "종이 울림 → 그림자에 종 놓기 → 모습 드러남 → AR 월드에서 10초 5터치 → 폰으로 흡수"로 바꾸고, 캐릭터를 전 시즌 약 175종으로 늘려 시즌별 도감과 폰 꾸미기로 성취감을 만든다.

**Architecture:** 규칙은 순수 코어 `src/core/catch/`(감지 세기, 붙잡기 세션, 완화)에 둔다. `GameController`의 `HUNT_ENCOUNTER` 단계가 `request/capture` 대신 `reveal/catch`를 가진다(옛 부탁 놀이·모양 그리기 코드는 연결만 끊고 남긴다). AR 렌더러(`HuntRenderer`)가 그림자·드러남·움직임·흡수를 그리고, UI는 `JewelstarPhone`(SVG)·종 끌기·붙잡기 HUD를 얹는다. 캐릭터 데이터는 원본 manifest에서 **생성 스크립트**로 만든 파일(`rosterData.generated.ts`, 커밋)을 쓴다.

**Tech Stack:** Vite + TypeScript(strict) + React 19 + Three.js(동적 import) + Vitest(happy-dom) + Playwright(390×844, 360×740). 새 라이브러리 없음.

**Spec:** `docs/superpowers/specs/2026-11-21-jewelstar-phone-catch-design.md` (충돌하면 설계서가 이긴다)

## Global Constraints

- 부탁 놀이(`createMiniGame`, `RequestPanel`)·모양 그리기(`createHeartDraw`, `HeartDrawPanel`, `shapes.ts`)·옛 하트 꾹 누르기(`capture.ts`)는 **지우지 않는다**. 컨트롤러가 연결하지 않을 뿐이다. 이들의 단위 테스트는 계속 통과해야 한다.
- 티니핑은 보호자가 숨긴다(숨기기 단계·`HuntHiding` 변경 없음). 단계 수치 `HUNT_LEVELS`·`HUNT_GEOMETRY`는 바꾸지 않는다.
- **벌이 없다.** 시간 초과는 실패 화면이 아니라 티니핑이 "까꿍" 하고 다시 숨는 것. 점수·타이머 글자·실패 문구 금지(시간은 링으로만).
- 글자 힌트 금지(종의 세기·박자·반짝임만). 소리가 꺼져도 시각 반응이 남는다. 움직임 줄이기가 켜지면 흔들림·나선 흡수를 단순 페이드로 대신한다.
- 모든 터치 목표 ≥ 64px, 월드 티니핑 터치 영역 ≥ 96px. 폰 390×844, 360×740에서 잘리거나 겹치지 않는다(`tests/e2e/layout.spec.ts`).
- 기존 19개 캐릭터 id와 그 모습 id(`hachuping-s7` 등)는 **바뀌지 않는다**(저장 호환). 옛 저장은 그대로 열린다. 새 저장 필드는 `migrateSave`가 기본값을 채운다.
- 원본 이미지(`teenieping_images`)는 읽기만 한다. 시스템 이모지·외부 이미지·새 라이브러리 금지. 한국어 문구.
- 테스트: `npx vitest run`, `npx playwright test`(dev 서버 5173 재사용). 기존 단언을 지우지 말고 같은 의도의 값으로 고친다. 시드에 의존하던 테스트는 시드가 아니라 **친구 id를 명시**하도록 고친다(Task 3의 `rigRun` 도우미).
- 산출물(`public/game-content.json`)은 소스와 같아야 한다: 소스를 바꾼 뒤 `npm run assets:build`를 돌린다(`validate-content`가 다르면 실패한다).

## Review Focus

1. 한글 이름 175개의 로마자 변환이 **충돌**하거나 kebab-case를 깨는 경우, 기존 19개 id가 바뀌는 경우 → 생성 테스트가 실패해야 한다. (Task 1)
2. **옛 저장**(19마리 중 일부 + 모습 1개씩)이 175종 콘텐츠에서 그대로 열린다. (Task 1·6)
3. 종을 **시야 밖/뒤/너무 먼** 그림자에 놓거나, 그림자 둘이 겹쳐 있을 때 → 엉뚱한 친구가 드러나지 않는다. (Task 3)
4. 붙잡는 중 **일시정지·추적 끊김·앱 전환·새로고침** → 타이머가 멈추고 벌이 없으며, 새로고침 뒤에는 그림자부터 다시 시작하되 이미 찾은 친구는 유지된다. (Task 3)
5. 레전드처럼 **빠른 친구**가 실제 손가락으로는 불가능한 속도가 되지 않고, 연속 실패 시 완화가 동작한다. (Task 2)
6. 쌍둥이 카드·배경 사진 친구가 **그림자·월드·도감**에서 깨지지 않는다. (Task 4·7)

---

## 용어와 값 (이 계획 전체에서 같은 이름을 쓴다)

| 이름 | 뜻 |
|---|---|
| `SeasonId` | `'s1'..'s7' \| 'movie1' \| 'movie2' \| 'misc'` (도감 탭) |
| 감지 반경 `ringM` | `HUNT_LEVELS[level].visibleM + 2` (m). 이 안에서 종이 울린다 |
| 그림자 보임 거리 | 기존 `visibleM` (m). 이 안이고 시야 안일 때 그림자가 월드에 선다 |
| 드러내기 가능 거리 | 기존 `tapM` (m). 종을 놓았을 때 이 안이어야 드러난다. 밖이면 "더 가까이" 안내만 |
| 붙잡기 | 터치 5번 / 10초 (`CATCH.attempts`), 이후 완화 5→4→3번, 10→13→16초 |
| 속도(m/s) | 일반 0.10 · 로열 0.16 · 레전드 0.22 · 기타·미분류 0.12 (`CATCH.speedMps`) |

---

### Task 0: 보호자 톱니 버튼이 눌러도 반응이 없다

**Files:**
- Modify: `src/ui/Home.tsx` (`GearButton`), `src/styles/screens.css`
- Test: `tests/unit/gear-button.test.tsx` (신규), `tests/e2e/faults.spec.ts` (기존 2초 누르기 테스트가 계속 통과)

**원인(확인함):** 톱니는 2초 동안 눌러야 열리고, 짧게 누르면 아무 반응이 없다. 눌렀다는 표시가 색 변화뿐이다.

**Interfaces:**
- `GearButton({ onOpen })`: 누르는 동안 **링 진행**(`data-testid="gear-progress"`, 0→100%, 2초)이 보인다. 2초 전에 손을 떼면 **안내 말풍선**(`data-testid="gear-hint"`, "꾹 눌러 주세요 (2초)")이 2초간 보인다. 2초가 차면 열린다(변함없음). 키보드 Enter는 그대로.

- [ ] **Step 1: 테스트(RED)** `gear-button.test.tsx`(가짜 타이머): (a) 2초 누르면 `onOpen` 1회, (b) 0.5초 눌렀다 떼면 `onOpen` 0회이고 `gear-hint` 가 나타나 2초 뒤 사라진다, (c) 누르는 동안 `gear-progress`가 있고 뗐거나 열리면 사라진다, (d) 포인터가 버튼 밖으로 나가면(leave) 취소되고 안내가 나온다, (e) Enter는 즉시 열린다, (f) 연속 두 번 짧게 눌러도 안내가 겹쳐 쌓이지 않는다.
- [ ] **Step 2: RED 확인** → FAIL.
- [ ] **Step 3: 구현** (링은 SVG `stroke-dashoffset` CSS 전환 2초; 모션 줄이기면 전환 없이 즉시 채움 표시). 안내 말풍선은 버튼 아래 왼쪽으로 정렬해 화면 밖으로 나가지 않게(`right` 기준).
- [ ] **Step 4: GREEN + 전체** `npx vitest run`, `npx tsc --noEmit`, E2E `faults.spec.ts`(2초 누르기).
- [ ] **Step 5: 눈으로 확인** 홈에서 누르는 중·안내 말풍선 스크린샷(360폭)을 읽는다.
- [ ] **Step 6: Commit** `fix(ui): gear button shows hold progress and a hint on a short tap`

---

### Task 1: 전 시즌 캐릭터 약 175종 생성

**Files:**
- Create: `scripts/lib/romanize.ts`, `scripts/gen-roster.ts`, `src/content/rosterData.generated.ts`(생성물, 커밋), `src/content/legacyIds.ts`
- Modify: `src/content/roster.ts`, `src/content/index.ts`, `src/content/checks.ts`, `src/core/types.ts`, `scripts/build-assets.ts`, `package.json`(`roster:gen`, `predev`/`prebuild`에 포함), `src/ui/Home.tsx`(대표 하츄핑 모습 id)
- Test: `tests/unit/romanize.test.ts`, `tests/unit/roster-gen.test.ts`, `tests/unit/content.test.ts`, 시드·19마리·`N/19`를 가정한 기존 테스트 전반

**Interfaces:**
- `romanize(hangul: string): string` — 한글 음절을 개정 로마자(받침 규칙 단순형: 초성/중성/종성 표 매핑, 음운 변동 없음)로, 소문자·숫자만. 공백·괄호·특수문자는 제거. 예: `하츄핑→hachuping`처럼 **예외 표(`LEGACY_IDS`)** 가 우선한다.
- `LEGACY_IDS: Record<string, string>` — 한글 이름 → 기존 id (19개: 하츄핑 `hachuping`, 라임핑 `limeping`, 레몬핑 `lemonping`, 체리핑 `cherryping`, 뮤즈핑 `museping`, 디바핑 `divaping`, 낭낭핑 `nangnangping`, 냐냥핑 `nyanyangping`, 빠밤핑 `ppabamping`, 시고르핑 `sigoreuping`, 아리아핑 `ariaping`, 아서핑 `aseoping`, 앙앙핑 `angangping`, 잉잉핑 `ingingping`, 코디핑 `kodiping`, 타카핑 `takaping`, 티키핑 `tikiping`, 팡팡핑 `pangpangping`, 폴짝핑 `poljjakping`). 기존 모습 id는 `LEGACY_APPEARANCE_IDS`(예: `hachuping → hachuping-s7`)로 고정.
- 생성 데이터 형태 `ROSTER_DATA: RosterRow[]`:
  `RosterRow = { id; nameKo; seasonId: SeasonId; grade: SourceGrade; kind: 'single' | 'twin'; primaryAppearanceId; appearances: { id; sourcePath }[] }`
  - 같은 `name`의 파일들은 **한 캐릭터의 여러 모습**(시즌 오름차순; 대표 = 가장 이른 시즌, 단 `LEGACY_APPEARANCE_IDS`가 있으면 그것). 모습 id = `<id>-<seasonId>` (같은 시즌에 두 장이면 `-2` 접미사). 이름에 `&`가 있으면 `kind:'twin'`, 하나의 캐릭터.
  - `seasonId`는 manifest의 `season`(1~7) / `season_label`('극장판 1편'→`movie1`, '극장판 2편'→`movie2`, '기타·시즌미분류'→`misc`). 한 캐릭터가 여러 시즌 파일을 가지면 **가장 이른 시즌**이 `seasonId`.
  - `grade`: 파일 중 가장 높은 등급 순위(레전드 > 로열 > 일반 > 기타·미분류).
  - id 충돌(서로 다른 한글 이름이 같은 로마자) 시 `-2` 접미사를 **한글 이름 정렬 순서**로 붙인다(결정적).
- `CharacterDef` 추가: `seasonId: SeasonId`, `grade: SourceGrade`, `kind: 'single'|'twin'`. `appearanceIds`는 여러 개. `traceShape`는 **유지**하되(옛 코드용) 새 캐릭터는 `SHAPE_IDS[hash(id) % 16]`로 결정적 배정; 기존 19개는 기존 값 유지.
- `COLLECTION_IDS`, `CHARACTERS`는 생성 데이터 순서(시즌 → 이름 가나다)를 따른다. `SEASON_IDS: readonly SeasonId[]`, `SEASON_NAME_KO: Record<SeasonId,string>`(1기…7기, 극장판 1편, 극장판 2편, 기타).
- `checkContent`: ① 알려진 `traceShape`만 검사(쓰임 횟수 검사 삭제: 16종 전부 쓰이고 모양당 ≤2마리 규칙은 175종에서 의미가 없다), ② 모든 캐릭터 `seasonId` 유효, ③ id 유일·kebab-case, ④ 기존 19개 id가 존재하고 `LEGACY_APPEARANCE_IDS`의 모습이 그 캐릭터에 속함, ⑤ 이야기 슬롯의 캐릭터는 로스터 안(기존).
- `npm run roster:gen`은 manifest → `rosterData.generated.ts`를 쓴다. 테스트 `roster-gen.test.ts`가 **생성 결과가 커밋된 파일과 같은지** 검사한다(오래된 생성물 방지). `assets:build`는 생성 데이터의 모든 모습 파일(약 199)을 복사한다.

- [ ] **Step 1: 테스트(RED)**
  - `romanize.test.ts`: `하츄핑→hachuping`이 아니라 규칙 변환 결과를 값으로 못 박는다(예: `고마핑→gomaping`, `뿌뿌핑→ppuppuping`, `레비어스→rebieoseu`); 받침(`ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ` 겹받침 포함)이 있는 이름, 영문·숫자가 섞인 이름은 소문자·숫자만 남는다; 괄호 표기 `미루아르(캐치! 티니핑 시리즈)`는 괄호 안을 버린다; 빈 결과는 던진다.
  - `roster-gen.test.ts`: 생성 결과가 커밋된 파일과 같다; `ROSTER_DATA.length`가 manifest의 서로 다른 캐릭터 이름 수와 같다(175−0, `&` 이름도 각각 1); id 모두 유일·kebab-case; 기존 19개 id가 `LEGACY_IDS` 그대로이고 `hachuping.primaryAppearanceId === 'hachuping-s7'`, 하츄핑은 모습이 7장; 쌍둥이 3종(`&` 이름)이 `kind:'twin'`; 사진(알파 없음) 친구도 포함; 모든 모습 id 유일; 모든 `sourcePath`가 manifest에 있다; 시즌별 개수가 합쳐 전체와 같다; **로마자 충돌을 일부러 만든 입력**(두 한글 이름이 같은 로마자)에서 둘 다 살아남고 id가 다르다(Review Focus 1).
  - `content.test.ts`: 7기 가정 테스트를 "전 시즌" 기준으로 고친다(`SEASON7_IDS` 부분집합 포함, `CHARACTERS.length > 150`, `COLLECTION_IDS`와 `CHARACTERS` 순서 일치, 기존 19개가 그대로 존재, `traceShape` 규칙 교체).
  - 옛 저장 호환(Review Focus 2): 19마리 + 모습 1개씩을 가진 저장이 `validateSave`를 통과한다.
- [ ] **Step 2: RED 확인**
- [ ] **Step 3: 구현** `romanize`→`gen-roster`→생성→`roster.ts`가 생성 데이터를 `CHARACTERS`로 바꾼다(`worldId`는 모두 `'w1'` 유지). `package.json`에 `roster:gen`을 추가하고 `predev`/`prebuild` 앞에 둔다. `Home.tsx`의 대표 하츄핑은 `hachuping-s7`(변함없음).
- [ ] **Step 4: 기존 테스트 정리** 19마리·`N/19`·특정 시드·`SEASON7_IDS` 순서를 가정한 테스트를 고친다. 시드로 친구를 얻던 곳은 Task 3의 `rigRun`이 생기기 전까지 임시로 "첫 슬롯 id를 읽어서" 쓰도록 바꾼다. 도감 테스트(`collection-ui`, `collection.test`)는 총수를 `content.characters.length`로 읽게 한다.
- [ ] **Step 5: 자산 빌드** `npm run roster:gen && npm run assets:build && npm run content:validate` → 약 199개 webp, `ok`. 알파 없음 모습은 `renderStyle:'card'`.
- [ ] **Step 6: 사람이 훑어보기** 생성된 175개 `id ← nameKo` 표를 출력해 읽고(어색한 로마자, 너무 긴 id, 충돌 접미사) ledger에 문제 목록을 적는다. 고칠 것은 `LEGACY_IDS` 같은 예외 표에 넣지 말고 변환 규칙을 고친다(기존 19개만 예외).
- [ ] **Step 7: GREEN + 전체** `npx vitest run`, `npx tsc --noEmit`, `npx playwright test`, `npx vite build`(번들에 생성 데이터가 포함되어 크기가 커진다: 증가량을 ledger에 적는다).
- [ ] **Step 8: Commit** `feat(content): generate every season's characters from the manifest (175)`

---

### Task 2: 캐치 코어 (순수)

**Files:**
- Create: `src/core/catch/config.ts`, `src/core/catch/ring.ts`, `src/core/catch/session.ts`, `src/core/catch/index.ts`
- Test: `tests/unit/catch-ring.test.ts`, `tests/unit/catch-session.test.ts`

**Interfaces:**
- `CATCH = { attempts: [{touches:5,seconds:10},{touches:4,seconds:13},{touches:3,seconds:16}] as const, wanderRadiusM: 0.25, hopM: 0.14, hopMinGapMs: 300, helpSlowMs: 3000, helpSlowFactor: 0.4, ringExtraM: 2, ringMinHz: 0.4, ringMaxHz: 4, touchMinPx: 96, speedMps: {'일반':0.10,'로열':0.16,'레전드':0.22,'기타·미분류':0.12} } as const`
- `ringStrength(distM: number, ringM: number): number` — 0..1, `distM >= ringM → 0`, `distM <= 0.3 → 1`, 사이는 부드럽게 증가(단조 증가; 제곱 곡선). `NaN`/음수 입력은 0.
- `bellCue(strength: number): { hz: number; scale: number; shakeDeg: number; pitchHz: number; vibrateMs: number }` — strength 0이면 `hz:0`(조용); 0<s≤1이면 `hz`는 `ringMinHz..ringMaxHz`로 단조 증가, 나머지 값도 단조 증가.
- `createBellClock(): { advance(dtMs: number, hz: number): boolean }` — 울릴 때가 되면 true(한 번에 최대 1회; `hz` 0이면 누적 리셋).
- `nextAttempt(failStreak: number): { touches: number; seconds: number }` — 0→5/10, 1→5/10, 2→4/13, 3 이상→3/16. (연속 **두 번** 실패하면 완화 시작.) 성공하면 호출자가 `failStreak`를 0으로 돌린다.
- `createCatchSession(p: { anchor: V3; grade: SourceGrade; seed: number; attempt: {touches:number; seconds:number} }): CatchSession`
  - `CatchView = { pos: V3; touches: number; needed: number; secondsLeft: number; status: 'catching' | 'caught' | 'escaped'; slowed: boolean }`
  - `touch(): void` — 진행 +1, 동시에 뛰기(hop): 위치가 `hopM`만큼 반경 안에서 바뀐다. 이미 끝났으면 무시. 연타(직전 터치 `hopMinGapMs` 이내)도 진행은 세되 hop은 하지 않는다.
  - `tick(dtMs: number): void` — 시간 감소, 천천히 떠도는 움직임(속도 = `speedMps[grade]`, 도움으로 느려지면 ×`helpSlowFactor`). 위치는 항상 `anchor` 반경 `wanderRadiusM` 안(바닥 평면 y 불변). 결정적(같은 seed+같은 tick 열 → 같은 궤적). `dtMs` ≤ 0 또는 NaN은 무시. 시간이 0이 되면 `escaped`.
  - `slow(): void` — `helpSlowMs` 동안 느려짐(재호출은 남은 시간을 갱신만).
  - 진행이 `needed`에 도달하면 `status:'caught'`; 그 뒤 `tick/touch`는 상태를 바꾸지 않는다.
- Consumes: `SourceGrade`(core/types), `V3`(core/hunt/types).

- [ ] **Step 1: 테스트(RED)**
  - ring: 경계(0.3 이하 1, ringM 이상 0, NaN/음수 0), **단조 증가**(0.1m 간격으로 훑어 비감소), `bellCue` 모든 필드 단조, strength 0이면 조용, `createBellClock`이 hz 4에서 250ms마다 true, hz 0.4에서 2500ms마다, hz 0이면 영원히 false이고 리셋, 큰 dt(1초)에도 한 번만 true.
  - session: 터치 5번이면 caught(터치 4번+시간 경과는 escaped); caught/escaped 뒤 입력 무시; 모든 tick에서 위치가 반경 0.25 안, y 불변; **결정성**; 속도: 같은 시간 동안 레전드가 일반보다 더 멀리 이동하지만 **손가락으로 따라잡을 수 있는 범위**(레전드 최대 순간속도 ≤ 0.35 m/s)를 넘지 않는다(Review Focus 5); 터치 시 hop(위치 변화) 하되 연타 간격이 `hopMinGapMs` 이내면 hop 없음; `slow()`가 `helpSlowMs` 동안 이동 거리를 줄이고 끝나면 원복; `nextAttempt` 표(0,1,2,3,10 → 5/10, 5/10, 4/13, 3/16, 3/16); `dtMs` NaN/음수 무시; 시간 정확히 0에서 escaped이고 `secondsLeft`가 음수가 되지 않는다.
  - **변이 확인 2개**: (a) `hopM`을 0.9로 키우면 "반경 안" 테스트가 실패, (b) 등급별 속도 표를 모두 같은 값으로 바꾸면 "레전드가 더 빠르다" 테스트가 실패 — 실행해 보고 되돌린다.
- [ ] **Step 2: RED 확인** → 모듈 없음.
- [ ] **Step 3: 구현** (움직임: seed로 시작 각도를 정한 뒤 매 tick 부드럽게 방향을 틀며 반경에 닿으면 안쪽으로 반사. 난수는 `mulberry32`)
- [ ] **Step 4: GREEN + 전체**
- [ ] **Step 5: Commit** `feat(catch): pure core — bell strength, wandering catch session, mercy`

---

### Task 3: 컨트롤러 흐름 교체 (reveal → catch)

**Files:**
- Modify: `src/app/GameController.ts`, `src/app/huntFlow.ts`, `src/app/ports.ts`, `src/xr/worldPick.ts`, `tests/helpers/fakeAR.ts`, `src/debug/fakeArRuntime.ts`, `src/debug/exposeDebug.ts`
- Create: `tests/helpers/rigRun.ts`
- Test: `tests/unit/hunt-controller.test.ts`(대폭 갱신), `tests/unit/catch-flow.test.ts`(신규), `tests/unit/hunt-idle-timing.test.ts`, `tests/unit/controller*.test.ts`, `tests/unit/heart-draw-ui.test.tsx`(옛 UI 테스트는 컨트롤러 없이 패널만 렌더하도록 분리), `tests/e2e/helpers.ts`·`hunt.spec.ts`·`faults.spec.ts`·`layout.spec.ts`

**Interfaces:**
- `HuntUiView`에 추가: `encounterStage: 'reveal' | 'catch' | null`(옛 `'request'|'capture'`는 타입에서 제거하지 말고 유지 가능), `phone: { strength: number; hz: number; ringId: number; shadowSlots: number[]; nearestSlot: number | null }`, `catch: CatchView | null`, `streak: number`(연속 성공 수, 저장 안 함).
- `ports.ts`: `RenderFriend`에 `mode: 'shadow' | 'revealed'`. `ARRuntime`에 `moveHuntFriend(slot: number, pos: V3): void`, `huntEffect` 종류에 `'reveal' | 'absorb'` 추가. `setHuntFriends`는 모드 변경 때 다시 호출.
- `worldPick.ts`: `worldFriendRect(args): ScreenRect | null`(기존 `pickWorldFriend`가 쓰던 투영·최소 크기 계산을 꺼냄; 뒤쪽·화면 밖이면 null) — `pickWorldFriend`와 종 놓기 판정이 같은 사각형을 쓴다. `bellHitsShadow(args: {bell: {x,y}; rect: ScreenRect | null; slackPx: number}): boolean`.
- `GameController`:
  - `dropBell(pointer: {x,y}, epoch: number): 'revealed' | 'too-far' | 'miss'` — SEEKING 중. 시야에 있고 **보이는 그림자들**(감지 반경 `visibleM` 안) 가운데 종이 놓인 곳과 겹치는 것을 **카메라에 가장 가까운 하나**만 고른다(겹침 처리, Review Focus 3). 그 친구가 `tapM` 안이면 `beginHuntEncounter(slot)`로 드러남 단계(`reveal`)를 거쳐 곧바로 `catch`로 간다; 밖이면 `'too-far'`(기존 "더 가까이 가 볼까?" 안내, 벌 없음); 겹침 없음 `'miss'`(종이 폰으로 돌아온다, 벌 없음).
  - `assistBell(): void` — 종 탭/도와줘: 가장 가까운 보이는 그림자에 `dropBell`과 같은 결과.
  - `tapWorld(pointer, epoch)`: SEEKING에서는 **그림자를 직접 눌러도 드러나지 않고** "종을 끌어다 놓아 봐!" 말풍선만(`huntMessage`, 데이터 `hint:'bell'`). `HUNT_ENCOUNTER`의 `catch` 단계에서는 드러난 친구를 누르면 `session.touch()`. 눌림 판정 사각형 최소 96px.
  - `tick(dt)`: SEEKING에서 `ringStrength`를 계산해 `phone`을 갱신하고 `createBellClock`이 true를 주면 `ringId++`, `audio.bell(strength)`(Task 5에서 구현; 지금은 `audio.sfx('chime')` 대체 가능), 진동. `catch` 단계에서는 `session.tick(dt)`로 위치를 움직이고 `ar.moveHuntFriend`로 반영. **일시정지·추적 끊김·hidden 동안 `session.tick`이 호출되지 않는다**(Review Focus 4).
  - 결과: `caught` → `finishCatch()`(기존 저장 로직 재사용: `applyCatch` 후 `completeHuntCatch`, 단 `result`는 `{errors:0,hintUsed:false,manualAssist:false,autoAssist:false}` 고정); 효과 `absorb`. `escaped` → 그림자로 되돌아가고(`mode:'shadow'`, 위치는 anchor) `failStreak++`, 다음 시도는 `nextAttempt(failStreak)`; 성공하면 `failStreak=0`.
  - `assist`(도와줘) 버튼: SEEKING에선 기존 화살표·발자국(변함없음), `catch` 단계에서는 `session.slow()`.
  - `debugSolveStep()`: `reveal` 단계(=그림자) → 드러내고, `catch` 단계 → 남은 터치를 모두 채워 잡는다. 따라서 옛 테스트의 `for 2회 debugSolveStep` 패턴이 그대로 한 마리 캐치가 된다.
  - 옛 `afterHuntRequest`·`createHeartDraw` 호출은 **삭제하지 않고** 도달 불가로 둔다(주석: "나중에 활용"). 단 컨트롤러가 더는 import하지 않아 죽은 import가 되는 것은 허용하지 않으므로, 옛 흐름 코드는 `src/app/legacyEncounter.ts`로 **옮겨** 남기고 컨트롤러는 연결하지 않는다. (옮긴 파일도 타입검사를 통과해야 하며 `legacyEncounter.test.ts`가 컴파일·단독 동작을 검사한다.)
  - 새로고침 후 복귀(Review Focus 4): 진행 중이던 붙잡기는 저장하지 않는다. 이어하기는 못 찾은 친구를 모두 그림자 상태로 다시 숨긴다(기존 규칙).
- `tests/helpers/rigRun.ts`: `rigRun(controller, ar, ids: string[])` — 숨기기 전에 활성 판의 슬롯을 지정한 친구 id로 바꾼다. 시드에 기대던 테스트가 쓴다.
- E2E 도우미 `findOne(page, i)`는 `__tp.revealAt(i)` 대신 실제 흐름을 흉내 낸다: 카메라를 친구 앞에 두고 `__tp.dropBellOnNearest()`(DEV 전용: 종 놓기를 화면 좌표로 계산해 `dropBell`) → `autoSolve()` 한 번 더.

- [ ] **Step 1: 테스트(RED)** `catch-flow.test.ts`(컨트롤러 + 가짜 AR):
  - 종 세기: 가장 가까운 못 찾은 친구까지 거리가 `ringM`보다 멀면 `phone.strength===0`; 가까워질수록 증가; 찾은 친구는 세지 않는다; 친구가 없으면(전부 찾음) 0.
  - `dropBell`: 그림자 위(카메라 앞 1m)에 놓으면 `revealed`, `HUNT_ENCOUNTER`·`encounterStage:'catch'`; 그림자가 `tapM`보다 먼데 놓으면 `too-far`이고 단계가 그대로; 허공에 놓으면 `miss`; **시야 뒤쪽**(카메라 뒤)에 있는 친구 위치로는 절대 `revealed`가 되지 않는다; **그림자 둘이 겹치면 더 가까운 쪽만** 드러난다; 다른 phase·낡은 epoch는 무시.
  - 붙잡기: 월드 친구를 5번 누르면 잡혀 저장·`HUNT_SEEKING` 복귀; 4번+10초면 `escaped` → `mode:'shadow'`로 돌아가고 `failStreak=1`, 같은 시도 시간/터치 그대로; 연속 두 번 실패하면 다음 시도는 4번/13초; 한 번 잡으면 원래대로; 위치가 `moveHuntFriend`로 매 tick 반영(가짜 AR 기록); 눌림 영역은 친구 바깥 96px 이내까지 인정(작은 화면/먼 거리에서도).
  - 일시정지: `catch` 중 `pause('hidden'|'tracking')` 동안 `tick`을 몇 초 줘도 `secondsLeft`가 변하지 않고 위치도 안 바뀐다; 재개 뒤 이어진다.
  - 저장 지연/실패 중에도 중복 캐치 이벤트 없음(기존 `catching` 로직 재사용 확인).
  - `tapWorld`로 그림자를 직접 눌러도 드러나지 않고 `huntMessage`/`hint:'bell'`만.
  - 저장: 한 마리를 이 흐름으로 잡으면 `friends`에 들어가고 `friendshipPoints===1`; 이미 친구면 +1.
  - 기존 `hunt-controller.test.ts`: `tapWorld`로 만남을 시작하던 곳을 `rigRun` + `dropBell`(또는 도우미 `beginEncounterAt`)으로, `capture`/`request` 단계·`draw`·`help` 단언은 새 단계 이름과 의미로 옮긴다. **의도를 지우지 않는다**(예: "시범 시간은 30초 무입력에 포함되지 않는다"는 붙잡기 중에는 무입력 정지가 걸리지 않음으로 바꾼다. 설계: 붙잡기는 매 터치마다 입력이므로 30초 정지가 의미가 없다 → 붙잡기 동안 `inactivity`를 세지 않는다).
- [ ] **Step 2: RED 확인**
- [ ] **Step 3: 구현** (위 인터페이스)
- [ ] **Step 4: 기존 테스트 이전** `heart-draw-ui.test.tsx`·`motion.test.tsx`·`hunt-ui.test.tsx`의 컨트롤러 의존 부분을 새 흐름으로, 옛 패널 단독 렌더 테스트는 패널에 가짜 컨트롤러 값을 줘서 유지한다.
- [ ] **Step 5: GREEN + 전체** `npx vitest run`, `npx tsc --noEmit`
- [ ] **Step 6: E2E 이전** `helpers.ts`·`hunt.spec.ts`·`faults.spec.ts`·`layout.spec.ts`를 새 흐름으로. 실제 마우스로 종을 끌어 놓는 시나리오는 Task 5에서 추가한다.
- [ ] **Step 7: Commit** `feat(hunt): catch with the bell — reveal then wander-and-touch (controller)`

---

### Task 4: AR 월드 렌더 — 그림자·드러남·움직임·흡수

**Files:**
- Modify: `src/render/HuntRenderer.ts`, `src/xr/ARRuntime.ts`, `src/debug/fakeArRuntime.ts`
- Create: `src/render/shadowTexture.ts`, `src/xr/phoneAnchor.ts`
- Test: `tests/unit/hunt-renderer.test.ts`, `tests/unit/shadow-texture.test.ts`, `tests/unit/phone-anchor.test.ts`

**Interfaces:**
- `silhouette(source: CanvasLike, opts?: {color?: string}): CanvasLike` — 원본 그림의 알파를 유지하고 색을 단색(기본 `#3a2a52`, 불투명도 0.85)으로 칠한다. 사진 카드(알파 없음)는 **둥근 사각 실루엣**(모서리 반지름 12%). 캔버스가 없는 환경(테스트)에서는 주입된 `makeCanvas`를 쓴다.
- `phoneAnchorWorld(viewInverse: ArrayLike<number>): V3` — 화면 아래 중앙의 폰이 있는 곳: **카메라 앞 0.45m, 아래 0.2m**의 월드 좌표(뷰 행렬의 역으로). 강체 변환 가정.
- `HuntRenderer`:
  - `setFriends`가 `mode`를 받는다. `shadow`: 실루엣 입간판(어두운 보라 + 둘레 희미한 연기 입자 몇 개), 거리 비례 크기(기존 `visibilityAt`의 scale, 보이는 거리 안일 때), 후광·반짝이 **그리지 않는다**(코드는 남기되 비활성). `revealed`: 원본 그림 입간판.
  - `moveFriend(slot, pos)`: 월드 위치만 바꾼다(그룹 position). 바닥 높이 유지.
  - 효과 `reveal`(그림자→모습 0.4초 크로스페이드 + 반짝 입자), `absorb`(그룹이 0.7초 동안 `phoneAnchorWorld` 쪽으로 나선을 그리며 작아짐; 끝나면 숨김), `bounce`(기존). 움직임 줄이기면 `reveal/absorb`는 페이드만.
  - 입자 총수 상한(24) 유지.
- `ARRuntime`: `cameraState`에서 `phoneAnchorWorld`를 계산해 `HuntRenderer.update`에 넘긴다. `moveHuntFriend`, `huntEffect('reveal'|'absorb')` 연결.
- `fakeArRuntime`/`fakeAR`: 새 메서드를 기록만 한다.

- [ ] **Step 1: 테스트(RED)**
  - `shadow-texture`: 알파가 있는 입력 → 같은 알파·단색 RGB; 알파 전부 불투명(사진)이면 모서리가 투명해진 둥근 사각; 빈(0×0) 입력은 던지지 않고 1×1 반환; 원본 캔버스를 바꾸지 않는다.
  - `phone-anchor`: 항등 뷰에서 `(0,-0.2,-0.45)`; 평행이동·yaw 90° 뷰에서 올바른 월드 좌표(카메라 앞으로 0.45m, 아래 0.2m); 역행렬 가정이 깨진(스케일) 입력에서도 유한한 값.
  - `hunt-renderer`(Three 장면 그래프 수준): `mode:'shadow'` 친구는 실루엣 스프라이트 메시가 보이고 원본 텍스처 메시는 숨김; `revealed`로 바뀌면 반대; `moveFriend`가 그룹 위치를 바꾸고 y를 유지; `reveal` 효과 중 두 메시가 함께 보이다 끝나면 revealed만; `absorb` 후 `markFound`와 함께 그룹이 숨겨짐; 입자 24개 상한; 사진 카드 모드(둥근 사각 실루엣)에서도 던지지 않음; 이미지 실패 시 그림자가 물음표 도형으로 대체(Review Focus 6).
- [ ] **Step 2: RED 확인**
- [ ] **Step 3: 구현**
- [ ] **Step 4: GREEN + 전체** `npx vitest run`, `npx tsc --noEmit`, `npx vite build`(렌더러가 번들에 들어가는지)
- [ ] **Step 5: Commit** `feat(ar): shadow silhouettes, reveal, wandering and absorb into the phone`

---

### Task 5: 쥬얼스타폰 UI·종 끌기·소리

**Files:**
- Create: `src/ui/JewelstarPhone.tsx`, `src/ui/CatchHud.tsx`
- Modify: `src/ui/HuntHud.tsx`, `src/ui/HuntEncounter.tsx`(새 `catch` 단계는 `CatchHud`를 쓴다), `src/app/App.tsx`, `src/audio/AudioService.ts`, `src/audio/cues.ts`, `src/styles/screens.css`, `src/app/GameController.ts`(UiState에 `phoneStyle`)
- Test: `tests/unit/jewelstar-phone.test.tsx`, `tests/unit/catch-hud.test.tsx`, `tests/unit/audio-bell.test.ts`, `tests/e2e/hunt.spec.ts`, `tests/e2e/layout.spec.ts`

**Interfaces:**
- `JewelstarPhone({ strength, ringId, faces, style, draggingBell, onBellDown?, ...})` — 연보라→분홍 본체, 금빛 테두리 화면, 윗부분 하트 보석 왕관 + 분홍·흰 리본, 아래 별 1·하트 2 버튼. 화면에는 레이더 파문(strength에 따라 퍼짐)과 종 아이콘(`data-testid="phone-bell"`). `data-strength`·`data-ring` 속성. `style = {gem: GemColor, ribbon: RibbonColor}`(Task 6에서 값이 생기고 지금은 기본값). 모든 도형 인라인 SVG, 글자 없음(접근성은 `aria-label="쥬얼스타폰"`).
- 종 끌기: `pointerdown`(종) → 손가락을 따라가는 종 복제(`data-testid="bell-ghost"`)가 보이고, 그림자 위에서는 그림자가 반짝; `pointerup` → `controller.dropBell({x,y}, epoch)`; 짧은 탭(이동 < 10px, < 300ms) → `controller.assistBell()`. 포인터 캡처 사용, `touch-action: none`. 반환값 `'too-far'` → 말풍선 "더 가까이 가 볼까?", `'miss'` → 종이 폰으로 되돌아가는 짧은 애니메이션(움직임 줄이기면 즉시).
- `CatchHud`: 붙잡는 동안 폰 화면 위에 **동그란 칸 5개**(터치 진행; 필요한 터치 수가 줄면 칸 수도 줄어든다)와 **줄어드는 링**(남은 시간). 글자 숫자 없음. 월드 입력 층은 `HuntHud`의 `hunt-tap-layer`를 재사용(버튼 `blockers` 제외).
- `AudioService`: `bell(strength: number)` — Web Audio 합성(사인 두 개 배음 비율 1:2.76, 짧은 감쇠; 음 높이 = `bellCue(strength).pitchHz`, 음량 = `0.15 + 0.5*strength`). 소리 설정이 꺼져 있으면 아무것도 하지 않는다. `vibrate(ms)`는 `navigator.vibrate`가 있고 소리 설정이 켜져 있을 때만. 오디오 컨텍스트 생성 실패는 삼킨다(기존 방침). `catch` 성공 효과음 `sfx('catch')` 유지, 흡수에 `sfx('absorb')` 추가.
- 안내 문구(`cues.ts`): `bell: '종이 울리면 친구가 가까이 있어!'`(자막은 처음 한 번만), `reveal: '종을 그림자에 놓아 봐!'`, `catch: '톡톡 눌러서 잡아 봐!'`. 기존 `capture`·부탁 cue는 남긴다.

- [ ] **Step 1: 테스트(RED)**
  - `jewelstar-phone`: SVG가 렌더되고 `aria-label`; strength 0이면 파문 없음/조용, 0.5·1.0이면 `data-strength`가 그에 맞고 파문 링 수가 증가; 서로 다른 `ringId`에서 `.ring-pulse` 클래스가 다시 트리거(키가 바뀜); 움직임 줄이기에서 흔들림 클래스 없음; `faces`에 얼굴 5칸, 찾은 칸만 그림; **마크업 해시가 strength 단계마다 달라진다**(상태를 구별해서 그림).
  - `catch-hud`: 칸 수 == 필요 터치, 진행만큼 채움, 링 `data-progress`가 시간 비율, 숫자·"초" 같은 글자가 DOM에 없다; 완화로 필요 터치가 3이면 칸 3개.
  - 종 끌기(`controller` 가짜): 종에서 pointerdown → `bell-ghost` 생성, 이동하면 위치 갱신, 그림자 위면 `data-over="true"`, pointerup → `dropBell` 호출 인자(좌표·epoch)가 맞다; 짧은 탭 → `assistBell` 1회·`dropBell` 0회; 포인터 취소 → 어떤 호출도 없고 ghost 제거; 일시정지 중 낡은 epoch 무시.
  - `audio-bell`: 소리 꺼짐이면 합성 호출 0회; 켜짐이면 strength가 클수록 음량·음 높이 증가(주입한 가짜 AudioContext의 노드 값 기록); AudioContext 생성 실패해도 던지지 않음; `vibrate` 미지원 환경에서 던지지 않음.
  - E2E: 실제 마우스로 종을 끌어 그림자 위에 놓으면 드러나고(`hunt-encounter` data-stage=`catch`), 월드 친구를 5번 클릭해 잡으면 `hunt-hud`로 돌아와 도감 수가 1 늘어난다(월드 위치는 가짜 AR의 투영 행렬로 계산해 클릭); `layout.spec.ts`에 새 화면(찾기+폰, 붙잡기) 추가, 360·390폭에서 잘리지 않음.
  - 변이 확인: `JewelstarPhone`이 strength를 무시하도록 바꾸면 "상태 구별" 테스트가 실패한다.
- [ ] **Step 2: RED 확인**
- [ ] **Step 3: 구현** 폰 SVG를 먼저 그려 한 장(상태별: 조용/약/강/드래그 중/흡수 반짝)에 모아 스크린샷으로 읽고 다듬는다.
- [ ] **Step 4: 눈으로 확인** 폰 상태별 시트, 찾기 화면(폰+상단 5칸), 종 끌기 중, 붙잡기 HUD, 흡수 직전 스크린샷을 360·390폭에서 읽고 ledger에 한 줄씩 적는다.
- [ ] **Step 5: GREEN + 전체** `npx vitest run`, `npx tsc --noEmit`, `npx playwright test`, `npx vite build`
- [ ] **Step 6: Commit** `feat(ui): Jewelstar phone with ringing bell, bell drag, catch HUD`

---

### Task 6: 다른 모습 수집 · 연속 캐치 별 · 폰 꾸미기 · 시즌 완성

**Files:**
- Modify: `src/core/progression.ts`, `src/core/saveSchema.ts`, `src/core/types.ts`, `src/core/collection.ts`, `src/app/GameController.ts`, `src/ui/ParentPanel.tsx`(필요 시), `src/ui/Home.tsx`
- Create: `src/core/phoneStyle.ts`, `src/ui/PhoneStyleScreen.tsx`
- Test: `tests/unit/progression.test.ts`, `tests/unit/phone-style.test.ts`, `tests/unit/save-migrate-roster.test.ts`, `tests/unit/collection.test.ts`

**Interfaces:**
- `applyCatch`: 이미 친구인 캐릭터를 다시 잡으면 **아직 열지 못한 다른 모습 하나**를 `unlockedAppearanceIds`에 추가(모습이 1장뿐이면 변화 없음), `activeAppearanceId`는 바꾸지 않는다. 멱등(같은 이벤트 id 재적용 시 불변).
- `collectionProgress(content, save)`에 `bySeason: Record<SeasonId, {met:number; total:number}>`, `appearances: {unlocked:number; total:number}` 추가.
- `SaveV1.phone: { gem: GemId; ribbon: RibbonId; unlocked: string[] }` (기본 `{gem:'pink', ribbon:'pink', unlocked:['gem:pink','ribbon:pink']}`; `migrateSave`가 채운다; 검증은 알려진 id만). `GemId`/`RibbonId` 각 6종(`pink mint sky lavender yellow rose` / `pink white mint sky lavender yellow`).
- 시즌 완성: 한 시즌의 모든 캐릭터를 만나는 **그 캐치**에서 `phone.unlocked`에 그 시즌 전용 젬·리본(시즌 → 젬/리본 고정 표 `SEASON_STYLE`)을 추가하고 `ui.seasonComplete = seasonId`(축하 연출용, 저장 안 함, 한 번만). 이미 가진 것은 중복하지 않는다. 멱등.
- 연속 캐치 별: 한 판 안에서 **실패 없이** 연속 성공하면 `streak++`(저장 안 함, 판 종료 시 0). `streak===5`면 폰이 한 번 화려하게 반짝(보상 없음). 시간 초과가 나면 0으로(벌 없음).
- 폰 꾸미기 화면: 홈 "도감" 옆 "폰 꾸미기" 버튼 → 젬·리본 선택(열린 것만 선택 가능, 잠긴 것은 자물쇠 + 어느 시즌 완성으로 열리는지 그림으로), 선택은 즉시 저장.
- Consumes: Task 1의 `seasonId`, `SEASON_IDS`; Task 5의 `JewelstarPhone` `style`.

- [ ] **Step 1: 테스트(RED)** 다른 모습 열기(2장 가진 캐릭터를 두 번째 잡을 때 열림, 1장뿐이면 불변, 멱등, 모두 열린 뒤에도 던지지 않음); `bySeason` 합이 전체; 시즌 마지막 친구를 잡는 캐치에서 보상과 `seasonComplete`, 중복 방지; 옛 저장(`phone` 없음)이 기본값으로 열리고 알 수 없는 젬 id는 거부(콘텐츠 검증 엄격 유지); `phone.gem`을 잠긴 값으로 바꾸려 하면 거부; 연속 별(실패하면 0).
- [ ] **Step 2: RED 확인**
- [ ] **Step 3: 구현**
- [ ] **Step 4: 눈으로 확인** 폰 꾸미기 화면 스크린샷(잠김/열림)을 읽는다.
- [ ] **Step 5: GREEN + 전체** `npx vitest run`, `npx tsc --noEmit`, `npx playwright test`
- [ ] **Step 6: Commit** `feat(progress): alternate appearances, season completion rewards, phone styles, streak stars`

---

### Task 7: 도감 v2 — 시즌 탭·카드·상세·완성 연출

**Files:**
- Modify: `src/ui/Collection.tsx`, `src/styles/screens.css`, `src/app/GameController.ts`(선택된 시즌 탭 UI 상태는 컴포넌트 로컬)
- Create: `src/ui/CollectionCard.tsx`, `src/ui/useWindowedGrid.ts`
- Test: `tests/unit/collection-ui.test.tsx`(갱신), `tests/unit/collection-v2.test.tsx`(신규), `tests/unit/windowed-grid.test.ts`, `tests/e2e/layout.spec.ts`

**Interfaces:**
- 화면: 상단에 시즌 탭(1기…7기·극장판 1편·극장판 2편·기타) — 각 탭에 `N/M` 배지(완성 시 별 표시). 선택한 탭의 칸을 4열 그리드로. 맨 위 전체 진행 `N/전체`. 탭 선택은 기억하지 않아도 된다(기본: 가장 최근에 만난 친구의 시즌, 없으면 1기).
- 칸: 만난 친구는 컬러 카드(**등급 테두리**: 일반 흰색, 로열 금색, 레전드 무지개 그라데이션, 기타·미분류 보라), 사진 카드는 기존 `photo-card`, 쌍둥이 카드는 가로로 긴 한 칸(2열 차지 없이 한 칸에 맞춤), 못 만난 칸은 실루엣 + `?`(이름·접근성 이름 누설 금지, 기존 규칙 유지).
- 카드를 누르면 **상세 시트**(`data-testid="dex-detail"`): 큰 그림(원본 크기를 넘겨 키우지 않는다: 최대 `min(원본, 200px)`), 이름, 시즌, 등급 라벨, 처음 만난 날, 다른 모습 `a/b`(열린 모습은 컬러, 아직은 실루엣), 닫기 버튼 ≥ 64px. 못 만난 칸을 눌러도 이름은 나오지 않고 "아직 못 만났어"만.
- 시즌 완성 시 탭 배지에 별 + 완성 연출(색종이, 움직임 줄이기면 정적) + 그 시즌 폰 꾸미기 보상이 열렸다는 작은 폰 미리보기.
- 성능: 칸이 많은 탭(1기 44칸 등)은 `useWindowedGrid`로 화면에 보이는 행(+여유 2행)만 렌더한다. 스크롤 컨테이너는 한 개.
- 이미지: 도감 칸은 지연 로딩(`loading="lazy"`, `decoding="async"`), 칸 크기는 고정(64px)이라 작은 원본(112px)도 흐려 보이지 않는다.

- [ ] **Step 1: 테스트(RED)** 탭 수와 이름, 탭 배지 `N/M`과 전체 합, 완성 탭의 별, 탭 전환 시 해당 시즌 칸만, 실루엣 칸에 이름 누설 없음(alt/aria/텍스트), 등급 테두리 클래스, 쌍둥이·사진 카드 렌더, 상세 시트 내용(만난 칸/못 만난 칸 각각), 다른 모습 `a/b`, 키보드/버튼으로 닫기, `useWindowedGrid`(스크롤 위치별 보이는 행, 총 높이 일정, 빈 목록, 크기 0에서 던지지 않음), 175개 전부 렌더해도 한 탭에서 DOM 칸 수가 상한(≤ 60) 이하.
- [ ] **Step 2: RED 확인**
- [ ] **Step 3: 구현**
- [ ] **Step 4: 눈으로 확인** 1기 탭(많이 모은 상태/적게 모은 상태), 상세 시트, 완성 탭, 사진 카드·쌍둥이 카드 스크린샷(360·390)을 읽는다. 레이아웃 e2e에 도감 탭·상세 추가(칸 넘침/겹침 검사 재사용).
- [ ] **Step 5: GREEN + 전체** `npx vitest run`, `npx tsc --noEmit`, `npx playwright test`, `npx vite build`
- [ ] **Step 6: Commit** `feat(ui): season-tabbed collection with detail cards and completion celebration`

---

### Task 8: 문서와 마무리

**Files:**
- Modify: `README.md`, `docs/DEVICE_TEST_REPORT.md`
- Test: 전체

- [ ] **Step 1: `DEVICE_TEST_REPORT.md`** P0를 새 핵심으로 바꾼다: 0-1 **월드에서 움직이는 티니핑을 손가락으로 눌러 5번 잡을 수 있는가**(누름 영역·속도·`touchMinPx` 조정, 안 되면 중앙 조준 방식 B로 내림), 0-1b 종 끌어놓기가 6살에게 쉬운가·10초 5터치가 적당한가(`CATCH` 값), 0-1c 종 소리·진동·시각 반응(소리 끔 포함), 0-3 배경 사진 13장·쌍둥이 3장이 그림자/월드/도감에서 어색하지 않은가, 175종 도감 스크롤 성능, 폰 꾸미기. 자동 테스트 수를 실제 실행 값으로. "알려진 제한"에 부탁 놀이·모양 그리기·하트 꾹 누르기는 연결만 끊고 코드를 남겼음, 175종 로마자 id는 사람이 훑어봐야 함, 쥬얼스타폰·종·그림자는 코드로 그린 그림임, 악역·조연 포함을 적는다.
- [ ] **Step 2: `README.md`** 놀이 흐름과 상태 표를 새 흐름(종 → 그림자 → 드러남 → 붙잡기 → 폰으로 흡수), 전 시즌 도감, 폰 꾸미기, 시즌 완성으로 갱신. 검증 기록은 실제 실행 결과.
- [ ] **Step 3: 최종 검증** `npm run roster:gen && npm run assets:build && npm run content:validate`, `npx tsc --noEmit`, `npx vitest run`, `npx playwright test`, `npx vite build`, `git status` 깨끗, 프로덕션 번들에 디버그 코드(`createFakeAr`·`seedFriends`·`seedDecorations`·`setFirstFriend`·`dropBellOnNearest`·`__tp`) 0개. 출력된 개수를 그대로 보고에 쓴다.
- [ ] **Step 4: Commit** `docs: jewelstar phone catch and all-season collection status; device test checklist`

---

## Self-Review

- **설계서 커버리지:** 1절 요청 → 종 울림(Task 2·3·5), 그림자·종 놓기(3·4·5), 10초 5터치+움직임(2·3), 폰으로 흡수(4), AR 월드 붙잡기(3·4), 부탁/그리기 코드 유지(3의 legacyEncounter), 보호자 숨기기 유지(변경 없음), 전 시즌(1), 도감 성취감(7), 제안 4가지(6: 폰 꾸미기·시즌 보상·연속 별, 2: 등급별 속도). 4.2절 id 생성·모습 묶기·쌍둥이·사진(1·4·7). 5.4 실패 무벌·완화(2·3). 5.6 안전·접근성(5의 소리 꺼짐·움직임 줄이기). 9절 저장 호환(1·6). 10절 한계(8). **톱니 버튼**(0). 빠진 것 없음.
- **타입 일관성:** `SeasonId`는 Task 1이 정의하고 6·7이 쓴다. `CatchView`·`createCatchSession`·`nextAttempt`·`ringStrength`·`bellCue`는 Task 2 정의, Task 3·5 소비. `RenderFriend.mode`·`moveHuntFriend`·`huntEffect('reveal'|'absorb')`는 Task 3의 ports에서 정의하고 Task 4가 구현. `JewelstarPhone`의 `style`은 Task 5에서 기본값으로, Task 6에서 실제 값. `dropBell`/`assistBell`은 Task 3 정의, Task 5 소비.
- **비율:** 설계서보다 길지만 코드 본문 없이 시그니처·단언 중심.
- **Review Focus 대응:** 1→Task 1, 2→Task 1·6, 3→Task 3, 4→Task 3, 5→Task 2, 6→Task 4·7.
- **알려진 위험:** (1) Task 1·3에서 시드/19마리/`tapWorld` 시작 흐름에 기댄 기존 테스트가 매우 많이 깨진다(수백 단언). 의도를 보존하며 고치는 데 시간이 가장 많이 든다. (2) Task 1의 175개 로마자 id는 규칙 변환이라 어색한 것이 섞일 수 있고, 사람이 훑어봐야 한다. (3) 월드의 움직이는 작은 물체를 폰으로 누르는 정확도는 폰에서만 확인된다(보고서 0-1). (4) 번들 크기가 커진다(생성 데이터 175개 + 이미지는 별도 파일).

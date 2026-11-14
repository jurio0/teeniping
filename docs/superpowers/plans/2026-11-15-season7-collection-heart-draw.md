# 7기 도감 + 마법 하트 그리기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (사용자가 Native 실행을 이미 골랐다). Steps use checkbox (`- [ ]`) syntax.

**Goal:** 로스터를 7기 19마리로 교체하고(옛 6마리 삭제), 못 만난 친구부터 뽑는 도감을 만들고, 발견 뒤 캐치를 "점선 하트 따라 그리기"로 바꾸고, 화면 연출을 더한다.

**Architecture:** 순수 코어(`src/core`)에 하트 그리기 세션과 저장 정리(migration)를 넣고, `GameController`가 캐치 단계에서 `createCapture` 대신 `createHeartDraw`를 만든다. UI는 새 `HeartDrawPanel`과 `Collection` 화면, 연출은 CSS. 콘텐츠는 `src/content/roster.ts` 한 곳에서 19마리를 정의한다.

**Tech Stack:** Vite + TypeScript(strict) + React 19 + Vitest(happy-dom) + Playwright(390×844, 360×740). 새 라이브러리 없음.

**Spec:** `docs/superpowers/specs/2026-11-15-season7-collection-heart-draw-design.md` (이 문서가 근거. 충돌하면 설계서가 이긴다)

## Global Constraints

- 난이도를 올리지 않는다. `HUNT_LEVELS`, `HUNT_GEOMETRY` 수치는 바꾸지 않는다. 새 규칙(가짜 반짝이, 수수께끼)을 만들지 않는다.
- 점수·타이머·실패 표시 없음. 하트 그리기는 **틀릴 수 없다**: 선에서 벗어나면 멈출 뿐 지워지지 않는다. 결과는 항상 `errors: 0`.
- 모든 터치 목표 ≥ 64px. 폰 390×844, 360×740에서 버튼이 잘리거나 자막이 가리지 않는다(`tests/e2e/layout.spec.ts`).
- `validateSave`는 엄격하게 유지한다. 옛 친구는 **읽을 때(`migrateSave`) 걷어낸다**.
- 원본 이미지는 자르거나 편집하지 않는다(`teenieping_images` 읽기 전용). 표시용 CSS만 쓴다.
- 새 라이브러리 추가 금지. 한국어 문구, 글자 힌트 금지(`미지근/따끈` 류).
- 테스트 환경: 단위 `npx vitest run`, E2E `npx playwright test`(dev 서버 5173 재사용). 통과 수를 임의로 줄이지 않는다.

## Review Focus

계획의 어느 테스트도 직접 겨냥하지 않지만 사람이 쓰다 부딪힐 입력. 각 줄의 테스트는 소유 태스크에 넣었다.

1. 폰에 **옛 저장(하츄핑 1기 그림 포함)** 이 있다 → 손상 화면이 아니라 정상 부팅, 꽃잎·장식은 보존. (Task 3)
2. 아이가 하트 **밖에서 시작**하거나 중간에 손을 뗐다 다시 댄다 → 진행이 지워지지 않고 이어진다. (Task 4)
3. 한 번도 안 만난 친구가 **5마리 미만**이다(마지막 판) → 판은 항상 5마리, 모자란 칸은 만난 친구. (Task 2)
4. 도감 19마리를 **모두 만난 뒤** 계속 한다 → 판이 막히지 않고, 이미 만난 친구가 다시 나온다. (Task 2)
5. 뮤즈핑·디바핑(사각 사진)이 **홈·상단 칸·완료 화면**에 나온다 → 잘리거나 깨지지 않는다. (Task 7)

---

## File Structure

| 파일 | 책임 |
|---|---|
| `src/content/roster.ts` (수정) | 7기 19마리의 `ROSTER_SOURCES`·`ROSTER_ROWS`. 옛 6마리 삭제 |
| `src/content/episodes.ts`, `worlds.ts`, `decorations.ts`, `checks.ts` (수정) | 이야기 구조를 7기 로스터에 맞춰 최소 유지 |
| `src/core/saveSchema.ts` (수정) | `createDefaultSave.favoriteCharacterId`, `migrateSave`가 알 수 없는 친구를 걷어냄 |
| `src/core/hunt/hiding.ts` (수정) | `pickFriendsForRound`가 못 만난 친구 우선 |
| `src/core/minigames/heartDraw.ts` (신규) | 하트 곡선·진행률·`createHeartDraw` 세션 (순수) |
| `src/core/minigames/index.ts` (수정) | export |
| `src/app/GameController.ts` (수정) | 캐치 단계에서 `createHeartDraw`; `drawMove` 계열 입력; 자동 그리기 도움 |
| `src/ui/HeartDrawPanel.tsx` (신규) | 점선 하트·진행·손가락 입력 |
| `src/ui/HuntEncounter.tsx` (수정) | 캐치 단계에 `HeartDrawPanel` |
| `src/ui/Collection.tsx` (신규), `Home.tsx`, `App.tsx` (수정) | 도감 화면과 진입 |
| `src/ui/HuntComplete.tsx`, `src/styles/*.css` (수정) | 연출·사진 카드 프레임 |
| `src/audio/cues.ts` (수정) | `capture` 문구를 그리기에 맞게 |
| `tests/unit/*`, `tests/e2e/*` (수정/신규) | 각 태스크 |

영문 id 정한 값 (설계서 5절의 "구현 계획에 둔다"):

| 이름 | 등급 | characterId | appearanceId | 원본 경로 (`characters/07_7기_스테이지/…`) | 기본 부탁 놀이 |
|---|---|---|---|---|---|
| 하츄핑 | 로열 | `hachuping` | `hachuping-s7` | `02_로열_티니핑/하츄핑_07.webp` | gift |
| 라임핑 | 로열 | `limeping` | `limeping-main` | `02_로열_티니핑/라임핑.webp` | gift |
| 레몬핑 | 로열 | `lemonping` | `lemonping-main` | `02_로열_티니핑/레몬핑.webp` | bubbles |
| 체리핑 | 로열 | `cherryping` | `cherryping-main` | `02_로열_티니핑/체리핑.webp` | bloom |
| 뮤즈핑 | 레전드 | `museping` | `museping-main` | `03_레전드_티니핑/뮤즈핑.webp` | echo |
| 디바핑 | 레전드 | `divaping` | `divaping-main` | `03_레전드_티니핑/디바핑.webp` | echo |
| 낭낭핑 | 일반 | `nangnangping` | `nangnangping-main` | `01_일반_티니핑/낭낭핑.webp` | gift |
| 냐냥핑 | 일반 | `nyanyangping` | `nyanyangping-main` | `01_일반_티니핑/냐냥핑.webp` | echo |
| 빠밤핑 | 일반 | `ppabamping` | `ppabamping-main` | `01_일반_티니핑/빠밤핑.webp` | bubbles |
| 시고르핑 | 일반 | `sigoreuping` | `sigoreuping-main` | `01_일반_티니핑/시고르핑.webp` | gift |
| 아리아핑 | 일반 | `ariaping` | `ariaping-main` | `01_일반_티니핑/아리아핑.webp` | echo |
| 아서핑 | 일반 | `aseoping` | `aseoping-main` | `01_일반_티니핑/아서핑.webp` | bloom |
| 앙앙핑 | 일반 | `angangping` | `angangping-main` | `01_일반_티니핑/앙앙핑.webp` | bubbles |
| 잉잉핑 | 일반 | `ingingping` | `ingingping-main` | `01_일반_티니핑/잉잉핑.webp` | gift |
| 코디핑 | 일반 | `kodiping` | `kodiping-main` | `01_일반_티니핑/코디핑.webp` | bloom |
| 타카핑 | 일반 | `takaping` | `takaping-main` | `01_일반_티니핑/타카핑.webp` | bubbles |
| 티키핑 | 일반 | `tikiping` | `tikiping-main` | `01_일반_티니핑/티키핑.webp` | echo |
| 팡팡핑 | 일반 | `pangpangping` | `pangpangping-main` | `01_일반_티니핑/팡팡핑.webp` | bubbles |
| 폴짝핑 | 일반 | `poljjakping` | `poljjakping-main` | `01_일반_티니핑/폴짝핑.webp` | bloom |

(기본 부탁 놀이는 네 가지(gift·bubbles·bloom·echo)를 고르게 나눈 값이다. 설계서가 정한 값이 아니라 내가 정했다.)

---

### Task 1: 로스터를 7기 19마리로 교체

**Files:**
- Modify: `src/content/roster.ts`, `src/content/episodes.ts`, `src/content/worlds.ts`, `src/content/decorations.ts`, `src/content/checks.ts`
- Modify: `src/ui/Home.tsx:50` (`'hachuping-s1'` → 첫 친구 그림), `src/core/saveSchema.ts:35` (`favoriteCharacterId`)
- Test: `tests/unit/content.test.ts`, `tests/unit/assets.test.ts`, `tests/unit/progression.test.ts`, `difficulty.test.ts`, `garden.test.ts`, `hunt-*.test.ts`, `story-compat.test.tsx` (옛 id 참조 수정)

**Interfaces:**
- Produces: `ROSTER_SOURCES: RosterSource[]` 19개(위 표), `CHARACTERS: CharacterDef[]` 19개, `export const COLLECTION_IDS: readonly string[]` (= `CHARACTERS.map(c => c.id)`, 도감 순서 = 표 순서).
- `WORLDS`: `w1`을 유지하되 이름만 `{ id: 'w1', nameKo: '스테이지 무대', levelCap: 1, stageChange: '무대 완성' }`로 바꾼다. 모든 캐릭터의 `worldId`는 `'w1'`.
- Consumes: 없음.

옛 이야기(`EPISODES`)는 새 판에 쓰이지 않지만 `checkContent`가 "월드마다 에피소드 3개, 모든 캐릭터가 이야기에 등장"을 요구한다. 이를 지키려고 에피소드 3개의 슬롯을 7기 캐릭터로 다시 쓴다: e1 = [hachuping, limeping, lemonping], e2 = [cherryping, museping, divaping], e3 = [nangnangping, nyanyangping, ppabamping]. 나머지 10마리는 이야기에 안 나오므로 `checkContent`의 "story characters != world roster" 규칙을 **`숨바꼭질 전용 캐릭터(스토리 슬롯이 없는 캐릭터)를 허용`** 하도록 완화한다(아래 Step 3).

- [ ] **Step 1: 실패하는 테스트를 쓴다** — `tests/unit/content.test.ts`의 `describe('w1 콘텐츠')`를 7기용으로 바꾼다. 기대값:
  - `CHARACTERS.map(c => c.id)`가 위 표의 characterId 19개와 순서까지 같다.
  - `ROSTER_SOURCES.map(r => r.sourcePath)`가 모두 `characters/07_7기_스테이지/`로 시작한다.
  - `new Set(CHARACTERS.map(c => c.id)).size === 19`, 모든 id kebab-case.
  - `CHARACTERS.find(c => c.id === 'museping')!.allowedMiniGames`에 `'echo'` 포함.
  - `checkContent(getContent())`가 `[]`.
  - `COLLECTION_IDS.length === 19`.

- [ ] **Step 2: RED 확인** — `npx vitest run tests/unit/content.test.ts` → 옛 6마리 때문에 FAIL.

- [ ] **Step 3: 구현** — `roster.ts`에서 `ROSTER_SOURCES`·`ROSTER_ROWS`를 표대로 19개로 교체하고 `COLLECTION_IDS`를 export(`src/content/index.ts`에서도 re-export). `episodes.ts`의 `VARIANTS`·`EPISODES` 슬롯을 위 3개로 다시 쓴다(미니게임은 각 캐릭터 `allowedMiniGames`에 있는 값). `checks.ts`: `new Set(letters).size !== worldChars.length` 검사를 "이야기에 나오는 캐릭터는 모두 월드 로스터에 속한다"(`letters ⊆ worldChars`)로 바꾸고, "`character … never appears in a story`" 검사는 삭제한다. `saveSchema.ts` 기본값 `favoriteCharacterId`는 `'hachuping'` 유지(7기에도 존재). `Home.tsx:50`의 `hachuping-s1`을 `hachuping-s7`로.

- [ ] **Step 4: 테스트 일괄 수정** — 옛 id(`chachaping`, `baroping`, `lalaping`, `bukkeuping`, `kikiping`, `hachuping-s1`, 옛 `w1-e1…` 슬롯 순서 단언)를 쓰는 단위 테스트를 새 id로 바꾼다. 의미를 유지한다(예: 친구 6종 → 이야기에 나오는 친구 9종 `new Set(story ids).size === 9`). 바꿀 때 단언을 지우지 말고 같은 의도의 값으로 고친다. `assets.test.ts`가 실제 `teenieping_images`에 의존한다면 7기 경로로 고친다.

- [ ] **Step 5: 자산 빌드를 돌린다** — `npm run assets:build && npm run content:validate`
  Expected: `assets:build ok (19 appearances, …)`, `content:validate ok`. `public/assets/characters/`에 19개 webp. (뮤즈핑·디바핑은 `renderStyle: 'card'`가 되는 것이 정상.)

- [ ] **Step 6: GREEN** — `npx tsc --noEmit` 오류 0, `npx vitest run` 전부 통과.

- [ ] **Step 7: Commit** — `git add -A && git commit -m "feat(content): replace roster with 19 season-7 friends"` (끝에 Co-Authored-By 줄)

---

### Task 2: 못 만난 친구부터 뽑기 + 도감 계산

**Files:**
- Modify: `src/core/hunt/hiding.ts` (`pickFriendsForRound`), `src/app/GameController.ts:prepareHuntRun` (호출부)
- Create: `src/core/collection.ts`
- Test: `tests/unit/hunt-hiding.test.ts`, `tests/unit/collection.test.ts` (신규)

**Interfaces:**
- Produces:
  - `pickFriendsForRound(roster: readonly string[], seed: number, resumeFoundIds: readonly string[] = [], metIds: ReadonlySet<string> = new Set()): string[]` — 반환 길이는 항상 `HUNT_COUNT - resumeFoundIds.length`. 못 만난 친구를 시드 셔플 순서로 먼저, 모자라면 만난 친구를 시드 셔플 순서로 채운다. 같은 id 중복 없음.
  - `collectionProgress(content: GameContent, save: SaveV1): { total: number; met: number; entries: { characterId: string; met: boolean }[] }` — `entries`는 `content.characters` 순서.
- Consumes: Task 1의 19마리.

- [ ] **Step 1: 테스트(RED)** — `hunt-hiding.test.ts`에 추가:
  - 로스터 19, `metIds`가 비어 있으면 5마리 모두 서로 다르고 모두 로스터 안.
  - `metIds` = 15마리 → 4마리는 못 만난 4마리 전부 포함 + 1마리는 만난 친구. (Review Focus 3)
  - `metIds` = 19마리 전부 → 5마리, 중복 없음, 에러 없음. (Review Focus 4)
  - 같은 시드·같은 입력 → 같은 결과(결정적).
  - `resumeFoundIds` 2마리 → 길이 3, 그 2마리를 제외.
  `collection.test.ts`: 빈 저장 → `met: 0, total: 19`; 친구 2마리 저장 → `met: 2`, 해당 `entries[i].met === true`.

- [ ] **Step 2: RED 확인** — `npx vitest run tests/unit/hunt-hiding.test.ts tests/unit/collection.test.ts` → FAIL(새 인자 없음, 모듈 없음).

- [ ] **Step 3: 구현** — `pickFriendsForRound` 확장. `prepareHuntRun`은 `metIds = new Set(Object.keys(this.save.friends))`를 넘긴다. `collection.ts`에 `collectionProgress`.

- [ ] **Step 4: GREEN + 전체** — `npx vitest run`, `npx tsc --noEmit`.

- [ ] **Step 5: Commit** — `feat(hunt): pick friends not met yet first; collection progress`

---

### Task 3: 옛 저장 정리 (migration)

**Files:**
- Modify: `src/core/saveSchema.ts` (`migrateSave`에 content 의존이 필요하므로 시그니처 변경), `src/storage/repositoryCore.ts` (호출부 2곳)
- Test: `tests/unit/saveSchema.test.ts`, `tests/unit/repository.test.ts`

**Interfaces:**
- Produces: `migrateSave(raw: unknown, content?: GameContent): unknown` — `content`가 있으면 알 수 없는 친구를 걷어낸다. `validateSave`가 `migrateSave(raw, content)`로 호출한다.
  걷어내는 규칙(설계서 3.2, 고정):
  1. `friends`에서 키가 `content.characters`에 없거나, `activeAppearanceId`/`unlockedAppearanceIds`에 해당 캐릭터의 `appearanceIds`에 없는 모습이 있는 친구를 제거한다.
  2. 제거한 친구 id를 `garden.friendSlots`(해당 칸을 `null`로), `favoriteCharacterId`(`null` → 아래 3), `recentEncounters`(해당 항목 삭제)에서 지운다.
  3. `favoriteCharacterId`가 지워졌으면 `null`로 둔다(검증은 `null` 허용).
  4. `activeRun`의 슬롯에 알 수 없는 캐릭터가 하나라도 있으면 `activeRun`을 `null`로 한다(`pendingReward`의 `originatingRunId`가 그 run이면 `pendingReward`도 `null`).
  5. 위 외의 필드(꽃잎, 장식, 설정, 보호자 확인, `huntLevel`, `appliedEventIds` 등)는 **그대로 둔다.** 원본 객체를 바꾸지 않는다.

- [ ] **Step 1: 테스트(RED)** — 옛 6마리가 든 저장 픽스처를 만들어 `validateSave`를 통과시킨다:
  - friends에 `chachaping`(알 수 없는 id)과 `hachuping`(모습 `hachuping-s1` — 새 콘텐츠에 없음)이 있고, `garden.friendSlots=['chachaping','hachuping',null]`, `favoriteCharacterId='hachuping'`, `recentEncounters`에 둘, `petals: 2`, `ownedDecorationIds:['w1-flower-pot']`.
    기대: `validateSave(...)`가 throw하지 않고, `friends`가 `{}`, `friendSlots`가 전부 `null`, `favoriteCharacterId`가 `null`, `recentEncounters`가 `[]`, `petals === 2`, `ownedDecorationIds`에 장식 보존. (Review Focus 1)
  - 7기 친구(`limeping`)와 옛 친구가 섞인 저장: 7기 친구는 그대로, 옛 친구만 사라짐.
  - 진행 중 hunt 판의 슬롯에 옛 친구가 있으면 `activeRun === null`, `pendingReward.originatingRunId`가 그 run이면 `pendingReward === null`.
  - 원본 입력 객체가 변경되지 않음(깊은 비교).
  - 정상 최신 저장은 값이 그대로(동치).
  - `validateSave`의 엄격함은 그대로: `friends`에 알 수 없는 id가 **마이그레이션 후에도** 남는 경우는 없으므로, "`__proto__`/`constructor` 키" 거부 테스트(기존)는 그대로 통과해야 한다 — 이 키들도 걷어내기 대상이므로 기대를 "throw" → "제거되어 통과"로 바꿀 때, **`Object.hasOwn` 보호를 유지**하고 `friendSlots`에 `'constructor'` 같은 값이 들어 있으면 `null`로 지워지거나 여전히 거부됨을 한 가지로 정해 단언한다(정한 쪽을 테스트 이름에 쓴다).
  - `repository.test.ts`: 옛 저장이 들어 있는 `MemoryRepository`로 `load()`하면 `kind: 'ok'`.

- [ ] **Step 2: RED 확인** — FAIL (현재는 `corrupt`).

- [ ] **Step 3: 구현** — 위 규칙. `repositoryCore.ts`의 `validateSave(JSON.parse(raw), this.content)` 2곳은 시그니처가 같아 변경 불필요하나, 가져오기(`importJson`) 경로도 같은 정리를 거치는지 확인한다.

- [ ] **Step 4: GREEN + 전체** — `npx vitest run`.

- [ ] **Step 5: Commit** — `feat(save): drop friends that no longer exist when loading old saves`

---

### Task 4: 하트 그리기 순수 세션

**Files:**
- Create: `src/core/minigames/heartDraw.ts`, `src/core/hunt/draw-config.ts` 대신 `src/core/config.ts`에 상수 추가 (`HEART_DRAW`)
- Modify: `src/core/minigames/index.ts`, `src/core/minigames/types.ts` (`MiniAction`에 `draw` 추가, `kind`에 `'heart-draw'`)
- Test: `tests/unit/heart-draw.test.ts` (신규)

**Interfaces:**
- `HEART_DRAW` 상수 (기본값, 폰에서 조정 — 설계서 8절): `{ toleranceRatio: 0.18, completeRatio: 0.85, samples: 96, demoAfterMs: 15000, autoSecondsMs: 2000 }`
- `heartPoints(n: number): { x: number; y: number }[]` — 0~1로 정규화된 닫힌 하트 곡선의 점열(길이 n, 마지막 점 ≠ 첫 점이 아닌 같은 점으로 닫지 말고 n개를 균등 호길이 간격으로). 표준식 `x = 16 sin³t`, `y = 13 cos t − 5 cos 2t − 2 cos 3t − cos 4t`(t ∈ [0, 2π))를 0~1 박스(y 위쪽이 작은 값)로 맞춘다.
- `MiniAction`에 `{ type: 'draw'; x: number; y: number; phase: 'start' | 'move' | 'end' }` 추가 (x, y는 하트 영역 안 0~1 정규화).
- `createHeartDraw(p?: { reducedMotion?: boolean }): MiniSession<HeartDrawView>`
  - `HeartDrawView = { progress: number /*0~1*/; covered: boolean[] /*길이 samples*/; drawing: boolean; helpStage: 0 | 1 | 2; autoRunning: boolean; demo: boolean; done: boolean }`
  - 규칙(설계서 4절): 점이 하트 선(점열)의 가장 가까운 점까지 거리 ≤ `toleranceRatio`(정규화 단위, 하트 높이를 1로)이면 그 가장 가까운 점과 사이 점들을 "덮은 것"으로 표시한다. 선에서 멀면 아무 일도 없다(지우지 않는다). 이미 덮인 점은 다시 세지 않는다. `progress = covered 수 / samples`. `progress ≥ completeRatio`이면 `done = true`.
  - `act({type:'help'})`: 1번째 → `helpStage = 1`, 2번째 → `helpStage = 2` & `autoRunning = true`. 자동 그리기는 `tick(dtMs)`로 `autoSecondsMs` 동안 덮인 점을 늘려 `done`에 이른다. 어떤 도움이든 `result()`는 `errors: 0`, `hintUsed: helpStage ≥ 1`, `manualAssist: helpStage ≥ 1`, `autoAssist: helpStage === 2`.
  - `tick(dtMs)`: 입력이 없는 시간을 누적해 `demoAfterMs` 넘으면 `demo = true`(진행이 늘면 `false`로 되돌리고 시간 리셋).
  - `debugSolution(): MiniAction[]` — 하트 점열을 따라가는 `draw` 이벤트 열(start, move…, end)을 돌려준다(E2E `autoSolve`용).
  - `act({type:'press'|'release'|'cancel'|'hold'})`는 무시한다(캡처와 구분).
- Consumes: 없음 (순수).

- [ ] **Step 1: 테스트(RED)** — `heart-draw.test.ts`:
  - `heartPoints(96)`: 길이 96, 모든 좌표가 [0,1] 안, 서로 다른 점 96개.
  - 하트 점열을 순서대로 따라가는 draw 이벤트 열을 넣으면 `done === true`이고 `result().errors === 0`.
  - **반대 방향**으로 따라가도 `done`. 중간(예: 40번째 점)에서 시작해도 `done`. (Review Focus 2)
  - 하트에서 먼 곳(예: (0.5, 5))에서 start/move하면 `progress === 0`이고 에러/예외 없음.
  - 반쯤 그리다 `end` → 다시 `start`를 다른 곳에서 → 진행률은 줄지 않는다(`progress` 단조 비감소). (Review Focus 2)
  - 같은 구간을 두 번 왕복해도 `progress`가 2배가 되지 않는다(≤ 1).
  - `progress`가 `completeRatio` 직전(예: 0.80)에서는 `done === false`, 넘으면 `true`.
  - help 1회 → `helpStage 1`, `done` 아님; help 2회 → `autoRunning`, `tick`을 `autoSecondsMs` 넘게 호출하면 `done`; `result()` 값이 위 규칙대로.
  - 입력 없이 `tick(15000)` → `demo === true`; draw 후 `demo === false`.
  - `debugSolution()` 이벤트를 모두 `act`하면 `done`.
  - `press/release/hold` 액션은 상태를 바꾸지 않는다.
  - **변이 확인**: `toleranceRatio`를 0.18 → 0.01로 줄이면 "근처에서 대는" 테스트(하트 선에서 0.05 떨어진 곳을 따라 그림)가 FAIL해야 한다(테스트가 실제로 허용 반경을 검증한다는 증거; 실행해 보고 되돌린다).

- [ ] **Step 2: RED 확인** — `npx vitest run tests/unit/heart-draw.test.ts` → FAIL(모듈 없음).

- [ ] **Step 3: 구현** — `heartPoints`는 위 식을 촘촘히(예: 2000점) 샘플링해 누적 호길이로 `n`개를 균등 재추출한다. 진행은 가장 가까운 샘플 인덱스를 구해, 직전 인덱스와의 사이(짧은 쪽 방향)를 모두 덮는다. 이 "사이 채우기"가 빠르게 그을 때 점이 빠지는 것을 막는다. 시계(`tick`)에 의존하지 않고 `act` 입력만으로 진행되게 한다.

- [ ] **Step 4: GREEN + 전체** — `npx vitest run`, `npx tsc --noEmit`.

- [ ] **Step 5: Commit** — `feat(minigame): heart-draw session (pure, forgiving)`

---

### Task 5: 컨트롤러 연결 + 그리기 UI

**Files:**
- Modify: `src/app/GameController.ts` (`afterHuntRequest`, `capture` 타입, `currentSession`, UiState `capture` 필드, 입력 메서드), `src/ui/HuntEncounter.tsx`, `src/ui/Encounter.tsx` (`CapturePanel`은 남김), `src/audio/cues.ts` (`capture` 문구 → `'하트를 따라 그려 줘!'`), `src/styles/screens.css`
- Create: `src/ui/HeartDrawPanel.tsx`
- Test: `tests/unit/hunt-controller.test.ts`, `tests/unit/hunt-ui.test.tsx`, `tests/e2e/hunt.spec.ts`, `tests/e2e/faults.spec.ts` (하트 hold 사용처 수정), `tests/e2e/helpers.ts`

**Interfaces:**
- Produces:
  - `GameController.draw(x: number, y: number, phase: 'start'|'move'|'end', epoch: number): void` — `act({type:'draw',…}, epoch)`의 얇은 래퍼(이미 `act`가 에포크·일시정지·무입력 리셋을 처리한다).
  - `UiState.capture: HeartDrawView | null` (타입을 `CaptureView`에서 교체. `CapturePanel`·`createCapture`는 코드에 남기되 컨트롤러가 더는 쓰지 않는다 — 설계서 4절).
  - `HeartDrawPanel({ epoch })`: 정사각 영역(`data-testid="heart-draw"`, 한 변 = `min(80vw, 360px)`, `touch-action: none`), 안쪽 SVG에 점선 하트(`data-testid="heart-outline"`)와 덮인 구간(`data-testid="heart-covered"`의 점 수는 `covered` true 개수), 포인터 이벤트(`pointerdown/move/up/cancel`, 포인터 캡처)를 영역 좌표 0~1로 환산해 `controller.draw`. `helpStage`와 `demo`는 클래스로 반영(`.help-1`, `.help-2`, `.demo`).
- Consumes: Task 4의 `createHeartDraw`, `HeartDrawView`; 기존 `controller.help()`(= `s.act({type:'help'})`).

- [ ] **Step 1: 테스트(RED)**
  - `hunt-controller.test.ts`: 찾기 → 부탁 해결 후 `ui.capture`가 `heart-draw` 뷰(`covered` 배열 존재, `progress === 0`). 하트를 따라 `controller.draw(...)` 이벤트를 흘리면 `done` → 캐치가 저장되고 `HUNT_SEEKING`으로 돌아가며 `friends`에 해당 친구가 있다. `debugSolveStep()`이 캡처 단계에서 `done`까지 간다. 도움 2회 → `autoRunning`, `tick(50)`을 40회 → 캐치 확정.
  - 일시정지(`PAUSED`) 중 `draw`는 무시된다(진행 불변). 에포크가 다르면 무시된다.
  - `hunt-ui.test.tsx`: 캡처 단계 렌더에 `heart-draw`·`heart-outline`이 있고 `capture-heart`는 없다. 포인터 이벤트(happy-dom)로 선 위에서 이동시키면 `heart-covered` 개수가 늘어난다. 영역 밖(0.5, 5)에서의 이동은 늘리지 않는다.
  - E2E `hunt.spec.ts`: 기존 `findOne`(autoSolve)이 새 캡처에서도 동작해야 한다 + **실제 마우스로 하트를 한 바퀴 그리는 시나리오 1개**(`page.mouse`로 `heart-outline`의 bbox 안에서 하트 점열을 따라 이동) → `hunt-hud`로 복귀. 모바일 터치 에뮬레이션(`hasTouch`)에서도 같은 코드로 동작하는지 `page.touchscreen`은 불가하므로 마우스로 대체함을 테스트 주석에 쓴다.
  - E2E `faults.spec.ts`의 하트 hold 기반 단계(`capture-heart`)는 새 UI에 맞게 `heart-draw` 기반으로 고친다.

- [ ] **Step 2: RED 확인**

- [ ] **Step 3: 구현** — `afterHuntRequest`에서 `this.capture = createHeartDraw({ reducedMotion: this.save.settings.reducedMotion })`. `capture` 필드·`currentSession`·`UiState.capture` 타입 갱신. `finishCatch` 흐름은 그대로(저장 성공 뒤에만 완료). `HuntEncounter`에서 `CapturePanel` → `HeartDrawPanel`. 스타일: 점선(`stroke-dasharray`), 덮은 구간은 분홍→노랑. 모션 줄이기 설정이면 날아가기 애니메이션을 생략하고 색 채움만(Task 6의 연출과 합쳐도 된다).

- [ ] **Step 4: GREEN + 전체** — `npx vitest run`, `npx tsc --noEmit`, `npx playwright test`.

- [ ] **Step 5: Commit** — `feat(hunt): catch by drawing the magic heart`

---

### Task 6: 도감 화면 + 새 친구 연출

**Files:**
- Create: `src/ui/Collection.tsx`
- Modify: `src/ui/Home.tsx` (도감 버튼), `src/app/App.tsx` (화면 전환), `src/app/GameController.ts` (`openCollection`/`closeCollection`, Phase 처리), `src/core/gameReducer.ts` (Phase에 `COLLECTION` 추가), `src/ui/HuntComplete.tsx`, `src/ui/HuntEncounter.tsx`, `src/styles/screens.css`
- Test: `tests/unit/gameReducer.test.ts`, `tests/unit/collection-ui.test.tsx` (신규), `tests/e2e/hunt.spec.ts`

**Interfaces:**
- Produces: `GameController.openCollection(): void` / `closeCollection(): void` (HOME ↔ COLLECTION). 리듀서 이벤트 `OPEN_COLLECTION`/`CLOSE_COLLECTION`. `Collection` 화면: `data-testid="collection"`, 헤더 `data-testid="collection-count"` = `"N/19"`, 칸마다 `data-testid="dex-<characterId>"`와 `data-met="true|false"`; 못 만난 칸은 실루엣(`filter: brightness(0)`) + `?`, 만난 칸은 그림 + 이름. 19마리 모두 만나면 `data-testid="collection-complete"` 문구 "도감 완성!".
- 새 친구 연출: `HuntEncounter`가 `ui.newFriend`일 때 초상 위에 "새 친구!" 도장(`data-testid="new-friend-stamp"`)을 보인다(모션 줄이기면 정적). `HuntComplete`는 5마리를 3열 그리드로(이미 적용) + 도감 진행 `N/19`(`data-testid="complete-dex"`).
- Consumes: Task 2의 `collectionProgress`.

- [ ] **Step 1: 테스트(RED)** — 리듀서: HOME에서 `OPEN_COLLECTION` → `COLLECTION`, `CLOSE_COLLECTION` → `HOME`; 다른 단계에서는 무시. UI: 빈 저장 → `0/19`, 모두 `data-met=false`; 친구 3마리 저장 → `3/19`, 해당 3칸만 `true`; 19마리 저장 → `collection-complete` 보임. E2E: 홈 → 도감 → 열림 → 닫기 → 홈; 한 판을 마치면 도감 `5/19`. 도감 화면이 360×740에서 가로 스크롤 없고 버튼이 화면 안에 있다(`layout.spec.ts`의 `check('collection')` 추가).

- [ ] **Step 2: RED 확인**

- [ ] **Step 3: 구현** — Phase 추가, 홈에 "도감" 버튼(`data-testid="open-collection"`; 첫 실행(`first`)에는 숨김), 화면은 5열이 아닌 `repeat(4, 1fr)` 그리드(360폭에서 칸 ≥ 64px 유지).

- [ ] **Step 4: GREEN + 전체** — `npx vitest run`, `npx playwright test`.

- [ ] **Step 5: Commit** — `feat(ui): collection screen and new-friend stamp`

---

### Task 7: 시각 연출 + 사진 카드(뮤즈핑·디바핑)

**Files:**
- Modify: `src/styles/global.css`, `src/styles/screens.css`, `src/render/CharacterSprite.tsx`, `src/ui/HuntHud.tsx`, `src/ui/HuntEncounter.tsx`, `src/ui/HuntComplete.tsx`
- Test: `tests/unit/render.test.ts`, `tests/unit/hunt-ui.test.tsx`, `tests/e2e/layout.spec.ts`

**Interfaces:**
- `CharacterSprite`: `appearance.renderStyle === 'card'`이고 이미지가 있으면 이름 카드가 아니라 **사진 카드**로 그린다: `<span class="photo-card" data-testid="photo-card"><img …/></span>` — 둥근 모서리(20px), 3px 흰 테두리, 그림자, `object-fit: cover`. 디바핑은 하단 글자를 가리기 위해 `characterId === 'divaping'`일 때 `object-position: center 20%`와 이미지를 프레임보다 8% 크게(`transform: scale(1.08)`) 하여 아래쪽이 잘리게 한다(표시용, 원본 불변). 이미지 로드 실패 시에는 기존 이름 있는 마법 카드로 대체(기존 `failed` 경로 유지).
- 연출(CSS 애니메이션만, 설계서 6절): 초상 등장 `pop-in`(0.5s, scale 0.6→1.08→1), 하트 선이 덮일 때 반짝이, 캐치 확정 시 색종이(`.confetti` 12개 span, 모션 줄이기면 렌더하지 않음), 완료 화면 5마리 순차 등장(`animation-delay` 0.12s 간격). `prefers-reduced-motion`과 `settings.reducedMotion` 둘 다 존중한다(`global.css`에 이미 `prefers-reduced-motion` 규칙이 있다; 설정은 `.app[data-reduced-motion="true"]`로 전달).
- Consumes: Task 5·6의 화면.

- [ ] **Step 1: 테스트(RED)**
  - `render.test.ts`/`hunt-ui.test.tsx`: `renderStyle: 'card'` 이미지 있는 appearance(뮤즈핑)가 `photo-card`로 렌더, `cutout`(하츄핑)은 기존 `<img>`만. 이미지 `onError` 후에는 `magic-card`(이름 있음)로 대체. (Review Focus 5)
  - `settings.reducedMotion: true` → `.confetti` 요소 0개, `data-reduced-motion="true"`.
  - `layout.spec.ts`: 뮤즈핑·디바핑을 포함한 판(저장을 만들어 해당 친구를 상단 칸·완료 화면에 표시)에서 `problems()`가 비어 있다. 이를 위해 `window.__tp`에 개발용 `forceFriends(ids)`가 필요하면 `exposeDebug.ts`에 추가한다(DEV 전용).

- [ ] **Step 2: RED 확인**

- [ ] **Step 3: 구현**

- [ ] **Step 4: 눈으로 확인** — Playwright로 홈·찾기·그리기·완료·도감 스크린샷을 찍어 읽는다(390×844, 360×740). 뮤즈핑·디바핑이 포함된 화면에서 사진 카드가 깨지지 않는지, 디바핑 글자가 가려지는지 확인한다. 눈으로 본 결과를 ledger에 한 줄로 쓴다.

- [ ] **Step 5: GREEN + 전체** — `npx vitest run`, `npx tsc --noEmit`, `npx playwright test`, `npx vite build`.

- [ ] **Step 6: Commit** — `feat(visual): pop-in, confetti, photo cards for non-cutout art`

---

### Task 8: 문서와 마무리

**Files:**
- Modify: `README.md`, `docs/DEVICE_TEST_REPORT.md`
- Test: 전체

- [ ] **Step 1: DEVICE_TEST_REPORT.md** — P0 0-1을 "하트 꾹 누르기" → "하트 그리기가 AR 중 손가락으로 부드럽게 그려지고 끝나는가"로 바꾸고, 추가 확인 항목: 허용 반경 18%·완성 85%가 6살에게 적당한지, 뮤즈핑·디바핑 AR 입간판이 어색한지, 도감 19마리 진행. 자동 테스트 수를 최신으로 갱신. "아직 만들지 않은 것"에 이번에 하지 않은 것(쉬운 캐치 설정, 3·4단계 확장 등)을 유지한다.
- [ ] **Step 2: README.md** — 흐름과 상태(7기 19마리, 하트 그리기, 도감)를 갱신.
- [ ] **Step 3: 최종 검증** — `npx tsc --noEmit`, `npx vitest run`, `npx playwright test`, `npx vite build`, `git status`가 깨끗. 출력된 개수를 그대로 최종 보고에 쓴다.
- [ ] **Step 4: Commit** — `docs: season-7 collection and heart-draw status; device test checklist`

---

## Self-Review

- **설계서 커버리지:** 2절 목표 3개 → Task 1·2·6(도감), 4·5(그리기), 7(연출). 3.2 이전 → Task 3. 4절 규칙 1~7 → Task 4(1~6: 시작/진행/멈춤/85%/도움/시범), Task 7(7: 모션 줄이기). 5절 도감·사진 카드·뽑기 → Task 1·2·6·7. 6절 연출 → Task 7. 7절 제약 → Global Constraints + `layout.spec.ts`. 기존 하트 꾹 누르기를 남김 → Task 5(코드 유지). **빠진 것 없음.** 도감 완성 축하 화면 → Task 6의 `collection-complete`.
- **타입 일관성:** `HeartDrawView`·`createHeartDraw`·`MiniAction.draw`를 Task 4에서 정의하고 Task 5가 같은 이름으로 쓴다. `pickFriendsForRound`의 4번째 인자 `metIds`는 Task 2에서 정의, 호출부는 같은 태스크. `collectionProgress`는 Task 2 정의, Task 6 소비.
- **비율:** 설계서보다 길지만 코드 본문 없이 시그니처·단언 중심.
- **Review Focus 대응:** 1→Task 3, 2→Task 4, 3·4→Task 2, 5→Task 7.
- **알려진 위험:** Task 1의 테스트 일괄 수정이 가장 넓다(옛 id를 쓰는 약 8개 테스트 파일). 단언의 의도를 유지하며 고쳐야 한다.

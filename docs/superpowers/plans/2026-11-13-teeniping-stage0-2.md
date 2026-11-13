# 티니핑 반짝 정원 — 단계 0~2 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 실제 WebXR AR 한 판(단계 1)과 2D 대체 경로를 갖춘, 저장·복구·정원이 있는 온전한 첫 정원 w1(3개 모험, 6종 친구, 장식 3개 선택)을 만든다.

**Architecture:** 순수 TypeScript `core`(상태 머신·미니게임·진행·난이도)가 논리의 단일 원천이고, React DOM UI와 두 `ScenePort` 구현(`FlatScene`=DOM, `XRScene`=Three.js)이 스냅샷을 표시한다. 모든 입력은 DOM Pointer Events 한 경로이며, 저장은 IndexedDB 단일 레코드 트랜잭션(+백업)으로 원자성을 보장한다.

**Tech Stack:** Vite, TypeScript(strict), React, Three.js(AR 경로에서만 동적 import), `idb`, Vitest + `fake-indexeddb`, Playwright, `sharp`(자산 빌드), `tsx`.

**Spec:** `docs/티니핑_AR_캐치_게임_상세설계.md` (이하 "설계서"). 절 번호는 설계서 기준. **이 계획의 범위는 설계서 18절의 단계 0~2다.** 단계 3(memory 놀이, 21개 모험·42종, 자유 모험, 난이도 제안 UI, 도감, 다음 친구 예고)과 단계 4(음성 파일, BGM, 서비스 워커, PNG 내보내기, 실기기 마감)는 제외하며, 데이터·타입은 확장 가능하게 둔다.

## Global Constraints

- `teenieping_images/` 원본은 읽기 전용. 어떤 스크립트도 쓰기/이동/삭제하지 않는다. 파생물은 `public/assets/characters/<appearanceId>.webp`(ASCII)로 **복사**한다.
- 파일명 비교는 Unicode NFC. 실제 파일 접근은 디스크에서 찾은 정확한 경로로 한다 (macOS NFD 주의).
- 실행 중 `source_image_url` 다운로드 금지. 카메라 영상 저장/업로드 금지, `getUserMedia` 호출 금지, 위치·마이크 권한 요청 금지, 분석/광고 SDK 금지.
- 모든 ID는 영문 소문자 kebab-case. 저장 이후 변경 금지.
- 입력은 overlay DOM의 Pointer Events 한 경로. XR `select` 병용 금지, overlay 루트 `beforexrselect`에서 `preventDefault()`.
- 터치 목표 최소 64×64 CSS px, 주요 버튼 높이 72px, 버튼 간격 12px 이상, 한 번에 한 지시, 선택지 기본 2개(최고 3개).
- 점수·타이머·체력바·생명·캐치 확률·실패 화면 없음. 오답은 빨간 X/경고음/큰 흔들기 없이 정답 요청 그림 1.08배 강조. “놓쳤어요” 같은 표현 금지.
- 캐치는 완료 조건 충족 시 100%. 어려움은 부탁의 선택/기억에만 두며 캐치 길이는 모든 단계에서 900ms(첫 생애 캐치만 700ms).
- UI 언어 한국어. 색 토큰: `cream #FFF8EE`, `pink #F58AB5`, `pinkDeep #AC315D`, `mint #BDEAD5`, `lavender #DAD0F6`, `yellow #FFE49A`, `ink #49354F`, `surface #FFFFFF`(AR HUD는 94% 불투명). 모서리 카드 24px/버튼 22px, 그림자 `0 6px 0 rgba(109,70,95,.14)`, 간격 8px 단위·좌우 20px. 시스템 이모지를 최종 아이콘으로 쓰지 않고 SVG(하트/꽃/별/음표)를 만든다.
- 검증 뷰포트 390×844와 360×740. `env(safe-area-inset-*)`, `100dvh` 사용, 가로 회전에서도 조작 가능.
- AR 필수 기능: `immersive-ar` + `hit-test` + `dom-overlay`, `local` reference space. hit-test pose와 렌더링은 같은 `localSpace`. 표준에 없는 `trackingstate` 이벤트를 만들지 않는다.
- 실기기가 필요한 검증은 모킹 결과로 통과 처리하지 않고 `docs/DEVICE_TEST_REPORT.md`에 “미검증”으로 남긴다. AR 완료라고 표현하지 않는다.
- 설계서의 `GAME_CONFIG` 값(12.3)을 그대로 쓴다.

## Review Focus

설계서가 암시하지만 개별 테스트가 놓치기 쉬운, 사용자가 실제로 만날 가능성이 큰 순서:

1. **저장소 사용 불가/손상/용량 초과** (시크릿 창, 사이트 데이터 차단, 깨진 JSON) — 게임은 메모리로 계속되고 보호자에게 경고, 손상 저장은 절대 자동 초기화하지 않고 백업 복구 선택 제공 → Task 13, 17, 23.
2. **macOS 분해형(NFD) 한글 파일명** — manifest는 NFC, 디스크는 NFD여도 자산 빌드 성공 → Task 2.
3. **포인터 수명주기** — `pointercancel`/`lostpointercapture`/탭 숨김 중 hold, 화면 전환 뒤 늦게 오는 `pointerup`이 캐치·탭으로 중복 처리되지 않음 → Task 4, 7, 17, 19.
4. **이미지 로딩 실패/불투명 배경** — 이름 있는 ‘마법 카드’로 대체하고 친구 획득은 취소되지 않음 → Task 16, 23.
5. **`speechSynthesis` 없음/한국어 음성 없음/오디오 차단** — 자막·아이콘·시범만으로 전체 진행 가능 → Task 15, 23.

---

## 파일 구조

```text
package.json, tsconfig.json, vite.config.ts, vitest.config.ts, playwright.config.ts, index.html, README.md
scripts/lib/{manifest,alpha}.ts, scripts/{build-assets,validate-content}.ts
public/assets/characters/ (생성물, .gitignore), public/game-content.json (생성물), public/source-catalog.json (생성물)
src/content/{roster,worlds,episodes,decorations,index}.ts
src/core/{config,types,rng,clock,hints,difficulty,encounterPlanner,progression,rewards,garden,saveSchema,gameReducer}.ts
src/core/minigames/{types,gift,peek,bubbles,bloom,capture,echo,index}.ts
src/input/holdAccumulator.ts
src/storage/{SaveRepository,idbRepository,memoryRepository,writerLock}.ts
src/audio/{cues,AudioService}.ts
src/render/{ScenePort,characterLayout,StageBuilder,FlatScene}.ts, src/render/CharacterSprite.tsx
src/xr/{capabilities,placement,projection,trackingMonitor,sessionLifecycle,XRScene,ARRuntime}.ts
src/app/{ports,GameController,store}.ts, src/app/App.tsx
src/ui/{icons,Home,AdventureSelect,ModeSelect,AROverlay,Encounter,FriendCard,AdventureComplete,RewardChoice,Garden,ParentPanel}.tsx
src/styles/{tokens,global,screens}.css
src/debug/exposeDebug.ts
tests/unit/**, tests/e2e/**
docs/DEVICE_TEST_REPORT.md
```

---

## 단계 0 — 실행 기반과 자산 계약

### Task 1: 프로젝트 골격과 명령 계약

**Files:** Create `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `index.html`, `src/main.tsx`, `.gitignore`, `README.md`(골격), `tests/unit/smoke.test.ts`

**Interfaces:** Produces npm scripts `assets:build`(`tsx scripts/build-assets.ts`), `content:validate`(`tsx scripts/validate-content.ts`), `dev`(Vite, `predev`로 두 스크립트 선행), `typecheck`(`tsc --noEmit`), `test`(`vitest run`), `test:e2e`(`playwright test`), `build`(`prebuild`로 두 스크립트 선행 후 `vite build`), `preview`.

- [ ] **Step 1:** `git init`. `.gitignore`에 `node_modules`, `dist`, `public/assets/characters`, `public/game-content.json`, `public/source-catalog.json`, `test-results`, `playwright-report`, `.DS_Store`를 넣는다.
- [ ] **Step 2:** `npm init`으로 시작해 `vite`, `@vitejs/plugin-react`, `typescript`, `react`, `react-dom`, `three`, `idb`, `@types/react`, `@types/react-dom`, `@types/three`, `@types/webxr`, `vitest`, `happy-dom`, `fake-indexeddb`, `@playwright/test`, `sharp`, `tsx`를 설치한다(최신 안정 버전; `package-lock.json` 커밋). `npx playwright install chromium`.
- [ ] **Step 3:** `tsconfig.json`은 `"strict": true`, `target ES2022`, `moduleResolution bundler`, `jsx react-jsx`, `types: ["webxr","vite/client"]`, `include: src, scripts, tests`. `vitest.config.ts`는 `environment: 'happy-dom'`, `include: tests/unit/**`.
- [ ] **Step 4:** `tests/unit/smoke.test.ts`에 `expect(1+1).toBe(2)`를 쓰고 `npm run test` 통과, `npm run typecheck` 통과를 확인한다. (`assets:build`/`content:validate`는 아직 없으므로 스크립트 정의만 두고 Task 2~3에서 채운다.)
- [ ] **Step 5:** `index.html`(`lang="ko"`, viewport `width=device-width, initial-scale=1, viewport-fit=cover`)과 `src/main.tsx`에서 `<div id="root">`에 “티니핑 반짝 정원”을 렌더. `npm run dev`가 뜨는지 확인.
- [ ] **Step 6:** Commit `chore: scaffold vite ts react project`.

### Task 2: 자산 파이프라인

**Files:** Create `scripts/lib/manifest.ts`, `scripts/lib/alpha.ts`, `scripts/build-assets.ts`; Test `tests/unit/assets.test.ts`

**Interfaces:**
- Produces `loadManifest(imagesRoot: string): ManifestEntry[]` (원본 필드 전부 보존), `resolveOnDisk(imagesRoot: string, relPath: string): string` (각 경로 구간을 NFC 비교로 `readdir`에서 찾아 실제 경로 반환, 없으면 throw), `analyzeAlpha(file: string): Promise<{ alphaBounds: [x,y,w,h]; renderStyle: 'cutout'|'card'; footPivot: [number,number] }>`.
- Consumes `ROSTER_SOURCES: {appearanceId, characterId, sourcePath}[]` from `src/content/roster.ts` (Task 3).
- Produces 생성물 `public/game-content.json`(`{contentVersion, appearances: AppearanceDef[], characters, episodes, decorations}`), `public/source-catalog.json`(231개 manifest 항목 전체), `public/assets/characters/*.webp`.

- [ ] **Step 1: 실패하는 테스트** — `resolveOnDisk`: 임시 폴더에 `'하츄핑.webp'.normalize('NFD')` 파일을 만들고 NFC 경로로 요청하면 그 파일의 실제 경로를 반환한다(반대 조합도). 존재하지 않는 경로는 throw. `analyzeAlpha`: sharp로 만든 투명 배경 + 중앙 불투명 사각형 PNG→ `renderStyle==='cutout'`, bounds가 사각형과 일치, `footPivot` = bounds 하단 중앙; 네 모서리가 모두 alpha>240인 이미지 → `'card'`.
- [ ] **Step 2:** `npx vitest run tests/unit/assets.test.ts` — FAIL 확인.
- [ ] **Step 3:** 위 세 함수를 구현한다. alphaBounds는 alpha>16 픽셀의 bbox를 원본 크기로 정규화. manifest `alpha_flag !== true`이면 무조건 `'card'`(null을 불투명 확정으로 해석하지 않되 안전하게 카드). 원본 파일은 읽기만 한다.
- [ ] **Step 4:** `build-assets.ts` — `ROSTER_SOURCES`를 NFC 경로로 manifest와 조인, 원본 SHA-256이 manifest `sha256`과 다르면 실패, 복사(`fs.copyFile`, 대상은 `public/assets/characters`), `analyzeAlpha`, `AppearanceDef`(설계서 12.1) 조립, `game-content.json`·`source-catalog.json` 기록. 출력에 `sourceSha256`과 생성 경로 기록. `contentVersion`은 입력 해시 앞 12자.
- [ ] **Step 5:** 테스트 PASS 후 (Task 3 이후) `npm run assets:build`가 w1 7개 이미지를 만든다는 것은 Task 3에서 확인한다. Commit `feat: asset pipeline with NFC-safe manifest join`.

### Task 3: w1 콘텐츠 데이터와 검증기

**Files:** Create `src/core/types.ts`(설계서 12.1의 타입 전부 + `Shape = 'heart'|'star'|'flower'|'note'`), `src/core/config.ts`(`GAME_CONFIG` 12.3 그대로), `src/content/{roster,worlds,episodes,decorations,index}.ts`, `scripts/validate-content.ts`; Test `tests/unit/content.test.ts`

**Interfaces:** Produces
- `ROSTER_SOURCES`, `CHARACTERS: CharacterDef[]`(w1 여섯: 하츄핑 `hachuping`/`gift`, 차차핑 `chachaping`/`bloom`, 바로핑 `baroping`/`bubbles`, 라라핑 `lalaping`/`echo`, 부끄핑 `bukkeuping`/`gift`, 키키핑 `kikiping`/`bubbles`; primaryAppearanceId·sourcePath는 설계서 부록 A), `WORLDS: WorldDef[]`(`{id:'w1', nameKo:'하트 꽃밭', levelCap:1, stageChange:'작은 꽃문 완성'}`), `EPISODES: EpisodeDef[]`(6.3의 w1-e1~e3 슬롯·제목·도입 문장·무대 변화 그대로; variantId `heart-first`/`flower-garden`/`flower-gift`), `VARIANTS`(`{id, propSet, giftShape?}`), `DECORATIONS`(`w1-flower-pot` 꽃화분, `w1-heart-bench` 하트벤치, `w1-ribbon-tree` 리본나무, `w1-petal-lamp` 꽃잎등, `w1-tiny-gate` 작은문, `w1-picnic-mat` 돗자리 — 이 순서가 고정 ID 순서).
- `deriveAllowedMiniGames(defaultGame: MiniGameId, storyGames: MiniGameId[]): MiniGameId[]` = `[default, gift, bubbles, echo]` ∪ storyGames 중복 제거.
- `getContent(): GameContent` (`{characters, worlds, episodes, decorations, appearances}` 조회 헬퍼, 앱은 `/game-content.json`을 fetch해 같은 모양으로 쓴다).

- [ ] **Step 1: 실패하는 테스트** — w1은 에피소드 3개·슬롯 3개, 슬롯 캐릭터 순서가 `A,B,C / D,E,A / B,D,F`(= hachuping,chachaping,baroping / lalaping,bukkeuping,hachuping / chachaping,lalaping,kikiping); 모든 슬롯 `miniGameId ∈ allowedMiniGames`(예: 하츄핑은 gift·bloom 모두 허용); 고유 친구 6종; 장식 6개이며 모든 ID가 kebab-case; `deriveAllowedMiniGames('bloom', [])`가 `['bloom','gift','bubbles','echo']`.
- [ ] **Step 2:** FAIL 확인 → 구현 → PASS.
- [ ] **Step 3:** `validate-content.ts` — (a) 231개 원본 전부의 SHA-256이 manifest와 일치(읽기만), (b) 로스터 appearance 파일이 `public/assets/characters`에 존재, (c) 위 데이터 불변식을 월드 개수와 무관하게 모든 월드에 대해 검사(단계 3에서 그대로 확장), (d) 참조되는 characterId/decorationId/cueId 누락 없음. 실패 시 종료 코드 1.
- [ ] **Step 4:** `npm run assets:build && npm run content:validate` 성공, `public/assets/characters`에 7개 파일(하츄핑 포함) 생성 확인. Commit `feat: w1 content data and validators`.

---

## 단계 1·2 코어 로직 (순수 TypeScript, 전부 TDD)

### Task 4: 기본 유틸 — rng, clock, hold, 무응답 힌트

**Files:** Create `src/core/rng.ts`, `src/core/clock.ts`, `src/core/hints.ts`, `src/input/holdAccumulator.ts`; Test `tests/unit/primitives.test.ts`

**Interfaces:** Produces
- `hashSeed(...parts: (string|number)[]): number`; `mulberry32(seed: number): () => number`; `seededShuffle<T>(items: readonly T[], rng: () => number): T[]` (입력 불변).
- `clampDt(dtMs: number): number` = `min(max(dt,0), 50)`.
- `class InactivityTracker { constructor(thresholdsMs: readonly number[]); tick(dtMs: number): void; reset(): void; setCounting(on: boolean): void; readonly stage: number }` — `stage`는 지난 임계값 개수. `setCounting(false)`인 동안 누적하지 않음(설명·시범·음성·보상 연출 제외용).
- `class HoldAccumulator { constructor(o:{targetMs:number; tapMinMs:number; maxPerPressMs:number}); press(): void; tick(dtMs: number): void; release(): void; cancel(): void; reset(): void; readonly progressMs: number; readonly done: boolean }`.

- [ ] **Step 1: 실패하는 테스트** (값은 설계서 4.4/5.3):
  - `mulberry32`는 같은 seed에서 같은 열; `seededShuffle`은 원본 불변·같은 seed 같은 결과.
  - `InactivityTracker([5000,10000,15000])`: 4999ms→stage 0, 5000→1, 10000→2, 15000→3; `reset()`→0; `setCounting(false)` 중 20000ms tick해도 stage 0.
  - `HoldAccumulator({targetMs:900,tapMinMs:300,maxPerPressMs:900})`: press+tick(900)→done; press, tick(100), release → progress 300(최소 탭 보장); 세 번 짧은 탭 → done; press, tick(400), release → **400**(400+300 아님, 큰 값만); press 없이 tick해도 진행 0; press, tick(500), `cancel()` → 500 유지·탭 보너스 없음·이후 tick 무시; 한 번 press가 900 초과해도 progress는 target으로 포화; `release()`/`cancel()` 중복 호출 안전; done 이후 추가 입력 무시.
- [ ] **Step 2:** FAIL 확인 → 구현(`tick(dt)`는 `clampDt` 적용) → PASS. Commit `feat: core primitives`.

### Task 5: `gift` 와 `peek`(발견) 미니게임

**Files:** Create `src/core/minigames/types.ts`, `gift.ts`, `peek.ts`; Test `tests/unit/gift-peek.test.ts`

**Interfaces:** Produces (`types.ts`; 이후 모든 미니게임이 따름)
```ts
export interface MiniParams { level: Level; seed: number; shape: Shape; demo: boolean; captureHoldMs?: number }
export interface MiniResult { errors: number; hintUsed: boolean; manualAssist: boolean; autoAssist: boolean }
export type MiniAction =
  | { type: 'choose'; optionId: string }   // gift, echo
  | { type: 'tap'; targetId: string }      // peek(propId|'friend'), bubbles pop
  | { type: 'down'; targetId: string }     // bubbles: 누르는 즉시 정지
  | { type: 'miss' }                       // bubbles: 빈 곳 탭
  | { type: 'press' } | { type: 'release' } | { type: 'cancel' }  // bloom, capture
  | { type: 'hold'; ms: number }           // press+tick+release 시뮬레이션(테스트/디버그 전용)
  | { type: 'help' } | { type: 'replay' };
export interface MiniSession<V> {
  readonly kind: MiniGameId | 'peek' | 'capture';
  view(): V; act(a: MiniAction): void; tick(dtMs: number): void;
  readonly done: boolean; result(): MiniResult;
  debugSolution(): MiniAction[];           // e2e/디버그 시임: 현재 단계를 끝내는 행동 목록
}
export function createGift(p: MiniParams): MiniSession<GiftView>;
export function createPeek(p: { seed: number; propCount: number; revealed: boolean }): MiniSession<PeekView>;
```
`GiftView = { requests: Shape[]; index: number; options: {id: Shape}[]; prompt: string|null; pulse: boolean; hintStage: number; done: boolean }`, `PeekView = { props: {id: string}[]; friendExposure: number /*0..1*/; sparkleId: string|null; shakeId: string|null; opening: string|null; revealed: boolean; done: boolean }`.

- [ ] **Step 1: 실패하는 테스트** (4.3 gift, 4.2):
  - 요청 수 L0/L1=1, L2=2, L3=3; 선택지 수 L0=1, L1/L2=2, L3=3; 정답 위치가 20개 seed에서 항상 같은 인덱스가 아님.
  - 오답 1회: `prompt==='이 그림을 찾아볼까?'`, `pulse===true`(1회); 오답 2회: 오답 선택지 1개 제거; 3회: 정답만 남음; 오답이 이미 맞힌 요청을 리셋하지 않음(L2에서 1번째 맞힌 뒤 오답 → `index` 유지).
  - 마지막 정답에서 `done`; `help` → 오답 모두 제거 + `manualAssist`; 5초 무응답 `hintStage 1`(`hintUsed`), 15초 `hintStage 3`(`autoAssist`). `errors` 집계.
  - `demo:true`일 때 시범 중 탭이 `errors`에 안 잡힘(시범 동안 `act` 무시, `tick`으로 시범 종료).
  - peek: 5s→`sparkleId`=정답 소품, 10s→`shakeId`+`friendExposure≈0.6`, 15s→`revealed`; 정답 소품 탭 → 500ms `opening` 후 `done`; 오답 소품 탭은 무반응(오류 집계 없음); `revealed:true`(첫 친구)면 친구 `tap`으로 즉시 done.
- [ ] **Step 2:** FAIL → 구현(`InactivityTracker([5000,10000,15000])` 사용, 모든 `act`에서 reset) → PASS. Commit `feat: gift and peek minigames`.

### Task 6: `bubbles`

**Files:** Create `src/core/minigames/bubbles.ts`; Test `tests/unit/bubbles.test.ts`

**Interfaces:** Produces `createBubbles(p: MiniParams & { maxVisible?: number }): MiniSession<BubblesView>`; `BubblesView = { bubbles: {id:string; nx:number; ny:number; dx:number; dy:number; diameterPx:number; frozen:boolean; highlight:boolean}[]; remaining: number; hitScale: number; hintStage: number; done: boolean }` (`nx,ny`는 무대 영역 0..1 스폰점, `dx,dy`는 CSS px 오프셋).

- [ ] **Step 1: 실패하는 테스트** (4.3 bubbles): L0 총 2개·동시 1개·정지; L1 3개·동시 2개·정지; L2 3개·최대 속도 8px/s; L3 4개·12px/s; 지름 L0/L1 88, L2 80, L3 72; 이동은 스폰점 기준 ±16px 안(2분 시뮬레이션해도 `|dx|,|dy|≤16`); `maxVisible`이 작으면 순차 표시; `down` 즉시 해당 방울 `frozen`·이후 이동 없음, `tap`으로 제거; 8초 무입력 → 모든 방울 frozen + 무대 중심에 가장 가까운 방울 `highlight`; `miss` 3회 → `hitScale===1.25`(내 판단: 히트 반경 배율, 설계서의 “충돌 영역 25% 확대”); 모든 방울 제거 시 done; 누르던 방울이 도망가지 않음.
- [ ] **Step 2:** FAIL → 구현(위치는 seed 기반 위상으로 결정적 왕복 이동) → PASS. Commit `feat: bubbles minigame`.

### Task 7: `bloom` 과 `capture`

**Files:** Create `src/core/minigames/bloom.ts`, `capture.ts`; Test `tests/unit/bloom-capture.test.ts`

**Interfaces:** Produces `createBloom(p: MiniParams): MiniSession<BloomView>`; `createCapture(p:{ holdMs: number }): MiniSession<CaptureView>` (`holdMs`는 900, 첫 생애 700).
`BloomView = { flowers: number; current: number; progress: number /*0..1*/; hintStage: number; done: boolean }`, `CaptureView = { progress: number; petals: 0|1|2|3; pressed: boolean; done: boolean }`. 둘 다 `HoldAccumulator` 사용.

- [ ] **Step 1: 실패하는 테스트**:
  - bloom: 꽃 수 L0/L1=1, L2=2, L3=3; 꽃당 hold 700ms(L0만 500ms); 중간에 떼도 진행 유지; 150ms 미만 탭도 150ms 기여(`tapMinMs 150`); 연타만으로 완료 가능; 8초 무응답 `hintStage 2`; `help` → 현재 꽃 즉시 완성 + `manualAssist`; `cancel` 후 진행 보존·이후 tick 누적 없음.
  - capture: `holdMs 900`에서 3회 짧은 탭으로 done; `{type:'hold',ms:900}` done; `holdMs 700`(첫 생애) done; 중간 떼기 감소 없음; `petals`는 진행 1/3·2/3·완료 시 1·2·3; **done은 정확히 한 번**(done 이후 `press/release` 반복해도 상태·결과 불변); `cancel`/`release` 이후 tick이 누적되지 않음.
- [ ] **Step 2:** FAIL → 구현 → PASS. Commit `feat: bloom and capture`.

### Task 8: `echo` 와 팩토리

**Files:** Create `src/core/minigames/echo.ts`, `src/core/minigames/index.ts`; Test `tests/unit/echo.test.ts`

**Interfaces:** Produces `createEcho(p: MiniParams): MiniSession<EchoView>`; `EchoView = { phase: 'showing'|'input'|'reacting'; shown: Shape|null; step: number; steps: number; options: {id: Shape; enlarged: boolean}[]; hintStage: number; done: boolean }`; `createMiniGame(plan: EncounterPlan): MiniSession<unknown>` (gift/bubbles/bloom/echo 분기; Task 9의 `EncounterPlan` 소비).

- [ ] **Step 1: 실패하는 테스트** (4.3 echo): 단계 수/선택지 수 L0=1/1, L1=2/2, L2=3/2, L3=3/3; 시범 900ms 후 `input`; 입력 대기 무제한; 정답 → 450ms `reacting` 후 다음 동작; 오답 → 시범 1회 재생(`phase:'showing'`); 같은 동작 오답 2회 → 정답 `enlarged`; 3회 → 정답만 남음; 박자 제한 없음(오래 기다려도 오답 없음); `help` → 남은 동작을 정답 하나로 + `manualAssist`; 세 번째 동작은 `note` 판으로 대체될 수 있으되 한 encounter 안에서 모양 의미 불변.
- [ ] **Step 2:** FAIL → 구현 → PASS. Commit `feat: echo minigame and factory`.

### Task 9: 난이도 정책과 encounter 계획

**Files:** Create `src/core/difficulty.ts`, `src/core/encounterPlanner.ts`; Test `tests/unit/difficulty.test.ts`

**Interfaces:** Produces
```ts
export function initialSkillState(): SkillState; // level 1, 나머지 0/false
export function recordResult(s: SkillState, r: MiniResult, cap: Level, opts?: { interrupted?: boolean }): SkillState;
export function acceptLevelOffer(s: SkillState, accept: boolean): SkillState;
export function resolveLevel(s: SkillState, cap: Level, comfortMode: boolean): Level; // min(level, cap, comfort?1:3)
export interface EncounterPlan { miniGameId: MiniGameId; level: Level; demo: boolean; seed: number; variantId: string; shape: Shape; captureHoldMs: 700|900; peekRevealed: boolean; peekPropCount: number }
export function planEncounter(i: { slot: EncounterSlot; slotIndex: number; save: SaveV1; run: RunSave; worldCap: Level }): EncounterPlan;
```

- [ ] **Step 1: 실패하는 테스트** (5.2): independent(오류 0·힌트/도움 없음) 3회 → `pendingLevelOffer` (단 `level < cap`일 때만; w1 cap=1이므로 L1에서는 제안 없음); `acceptLevelOffer(true)` → level+1(최대 3), streak 0; `false` → `offerCooldown=3`이고 이후 3회 동안 재제안 없음; `autoAssist`/`manualAssist`/`errors>=2`가 2회 연속(assistedStreak≥2) → level−1(최소 0)·streak 초기화; `interrupted:true`는 상태 불변; `resolveLevel`은 cap·`comfortMode`(cap 1)를 지킴; `completedCount` 증가.
- [ ] **Step 2:** planner 테스트 — 저장에 친구가 없고 슬롯 variant가 `heart-first`이면 `{miniGameId:'gift', level:0, demo:true, captureHoldMs:700, peekRevealed:true}`; 해당 미니게임 `completedCount===0`이면 level 0 + `demo:true`(두 번째부터 저장 level); `seed = hashSeed(run.seed, slotIndex)`; variant의 `giftShape` 사용.
- [ ] **Step 3:** FAIL → 구현 → PASS. Commit `feat: difficulty and encounter planner`.

### Task 10: 저장 스키마, 기본값, 검증

**Files:** Create `src/core/saveSchema.ts`; Test `tests/unit/saveSchema.test.ts`

**Interfaces:** Produces `createDefaultSave(nowIso: string, content: GameContent): SaveV1` (설정: sound/voice/music true, reducedMotion=false, comfortMode=false, breakMinutes 8, preferredMode 'flat'; `favoriteCharacterId:'hachuping'`; garden `backgroundWorldId:'w1'`, `decorationSlots` 길이 6 null, `friendSlots` 길이 3 null; `skills` 5종 `initialSkillState()`; `revision 0`), `validateSave(raw: unknown, content: GameContent): SaveV1`(실패 시 `SaveValidationError`), `migrateSave(raw: unknown): unknown`(v1은 항등), `MAX_IMPORT_BYTES = 1048576`.

- [ ] **Step 1: 실패하는 테스트**: 기본 저장이 `validateSave` 통과; `friendshipPoints` 0 또는 7, `decorationSlots` 길이 5, `friendSlots`에 같은 친구 중복, 알 수 없는 characterId/decorationId, `/^[a-z0-9-]+$/` 위반 ID(예: `"<script>"`), `recentEncounters` 7개, `petals` 음수/비정수, `schemaVersion` 2 → 모두 throw; 정상 저장은 통과.
- [ ] **Step 2:** FAIL → 구현 → PASS. Commit `feat: save schema and validation`.

### Task 11: 진행·보상 (원자적 이벤트 적용)

**Files:** Create `src/core/progression.ts`, `src/core/rewards.ts`; Test `tests/unit/progression.test.ts`

**Interfaces:** Produces (모두 순수 함수, 새 `SaveV1` 반환, 매 변경 `revision+1`·`updatedAt` 갱신, 이미 적용된 eventId면 **입력 객체를 그대로 반환**)
```ts
startRun(save, req: { kind: 'story'|'replay'; episodeId: string; seed: number }, content): SaveV1  // activeRun 있으면 throw
applyCatch(save, c: { runId: string; slotIndex: number; result: MiniResult|null; nowIso: string }, content): SaveV1  // 이벤트 id `catch:<runId>:<slotIndex>`
applyFinish(save, runId: string, nowIso: string, content): SaveV1                                                    // `finish:<runId>`
choosePendingReward(save, rewardId: string, chosenId: string, content): SaveV1                                       // `reward:<rewardId>`
beginPetalRedemption(save, content): SaveV1; cancelPendingReward(save): SaveV1
recoverOnBoot(save, content): SaveV1   // completedSlots.length===3 인 activeRun을 finish 처리
decorationCandidates(save, worldId, content): string[]   // rewards.ts
nextStoryEpisodeId(save, content): string | null
reactionLevel(points: number): 0|1|2|3   // 임계값 [1,3,6]
```

- [ ] **Step 1: 실패하는 테스트**:
  - `startRun` → `slots`는 에피소드 슬롯 복사, `activeSlotIndex 0`; activeRun이 있을 때 다시 `startRun`은 throw(덮어쓰기 금지).
  - `applyCatch`: 신규 친구 등록(`firstCaughtAt`, `friendshipPoints 1`, `activeAppearanceId`=primary), 같은 친구를 다른 encounter에서 다시 잡으면 points +1(최대 6, 새 친구로 세지 않음), `completedSlots` 추가, `recentEncounters` 최대 6, 스킬 결과 반영, 빈 정원 친구 슬롯이 있으면 자동 배치(내 판단); **같은 eventId 재적용 시 객체 동일·친밀도 불변**.
  - `applyFinish`: 슬롯 3개 미완료면 throw; story 최초 → `completedEpisodeIds`에 추가·`pendingReward{kind:'story-decoration', candidateIds 2개, originatingRunId}`·`activeRun=null`; `replay`(또는 이미 완료한 story) → `petals+1`·pendingReward 없음; 중복 호출 무변화.
  - `decorationCandidates`: 첫 호출 `['w1-flower-pot','w1-heart-bench']`; flower-pot 선택 후 `['w1-ribbon-tree','w1-petal-lamp']`; 세 번째 `['w1-tiny-gate','w1-picnic-mat']`; 미제시가 소진되면 `offeredDecorationIds`에서 가장 오래전에 제시한 미소유 순; 하나만 남으면 1개.
  - `choosePendingReward`: 후보 밖 ID는 throw; 소유 추가·pending 해제; `petal-redemption`은 정확히 꽃잎 3 차감; 중복 호출 무변화. `beginPetalRedemption`은 `petals>=3`일 때만, 후보는 현재 해금 월드의 미소유 장식 전체; `cancelPendingReward`는 꽃잎 유지.
  - 복구(16.1 #4): 마지막 catch 직후 저장 상태에서 `recoverOnBoot` → finish 적용, 선물 선택 후보 복구, 친구 정확히 3명(중복 없음); 선물 선택 직전/직후 각각에서 손실·중복 없음.
  - `reactionLevel(0|1|2|3|5|6)` = 0,1,1,2,2,3.
- [ ] **Step 2:** FAIL → 구현 → PASS. Commit `feat: progression and rewards`.

### Task 12: 정원 편집 순수 함수

**Files:** Create `src/core/garden.ts`; Test `tests/unit/garden.test.ts`

**Interfaces:** Produces `placeDecoration(save, slot: number, decorationId: string): SaveV1`(소유한 장식만, 이미 다른 슬롯에 있으면 이동; 점유된 슬롯은 교체되고 이전 물건은 보관함으로 — 소멸 없음), `clearDecoration(save, slot)`, `placeFriend(save, slot, characterId)`(소유 친구만·중복 불가), `clearFriend`, `setBackground(save, worldId)`, `storage(save): string[]`(소유 − 배치), `isAdjacentPairTap(prev:{slot:number;at:number}|null, cur:{slot:number;at:number}): boolean`(슬롯 차 1 & 3000ms 이내).

- [ ] **Step 1: 실패하는 테스트**: 미소유 장식/친구 거부; 슬롯 범위(장식 0..5, 친구 0..2) 밖 거부; 교체 시 이전 물건이 `storage`에 나타남; 동일 친구 두 슬롯 거부; 인접 쌍 판정 경계값(2999ms true, 3001ms false, 같은 슬롯 false).
- [ ] **Step 2:** FAIL → 구현 → PASS. Commit `feat: garden ops`.

### Task 13: 저장소 (IndexedDB, 백업, 단일 작성자)

**Files:** Create `src/storage/SaveRepository.ts`, `idbRepository.ts`, `memoryRepository.ts`, `writerLock.ts`; Test `tests/unit/repository.test.ts`

**Interfaces:** Produces
```ts
export type LoadResult = { kind: 'ok'; save: SaveV1 } | { kind: 'empty' } | { kind: 'corrupt'; backup: SaveV1 | null };
export interface SaveRepository {
  readonly persistent: boolean;                       // 메모리 대체면 false
  load(): Promise<LoadResult>;
  commit(next: SaveV1): Promise<void>;                // 한 readwrite 트랜잭션에서 save 쓰기 + 이전 정상본을 backup에 기록. next.revision은 저장된 revision+1이어야 함
  restoreBackup(): Promise<SaveV1>;
  exportJson(): Promise<string>; importJson(text: string): Promise<SaveV1>;  // 크기·스키마·ID 검증, 현재본을 먼저 백업
}
export class RevisionConflictError extends Error {}; export class SaveFailedError extends Error {}
export function openRepository(content: GameContent): Promise<SaveRepository>;  // IDB 불가 시 MemoryRepository(persistent:false)
export function claimWriter(): Promise<boolean>;     // BroadcastChannel 'teeniping-writer', 200ms 내 응답 없으면 true
```

- [ ] **Step 1: 실패하는 테스트** (`fake-indexeddb/auto`): 빈 DB → `empty`; commit→load 왕복; revision 건너뛰기/되돌리기 → `RevisionConflictError`; commit 때마다 backup이 직전 정상본; 레코드를 손상(JSON 아님/스키마 위반)시키면 `load()`가 `corrupt`(자동 초기화 없음, 레코드 그대로)이고 `restoreBackup()`이 복구; 용량 초과(`put`이 `QuotaExceededError`) → `SaveFailedError`이고 기존 저장 유지; `importJson`이 1MiB 초과·알 수 없는 ID·`<script>` 문자열을 거부하고 거부 시 현재 저장 불변; 성공 시 import 전 데이터가 백업됨; `indexedDB` 미정의 환경 → `openRepository`가 `persistent:false` 메모리 저장소를 반환; `claimWriter`는 같은 채널에 이미 작성자가 응답하면 false.
- [ ] **Step 2:** FAIL → 구현(`idb` 사용, DB `teeniping`, stores `save`/`backup`, 키 `main`) → PASS. Commit `feat: indexeddb save repository`.

### Task 14: 앱 상태 머신 reducer

**Files:** Create `src/core/gameReducer.ts`; Test `tests/unit/gameReducer.test.ts`

**Interfaces:** Produces
```ts
export type Phase = 'BOOT'|'HOME'|'ADVENTURE_SELECT'|'MODE_SELECT'|'AR_REQUEST'|'AR_PLACEMENT'|'TWO_D_READY'|'INTRO'|'FIND'|'REQUEST'|'CAPTURE'|'FRIEND_CARD'|'ADVENTURE_COMPLETE'|'REWARD_CHOICE'|'GARDEN'|'PAUSED';
export type PauseReason = 'tracking'|'hidden'|'inactive'|'break'|'user'|'save-failed';
export interface AppState { phase: Phase; mode: GameMode|null; returnState: AppState|null; pauseReason: PauseReason|null; resumeIsMidRun: boolean }
export type AppEvent =
  | { type: 'BOOT_OK' } | { type: 'OPEN_ADVENTURES' } | { type: 'CONFIRM_ADVENTURE'; resumeMidRun: boolean }
  | { type: 'START_AR' } | { type: 'AR_READY' } | { type: 'AR_FAILED' } | { type: 'START_2D' }
  | { type: 'PLACED'; restoreTo: Phase | null } | { type: 'START_TAP' } | { type: 'FOUND' } | { type: 'REQUEST_DONE' }
  | { type: 'CAUGHT' } | { type: 'NEXT_FRIEND'; remaining: number } | { type: 'FINISH_SHOWN'; hasPendingReward: boolean }
  | { type: 'REWARD_CHOSEN' } | { type: 'PAUSE'; reason: PauseReason } | { type: 'RESUME'; needsPlacement: boolean }
  | { type: 'GO_HOME' } | { type: 'QUIT' } | { type: 'OPEN_GARDEN' };
export const initialAppState: AppState;
export function reduce(s: AppState, e: AppEvent): AppState;   // 순수. 표에 없는 전이는 상태를 그대로 반환
```

- [ ] **Step 1: 실패하는 테스트** (11.1 표를 한 행씩): 정상 흐름 `BOOT→HOME→ADVENTURE_SELECT→MODE_SELECT→TWO_D_READY→INTRO→FIND→REQUEST→CAPTURE→FRIEND_CARD→FIND(remaining>0)`; `remaining===0` → `ADVENTURE_COMPLETE`; `FINISH_SHOWN{hasPendingReward:true}`→`REWARD_CHOICE`→`GARDEN`, `false`→`GARDEN`; AR 경로 `AR_REQUEST→AR_PLACEMENT→INTRO`, `AR_FAILED`→`MODE_SELECT`; 재개(`resumeMidRun`)이면 2D는 `FIND`로 진입; `PLACED{restoreTo:'REQUEST'}`가 복원 상태로; 플레이 중 `PAUSE`→`PAUSED`(returnState 보존), `RESUME`이 이전 상태 복귀, `needsPlacement:true`면 `AR_PLACEMENT` 경유 후 복원; 어느 상태에서든 `QUIT`→`HOME`; `REWARD_CHOICE`에서는 `OPEN_ADVENTURES`가 무시됨(미수령 선물 먼저); 잘못된 이벤트는 상태 불변.
- [ ] **Step 2:** FAIL → 구현 → PASS. Commit `feat: app state machine`.

---

## 오디오·렌더·컨트롤러

### Task 15: 오디오 서비스

**Files:** Create `src/audio/cues.ts`, `src/audio/AudioService.ts`; Test `tests/unit/audio.test.ts`

**Interfaces:** Produces `CUES: Record<string, string>` — 설계서 8.5의 13개 cue(`start`,`place`,`peek`,`gift`,`bubbles`,`memory`,`bloom`,`echo`,`capture`,`success`,`hint`,`pauseTracking`,`rest`)의 정확한 한국어 문구, 추가 `new-friend`(“새 친구야”), `again`(“또 만나서 반가워”), `back-to-garden`(“정원으로 돌아가자”), `intro-w1-e1..e3`(6.3 도입 문장), `name-<characterId>`(w1 여섯 이름).
```ts
export interface AudioService {
  resumeFromGesture(): Promise<void>;            // AudioContext 활성화, 실패해도 throw 안 함
  playCue(id: string): Promise<void>;            // 항상 자막 콜백 호출, 음성 없으면 조용히 건너뜀. 동시 음성 1개(새 cue가 이전 것을 cancel)
  stopVoice(): void;
  sfx(name: 'pop'|'chime'|'water'|'success'|'catch'): void;   // WebAudio 합성
  setSettings(s: { sound: boolean; voice: boolean; music: boolean }): void;
  onCaption(cb: (text: string | null) => void): () => void;
}
export function createAudioService(env?: { speechSynthesis?: SpeechSynthesis; AudioContextCtor?: typeof AudioContext }): AudioService;
```
게인: 효과 0.35, 음성 0.8 (BGM 0.18은 설정만 두고 단계 4).

- [ ] **Step 1: 실패하는 테스트**: `speechSynthesis` 미정의 → `playCue('gift')`가 reject 없이 완료되고 자막 콜백이 “같은 그림을 골라 줘.”로 호출됨; 한국어(`ko`) 음성이 0개여도 동일; `AudioContextCtor`가 throw해도 `sfx`·`resumeFromGesture` 무예외; 두 번째 `playCue`가 첫 음성을 `cancel()`; `setSettings({voice:false})`면 `speak` 미호출·자막은 유지; `CUES`의 13개 문구가 설계서와 일치.
- [ ] **Step 2:** FAIL → 구현 → PASS. Commit `feat: audio service with caption fallback`.

### Task 16: 렌더 코어와 FlatScene

**Files:** Create `src/render/ScenePort.ts`, `characterLayout.ts`, `StageBuilder.ts`, `FlatScene.ts`, `CharacterSprite.tsx`; Test `tests/unit/render.test.ts`

**Interfaces:** Produces
```ts
export interface StageProp { id: string; kind: string; nx: number; ny: number }          // 무대 정규화 좌표 0..1
export interface StageModel { worldId: string; character: { appearance: AppearanceDef; nameKo: string; pose: 'hidden'|'peek'|'idle'|'happy'; nx: number } | null; props: StageProp[]; changes: string[] }
export interface ScreenRect { x: number; y: number; w: number; h: number }               // CSS px, overlay 기준
export interface ScenePort { mount(root: HTMLElement): void; setStage(m: StageModel): void; playEffect(name: 'open'|'gift-fly'|'ribbon'|'sparkle'): void; anchorOf(targetId: string): ScreenRect | null; setReducedMotion(on: boolean): void; dispose(): void }
export function characterLayout(a: Pick<AppearanceDef,'width'|'height'|'alphaBounds'|'footPivot'>, targetHeight: number): { w: number; h: number; footX: number; footY: number }
export function buildStage(i: { episodeId: string; variantId: string; phase: 'find'|'request'|'capture'|'card'; completedEpisodeIds: string[] }, content: GameContent): Pick<StageModel,'props'|'changes'>
```

- [ ] **Step 1: 실패하는 테스트**: `characterLayout`이 종횡비 보존(300×300과 348×352 모두), `footY`가 alphaBounds 하단; 화면 높이 120~190 CSS px로 제한하는 헬퍼가 범위를 지킴; `buildStage` 소품 ≤ 6, 6.3의 무대 변화 토큰(w1-e1 “꽃 3송이와 작은 길”, e2 “꽃길에 리본”, e3 “꽃문 열림”)이 해당 에피소드 완료 시 `changes`에 포함, 완료 전엔 미포함; 소품 좌표가 모두 0..1 안.
- [ ] **Step 2:** FAIL → 구현. `FlatScene`은 DOM/CSS로 크림색 그림책 배경과 캐릭터·소품·타원 그림자를 그리고 `anchorOf`는 `getBoundingClientRect` 기반. `CharacterSprite`는 `<img>` `onError` 또는 `renderStyle==='card'`일 때 이름이 있는 둥근 ‘마법 카드’(하트 SVG)로 대체하며 어떤 경우에도 획득 로직에 영향이 없다. idle 애니메이션은 2.8초 주기 ±4px/±2°이고 `reducedMotion`이면 150ms 페이드만 쓴다.
- [ ] **Step 3:** PASS + `npm run typecheck`. Commit `feat: scene port, stage builder, flat scene`.

### Task 17: GameController와 스토어

**Files:** Create `src/app/ports.ts`, `src/app/GameController.ts`, `src/app/store.ts`, `src/debug/exposeDebug.ts`; Test `tests/unit/controller.test.ts`

**Interfaces:** Consumes Tasks 4~16. Produces
```ts
// ports.ts
export type ARSupport = { supported: boolean; reason: 'ok'|'insecure'|'no-webxr'|'unsupported' };
export type ARRuntimeEvent = { type: 'placement-ready'|'placement-lost'|'tracking-lost'|'tracking-recovered'|'fallback-offer'|'discontinuity'|'ended' };
export interface ARRuntime {
  support(): Promise<ARSupport>; preload(): Promise<void>;
  start(overlayRoot: HTMLElement): Promise<ScenePort>;   // 사용자 제스처 안에서 호출. 실패 시 throw
  confirmPlacement(): void; restartPlacement(): void; end(): Promise<void>;
  subscribe(cb: (e: ARRuntimeEvent) => void): () => void;
}
// GameController.ts
export interface ControllerDeps { repo: SaveRepository; content: GameContent; audio: AudioService; ar: ARRuntime | null; now: () => number; newId: () => string; newSeed: () => number }
export interface UiState { app: AppState; save: SaveV1; plan: EncounterPlan | null; mini: unknown; capture: CaptureView | null; stage: StageModel | null; epoch: number; caption: string | null; notice: null | 'storage-unavailable' | 'save-failed' | 'corrupt' | 'rest' | 'tracking'; newFriend: boolean; lastCaughtId: string | null; arSupport: ARSupport }
export class GameController {
  constructor(d: ControllerDeps); getState(): UiState; subscribe(cb: () => void): () => void;
  boot(): Promise<void>; openAdventures(): void; confirmAdventure(episodeId?: string): Promise<void>; chooseMode(m: GameMode, overlayRoot?: HTMLElement): Promise<void>;
  startTap(): void; tick(wallDtMs: number): void;
  act(a: MiniAction, epoch: number): void;          // epoch가 현재와 다르면 무시
  press(epoch: number): void; release(epoch: number): void; cancelPress(): void;
  help(): void; nextFriend(): Promise<void>; finishAdventure(): Promise<void>; pickReward(id: string): Promise<void>;
  pause(r: PauseReason): void; resume(): void; quit(): Promise<void>; retrySave(): Promise<void>; restoreBackup(): Promise<void>;
  saveSettings(patch: Partial<SaveV1['settings']>): Promise<void>; garden: { ... Task 12 함수를 저장과 묶은 얇은 래퍼 };
}
```
규칙: phase가 바뀔 때마다 `epoch+1`; `CAUGHT`는 `applyCatch`를 `repo.commit`한 **성공 뒤에만** `FRIEND_CARD`로(실패 시 `PAUSED(save-failed)`+`notice`, 메모리 상태 유지, `retrySave`로 재시도); 문서가 숨겨지거나 `pause` 중 `tick`은 hold·무응답을 진행시키지 않음; 30초 무입력(`InactivityTracker([30000])`) → `PAUSED(inactive)`(자동 캐치/보상 없음); 연속 능동 플레이가 `settings.breakMinutes` 이상이면 FRIEND_CARD에서 `notice:'rest'`; 시범·음성·보상 연출 동안 무응답 카운트 제외; 부팅 시 `claimWriter` 실패면 읽기 전용 안내; `repo.persistent===false`면 `notice:'storage-unavailable'`; `load()`가 `corrupt`면 `notice:'corrupt'`로 백업 복구 선택 제공(자동 초기화 금지); 부팅 직후 `recoverOnBoot` 적용 후 `pendingReward`가 있으면 REWARD_CHOICE부터 이어가기, 없고 activeRun이 있으면 `이어서 놀기`. 첫 `같이 놀자`(저장에 친구 없음)는 선택 화면을 건너뛰고 `w1-e1`을 확정. `exposeDebug`는 `import.meta.env.DEV`일 때만 `window.__tp = { state, autoSolve }`를 노출하며 `autoSolve()`는 현재 미니게임의 `debugSolution()`을 실행한다.

- [ ] **Step 1: 실패하는 테스트** (`MemoryRepository`, 가짜 audio/ar):
  - w1-e1 전체: `boot→confirmAdventure→chooseMode('flat')→startTap→(FIND·REQUEST·CAPTURE를 autoSolve)×3→finishAdventure→pickReward→GARDEN`; 결과 친구 3명, 장식 1개, `activeRun null`.
  - 캐치 이벤트는 같은 slot에서 `press/release`를 연타해도 **한 번만** 적용(친밀도 1).
  - 낡은 epoch의 `act/press/release`는 무시됨(예: FRIEND_CARD 전환 뒤 늦은 `release`).
  - 2번째 캐치 직후 새 컨트롤러(같은 repo)로 `boot` → 3번째 친구의 `FIND`부터 재개, 이미 완료한 친구를 다시 요구하지 않음; 3번째 캐치 직후 재부팅 → finish가 멱등 수행되어 REWARD_CHOICE 복구, 친구 정확히 3명.
  - `commit`이 `SaveFailedError`를 던지면 FRIEND_CARD로 가지 않고 `PAUSED(save-failed)`, `retrySave()` 성공 후 진행.
  - `pause('hidden')` 동안 `press`+`tick`이 hold를 누적하지 않음; 30초 무입력 → `PAUSED(inactive)`.
  - 8분 경계: `breakMinutes 8`이고 능동 시간 ≥8분이면 FRIEND_CARD에 `notice:'rest'`.
  - AR 지원 `ar.support()`가 불가면 `chooseMode('ar')`는 `MODE_SELECT` 유지; `ar.start` reject → `AR_FAILED`로 `MODE_SELECT`.
- [ ] **Step 2:** FAIL → 구현 → PASS. Commit `feat: game controller`.

---

## UI

### Task 18: 디자인 토큰, 화면 흐름 (홈~모험 완료)

**Files:** Create `src/styles/{tokens,global,screens}.css`, `src/ui/icons.tsx`, `src/ui/{Home,AdventureSelect,ModeSelect,FriendCard,AdventureComplete,RewardChoice}.tsx`, `src/app/App.tsx`, `src/app/store.ts`(React `useSyncExternalStore` 훅); Modify `src/main.tsx`

**Interfaces:** Consumes `GameController`. 화면과 정확한 한글 문구: Home(첫 실행: 하츄핑 + `같이 놀자`; 이후: 내 정원 미리보기 + `모험 가자`, 미완료 run이면 `이어서 놀기`; 보조 `도감`은 단계 3이므로 숨김, `꾸미기`, 톱니 버튼), AdventureSelect(지금 모험 큰 카드 1개 + `시작`), ModeSelect(두 그림 카드 `우리 집에서 만나기(AR)` / `그림 정원에서 만나기`; 최초 AR 선택 시 보호자 확인 `주변이 비어 있는 자리를 골랐어요`; AR 불가면 AR 카드에 `여기서는 그림 정원에서 만날 수 있어!` 캡션이고 2D는 항상 즉시 가능), FriendCard(초상 + 이름 + `새 친구!` 배지(신규일 때만) 또는 `또 만나서 반가워!` + `다음 친구`), AdventureComplete(변화한 무대 + 친구 3명 카드; 첫 이야기 `선물 고르기`, 그 외 `정원으로`; 꽃잎 ≥3이면 `장식 고르기`), RewardChoice(장식 2개 큰 카드 → 탭 후 `이걸로 할래`; 꽃잎 교환은 2열 목록). 기본 주 버튼 높이 72px, `정원에서 쉬기`가 종료 화면의 기본 주 버튼이고 다음 판 자동 시작 없음.

- [ ] **Step 1:** 토큰 CSS를 Global Constraints의 값으로 작성, `icons.tsx`에 하트/꽃/별/음표 SVG, 글꼴은 `'Apple SD Gothic Neo','Noto Sans KR',sans-serif`(로컬 글꼴 번들은 단계 4 — 내 판단).
- [ ] **Step 2:** 각 화면 구현. 모든 인터랙션 요소는 `min-width/min-height 64px`, 버튼 간격 ≥12px, 좌우 20px 패딩, `100dvh`와 safe-area 반영. 앱 버전·FPS·세션 상태·JSON 오류를 아이 화면에 노출하지 않는다. `data-testid`는 `primary-action`, `friend-card`, `reward-option-<id>` 등으로 부여.
- [ ] **Step 3:** `npm run typecheck` 및 `npm run dev`에서 홈→모험 선택→모드 선택까지 수동 확인. Commit `feat: ui shell and flow screens`.

### Task 19: 놀이(Encounter) 오버레이

**Files:** Create `src/ui/Encounter.tsx`, `src/ui/AROverlay.tsx`; Modify `src/app/App.tsx`

**Interfaces:** Consumes `GameController`, `ScenePort.anchorOf`. 레이아웃은 설계서 8.3(상단 `쉬기`·진행 꽃 3개·소리 버튼, 지시문 최대 2줄 + 다시 듣기, 하단 선택지 영역 높이 68~86%, `도와줘`). 미니게임별 뷰: gift(말풍선 모양 + 큰 선택지 카드), bubbles(`anchorOf` 위치에 연결된 큰 방울 버튼, `pointerdown`→`down`, 이동 ≤18px `pointerup`→`tap`), bloom(큰 물방울 버튼 하나, `pointerdown/up/cancel/lostpointercapture`→`press/release/cancelPress`), echo(별/하트/음표 판), peek(소품 탭 영역 최소 64×64), capture(하단 96×96px 하트 버튼 + 3칸 꽃잎 게이지, 같은 hold 경로). 일시정지 오버레이(`친구가 잘 보이게 잠깐 기다려 줘.`는 추적 중단, 비활성이면 중앙 `다시 놀자`, 저장 실패면 `친구를 기억할 시간이 필요해.` + 다시 저장), 휴식 카드(`친구들과 정원에서 쉴까?` + `이 친구까지만`/`정원으로`).

- [ ] **Step 1:** 포인터 처리 규칙을 한 곳(`usePressHandlers`)에 구현: `setPointerCapture`, `pointercancel`·`lostpointercapture`·`visibilitychange(hidden)` 시 `cancelPress`, 모든 액션에 현재 `epoch` 첨부, 큰 투명 전체 화면 버튼 금지, 오답 연출은 정답 요청 그림 1.08배(빨간 X/경고음 없음).
- [ ] **Step 2:** `AROverlay`는 AR 전용 루트: `beforexrselect` 리스너에서 `preventDefault()`, HUD 흰색 94% 표면, `env(safe-area-inset-*)`. `requestAnimationFrame`으로 `tick(wallDt)` 구동하되 `document.hidden`이면 중단.
- [ ] **Step 3:** `npm run typecheck`, 수동으로 w1-e1 한 판을 2D에서 끝까지 해 본다(시범·힌트·도와줘 포함). Commit `feat: encounter overlay and pointer handling`.

### Task 20: 정원 화면과 보호자 패널

**Files:** Create `src/ui/Garden.tsx`, `src/ui/ParentPanel.tsx`; Modify `src/app/App.tsx`, `src/ui/Home.tsx`

**Interfaces:** Garden(7.4): 배경 선택(해금 월드), 장식 슬롯 6·친구 자리 3, `물건 선택 → 빛나는 자리 누르기`로 배치, 점유 슬롯 탭 시 교체(이전 물건은 보관함), 빈 배경/뒤로 = 취소, `되돌리기` 1단계, 친구 탭 → `reactionLevel`별 반응(1 인사, 2 인사 + 테마 소품 작은 반응, 3 1.5초 축하 춤·배지), 인접 친구 3초 이내 연속 탭이면 두 친구 1초 함께 흔들림(점수 없음), `정원 보기`로 편집 UI 숨김. ParentPanel(14): 톱니 버튼 **2초 누르기**로 진입, 소리/BGM/효과, `편안하게`/`자동 맞춤`, 모션 줄이기, 5/8/12분 휴식, 기본 모드, 좋아하는 친구, 저장 내보내기/가져오기, 복구(`restoreBackup`), 초기화는 한 번 더 확인 + 내보내기 제안, “사이트 데이터를 지우면 기록이 사라질 수 있어요” 안내, 기기 상태 상세(`isSecureContext`, `navigator.xr` 유무, AR 지원 사유, 저장 `persistent`) — 아이 화면에는 노출하지 않음.

- [ ] **Step 1:** 구현. 정원 편집은 `controller.garden.*`를 통해 즉시 저장(300ms debounce 허용, 화면 이탈 시 flush).
- [ ] **Step 2:** `npm run typecheck`, 수동 확인: 장식 배치/교체/되돌리기, 친구 반응 3단계(저장을 편집해 points 1/3/6로 확인), 보호자 패널 2초 진입. Commit `feat: garden and parent panel`.

---

## 단계 1 — 실제 AR 경로

### Task 21: XR 순수 모듈 (지원 검사, 배치, 투영, 추적 모니터)

**Files:** Create `src/xr/capabilities.ts`, `placement.ts`, `projection.ts`, `trackingMonitor.ts`; Test `tests/unit/xr-pure.test.ts`

**Interfaces:** Produces
```ts
detectARSupport(env: { isSecureContext: boolean; xr?: { isSessionSupported(m: string): Promise<boolean> } }): Promise<ARSupport>
evaluateHit(hitMatrix: ArrayLike<number> /*16, column-major*/, cameraPos: [number,number,number]): { pos: [number,number,number]; normal: [number,number,number]; dist: number } | null
class StabilityTracker { push(tMs: number, c: ReturnType<typeof evaluateHit>): void; stable(): { pos: [number,number,number] } | null; reset(): void }
yawToward(stagePos: [number,number,number], cameraPos: [number,number,number]): number
placementGuidance(elapsedMs: number): 'none'|'hint'|'offer-2d'
projectPoint(world: [number,number,number], viewInverse: ArrayLike<number>, projection: ArrayLike<number>, viewport: { width: number; height: number }): { x: number; y: number; z: number; visible: boolean }
expandToMinTouch(r: ScreenRect, minPx?: number /*64*/): ScreenRect
pickTarget(targets: { id: string; rect: ScreenRect; z: number }[], pt: { x: number; y: number }, blockers: ScreenRect[]): string | null
class TrackingMonitor { constructor(cb: (e: 'lost'|'recovered'|'fallback-offer'|'discontinuity') => void); onFrame(tMs: number, pose: { valid: boolean; pos?: [number,number,number] }): void }
```

- [ ] **Step 1: 실패하는 테스트** (9.2~9.6):
  - `detectARSupport`: 비보안 컨텍스트 → `insecure`; `xr` 없음 → `no-webxr`; `isSessionSupported`가 reject/false → `unsupported`(throw 없음); true → `ok`.
  - `evaluateHit`: 윗면(법선 +Y) 통과; 기울기 > 20°(`dot < cos20°`) 및 벽면(법선 수평) → null; 거리 0.59m/1.51m → null, 0.6m/1.5m → 통과.
  - `StabilityTracker`: 400ms 동안 위치 편차 ≤5cm·법선 변화 ≤10°이면 stable, 편차 6cm 또는 법선 11° → 아님, 400ms 미만 → 아님, 중간에 null 후보가 끼면 reset.
  - `placementGuidance`: 7999ms `none`, 8000 `hint`, 15000 `offer-2d`.
  - `projectPoint`: 항등 카메라 앞 점이 화면 중앙으로, 카메라 뒤 점 `visible:false`; `expandToMinTouch`가 48×48을 64×64로 중심 유지; `pickTarget`: 겹치면 화면 중심 거리 → 앞쪽 z 순, `blockers`(HUD)에 가려진 대상 제외.
  - `TrackingMonitor`: `valid:false`가 500ms 지속→`lost`, 복귀 후 500ms 안정→`recovered`, 10s 지속→`fallback-offer`, 한 프레임에 0.5m 초과 이동→`discontinuity`(각 이벤트 1회만).
- [ ] **Step 2:** FAIL → 구현 → PASS. Commit `feat: pure xr modules`.

### Task 22: XR 세션 수명주기, XRScene, ARRuntime

**Files:** Create `src/xr/sessionLifecycle.ts`, `src/xr/XRScene.ts`, `src/xr/ARRuntime.ts`; Test `tests/unit/session.test.ts`

**Interfaces:** Produces `class ARSessionController { constructor(deps: { xr: XRSystemLike; renderer: RendererLike; overlayRoot: HTMLElement; onEnd: () => void }); start(): Promise<{ localSpace: XRReferenceSpace; hitSource: XRHitTestSource }>; end(): Promise<void> }` (설계서 9.2의 순서: `requestSession('immersive-ar', {requiredFeatures:['hit-test','dom-overlay'], domOverlay:{root}})` → `domOverlayState` 확인 → `renderer.xr.setSession` → `local` space → `viewer` space → `requestHitTestSource`); `XRScene implements ScenePort`(Three.js: 지름 0.45m 무대, 꽃 모양 reticle, 카메라가 아닌 `stageRoot`에 배치, 캐릭터 `PlaneGeometry`+`MeshBasicMaterial`(sRGB, 종횡비·bottom-center pivot), 0.01m 띄운 타원 그림자, yaw-only billboard(±12° pitch 보정 허용), 캐릭터 기준 높이 0.18m·좌우 ±0.10m, 파티클 ≤24); `createARRuntime(content): ARRuntime`는 `three`와 `XRScene`을 **동적 import**하고 `preload()`가 이를 선행 로딩해 `start()`가 사용자 제스처 직후 동기적으로 `requestSession`을 호출할 수 있게 한다.

- [ ] **Step 1: 실패하는 테스트** (가짜 `xr`/`renderer`): 정상 시작 시 `requestSession`이 위 feature·overlay 인자로 정확히 1회 호출; `start`가 진행 중일 때 두 번째 호출은 무시(`starting` 가드); `domOverlayState`가 없으면 세션을 `end()`하고 정리 함수가 1회 실행되며 reject(보이지 않는 UI로 계속하지 않음); hit source 획득 실패도 동일; 사용자 `end()`와 세션 `end` 이벤트가 동시에 와도 `cleanup`이 **정확히 1번**(hit source `cancel`, 리스너 제거, 애니메이션 루프 해제); 정리 후 `start`가 다시 성공(재진입).
- [ ] **Step 2:** FAIL → 구현. `ARRuntime`: `support()`는 `detectARSupport`, 프레임 루프(`onFrame`: 세션 상태 → `getViewerPose` null이면 입력/게임 시간 정지 → 배치 중일 때만 hit-test → 렌더) 안에서 `StabilityTracker`/`TrackingMonitor`를 구동해 `subscribe` 이벤트(`placement-ready`, `tracking-lost` …, `ended`)를 내보낸다. `confirmPlacement`는 현재 안정 후보의 위치와 `yawToward`를 저장하고 이후 hit 결과로 무대를 움직이지 않는다. 세션 `visibilityState !== 'visible'`·document hidden은 즉시 pause 이벤트. `restartPlacement`(`가운데로 부르기`/`다시 놓기`)는 진행을 보존한 채 배치 모드로 복귀.
- [ ] **Step 3:** PASS + `npm run typecheck` + `npm run build` (번들에서 `three`가 별도 chunk인지 확인; 초기 chunk에 `three` 미포함). **이 환경에서는 실제 AR을 실행할 수 없으므로 AR 동작은 검증되지 않았음을 Task 24 보고서에 명시한다.** Commit `feat: webxr session, xr scene, ar runtime`.
- [ ] **Step 4:** `src/main.tsx`/`App.tsx`에서 `ControllerDeps.ar`에 `createARRuntime`을 주입하고, ModeSelect가 `ar.support()` 결과로 AR 카드 상태를, `preload()` 완료 뒤에만 `마법 정원 열기` 버튼을 활성화하도록 연결(버튼 클릭 핸들러에서 `await` 로딩 금지). AR 배치 화면 문구: `빈 곳에 꽃을 놓아 줘`, 버튼 `여기에 놓기`(안정 후보 전엔 비활성), 8초 보조 안내 `무늬가 있는 밝은 바닥이나 탁자를 비춰 줘`, 15초부터 `그림 정원에서 계속` 강조.

---

## 통합 검증과 전달

### Task 23: 2D 전체 흐름 E2E

**Files:** Create `tests/e2e/w1.spec.ts`, `tests/e2e/faults.spec.ts`; Modify `playwright.config.ts`(`webServer: npm run dev`, 프로젝트 `390x844`, `360x740`)

**Interfaces:** Consumes `window.__tp.autoSolve()` (DEV 전용). 테스트 시작마다 IndexedDB 초기화.

- [ ] **Step 1: `w1.spec.ts`** — (a) 새 저장에서 `같이 놀자` → 2D → w1-e1을 끝까지(친구 3명, `선물 고르기`에서 장식 1개 선택) → 정원에서 장식 배치 → 새로고침 후 동일 상태; (b) 두 번째 캐치 직후 새로고침 → 세 번째 친구부터 재개, 첫 두 친구는 다시 묻지 않음; (c) 세 번째 캐치 직후 새로고침 → 정확히 친구 3명과 선물 선택 화면 복구, 선물 선택 후 새로고침 → 중복 지급 없음; (d) w1-e2, w1-e3 순서로 해금·완료, 하츄핑이 e2에서 다시 나와도 `또 만나서 반가워!`이고 `새 친구!` 배지 없음; (e) 뷰포트 390×844·360×740에서 각 화면의 주요 버튼이 뷰포트 안에 있고 높이 ≥72px, 선택지/방울/하트 버튼이 ≥64×64px.
- [ ] **Step 2: `faults.spec.ts`** — (a) `addInitScript`로 `speechSynthesis`를 삭제해도 자막이 표시되며 한 판 완료; (b) `page.route`로 `/assets/characters/*`를 abort해도 이름 있는 마법 카드가 보이고 친구가 등록됨; (c) `indexedDB.open`을 실패시키는 init script → 게임은 진행되고 보호자 패널에 저장 불가 경고; (d) 저장 레코드를 손상시킨 뒤 로드 → 자동 초기화되지 않고 복구 선택이 보임; (e) 데스크톱 Chromium(AR 미지원)에서 ModeSelect가 `여기서는 그림 정원에서 만날 수 있어!`를 보여주고 2D가 즉시 시작됨; (f) 헤드리스에서 `document.hidden` 전환(`visibilitychange` 디스패치) 중 hold가 진행되지 않음.
- [ ] **Step 3:** `npm run test:e2e` 전부 PASS. Commit `test: 2d end-to-end flows and fault scenarios`.

### Task 24: 문서와 최종 검증

**Files:** Create/Modify `README.md`, `docs/DEVICE_TEST_REPORT.md`

- [ ] **Step 1: README** — 개발/빌드/검증 명령(1절 명령 계약), 구조 요약, 자산 규칙, 음성 미제공(자막·SVG·시범만) 명시, **모바일 AR 실행 절차**: 신뢰 가능한 HTTPS 배포 또는 `adb reverse tcp:5173 tcp:5173` 후 폰 Chrome에서 `http://localhost:5173`(PC IP로 접속 금지), `chrome://inspect/#devices` 포트 포워딩 대안, 실기기 체크 순서.
- [ ] **Step 2: `DEVICE_TEST_REPORT.md`** — 16.2 표의 P0/P1 12개 행을 모두 “미검증(실기기 없음)”으로 채우고 기기·Android·Chrome·ARCore 버전 칸을 비워 둔다. 단계 1 인수 조건 4개(실폰 HTTPS 배치·캐치, 중복 탭 없음, 권한 거부 후 2D, 종료 후 카메라 정리)와 그 외 AR 동작이 미검증임을 첫 줄에 쓴다.
- [ ] **Step 3: 전체 검증 실행** — `npm run assets:build && npm run content:validate && npm run typecheck && npm run test && npm run build && npm run test:e2e`가 모두 성공하는지 출력을 확인하고, `git status`로 `teenieping_images/` 변경이 없음을 확인한다(`validate-content`의 231개 SHA 일치로도 보증).
- [ ] **Step 4:** 단계 0~2 인수 조건(18절)을 항목별로 체크하여 README 하단 “현재 상태”에 기록: 완료/미검증/단계 3 이후 항목을 구분. Commit `docs: readme and device test report`.

---

## 자체 검토 결과

- **설계서 커버리지:** 단계 0(Task 1~3), 단계 1(Task 21~22 + 2D 경로 Task 16~19), 단계 2(Task 5~14·17~20·23). 제외 항목은 머리말에 명시. 4.4 캐치, 5.3 막힘 구조(힌트 5/10/15초, 30초 정지), 9.5 입력 단일 경로, 9.6 추적 중단, 11.1 표 전체, 13.1 이벤트 원자성, 14 보호자 설정이 각각 테스트를 가진 태스크에 있다.
- **내 판단으로 정한 값(설계서가 정하지 않음):** bubbles 히트 배율 1.25, 새 친구의 정원 자동 배치, 글꼴 번들 연기, 첫 실행 시 모험 선택 화면 생략, 난이도 제안 UI는 w1 cap=1 때문에 단계 3으로 연기.
- **타입 일관성:** `MiniSession`/`MiniAction`/`MiniResult`(Task 5), `EncounterPlan`(Task 9)을 Task 8·17이 그대로 사용. `ARRuntime`/`ARSupport`는 Task 17 `ports.ts`에서 정의하고 Task 21·22가 구현.

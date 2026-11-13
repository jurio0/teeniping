# 티니핑 꼭꼭 숨바꼭질 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 기존 "친구 3명 모험"을, 보호자가 방에 숨긴 티니핑 5마리를 아이가 걸어 다니며 AR로 찾는 "꼭꼭 숨바꼭질"로 대체한다.

**Architecture:** 순수 TypeScript `core`에 사냥(hunt) 규칙(숨기기·보이는 크기·탭 가능 거리·단계 표)을 두고, 기존 `RunSave`에 `kind: 'hunt'`와 5슬롯을 허용해 즉시 저장·멱등 이벤트·복구를 재사용한다. 월드의 친구는 `HuntRenderer`(Three.js)가 그리고, 입력은 계속 overlay DOM Pointer Events 한 경로로 받아 `projectPoint`/`pickTarget`으로 월드 친구를 고른다.

**Tech Stack:** 기존과 동일 (Vite, TypeScript strict, React, Three.js, IndexedDB, Vitest, Playwright).

**Spec:** `docs/superpowers/specs/2026-11-14-hide-and-seek-design.md` (이하 "설계서"). 절 번호는 이 설계서 기준이다. 기존 `docs/티니핑_AR_캐치_게임_상세설계.md`는 부탁 놀이·캐치·저장·정원 규칙의 출처로 계속 유효하다.

## Global Constraints

- 설계서 3절 합의: 걷기가 기본, 보호자가 한 마리씩 직접 숨김, 5마리, 단계가 오를수록 어려움, 글자 힌트 없음(방향 화살표와 반짝임만), 기존 3명 모험은 **대체**.
- 점수·타이머·체력바·실패 화면·"놓쳤어요" 표현 없음. 오답에 빨간 X·경고음 없음. 도움을 써도 보상 동일.
- AR 전용. AR 미지원 기기는 "AR이 되는 기기에서 열어 주세요" 안내 화면. 2D 그림 정원 **놀이 모드는 제거**하되, 정원 꾸미기·보호자 화면은 AR 없이도 쓸 수 있다.
- 입력은 overlay DOM의 Pointer Events 한 경로. XR `select` 병용 금지. 터치 영역 최소 64×64 CSS px, 주 버튼 72px.
- 고정 좌표만 쓴다. 앵커(`createAnchor`)와 `plane-detection`에 의존하지 않는다. 숨긴 좌표는 **세션 간 저장하지 않는다**.
- 보이는 거리(최대)와 눌러서 찾을 수 있는 거리(최대)는 별개다. 단계별 값: 보이는 8/6/4/3m, 탭 가능 3.0/2.5/2.0/1.5m (설계서 6.4). 친구 모습으로 바뀌는 거리 1.5m, 멀리서의 크기 배율 0.5.
- 숨기기: 0.3m 이내 겹침 금지, hit-test로 얻은 윗면(법선 `cos(25°)` 이상)만. 숨는 높이는 앱이 검사하지 않는다.
- 찾을 때마다 `catch:<runId>:<slot>` 이벤트로 즉시 저장(멱등). 판 완료는 `finish:<runId>`로 한 번. 이어하기는 못 찾은 친구만 다시 숨긴다.
- 캐치는 900ms 누적(첫 생애만 700ms), 중간에 떼어도 유지. 캐치 순간에 `playEffect`를 호출한다. 파티클 24개 이하.
- 한국어 UI. 색 토큰·모서리·그림자는 기존 `src/styles/tokens.css`를 따른다. 시스템 이모지를 최종 아이콘으로 쓰지 않는다.
- `teenieping_images/` 원본은 읽기 전용. 카메라 영상 저장·업로드 금지, `getUserMedia` 호출 금지.
- 실기기가 필요한 검증은 모킹으로 통과 처리하지 않고 `docs/DEVICE_TEST_REPORT.md`에 "미검증"으로 남긴다. 시험 페이지 결과(걷기 어긋남 3~4cm, 끊김 0)는 **폰 1대·1방**의 결과임을 문서에 유지한다.

## Review Focus

설계서가 암시하지만 아래 각 태스크의 정상 경로 테스트가 놓치기 쉬운 것. 사용자가 실제로 만날 가능성이 큰 순서. 각 항목은 소유 태스크에 테스트가 들어 있다.

1. **같은 자리에 두 번 숨기기·5마리 미만에서 시작** — 0.3m 이내 겹침 거부, 5마리가 모이기 전에는 "찾기 시작"이 열리지 않음 → Task 2, 8.
2. **제자리에서 돌며 누르기로 끝내기** — 탭 가능 거리 밖의 탭은 "찾았다"가 되지 않고 벌 없이 반응만 → Task 3, 9.
3. **세션 중간에 끊긴 뒤 이어하기** — 찾은 친구는 다시 찾지 않고 남은 친구만 다시 숨기며, 같은 친구를 두 번 잡아도 친밀도가 두 번 오르지 않음 → Task 5, 10.
4. **이미 저장된 기존 3명 모험 진행** — `activeRun.kind='story'`이던 저장이 새 버전에서 열려도 깨지지 않고 마무리/보상을 받을 수 있음 → Task 4.
5. **AR 미지원 기기 / 권한 거부 / 추적 끊김** — 막다른 화면 없이 안내와 복구 버튼이 있음 → Task 11, 12.

---

## 파일 구조

```text
src/core/hunt/{config,rules,hiding,visibility,arrow,hunt}.ts      # 순수 규칙 (DOM/Three 없음)
src/core/types.ts, saveSchema.ts, progression.ts, config.ts       # 수정: hunt run, huntLevel
src/render/HuntRenderer.ts                                        # Three.js: 숨은 친구 메시·후광·발자국·효과
src/xr/ARRuntime.ts, ports.ts                                     # 수정: hit 후보 노출, 월드 입력 투영
src/app/GameController.ts, ports.ts                               # 수정: 사냥 흐름
src/ui/{HuntHiding,HuntHud,HuntArrow,HuntEncounter,HuntComplete,ArRequired}.tsx
src/app/App.tsx, src/ui/Home.tsx, ModeSelect.tsx                  # 수정: 새 흐름 연결, 2D 모드 제거
tests/unit/hunt-*.test.ts, tests/e2e/hunt.spec.ts
docs/DEVICE_TEST_REPORT.md                                        # 갱신
```

핵심 원칙: 규칙은 `src/core/hunt`가 소유하고(렌더러/UI는 표시만), 기존 부탁 놀이·캐치·난이도·저장은 그대로 재사용한다.

---

### Task 1: 사냥 규칙 상수와 타입

**Files:** Create `src/core/hunt/config.ts`, `src/core/hunt/types.ts`; Test `tests/unit/hunt-config.test.ts`

**Interfaces:** Produces
```ts
export type HuntLevel = 1 | 2 | 3 | 4;
export interface HuntLevelDef { level: HuntLevel; visibleM: number; tapM: number; haloScale: number /*0..1*/; alwaysArrow: boolean; decoys: number; hint: string }
export const HUNT_COUNT = 5;
export const HUNT_LEVELS: Record<HuntLevel, HuntLevelDef>;
export const HUNT_GEOMETRY: { friendFormM: 1.5; farScale: 0.5; minGapM: 0.3; touchMinPx: 64; surfaceMinUpDot: number /*cos25°*/ };
export interface HiddenFriend { slot: number; characterId: string; pos: [number, number, number]; found: boolean }
export interface HuntView { level: HuntLevel; friends: { slot: number; characterId: string; found: boolean }[]; foundCount: number; total: 5 }
```

- [ ] **Step 1: 실패하는 테스트** — `HUNT_LEVELS`의 보이는 거리 8/6/4/3, 탭 가능 3.0/2.5/2.0/1.5, `tapM <= visibleM`이 모든 단계에서 참, `alwaysArrow`는 1단계만 true, `decoys`는 1·2단계 0, 3단계 ≥1, 4단계가 3단계보다 많음, `HUNT_COUNT === 5`, `HUNT_GEOMETRY.minGapM === 0.3`, `surfaceMinUpDot ≈ cos(25°)`.
- [ ] **Step 2:** `npx vitest run tests/unit/hunt-config.test.ts` — FAIL(모듈 없음).
- [ ] **Step 3: 구현** `src/core/hunt/config.ts`, `types.ts`. 값은 설계서 6.4·7절 표 그대로.
- [ ] **Step 4:** PASS + `npm run typecheck`. Commit `feat(hunt): rules constants and types`.

---

### Task 2: 숨기기 규칙

**Files:** Create `src/core/hunt/hiding.ts`; Test `tests/unit/hunt-hiding.test.ts`

**Interfaces:** Consumes Task 1. Produces
```ts
export type HideResult = { ok: true; friends: HiddenFriend[] } | { ok: false; reason: 'full' | 'too-close' | 'no-surface' };
export function emptyHiding(): HiddenFriend[];
export function hideHere(cur: HiddenFriend[], pos: [number, number, number] | null, characterIds: readonly string[]): HideResult;
export function canStartSeeking(cur: HiddenFriend[]): boolean;          // 정확히 5마리
export function pickFriendsForRound(roster: readonly string[], seed: number, resumeFoundIds?: readonly string[]): string[]; // 길이 5, 중복 없음
export function undoLastHide(cur: HiddenFriend[]): HiddenFriend[];
```

- [ ] **Step 1: 실패하는 테스트**:
  - `pos === null`(표면 없음) → `{ok:false, reason:'no-surface'}`; 첫 마리는 slot 0·characterId = characterIds[0].
  - 0.3m **이내** 거부(0.29 → 'too-close', 0.30 → 통과, y 높이가 달라도 3D 거리 기준); 5마리 뒤 6번째 → 'full'.
  - `canStartSeeking`은 4마리 false, 5마리 true.
  - `undoLastHide`는 마지막만 제거, 빈 목록에서는 변화 없음.
  - `pickFriendsForRound(roster6, seed)` → 5개, 모두 roster에 있고 중복 없음, 같은 seed 같은 결과; roster가 5 미만이면 던진다.
  - **이어하기**: `resumeFoundIds=['a','b']`, 남은 3마리만 반환(찾은 친구 제외), 합이 5가 되도록 이미 찾은 수를 고려해 `HUNT_COUNT - found.length`개.
- [ ] **Step 2:** FAIL → **Step 3: 구현** → PASS. Commit `feat(hunt): hiding rules`.

---

### Task 3: 보이는 크기 · 탭 가능 거리

**Files:** Create `src/core/hunt/visibility.ts`; Test `tests/unit/hunt-visibility.test.ts`

**Interfaces:** Consumes Task 1. Produces
```ts
export interface Visibility { visible: boolean; scale: number /*0..1*/; halo: boolean; haloOpacity: number; form: 'sparkle' | 'friend'; tappable: boolean }
export function visibilityAt(level: HuntLevel, distM: number, inView: boolean, helped: 0 | 1 | 2): Visibility;
export function tapFeedback(level: HuntLevel, distM: number): 'found' | 'too-far' | 'not-visible';
```

- [ ] **Step 1: 실패하는 테스트**:
  - 시야 밖(`inView=false`)이면 `visible=false`.
  - 1단계: 8m 이내 보임, 8.01m 보이지 않음. 4단계: 3m 이내만.
  - `scale`: 보이는 최대 거리에서 `farScale`(0.5), 1.5m 이내에서 1.0, 사이는 단조 증가(여러 점 검사).
  - `form`: 1.5m 이내 'friend', 그 밖 'sparkle'. `halo`는 'sparkle'일 때만 true.
  - `tappable`: 1단계 3.0m까지 true, 3.01m false. 4단계 1.5m까지만. **항상 `tappable ⇒ visible`**(모든 단계·거리 조합 속성 검사).
  - `helped=2`는 후광 불투명도를 올리고 `scale`을 키운다(`helped=0`보다 큼) — 도움을 썼는데도 보상은 같다는 규칙과 별개로 시각만 변화.
  - `tapFeedback`: tappable 거리 안 'found', 보이지만 멀면 'too-far', 안 보이면 'not-visible'.
- [ ] **Step 2:** FAIL → **Step 3: 구현** → PASS. Commit `feat(hunt): visibility and tap distance`.

---

### Task 4: 사냥 run — 저장 스키마와 진행 규칙

**Files:** Modify `src/core/types.ts` (`RunSave.kind`에 `'hunt'`, `huntLevel`), `src/core/saveSchema.ts`, `src/core/progression.ts`, `src/core/config.ts`; Test `tests/unit/hunt-progression.test.ts`, Modify `tests/unit/saveSchema.test.ts`, `progression.test.ts`

**Interfaces:** Consumes Task 1. Produces
```ts
// types.ts
interface SaveV1 { /* 기존 */ huntLevel: HuntLevel }          // 기본 1
interface RunSave { /* 기존 */ kind: 'story' | 'free' | 'replay' | 'hunt' }
// progression.ts
export function startHunt(save, req: { seed: number; runId: string; nowIso: string; characterIds: string[] /*길이 1..5*/ }, content): SaveV1; // activeRun.kind='hunt', slots 길이 = characterIds.length
export function applyHuntFinish(save, runId: string, nowIso: string, content): SaveV1;   // 모든 슬롯 완료 시: 꽃잎 +1(상한 99), 3판마다 보상, activeRun=null, 단계 +1(최대 4) 제안은 UI가
export function setHuntLevel(save, level: HuntLevel, nowIso: string): SaveV1;
```
`applyCatch`는 이미 `slots` 길이에 의존하지 않으므로 그대로 쓴다. `GAME_CONFIG.encounterCount`는 story 전용으로 두고 hunt는 `run.slots.length`로 판정한다.

- [ ] **Step 1: 실패하는 테스트**:
  - `startHunt`: `activeRun.kind==='hunt'`, `slots` 길이 5, 각 슬롯은 친구의 기본 부탁(`defaultMiniGame`)을 가짐, `completedSlots=[]`, activeRun이 이미 있으면 던짐.
  - **이어하기**: 남은 3마리로 `startHunt`(characterIds 길이 3)가 가능하고 `applyHuntFinish`가 3개 완료로 동작.
  - `applyCatch`를 hunt run의 slot 0..4에 적용 → 친구 등록·친밀도 +1, 같은 이벤트 재적용은 입력 객체 그대로; slot 5는 던짐.
  - `applyHuntFinish`: 슬롯이 모두 끝나지 않으면 던짐; 끝나면 `activeRun=null`, `petals+1`, `finish:<runId>` 멱등; **story 보상(`pendingReward story-decoration`)을 만들지 않는다**.
  - **3판마다 장식 선택**: 완료 판 수를 `huntRoundsCompleted`(신규 SaveV1 필드, 기본 0)로 세어 3의 배수에서 `pendingReward{kind:'petal-redemption'…}` 대신 기존 `decorationCandidates` 2개의 `story-decoration` 형식 보상을 만든다(후보가 없으면 스티커). 3판 미만은 꽃잎만.
  - `setHuntLevel`: 1..4 범위만, 범위 밖 던짐.
  - **스키마**: 기본 저장에 `huntLevel=1`, `huntRoundsCompleted=0`; `validateSave`는 `kind:'hunt'`와 슬롯 1..5를 허용하고 6개·0개는 거부; `huntLevel` 0/5, 소수 거부.
  - **마이그레이션/호환 (Review Focus 4)**: `huntLevel`·`huntRoundsCompleted`가 **없는** 과거 저장(JSON)을 `validateSave`가 기본값으로 채워 통과시키고, `activeRun.kind==='story'`(슬롯 3개) 저장은 그대로 유효하며 `recoverOnBoot`가 3/3 story run을 여전히 마무리한다.
- [ ] **Step 2:** FAIL → **Step 3: 구현**(`validateSave`의 `slots.length !== 3`을 kind별 1..5/정확히 3으로, `migrateSave`가 누락 필드를 채움) → PASS.
- [ ] **Step 4:** 전체 `npm run test` 통과(기존 story 테스트 포함), `npm run typecheck`. Commit `feat(hunt): hunt run, huntLevel, completion and rewards`.

---

### Task 5: 사냥 세션 상태기계

**Files:** Create `src/core/hunt/hunt.ts`; Test `tests/unit/hunt-session.test.ts`

**Interfaces:** Consumes Tasks 1~3. Produces (순수, 시계는 호출자가 dt를 넘김)
```ts
export type HuntPhase = 'HIDING' | 'SEEKING' | 'ENCOUNTER' | 'DONE';
export interface HuntSession {
  readonly phase: HuntPhase; readonly level: HuntLevel; readonly friends: HiddenFriend[];
  readonly activeSlot: number | null; readonly helpLevel: Record<number, 0 | 1 | 2>; readonly nudge: { slot: number; ms: number } | null;
}
export function createHunt(level: HuntLevel, characterIds: string[], foundSlots?: number[]): HuntSession;
export function hide(s: HuntSession, pos: V3 | null): { session: HuntSession; result: HideResult };
export function startSeeking(s: HuntSession): HuntSession;                       // canStartSeeking일 때만 SEEKING
export function tapFriend(s: HuntSession, slot: number, camDist: number): { session: HuntSession; feedback: 'found' | 'too-far' | 'not-visible' };  // found면 phase=ENCOUNTER, activeSlot=slot
export function finishEncounter(s: HuntSession): HuntSession;                    // 해당 slot found=true → 모두 찾았으면 DONE, 아니면 SEEKING
export function help(s: HuntSession, nearestSlot: number | null): HuntSession;   // 1회=화살표/발자국, 2회=후광 최대
export function tick(s: HuntSession, dtMs: number): HuntSession;                 // nudge 소멸
```

- [ ] **Step 1: 실패하는 테스트**:
  - `HIDING`에서 `startSeeking`은 5마리 전에는 변화 없음(Review Focus 1), 5마리 뒤 `SEEKING`.
  - `tapFriend`: 탭 가능 거리 안 → `found`, `phase='ENCOUNTER'`; 멀면 `too-far`, 상태 불변이고 `nudge{slot, ms:1200}` 설정(벌 없음); 이미 찾은 친구 탭은 무시(Review Focus 3); `ENCOUNTER` 중 다른 친구 탭은 무시.
  - `finishEncounter`: 마지막 친구면 `DONE`, 아니면 `SEEKING`, `found` 수 증가.
  - `foundSlots`로 시작하면 해당 친구는 이미 found이고 `SEEKING`에서 시작(이어하기), 숨기기는 못 찾은 친구에 대해서만 필요하므로 `createHunt(level, remainingIds, [])`와 구분.
  - `help`: 같은 친구에 1→2→2(상한), 다른 친구는 독립; `nearestSlot=null`이면 무시.
  - `tick`: `nudge.ms`가 0이 되면 사라짐; `dtMs`가 50 초과여도 안전.
  - 모든 전이는 입력 객체를 변형하지 않는다(불변).
- [ ] **Step 2:** FAIL → **Step 3: 구현** → PASS. Commit `feat(hunt): session state machine`.

---

### Task 6: 방향 화살표 계산

**Files:** Create `src/core/hunt/arrow.ts`; Test `tests/unit/hunt-arrow.test.ts`

**Interfaces:** Produces
```ts
export interface ArrowPlacement { show: boolean; xPx: number; yPx: number; rotationDeg: number; distM: number }
export function arrowFor(args: { ndc: { x: number; y: number; z: number }; behind: boolean; distM: number; viewport: { width: number; height: number }; edgePx?: number /*56*/; reservedBottomPx?: number /*120*/ }): ArrowPlacement;
```
시야 안(`|x|,|y| ≤ 1`이고 `!behind`)이면 `show=false`. 시야 밖이면 화면 가장자리(안쪽 여백 `edgePx`)에 붙고 `rotationDeg`는 화면 중심에서 대상으로 향하는 방향이다. 뒤쪽(`behind`)은 x,y를 반전해 "돌아야 할 쪽"을 가리킨다.

- [ ] **Step 1: 실패하는 테스트**: 시야 안 → show false; 오른쪽 밖 → xPx가 `width-edgePx`, rotation 0°에 가까움; 왼쪽 → x=`edgePx`, rotation ≈180°; 위쪽 → y=`edgePx`; 아래쪽 → y ≤ `height-reservedBottomPx`(버튼 영역을 가리지 않음); **뒤-오른쪽은 오른쪽으로**, 뒤-왼쪽은 왼쪽으로; 모서리 방향(대각선)도 화면 안에 들어옴(`0≤x≤width`, `0≤y≤height`); `distM`은 그대로 전달; 정확히 화면 중앙 뒤(0,0,behind)도 NaN 없이 처리.
- [ ] **Step 2:** FAIL → **Step 3: 구현**(이전 시험 코드의 `showArrow` 계산을 순수 함수로 옮기되 스케일 계산의 0 나눔을 막는다) → PASS. Commit `feat(hunt): edge arrow math`.

---

### Task 7: 월드 입력 선택과 화면 투영 연결

**Files:** Modify `src/xr/projection.ts`(기존 함수 유지, 추가만), Create `src/xr/worldPick.ts`; Test `tests/unit/hunt-worldpick.test.ts`

**Interfaces:** Consumes `projectPoint`, `pickTarget`, `expandToMinTouch`(기존, `src/xr/projection.ts`). Produces
```ts
export interface WorldFriendProbe { slot: number; pos: V3; found: boolean }
export function pickWorldFriend(args: { friends: WorldFriendProbe[]; pointer: { x: number; y: number }; viewInverse: ArrayLike<number>; projection: ArrayLike<number>; viewport: { width: number; height: number }; blockers: ScreenRect[]; baseSizePx: (distM: number) => number; camPos: V3 }): number | null;   // 선택된 slot 또는 null
```
각 못 찾은 친구의 화면 사각형을 만들고(`baseSizePx(거리)` 크기, 중심은 친구 가슴 높이 +0.09m 투영) **최소 64×64로 확장**한 뒤 기존 `pickTarget`에 넘긴다. HUD(blockers)에 가려진 점은 월드 대상이 받지 않는다.

- [ ] **Step 1: 실패하는 테스트**: 항등 카메라 앞 3m 친구를 중앙에서 탭 → 그 slot; 멀어서 화면에서 8px로 보여도 중심 주변 32px 안 탭은 잡힌다(최소 64×64 보장); 카메라 뒤 친구는 무시; found 친구 무시; 두 친구가 겹치면 눌린 점에 가까운 쪽; HUD 사각형 위의 탭은 null; 빈 곳 null; 시야 밖 친구 null.
- [ ] **Step 2:** FAIL → **Step 3: 구현** → PASS. Commit `feat(hunt): world friend picking`.

---

### Task 8: HuntRenderer — 월드의 숨은 친구

**Files:** Create `src/render/HuntRenderer.ts`; Modify `src/xr/XRScene.ts`(렌더러가 장면에 붙을 수 있게 `render()`가 돌려주는 scene을 공유하는 최소 변경); Test `tests/unit/hunt-renderer.test.ts`(Three 객체 수준: 가짜 렌더러 없이 `THREE.Scene`만)

**Interfaces:** Consumes `visibilityAt`(Task 3), `HiddenFriend`. Produces
```ts
export class HuntRenderer {
  constructor(THREE: typeof import('three'), scene: import('three').Scene, loadTexture: (url: string) => Promise<import('three').Texture>);
  setFriends(friends: { slot: number; pos: V3; found: boolean; appearance: AppearanceDef | null; color: number }[]): void;
  update(args: { cam: V3; level: HuntLevel; inView: (slot: number) => boolean; helped: (slot: number) => 0|1|2; nowMs: number }): void;
  worldProbes(): WorldFriendProbe[];
  burst(slot: number): void;            // 캐치/발견 파티클 ≤ 24
  bounce(slot: number): void;           // 정답·캐치 때 통통
  showFootprints(from: V3, to: V3 | null): void;
  clear(): void; dispose(): void;
}
```
- **친구 모습**: 가까우면 `appearance.assetUrl` 입간판(원본 종횡비, 발 정렬은 `footAnchoredCenter`), 멀면 같은 색의 반짝이 구; 후광은 `depthTest:false`.
- **고정 좌표**이며 카메라의 자식이 아니다. 숨은 위치가 세션 중 움직이지 않는다.

- [ ] **Step 1: 실패하는 테스트**: `setFriends` 5마리 → `worldProbes()` 5개, 좌표 일치; `update`에서 `visibilityAt`이 `visible=false`인 친구의 메시는 `visible=false`; 먼 친구는 `scale≈farScale`, 가까운 친구(1.5m 이내)는 scale 1·후광 꺼짐; found 친구는 보이지 않음; `burst`는 활성 파티클 24개를 넘지 않고 수명이 끝나면 정리됨(여러 번 호출해도 상한); `clear`/`dispose` 후 `worldProbes()`가 빈 배열이고 장면에서 자식이 제거됨; 두 번 `dispose`해도 안전; 이미지 로드 실패 시 구(sparkle)로 대체되며 예외 없음.
- [ ] **Step 2:** FAIL → **Step 3: 구현** → PASS. Commit `feat(hunt): hunt renderer`.

---

### Task 9: GameController 사냥 흐름

**Files:** Modify `src/app/GameController.ts`, `src/core/gameReducer.ts`(새 phase: `HUNT_HIDING`, `HUNT_SEEKING`, `HUNT_ENCOUNTER`, `HUNT_DONE`), `src/app/ports.ts`, `src/xr/ARRuntime.ts`; Test `tests/unit/hunt-controller.test.ts`, Modify `tests/unit/gameReducer.test.ts`

**Interfaces:** Consumes Tasks 1~8, 기존 `createMiniGame`/`createCapture`/`planEncounter`/`update(fn)` 저장 큐. Produces (UiState에 `hunt: HuntView | null`, `huntArrow`, `huntFeedback` 추가)
```ts
startHuntRound(overlayRoot?: HTMLElement): Promise<void>;     // AR 세션 시작 → 숨기기 단계
hideHere(): void;                                              // 현재 reticle 위치에 한 마리
undoHide(): void;
beginSeeking(): void;                                          // canStartSeeking일 때만
tapWorld(pointer: {x:number;y:number}, epoch: number): void;   // pickWorldFriend → tapFriend
requestHuntHelp(): void;
// 기존: act/press/release/cancelPress/help/tick/pause/resume/quit
```
ARRuntime에 추가: `surfaceHit(): { pos: V3 } | null`(현재 프레임의 안정 hit 중심점), `cameraState(): { pos: V3; viewInverse: number[]; projection: number[]; viewport: {width;height} } | null`. 기존 `confirmPlacement`/`PlacementFlow`는 사냥에서 쓰지 않는다.

- [ ] **Step 1: 실패하는 테스트**(가짜 `ARRuntime`: `surfaceHit`·`cameraState`를 테스트가 지정):
  - 흐름: `startHuntRound` → `HUNT_HIDING`; `hideHere` 5번(서로 ≥0.3m) → `beginSeeking` → `HUNT_SEEKING`. 5마리 전 `beginSeeking`은 무시.
  - `surfaceHit()`이 null이면 `hideHere`는 자막 "바닥이나 탁자를 비춰 주세요" 상태만 남기고 마리 수 불변; 0.3m 이내는 "조금 떨어진 곳에"로 거절.
  - `tapWorld`: 탭 가능 거리 안이면 `HUNT_ENCOUNTER`로 가고 기존 `createMiniGame(plan)`이 해당 친구의 기본 부탁으로 만들어짐; **멀면 `HUNT_SEEKING` 유지**, `huntFeedback`이 `too-far`(벌·실패 없음, `errors` 증가 없음).
  - 부탁 → 하트 캐치(기존 `createCapture`)가 끝나면 `update(applyCatch…)`가 성공한 뒤에만 `SEEKING` 복귀(이미 만든 저장 규칙 유지); 저장 실패 시 `PAUSED(save-failed)`, `retrySave`로 이어짐; **같은 친구를 두 번 눌러도 친밀도 +1만**.
  - 5마리 모두 → `HUNT_DONE` → `finishHunt` → `applyHuntFinish`(꽃잎 +1, 멱등) → 보상이 있으면 기존 `REWARD_CHOICE`.
  - **중단과 이어하기 (Review Focus 3)**: 2마리 찾고 `ended` 이벤트 → 저장 확인 후 홈; 새 컨트롤러(같은 repo)로 부팅하면 `canResume`, 이어하기는 **남은 3마리만 숨기는 `HUNT_HIDING`**부터 시작하고 이미 찾은 2마리는 다시 숨기지 않음.
  - `requestHuntHelp`: 가장 가까운 못 찾은 친구에 1→2단계 도움이 적용되고 `errors`/보상에 영향 없음.
  - 추적 끊김 → `PAUSED(tracking)`, 자동 재개 없음; 복구 불가 시 "다시 숨기기" 선택지(`discontinuity`).
  - 낡은 `epoch`의 `tapWorld`는 무시. 탭 숨김(`setDocumentHidden`) 즉시 일시정지.
  - 30초 무입력(부탁/캐치 중에만 센다, **걸어 다니며 찾는 SEEKING에서는 세지 않는다**)이면 `PAUSED(inactive)`.
- [ ] **Step 2:** FAIL → **Step 3: 구현**. `huntViewFor(session)`로 UiState를 만들고, `tick`은 SEEKING에서 화살표/반짝이 갱신만, ENCOUNTER에서는 기존 미니게임 tick. Commit `feat(hunt): controller flow`.
- [ ] **Step 4:** `npm run test`(전체)·`typecheck`. 기존 story 흐름 테스트는 Task 12에서 정리하므로 이 태스크에서는 **깨지지 않게 두고**, 새 phase는 추가만 한다.

---

### Task 10: 숨기기 · 찾기 · 부탁 화면 (UI)

**Files:** Create `src/ui/HuntHiding.tsx`, `HuntHud.tsx`, `HuntArrow.tsx`, `HuntEncounter.tsx`, `HuntComplete.tsx`; Modify `src/app/App.tsx`, `src/styles/screens.css`; Test `tests/unit/hunt-ui.test.ts`(happy-dom에서 컴포넌트 렌더 단언은 최소, 순수 표시 로직은 헬퍼로)

**Interfaces:** Consumes `GameController` 신규 메서드. 화면과 정확한 한글 문구:
- **HuntHiding**: 안내 "아이는 눈을 감아 주세요! 숨길 자리에 고리를 맞추고 눌러 주세요", 큰 버튼 `여기 숨기기`(높이 ≥72px), 진행 `3/5`, 보조 `되돌리기`, 5마리가 되면 `찾기 시작`(주 버튼)이 열림(그 전에는 비활성). 표면 없음 문구 "바닥이나 탁자를 비춰 주세요".
- **HuntHud**: 상단 5칸(찾은 친구는 `CharacterSprite` 얼굴, 못 찾은 칸은 `?`), `쉬기`, 소리 토글, `도와줘`(항상 존재, 높이 ≥64px). 글자 힌트 없음. `too-far` 피드백 자막 "더 가까이 가 볼까?".
- **HuntArrow**: `arrowFor` 결과를 가장자리 원형 화살표(≥64px)와 거리(m)로. SVG 아이콘.
- **HuntEncounter**: 친구 큰 초상(상단) + 기존 부탁 패널(`GiftPanel` 등 재사용) + 하트 캐치 버튼(기존 `CapturePanel`).
- **HuntComplete**: 5마리 모인 장면(2D 카드), `다음 단계`(기본, 주 버튼) / `정원에서 쉬기`.
- 월드 탭: `pointerdown`이 `tapWorld`로 가고 HUD 영역(blockers)은 월드 입력을 받지 않는다. 큰 투명 전체 화면 버튼으로 HUD를 가리지 않는다.

- [ ] **Step 1: 실패하는 테스트**: `찾기 시작`은 4마리에서 disabled, 5마리에서 enabled; `?` 칸 수 = 못 찾은 수; 찾은 칸은 얼굴(이미지 또는 마법 카드 대체); 모든 상호작용 요소가 `min-height ≥ 64px`(스타일 계산 헬퍼로 확인), 주 버튼 ≥72px; `HuntArrow`는 시야 안이면 렌더하지 않음; 글자 힌트("미지근", "따끈", "차가워") 문자열이 어떤 화면에도 없음.
- [ ] **Step 2:** FAIL → **Step 3: 구현** → PASS. Commit `feat(hunt): hiding, seeking, encounter, complete screens`.
- [ ] **Step 4:** `npm run dev`를 띄우고 Playwright로 각 화면이 에러 없이 뜨는지 확인(AR은 불가하므로 `window.__tp` 시임 `huntDebug`로 단계만 이동). 스크린샷으로 390×844에서 버튼이 잘리지 않는지 눈으로 확인.

---

### Task 11: AR 필수 안내와 모드 선택 정리

**Files:** Create `src/ui/ArRequired.tsx`; Modify `src/ui/ModeSelect.tsx`(제거 또는 AR 필수 안내로 대체), `src/ui/Home.tsx`, `src/core/gameReducer.ts`(2D 진입 이벤트 정리), `src/app/GameController.ts`; Test `tests/unit/hunt-arrequired.test.ts`, Modify `tests/unit/gameReducer.test.ts`, `tests/unit/controller.test.ts`

**Interfaces:** 홈의 주 버튼 `숨바꼭질 하자` → AR 지원이면 보호자 확인(최초 1회, 기존 `guardianConfirm`) 후 `startHuntRound`; **미지원이면 `ArRequired`**("AR이 되는 기기에서 열어 주세요", 이유는 보호자 상세에만, `정원 꾸미기` 버튼은 계속 사용 가능). 권한 거부·세션 실패는 막다른 화면 없이 `ArRequired`의 `다시 해 보기`.

- [ ] **Step 1: 실패하는 테스트**: AR 미지원 컨트롤러에서 `숨바꼭질 하자`는 `ArRequired`로(놀이 phase로 가지 않음); `정원 꾸미기`는 AR 없이 열림; `ar.start`가 reject → 안내와 `다시 해 보기`, 반복 시도 가능; 기존 `chooseMode('flat')`·`START_2D`·`FlatScene` 진입 경로가 **더 이상 놀이 phase로 이어지지 않음**(2D 놀이 제거); 보호자 확인은 첫 시작에서만.
- [ ] **Step 2:** FAIL → **Step 3: 구현**. `FlatScene`·`StageBuilder`는 정원 미리보기 등에서 안 쓰면 삭제하되 **쓰이는 곳이 있으면 유지**(삭제 전 `grep`으로 호출처 확인). Commit `feat(hunt): ar-required gating, remove 2d play mode`.

---

### Task 12: 기존 3명 모험 흐름 제거와 호환 마무리

**Files:** Modify/Delete `src/ui/AdventureSelect.tsx`, `ModeSelect.tsx`, `FriendCard.tsx`(필요하면 유지), `src/app/App.tsx`, `src/core/gameReducer.ts`, `src/app/GameController.ts`; Modify `tests/e2e/*`, `tests/unit/controller*.test.ts`, `gameReducer.test.ts`; Test `tests/unit/story-compat.test.ts`

**Interfaces:** 새 흐름이 `INTRO→FIND→REQUEST→CAPTURE→FRIEND_CARD` 경로를 대체한다. 단, **저장에 남아 있는 `kind:'story'` 활성 run**은 열린다: 3/3이면 `recoverOnBoot`가 마무리해 선물 선택으로 가고(기존 규칙), 3 미만이면 "이어하기"를 숨바꼭질 홈으로 안내하지 않고 **`story` run을 마무리 없이 보존한 채 새 사냥을 시작할 수 있게** `activeRun`이 있어도 `startHunt`가 거부되지 않도록 한다(story run은 `abandonedStoryRuns`로 옮기지 않고 그대로 두되 UI에서는 숨김).

- [ ] **Step 1: 실패하는 테스트 (Review Focus 4)**: `kind:'story'` 슬롯 2/3 완료 저장을 부팅 → 앱이 깨지지 않고 홈이 열림; 사냥을 시작해도 기존 story 친구·장식·꽃잎·친밀도가 그대로; story 3/3 저장은 부팅 시 선물 선택으로 복구되고 중복 지급 없음; 새 흐름에서 `kind:'story'` 신규 run을 만드는 UI 진입점이 없음.
- [ ] **Step 2:** FAIL → **Step 3: 구현**. 죽은 코드가 된 3명 모험 전용 UI/컨트롤러 메서드를 삭제하되, 정원·도감·보호자·저장·보상(`RewardChoice`)은 유지. 삭제 후 `npm run typecheck`와 `grep`으로 미사용 export 확인.
- [ ] **Step 4:** 기존 E2E(`w1.spec.ts` 등)는 새 흐름에 맞게 **다시 쓴다**(Task 13). 이 태스크 종료 시 `npm run test`는 통과해야 하고 `test:e2e`는 Task 13에서 복구한다.
- Commit `refactor: remove 3-friend adventure flow, keep saves compatible`.

---

### Task 13: E2E와 개발 시임

**Files:** Create `tests/e2e/hunt.spec.ts`; Modify `tests/e2e/helpers.ts`, `src/debug/exposeDebug.ts`, `tests/e2e/faults.spec.ts`; (기존 `w1.spec.ts`는 제거)

**Interfaces:** DEV 전용 시임 `window.__tp.huntDebug`: `fakeAR(on: boolean)`(가짜 `ARRuntime`을 주입해 데스크톱 Chromium에서 사냥 전 단계를 진행), `setSurface(pos)`, `setCamera(pos, yaw)`, `state()`. 프로덕션 빌드에서는 노출되지 않는다.

- [ ] **Step 1: 시나리오**(390×844, 360×740):
  - (a) 새 저장 → 숨바꼭질 하자 → 5마리 숨기기(4마리에서 `찾기 시작` 비활성 확인) → 찾기 시작 → 카메라를 옮겨 친구에게 다가가 탭 → 부탁 → 하트 꾹 누르기 → 5번 반복 → 완료 화면 → 꽃잎 +1.
  - (b) **제자리 탭 방지**: 탭 가능 거리 밖에서 눌러도 "찾았다"가 되지 않고 "더 가까이 가 볼까?"만 나오며 저장 변화 없음.
  - (c) **중단 이어하기**: 2마리 찾고 새로고침 → 홈 `이어서 놀기` → 남은 3마리 다시 숨기기 → 완료; 이미 찾은 2마리의 친밀도는 그대로 +1만.
  - (d) AR 미지원(기본 데스크톱) → `ArRequired` 안내, `정원 꾸미기`는 열림.
  - (e) 기존 장애 시나리오(음성 없음, 이미지 실패, IndexedDB 불가, 저장 손상)가 새 흐름에서도 유지됨.
  - (f) 모든 주 버튼 ≥72px, 상호작용 ≥64px, 뷰포트 안.
  - (g) 텍스트 힌트 문자열("미지근/따끈/차가워")이 어느 화면에도 없음.
- [ ] **Step 2:** `npm run test:e2e` 전부 통과. Commit `test: hunt end-to-end`.

---

### Task 14: 폰에서 확인할 것과 문서

**Files:** Modify `docs/DEVICE_TEST_REPORT.md`, `README.md`; Delete `spike.html`, `spike/`, `tsconfig.json`의 `spike` include

- [ ] **Step 1: 보고서 갱신**: 설계서 5절의 가정 4개(멀리서 반짝이가 보이는가 / 화살표가 몸 돌릴 때 맞는가 / 먼 친구도 눌러서 잡히는가 / 너무 쉬워지지 않았는가)와 AR 중 `requestAnimationFrame` 정지 여부(이전 리뷰 #11)를 **P0 첫 항목**으로 적고 모두 "미검증"으로 둔다. 시험 페이지의 걷기 결과(3~4cm, 끊김 0)는 "폰 1대·1방"임을 명시.
- [ ] **Step 2: README**: 새 흐름 설명, AR 전용, `adb` 없이 접속하는 방법(포트 포워딩·cloudflared) 유지, 현재 상태 표를 새 기능에 맞게 갱신.
- [ ] **Step 3: 시험 페이지 정리**: `spike.html`, `spike/`를 삭제하고 `npm run typecheck`·`npm run build` 통과 확인.
- [ ] **Step 4: 최종 검증**: `npm run assets:build && npm run content:validate && npm run typecheck && npm run test && npm run build && npm run test:e2e` 모두 통과한 출력을 README "인수 조건 점검"에 기록. `git status teenieping_images`가 비어 있음. Commit `docs: hunt device report, readme; remove spike`.

---

## 자체 검토

**설계서 커버리지**
- 3절 합의(5마리·직접 숨기기·걷기·단계·상단 진행 표시·대체): Task 2·5·9·10·12.
- 4·5절 시험 결과/가정: Task 14에서 "미검증"으로 문서화, 구현은 가정에 의존하지 않음(Task 3의 단계 값으로 조절).
- 6.1~6.3 흐름·숨기기: Task 2·9·10. 6.4 보이는 방식/탭 가능 거리: Task 3·7·8·10. 6.5 찾은 뒤(기존 부탁·캐치 재사용, 큰 초상, 효과): Task 8·9·10. 6.6 저장·이어하기·도움·쉬기: Task 4·5·9.
- 7절 난이도 표: Task 1(수치)·3(가시성)·8(가짜 반짝이는 `decoys` 값만 정의하고 실제 가짜 렌더는 후속, **아래 "남긴 것" 참조**).
- 9절 AR 전용·2D 제거·재사용 목록: Task 11·12.
- 10절 위험: 폰에서의 확인은 Task 14, 추적 끊김은 Task 9.

**남긴 것(이 계획에 일부러 넣지 않음)**
- 3단계의 "부끄핑이 옮겨 감", 4단계의 "그림 수수께끼", 가짜 반짝이의 실제 렌더링은 `HUNT_LEVELS`의 값만 두고 **구현하지 않는다**. 폰에서 1·2단계의 재미와 균형을 먼저 확인한 뒤 계획을 이어 쓴다.
- 파티(5마리 모여 인사)는 2D 카드 `HuntComplete`로만 구현한다(AR 5마리 동시 렌더는 성능 가정이라 제외).

**타입 일관성**: `HuntLevel`·`HiddenFriend`(Task 1)을 Task 2·5·8이 그대로 쓴다. `visibilityAt`(Task 3)을 Task 8이 소비한다. `pickWorldFriend`(Task 7)는 Task 9의 `tapWorld`가 호출한다. `startHunt`/`applyHuntFinish`(Task 4)는 Task 9의 저장 큐 `update(fn)`에 넘긴다.

**비례**: 설계서 약 180줄 대비 계획이 길지만 각 태스크는 시그니처·테스트 단언·정확한 값만 담았고 구현 본문은 쓰지 않았다.

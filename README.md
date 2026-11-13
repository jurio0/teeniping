# 티니핑 반짝 정원

Android Chrome WebXR 로 집 안 한 자리에 작은 정원을 띄우고, 티니핑 친구를 찾아 부탁을 들어주고 하트로 캐치하는 어린이 놀이 앱입니다.
AR 을 쓸 수 없는 기기에서는 카메라 없는 2D **그림 정원**으로 같은 게임을 합니다.

설계 명세: [`docs/티니핑_AR_캐치_게임_상세설계.md`](docs/티니핑_AR_캐치_게임_상세설계.md) · 구현 계획: [`docs/superpowers/plans/2026-11-13-teeniping-stage0-2.md`](docs/superpowers/plans/2026-11-13-teeniping-stage0-2.md)

## 현재 상태 (단계 0~2)

| 영역 | 상태 |
|---|---|
| 자산 파이프라인 · w1 콘텐츠 · 저장/복구 · 2D 전체 흐름 · 정원 · 보호자 패널 | **구현, 자동 테스트로 검증됨** |
| 실제 WebXR AR (배치 · 입간판 렌더 · 추적 중단 · 세션 정리) | **구현됨, 실기기 미검증** — [`docs/DEVICE_TEST_REPORT.md`](docs/DEVICE_TEST_REPORT.md) |
| 7개 정원 중 w1(하트 꽃밭) 3개 모험, 친구 6종, 장식 6개 | 구현 |
| memory 놀이, w2~w7, 42종 친구, 자유 모험, 도감, 난이도 제안 화면 | **미구현 (단계 3)** |
| 음성 파일, BGM, 서비스 워커(오프라인), PNG 내보내기, 폰트 번들 | **미구현 (단계 4)** |

> **AR 이 완료되었다고 말할 수 없습니다.** 이 저장소를 만든 환경에는 AR 기기가 없었습니다. AR 코드는 가짜 `xr`/`renderer` 로 세션 수명주기와 순수 판정 로직만 테스트했고, hit-test, DOM Overlay 터치, 카메라 점유 해제, 렌더링은 실제 Android 폰에서 확인해야 합니다.

**음성 안내 파일은 포함되어 있지 않습니다.** 안내 문구는 항상 자막으로 표시되고, 기기에 한국어 음성이 있으면 `speechSynthesis` 로 읽어 줍니다. 음성이 없어도 아이콘·시범·자막만으로 끝까지 진행됩니다.

## 요구 사항

- Node.js 20 이상 (개발은 Node 25, npm 11 에서 확인)
- 실제 AR 확인용: ARCore 를 지원하는 Android 폰의 Chrome, 그리고 **HTTPS 또는 localhost**

## 명령

```sh
npm install
npm run assets:build     # teenieping_images/ 에서 public/assets/characters/*.webp 와 game-content.json 생성
npm run content:validate # 원본 231개 SHA-256, 생성 자산, 콘텐츠 불변식 검사
npm run dev              # 개발 서버 (predev 가 위 두 단계를 먼저 실행)
npm run typecheck
npm run test             # 단위 테스트 (Vitest)
npm run test:e2e         # 2D 전체 흐름·장애 시나리오 (Playwright, 390×844 · 360×740). 30초 정지 테스트 때문에 약 50초
npm run build            # prebuild 가 자산 빌드·검증을 먼저 실행
npm run preview
```

`teenieping_images/` 는 **읽기 전용 원본**입니다. 어떤 스크립트도 수정하지 않으며, `assets:build` 는 ASCII 경로로 **복사**만 합니다
(`content:validate` 가 원본 전체의 SHA-256 을 manifest 와 대조합니다).

## 폰에서 AR 로 실행하기

> ⚠️ `http://<PC의 IP>:5173` 으로 폰에서 접속하면 **AR 이 실행되지 않습니다.** WebXR 은 보안 컨텍스트(HTTPS 또는 localhost)가 필요합니다.

### 방법 A — USB 연결 + 포트 포워딩 (개발 중 권장)

1. 폰에서 개발자 옵션과 USB 디버깅을 켜고 PC 에 USB 로 연결합니다.
2. PC 에서 `npm run dev` 를 실행합니다.
3. 포트를 폰으로 전달합니다.
   ```sh
   adb reverse tcp:5173 tcp:5173
   ```
   (또는 PC Chrome 의 `chrome://inspect/#devices` → Port forwarding 에 `5173 → localhost:5173` 추가)
4. 폰 Chrome 에서 `http://localhost:5173` 을 엽니다. localhost 는 보안 컨텍스트로 취급됩니다.

### 방법 A-2 — `adb` 없이 (PC Chrome 의 포트 포워딩)

USB 로 연결하고 `npm run dev` 를 켠 뒤, PC Chrome 의 `chrome://inspect/#devices` 에서 "Discover USB devices"를 체크하고
"Port forwarding…" 에 `5173` → `localhost:5173` 을 추가하세요. 폰 Chrome 에서 `http://localhost:5173` 을 엽니다. `adb` 설치가 필요 없습니다.

### 방법 A-3 — 케이블 없이 (Cloudflare 임시 터널, 계정 불필요)

```sh
brew install cloudflared
npm run dev                                         # 터미널 1
cloudflared tunnel --url http://localhost:5173      # 터미널 2 → https://….trycloudflare.com 주소가 출력됨
```

출력된 `https://….trycloudflare.com` 주소를 폰에서 엽니다(HTTPS 이므로 AR 조건을 충족). 터널을 끄면 주소가 사라집니다.
`vite.config.ts` 가 `*.trycloudflare.com` 호스트만 허용합니다.

### 방법 B — 신뢰할 수 있는 HTTPS 배포

`npm run build` 의 결과(`dist/`)를 HTTPS 정적 호스팅에 올립니다. 서비스 워커는 아직 없으므로 첫 방문 때 네트워크가 필요합니다.

### 실기기에서 확인할 것

[`docs/DEVICE_TEST_REPORT.md`](docs/DEVICE_TEST_REPORT.md) 의 표를 위에서부터 채워 주세요. 먼저 **P0 전부**를 통과해야 AR 한 판이 안정적이라고 할 수 있습니다.

## 구조

```text
scripts/            자산 빌드·콘텐츠 검증 (Node)
src/core/           순수 TypeScript: 상태 머신, 미니게임, 난이도, 진행·보상, 저장 스키마 (UI/DOM 없음)
src/storage/        IndexedDB 저장소(백업·단일 작성자), 메모리 대체 저장소
src/render/         ScenePort, 2D 무대(FlatScene), 무대 구성
src/xr/             WebXR 세션·배치·투영·추적 모니터·XRScene(Three.js, 동적 import)
src/app/            GameController(논리의 단일 원천), 프레임 루프, React 앱
src/ui/             화면 컴포넌트
tests/unit, e2e/    Vitest, Playwright
```

핵심 원칙: GameController 가 논리의 단일 원천이고, 2D(`FlatScene`)와 AR(`XRScene`)은 같은 모델 스냅샷을 표시만 합니다.
정답 판정·보상은 한 곳(`src/core`)에만 있습니다. 모든 입력은 overlay DOM 의 Pointer Events 한 경로입니다.

## 개인정보

로그인·서버·분석·광고가 없습니다. 기록은 이 기기 브라우저의 IndexedDB 에만 저장되고, 카메라 영상은 저장·전송하지 않으며 `getUserMedia` 도 호출하지 않습니다.
사이트 데이터를 지우면 기록도 사라집니다 — 보호자 설정에서 JSON 으로 내보내기/가져오기를 할 수 있습니다.

## 원작 정보에 대하여

이 게임의 정원 이야기, 부탁, 모양, 친밀도 반응은 **게임을 위해 만든 놀이 설정**이며 원작의 공식 설정이 아닙니다.
캐릭터 이름·시즌·등급은 `teenieping_images/` 의 manifest 분류를 따르며 `public/source-catalog.json` 에 원본 분류 정보를 그대로 보존합니다.

## 인수 조건 점검 (설계서 18절, 단계 0~2)

검증 일: 2026-11-13. 아래 명령을 모두 실행해 결과를 확인했습니다.

| 명령 | 결과 |
|---|---|
| `npm run assets:build && npm run content:validate` | 통과 — 원본 231개 SHA-256 일치, 생성 자산·콘텐츠 불변식 이상 없음 |
| `npm run typecheck` | 통과 (TS strict) |
| `npm run test` | 23개 파일 · 462개 테스트 통과 |
| `npm run build` | 통과 — `three`(약 743KB)는 별도 chunk 로 분리되어 AR 을 시작할 때만 내려받음 |
| `npm run test:e2e` | 26개 통과 (390×844, 360×740 각 13개) |

### 단계 0 — 실행 기반과 자산 계약
- ✅ 원본 변경 0 (`git status teenieping_images` 변경 없음) · ✅ 참조 이미지 6개 빌드 · ✅ 390×844 / 360×740 에서 홈의 주 버튼이 잘리지 않고 높이 72px (E2E) · ✅ lockfile 고정
- ⚠️ 하츄핑 시즌별 추가 모습(s2~s7)은 해당 정원이 있는 단계 3 에서 추가합니다. 현재 `hachuping-s1` 만 있습니다.

### 단계 1 — 실제 AR 세로 한 판
- ✅ 지원 검사 · 세션 진입 순서(immersive-ar + hit-test + dom-overlay) · 배치 판정 · 투명 캐릭터 · gift → capture · XR 종료 · 2D 경로가 **구현**되었고, 순수 로직과 세션 정리는 단위 테스트로 검증됨
- ❌ **실기기 인수 조건 4개는 모두 미검증** (HTTPS 배치·캐치, 중복 탭 없음, 권한 거부 후 2D, 종료 후 카메라 정리) → [`docs/DEVICE_TEST_REPORT.md`](docs/DEVICE_TEST_REPORT.md)
- ⚠️ AR 에서 방울·소품이 월드 물체에 붙어 있지 않고 HUD 의 고정 위치에 그려집니다 (`anchorOf` 연결 전). 보고서 참고.

### 단계 2 — 온전한 첫 정원
- ✅ w1 친구 6종 · 3개 이야기 · 이야기 장식 선택 · 중복 이벤트 방지 · 모험 도중 종료·재개 · 마지막 캐치/선물 선택 전후 종료 복구 — 단위 테스트와 2D E2E
- ✅ gift / bloom / bubbles / echo + 발견 · 도움 · 힌트 · 30초 정지 · 저장 실패/손상/불가 복구
- ⏳ "가족 테스트에서 인터랙션 수정 사항 반영"은 **아이와의 실제 플레이테스트가 필요**하며 아직 하지 않았습니다 (설계서 16.3).

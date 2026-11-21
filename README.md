# 티니핑 반짝 정원 — 꼭꼭 숨바꼭질

보호자가 방 안 여러 곳에 티니핑 5마리를 숨기면, 6살 아이가 **쥬얼스타폰**을 들고 걸어 다니며 AR 로 찾는 놀이입니다.
가까이 가면 폰의 종이 울리고(가까울수록 크고 빠르게), 친구는 처음에 **그림자**로만 보입니다. 종을 끌어다 그림자에 놓으면 모습이 드러나고,
10초 안에 톡톡 5번 눌러 붙잡으면 친구가 폰 속으로 들어갑니다. **모든 시즌 175마리**(1~7기·극장판·기타)를 모아 도감을 채웁니다.

설계: [`쥬얼스타폰 캐치 + 전 시즌 도감`](docs/superpowers/specs/2026-11-21-jewelstar-phone-catch-design.md) ·
[`숨바꼭질`](docs/superpowers/specs/2026-11-14-hide-and-seek-design.md) ·
[`7기 도감 + 마법 하트 그리기`](docs/superpowers/specs/2026-11-15-season7-collection-heart-draw-design.md) ·
[`따라 그릴 모양 16종 + 장식 그림 12종`](docs/superpowers/specs/2026-11-15-draw-shapes-decoration-art-design.md) ·
구현 계획: [`쥬얼스타폰 캐치`](docs/superpowers/plans/2026-11-21-jewelstar-phone-catch.md), [`숨바꼭질`](docs/superpowers/plans/2026-11-14-hide-and-seek.md) ·
저장 규칙의 출처: [`docs/티니핑_AR_캐치_게임_상세설계.md`](docs/티니핑_AR_캐치_게임_상세설계.md)

> **이 놀이는 AR 전용입니다.** AR 을 쓸 수 없는 기기에서는 "AR 이 되는 기기에서 열어 주세요" 안내가 나옵니다 (정원 꾸미기는 AR 없이 쓸 수 있습니다).
> 예전의 "친구 3명 모험"과 2D "그림 정원" 놀이 모드는 이 놀이로 **대체**되었습니다.

## 놀이 흐름

```
홈 → [처음 한 번] 보호자 확인 → 보호자가 5마리를 한 마리씩 숨김 (아이는 눈 감기)
   → 아이에게 폰을 넘김 → 걸어 다니며 찾기
        · 화면 아래 쥬얼스타폰의 종이 울린다. 친구가 가까울수록 종이 커지고 빨라지고 소리도 높아진다 (진동도)
        · 가까워지면(단계별 3.0/2.5/2.0/1.5m) 월드에 친구의 **그림자**가 보인다. 시야 밖이면 방향 화살표 (글자 힌트는 없음)
        · 그림자를 직접 눌러도 드러나지 않는다 — 종을 **끌어다 그림자 위에 놓아야** 한다 (종을 짧게 탭하면 가장 가까운 그림자로 날아간다)
   → 모습이 드러나면 **10초 안에 톡톡 5번** (AR 월드에서 직접 누른다)
        · 친구는 자리 근처를 조금씩 떠돌고, 누를 때마다 한 번 뛴다. 희귀한 친구(로열·레전드)일수록 빠르다
        · 시간이 지나면 벌 없이 "까꿍!" 도망가서 다시 그림자가 된다. 연속 두 번 놓치면 4번·13초 → 3번·16초로 슬며시 쉬워지고, 잡으면 원래대로
        · 도와줘: 친구가 3초 동안 느려진다
   → 잡으면 친구가 폰으로 빨려 들어가고 즉시 저장
   → 5마리 완료 → 꽃잎 +1 (3판마다 장식 선택) → 다음 단계 / 정원
   → 다음 판은 아직 못 만난 친구부터. 홈의 "도감"에서 확인
```

도움 버튼은 항상 있고(1회 화살표·발자국, 2회 후광), 보상은 똑같습니다. 점수·타이머 숫자·실패 화면은 없습니다 (남은 시간은 폰 화면의 줄어드는 링, 진행은 동그란 칸으로만 보입니다).

**도감 (175마리)**: 시즌 탭 10개(1~7기·극장판 1·2편·기타)에 `N/M` 배지, 시즌을 모두 만나면 별 + 완성 띠 + **폰 꾸미기 보상**.
등급 테두리(일반 흰색·로열 금색·레전드 무지개·기타 보라), 칸을 누르면 상세(시즌·등급·처음 만난 날·**다른 모습 a/b**). 같은 친구를 다시 만나면 아직 못 연 다른 모습이 하나씩 열립니다.
**폰 꾸미기**: 보석 6색·리본 6색. 기본(분홍) 외 10가지는 시즌 하나씩을 모두 만나야 열립니다. 한 판에서 실패 없이 5연속으로 잡으면 폰이 화려하게 반짝입니다(보상은 없고 칭찬만).

> **부탁 놀이와 모양 따라 그리기는 놀이 흐름에서 빠졌습니다.** 코드(`src/core/minigames/*`, `HeartDrawPanel`, `HuntEncounter`, 컨트롤러의 `afterHuntRequest` 등)는 나중에 다시 쓸 수 있게 **남겨 두었고** 연결만 끊었습니다 (단위 테스트는 계속 통과합니다).

## 현재 상태

| 영역 | 상태 |
|---|---|
| 숨기기·찾기·탭 가능 거리·이어하기·저장/복구·정원·보호자 패널 | **구현, 가짜 AR 위의 자동 테스트로 검증됨** |
| 쥬얼스타폰 캐치(종 울림 → 그림자 → 종 끌어놓기 → 드러남 → 떠도는 친구 5번 누르기 → 폰으로 흡수) | **구현, 가짜 AR 위의 자동 테스트로 검증됨.** 종 끌기·친구 누르기는 실제 마우스 포인터 E2E까지 확인 |
| 실제 WebXR AR (표면 인식, 월드 렌더, 그림자·드러남·흡수 연출, **AR 중 움직이는 친구를 손가락으로 누르기**) | **구현됨, 실기기 미검증** — [`docs/DEVICE_TEST_REPORT.md`](docs/DEVICE_TEST_REPORT.md). **가장 큰 위험은 작고 움직이는 친구를 정확히 누를 수 있는가** |
| 캐치 수치(10초·5번·떠도는 반경 0.25m·뛰기 0.14m·등급별 속도·완화) | 구현. **전부 임의의 기본값이라 6살이 해 보고 조정해야 함** (`src/core/catch/config.ts` `CATCH`, 한곳에 모아 둠) |
| 전 시즌 175마리·199개 모습(1~7기·극장판·기타), 도감 시즌 탭·등급 테두리·상세·다른 모습 | 구현, 자동 테스트로 검증됨 (원본 manifest 에서 생성, 기존 19마리 id 는 보호) |
| 폰 꾸미기(보석·리본 12종)·시즌 완성 보상·연속 5회 별 | 구현, 자동 테스트로 검증됨. 옛 저장은 기본 폰으로 열림 |
| 쥬얼스타폰·종·그림자·장식 그림 | **내가 코드(인라인 SVG·캔버스)로 그린 것이라 전문 일러스트가 아님.** 사진을 보고 특징만 다시 그렸고, 알아볼 수 있는지만 스크린샷으로 확인했음. 예쁜지는 직접 보고 판단해야 함 |
| 종소리(Web Audio 합성)·진동 | 구현. 소리 끔이면 둘 다 없음. **실기기 소리 크기·음색은 미확인** |
| 연출(그림자 연기, 드러남 크로스페이드, 폰 흡수 나선, 색종이, 시즌 도장) | 구현. 설정 "움직임 줄이기"가 모두 끄거나 페이드만 남김 |
| 뮤즈핑·디바핑 등 투명 배경 없는 사각 사진(13장)·쌍둥이 카드(3장) | 정사각 "사진 카드"/둥근 사각 그림자로 표시. **AR 월드에서 어색한지 폰에서 확인 필요** |
| 175개 내부 id(로마자) | 규칙으로 변환했고 일부는 소리와 다름(예: 빨리핑=ppalriping). 화면에 보이지 않는 내부 id 이며 **사람이 한 번 훑어봐야 함** |
| 옛 저장(1기 친구 6마리 등) | 읽을 때 옛 친구만 걷어내고 꽃잎·장식·설정은 보존 (손상 화면이 뜨지 않음) |
| 1·2단계의 보이는 방식 | 구현 |
| 3·4단계의 가짜 반짝이·그림 수수께끼·부끄핑 옮겨 가기, 5마리 파티 | **미구현** (1·2단계를 폰에서 먼저 확인한 뒤) |
| 장식 12개(정원 자리는 6칸, 나머지는 보관함) | 구현. 모으는 데 약 18판 걸림 |
| 꽃잎으로 폰 꾸미기를 사는 길 | **미구현** (시즌 완성이 유일한 길) |
| 음성 파일, BGM, 서비스 워커(오프라인), PNG 내보내기, 폰트 번들 | **미구현** |

> **AR 이 완료되었다고 말할 수 없습니다.** 이 저장소를 만든 환경에는 AR 기기가 없었습니다. 걷기 위치 안정성(어긋남 3~4cm, 끊김 0)은 사용자가 **폰 한 대, 한 방**에서 시험 페이지로 확인한 값이며 일반화할 수 없습니다.
> 특히 **AR 세션 중 작고 움직이는 친구를 손가락으로 눌러 5번 잡을 수 있는지**는 가장 먼저 확인해야 합니다 (보고서 0-1). 안 되면 화면 가운데 조준 방식으로 내립니다.
> 게임 시계가 창의 requestAnimationFrame 에만 매달리지 않도록 XR 프레임도 같은 시계를 굴리게 했지만(경과 시간은 한 번만 쌓임) 폰에서는 확인하지 못했습니다.

**음성 안내 파일은 포함되어 있지 않습니다.** 안내 문구는 항상 자막으로 표시되고, 기기에 한국어 음성이 있으면 `speechSynthesis` 로 읽어 줍니다.

## 요구 사항

- Node.js 20 이상 (개발은 Node 25, npm 11 에서 확인)
- 실제 AR 확인용: ARCore 를 지원하는 Android 폰의 Chrome, 그리고 **HTTPS 또는 localhost**

## 명령

```sh
npm install
npm run roster:gen       # teenieping_images/manifest 에서 175마리 로스터(src/content/rosterData.generated.ts) 생성
npm run assets:build     # teenieping_images/ 에서 public/assets/characters/*.webp 와 game-content.json 생성
npm run content:validate # 원본 231개 SHA-256, 생성 자산, 콘텐츠 불변식(기존 19마리 id 보호 포함) 검사
npm run dev              # 개발 서버 (predev 가 위 세 단계를 먼저 실행)
npm run typecheck
npm run test             # 단위 테스트 (Vitest)
npm run test:e2e         # 가짜 AR 위의 전체 흐름·레이아웃·장애 시나리오 (Playwright, 390×844 · 360×740). 약 1분
npm run build            # prebuild 가 자산 빌드·검증을 먼저 실행
npm run preview
```

`teenieping_images/` 는 **읽기 전용 원본**입니다. 어떤 스크립트도 수정하지 않으며, `assets:build` 는 ASCII 경로로 **복사**만 합니다
(`content:validate` 가 원본 전체의 SHA-256 을 manifest 와 대조합니다).

## 데스크톱에서 흐름만 확인하기 (가짜 AR)

데스크톱 브라우저에는 WebXR 이 없으므로, 개발 서버에서만 가짜 AR 로 숨바꼭질 전체를 눌러 볼 수 있습니다.

- `npm run dev` 후 `http://localhost:5173/?fakear=1` — 가짜 AR 로 시작 (`?fakear=deny` 는 권한 거부, `?noar=1` 은 AR 미지원)
- 개발자 콘솔에서 `__tp.fakeAr.setSurface([x,y,z])` 로 "고리가 닿은 표면"을, `__tp.fakeAr.setCamera([x,y,z])` 로 걸어 다니는 위치를 바꿉니다.
- **프로덕션 빌드에는 들어가지 않습니다** (`import.meta.env.DEV` 가지에서만 동적 import). 이 방법은 규칙과 흐름만 확인하며 실제 AR 동작을 검증하지 않습니다.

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
scripts/            로스터 생성(로마자 id)·자산 빌드·콘텐츠 검증 (Node)
src/core/           순수 TypeScript: 상태 머신, 미니게임, 난이도, 진행·보상, 저장 스키마 (UI/DOM 없음)
src/core/hunt/      숨바꼭질 규칙: 단계 표, 숨기기, 보이는 크기·탭 거리, 방향 화살표, 세션 상태기계
src/core/catch/     쥬얼스타폰 캐치 규칙: 종 세기·박자, 떠도는 붙잡기 세션, 시도 완화 (순수, 수치는 config.ts 한곳)
src/core/phoneStyle.ts  폰 꾸미기 종류·시즌 보상표·고르기/열기 규칙
src/storage/        IndexedDB 저장소(백업·단일 작성자), 메모리 대체 저장소
src/render/         캐릭터 배치 계산, 월드 렌더러(HuntRenderer: 그림자·드러남·흡수, Three.js), 그림자 실루엣(shadowTexture)
src/xr/             WebXR 세션·표면 판정·투영·월드 친구 선택·종-그림자 판정·폰 위치·추적 모니터 (Three 는 동적 import)
src/app/            GameController(논리의 단일 원천), huntFlow, 프레임 루프, React 앱
src/ui/             화면 컴포넌트
src/debug/          개발 서버 전용 가짜 AR 과 디버그 시임
tests/unit, e2e/    Vitest, Playwright
```

핵심 원칙: GameController 가 논리의 단일 원천이고 `src/core` 가 규칙을 소유합니다(렌더러·UI 는 표시만).
모든 입력은 overlay DOM 의 Pointer Events 한 경로이며, 월드의 친구는 카메라 행렬로 투영해서 고릅니다.

## 개인정보

로그인·서버·분석·광고가 없습니다. 기록은 이 기기 브라우저의 IndexedDB 에만 저장되고, 카메라 영상은 저장·전송하지 않으며 `getUserMedia` 도 호출하지 않습니다.
사이트 데이터를 지우면 기록도 사라집니다 — 보호자 설정에서 JSON 으로 내보내기/가져오기를 할 수 있습니다.

## 원작 정보에 대하여

이 게임의 정원 이야기, 부탁, 모양, 친밀도 반응은 **게임을 위해 만든 놀이 설정**이며 원작의 공식 설정이 아닙니다.
캐릭터 이름·시즌·등급은 `teenieping_images/` 의 manifest 분류를 따르며 `public/source-catalog.json` 에 원본 분류 정보를 그대로 보존합니다.

## 검증 기록

마지막으로 실행해 확인한 결과입니다 (2026-11-21).

| 명령 | 결과 |
|---|---|
| `npm run roster:gen && npm run assets:build && npm run content:validate` | roster:gen ok (175 characters, 199 appearances), assets:build ok (199 appearances), content:validate ok (231 source files verified). 다시 돌려도 생성 파일에 변화 없음 |
| `npm run typecheck` | 종료 코드 0 |
| `npm run test` | Test Files 70 passed (70) · Tests 1599 passed (1599) |
| `npm run build` | ✓ built |
| `npm run test:e2e` (390×844, 360×740) | 66 passed · 2 skipped (옛 "16종 모양을 마우스로 그려 완성" 시험 1개 × 화면 2종 — 흐름에서 빠져 건너뜀) |
| `teenieping_images/` 변경 | 0 개 |
| 프로덕션 번들의 디버그/가짜 AR 코드(`createFakeAr`·`seedFriends`·`seedDecorations`·`setFirstFriend`·`dropBellOnNearest`·`__tp`·`heartPoints`) | 0 개 파일 |

마지막으로 독립 리뷰어가 전체 브랜치를 읽고 재현해 보고한 문제(도감 상세 시트에서 못 만난 친구가 풀컬러로 보임, 겹친 그림자에서 엉뚱한 친구가 드러남 등 6건)를 모두 재현 테스트로 고쳤습니다. 남은 낮은 우선순위 항목은 `.superpowers/sdd/…/progress.md` 의 `Final:` 줄에 있습니다.

단위 테스트의 핵심 규칙(저장 검증, 시즌 보상, 낡은 입력 무시, 모션 줄이기 등)은 **일부러 코드를 망가뜨려 테스트가 실패하는지 확인**했습니다(변이 확인). 처음에 살아남은 변이는 테스트를 보강해 잡았습니다.
화면은 360×740, 390×844 에서 스크린샷을 눈으로 읽어 확인했습니다. 단, **가짜 AR 은 3D 친구를 그리지 않아서** 월드의 그림자·드러남·흡수 연출은 화면으로 본 적이 없습니다(Three 장면 그래프 시험만).

이 결과는 **가짜 AR 위에서의 규칙·흐름 검증**입니다. 실제 AR 동작은 [`docs/DEVICE_TEST_REPORT.md`](docs/DEVICE_TEST_REPORT.md) 를 폰에서 채워야 합니다.

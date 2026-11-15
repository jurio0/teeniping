# 티니핑 반짝 정원 — 꼭꼭 숨바꼭질

보호자가 방 안 여러 곳에 티니핑 5마리를 숨기면, 6살 아이가 폰을 들고 걸어 다니며 AR 로 찾는 놀이입니다.
찾으면 짧은 부탁 놀이를 하고, 그 친구가 좋아하는 모양(하트·별·꽃·구름 등 16종)의 점선을 손가락으로 따라 그려 친구가 됩니다. 5마리를 모두 찾으면 다음 판에서 아직 못 만난 친구를 찾고,
7기 티니핑 19마리를 모두 모으면 도감이 완성됩니다.

설계: [`숨바꼭질`](docs/superpowers/specs/2026-11-14-hide-and-seek-design.md) ·
[`7기 도감 + 마법 하트 그리기`](docs/superpowers/specs/2026-11-15-season7-collection-heart-draw-design.md) ·
[`따라 그릴 모양 16종 + 장식 그림 12종`](docs/superpowers/specs/2026-11-15-draw-shapes-decoration-art-design.md) ·
구현 계획: [`숨바꼭질`](docs/superpowers/plans/2026-11-14-hide-and-seek.md), [`7기 도감`](docs/superpowers/plans/2026-11-15-season7-collection-heart-draw.md) ·
부탁 놀이·캐치·저장 규칙의 출처: [`docs/티니핑_AR_캐치_게임_상세설계.md`](docs/티니핑_AR_캐치_게임_상세설계.md)

> **이 놀이는 AR 전용입니다.** AR 을 쓸 수 없는 기기에서는 "AR 이 되는 기기에서 열어 주세요" 안내가 나옵니다 (정원 꾸미기는 AR 없이 쓸 수 있습니다).
> 예전의 "친구 3명 모험"과 2D "그림 정원" 놀이 모드는 이 놀이로 **대체**되었습니다.

## 놀이 흐름

```
홈 → [처음 한 번] 보호자 확인 → 보호자가 5마리를 한 마리씩 숨김 (아이는 눈 감기)
   → 아이에게 폰을 넘김 → 걸어 다니며 찾기
        · 멀리서도 작은 반짝이로 보이고, 가까워지면(1.5m) 친구 모습으로 커짐
        · 시야 밖이면 화면 가장자리 방향 화살표와 거리 (글자 힌트는 없음)
        · 단계별 거리(3.0/2.5/2.0/1.5m) 안으로 걸어가서 눌러야 "찾았다"
   → 찾을 때마다: 부탁 놀이(선물/방울/물주기/따라 인사) → 마법 모양 그리기 → 즉시 저장
        · 친구마다 좋아하는 모양이 정해져 있다(16종, 같은 친구는 늘 같은 모양). 점선을 손가락으로 따라 그린다
        · 어디서 시작해도, 어느 방향이어도 되고, 벗어나도 지워지지 않는다(틀릴 수 없음). 모양을 가로질러 긋는 지름길로는 완성되지 않는다
        · 도와줘 1회: 빛으로 안내, 2회: 저절로 그려짐. 15초 가만히 있으면 시범
   → 5마리 완료 → 꽃잎 +1 (3판마다 장식 선택, 장식 12종) → 다음 단계 / 정원
   → 다음 판은 아직 못 만난 친구부터 (7기 19마리, 도감 N/19). 홈의 "도감"에서 확인
```

도움 버튼은 항상 있고(1회 화살표·발자국, 2회 후광), 보상은 똑같습니다. 점수·타이머·실패 화면은 없습니다.

## 현재 상태

| 영역 | 상태 |
|---|---|
| 숨기기·찾기·탭 가능 거리·이어하기·저장/복구·정원·보호자 패널 | **구현, 가짜 AR 위의 자동 테스트로 검증됨** |
| 실제 WebXR AR (표면 인식, 월드 렌더, 화살표 정확도, **AR 중 손가락으로 하트 그리기**) | **구현됨, 실기기 미검증** — [`docs/DEVICE_TEST_REPORT.md`](docs/DEVICE_TEST_REPORT.md) |
| 7기 친구 19마리(뮤즈핑·디바핑 포함)·도감 N/19·못 만난 친구부터 뽑기·새 친구 도장 | 구현, 자동 테스트로 검증됨 |
| 마법 모양 그리기 규칙(허용 반경 0.18·완성 85%·도움·시범) | 구현. **수치는 임의의 기본값이라 6살이 해 보고 조정해야 함** (`src/core/config.ts` `HEART_DRAW`) |
| 따라 그릴 모양 16종(하트·별·꽃·구름·초승달·물방울·잎사귀·집·컵케이크·왕관·보석·해님·풍선·우산·사과·물고기), 친구별 고정 | 구현. 16종 모두 같은 검사(어디서 시작/방향/손떨림/지름길 금지)를 통과. **친구↔모양 연결은 게임용 설정이며 원작 설정이 아님.** 어려운 모양(별·왕관·집의 모서리)은 아이가 해 봐야 안다 |
| 장식 12종 + 스티커 3종의 그림 | 구현. **내가 코드(인라인 SVG)로 그린 것이라 전문 일러스트가 아님** — 알아볼 수 있는지만 스크린샷으로 확인했고, 예쁜지는 직접 보고 판단해야 함 |
| 연출(등장 pop-in, 색종이, 순차 등장, 새 친구 도장) | 구현. 설정 "움직임 줄이기"가 모두 끈다 |
| 뮤즈핑·디바핑(투명 배경 없는 사각 사진) | 정사각 "사진 카드"로 표시(원본은 그대로). **AR 월드에서 사각 입간판이 어색한지 폰에서 확인 필요** |
| 옛 저장(1기 친구 6마리) | 읽을 때 옛 친구만 걷어내고 꽃잎·장식·설정은 보존 (손상 화면이 뜨지 않음) |
| 1·2단계의 보이는 방식 | 구현 |
| 3·4단계의 가짜 반짝이·그림 수수께끼·부끄핑 옮겨 가기, 5마리 파티 | **미구현** (1·2단계를 폰에서 먼저 확인한 뒤) |
| 장식 12개(정원 자리는 6칸, 나머지는 보관함) | 구현. 모으는 데 약 18판 걸림. 1~6기 친구, 자유 모험은 **미구현** (7기 19마리만 있음) |
| 음성 파일, BGM, 서비스 워커(오프라인), PNG 내보내기, 폰트 번들 | **미구현** |

> **AR 이 완료되었다고 말할 수 없습니다.** 이 저장소를 만든 환경에는 AR 기기가 없었습니다. 걷기 위치 안정성(어긋남 3~4cm, 끊김 0)은 사용자가 **폰 한 대, 한 방**에서 시험 페이지로 확인한 값이며 일반화할 수 없습니다.
> 특히 **AR 세션 중 손가락으로 하트를 그려 캐치가 끝나는지**는 가장 먼저 확인해야 합니다 (보고서 0-1).
> 게임 시계가 창의 requestAnimationFrame 에만 매달리지 않도록 XR 프레임도 같은 시계를 굴리게 했지만(경과 시간은 한 번만 쌓임) 폰에서는 확인하지 못했습니다.

**음성 안내 파일은 포함되어 있지 않습니다.** 안내 문구는 항상 자막으로 표시되고, 기기에 한국어 음성이 있으면 `speechSynthesis` 로 읽어 줍니다.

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
scripts/            자산 빌드·콘텐츠 검증 (Node)
src/core/           순수 TypeScript: 상태 머신, 미니게임, 난이도, 진행·보상, 저장 스키마 (UI/DOM 없음)
src/core/hunt/      숨바꼭질 규칙: 단계 표, 숨기기, 보이는 크기·탭 거리, 방향 화살표, 세션 상태기계
src/storage/        IndexedDB 저장소(백업·단일 작성자), 메모리 대체 저장소
src/render/         캐릭터 배치 계산, 월드 렌더러(HuntRenderer, Three.js)
src/xr/             WebXR 세션·표면 판정·투영·월드 친구 선택·추적 모니터 (Three 는 동적 import)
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

마지막으로 실행해 확인한 결과입니다 (2026-11-15).

| 명령 | 결과 |
|---|---|
| `npm run assets:build && npm run content:validate` | assets:build ok (19 appearances), content:validate ok (231 source files verified) |
| `npm run typecheck` | 종료 코드 0 |
| `npm run test` |  Test Files  52 passed (52)       Tests  1224 passed (1224)  |
| `npm run build` | ✓ built in 180ms |
| `npm run test:e2e` (390×844, 360×740) |   52 passed (1.7m)  |
| `teenieping_images/` 변경 | 0 개 |
| 프로덕션 번들의 디버그/가짜 AR 코드(`createFakeAr`·`seedFriends`·`__tp`) | 0 개 파일 |

이 결과는 **가짜 AR 위에서의 규칙·흐름 검증**입니다. 실제 AR 동작은 [`docs/DEVICE_TEST_REPORT.md`](docs/DEVICE_TEST_REPORT.md) 를 폰에서 채워야 합니다.

# 티니핑 반짝 정원 — Android Chrome WebXR 게임 상세 설계

> Claude Code 구현용 제품·게임·기술 명세 / v1.0 / 2026-11-10
>
> 대상: 만 6세 어린이 한 명과 첫 설정을 도와주는 보호자. 기본 언어 한국어, 세로형 Android 스마트폰, 집 안의 한 자리에서 하는 놀이.
>
> **핵심 경험:** 우리 집에 작은 정원이 나타난다. 숨어 있는 티니핑을 찾아 짧은 부탁을 들어주고, 하트 마법으로 캐치해 친구가 된다. 친구들은 내 정원에서 함께 논다.
>
> 이 문서는 구현 지시서다. 아래 기본값으로 구현하며, 기기별 동작과 아이의 실제 재미는 실기기·플레이테스트로 검증한다. 수치들은 검증된 발달 기준이 아니라 조정 가능한 초기 게임 디자인 값이다.

## 0. 구현자가 먼저 알아야 할 결정

| 항목 | 결정 |
|---|---|
| 제품명 | 티니핑 반짝 정원 |
| 첫 완성본 | 7개 테마 정원, 21개 이야기 모험, 42종 친구, 자유 모험, 정원 꾸미기, 도감 |
| 한 모험 | 친구 3명 × 발견 → 부탁 놀이 → 캐치 → 짧은 축하. 목표 4~6분, 강제 제한시간 없음 |
| AR 방식 | WebXR `immersive-ar` + hit-test로 작은 무대를 배치. 제공 이미지를 2.5D 입간판처럼 렌더링 |
| 조작 | 큰 물체 한 번 누르기, 두 그림 중 고르기, 짧게 누르고 있기. 걷기·던지기·그리기·음성인식 불필요 |
| 실패 | 생명·도망·수집 실패 없음. 다시 시도하거나 도움받아 같은 보상 획득 |
| 난이도 | 미니게임별 적응형 0~3단계. 동작은 쉽게, 관찰과 선택은 조금 생각하게 |
| 지속 재미 | 다른 부탁, 작은 이야기, 예고된 새 친구, 친밀도 반응, 직접 고르는 장식, 자유 놀이 |
| 호환성 | 실제 AR 가능 여부를 검사. 불가/거부/불안정 시 카메라 없는 2D 놀이로 동일 진행 유지 |
| 데이터 | 로그인·서버 없이 IndexedDB 로컬 저장. 카메라 영상 저장·업로드 안 함 |
| 기술 기본안 | Vite + TypeScript + React(DOM UI) + Three.js(WebGL/XR) + IndexedDB, 정적 HTTPS 배포 |
| 범위 제외 | 3D 캐릭터 모델 제작, 방 전체 탐색, 현실 물체 인식, 손 추적, 멀티플레이, 결제, 광고, 경쟁 순위 |

**구현 우선순위:** 실제 Android에서 안정적인 AR 한 판 → 저장/복구 → 재미 있는 1개 정원 → 7개 정원 콘텐츠 → 시각·음향 마감. 2D 데모만 만들어 AR 완성으로 표시하지 않는다. 중간 단계와 최종 v1 완료 조건은 18절에 정의한다.

## 1. 제공 자료 조사 결과와 사용 원칙

### 1.1 실제 파일 조사

기준 자료는 프로젝트 루트의 `teenieping_images/`다. 기존 폴더와 원본 파일은 수정하지 않는다.

| 파일/폴더 | 실제 내용 / 용도 |
|---|---|
| `manifest.json` | 231개 항목의 배열. 이미지 경로·이름·시즌·등급·크기·출처·분류 상태 |
| `classification_summary.json` | 전체 231개, 캐릭터·관련 등장인물 이미지 199개 집계 |
| `image_list.csv` | 전체 분류표 |
| `README.txt` | 분류 기준, 중복 이미지·공동 이미지·잠정 분류에 대한 설명 |
| `characters/` | 1~7기, 극장판, 기타 인물. 199개 파일, `name` 고유값 175개 |
| `references/` | 장면·로고 32개. 캐치 대상에 포함하지 않음 |
| `index.html` | 원본 이미지 확인용 도감. 게임 앱의 시작 화면이 아님 |

실측: manifest 전체 이미지 용량 합계 **2,646,156 bytes(약 2.52 MiB)**. 199개 캐릭터 이미지 중 96개가 200×200이다. `alpha_flag=true` 186개, `null` 13개이며, null을 불투명 확정으로 해석하지 않는다. manifest의 모든 상대 경로가 현재 디스크에 존재함을 확인했다. 175개 이름도 곧바로 175종 포획 대상이라는 뜻은 아니다. 공동 이름과 관련 인물이 섞여 있다.

### 1.2 원작 정보와 게임 창작을 분리

- 제공 데이터에서 확인되는 것은 이름·시즌·등급·분류 근거다. 모든 캐릭터의 성격·대사·좋아하는 음식·능력 설명이 들어 있지는 않다.
- 아래 정원 이야기, 부탁, 선호 모양, 효과, 친밀도 반응은 **이 게임을 위해 만든 놀이 설정**이다. 원작의 공식 설정으로 표시하지 않는다.
- `classification_status`, `classification_evidence`, `notes`를 버리지 않는다. 보호자용 자료 화면에서 확인할 수 있게 한다.
- 7기 뮤즈핑·디바핑의 잠정 분류, 2기 로열 후보생 비고 등은 원자료를 그대로 보존한다. v1 기본 캐치 풀에는 뮤즈핑·디바핑과 미분류/악역을 넣지 않는다.
- 이름 뒤 `_02` 등은 이미지 구분 번호다. 시즌이나 새 캐릭터라고 추론하지 않는다.
- 하츄핑은 한 친구 ID로 관리하고 시즌별 모습은 별도 appearance ID로 연결한다. 같은 모습의 중복 획득을 새 친구로 세지 않는다.
- `노라핑&노리핑`처럼 공동 이미지인 경우 임의로 둘로 잘라 두 캐릭터로 만들지 않는다. v1에서는 제외하고 확장 시 공동 카드로 검토한다.

### 1.3 자산 처리 규칙

1. manifest를 읽어 명시적 캐릭터 목록과 조인한다. 경로를 한글 이름으로 추측해 생성하지 않는다.
2. 이름 비교는 Unicode NFC 정규화하되, 실제 파일 접근은 디스크에서 찾은 정확한 경로를 사용한다. macOS의 분해형 파일명에 주의한다.
3. 빌드 전 자산 생성기가 ASCII 경로 `public/assets/characters/<appearanceId>.webp`로 **복사**하고 출처 매핑을 만든다. 원본 SHA-256과 생성 경로를 기록한다.
4. 검증용으로 원본을 직접 URL에 쓸 경우 `/` 단위로 경로를 분리해 각 구간을 `encodeURIComponent`한다. 파일 경로 전체의 `/`까지 인코딩하지 않는다.
5. 알파 채널 존재만으로 누끼 품질을 보장하지 않는다. 체크무늬·어두운 배경에서 테두리, 흰 사각형, 잘린 발을 확인한다.
6. alpha bounding box로 시각 크기/발 위치를 계산하되 원본 파일은 보존한다. 크롭 정보는 파생 메타데이터로 저장한다. 실제 불투명 배경이 남으면 v1에서는 의도적인 둥근 '마법 카드' 프레임으로 보여주고, 흰색 전체를 제거하는 자동 처리는 하지 않는다.
7. 캐릭터는 화면 높이 약 120~190 CSS px로 제시한다. 저해상도 이미지를 풀스크린 초상화로 늘리지 않는다. 3D 모델이 없어도 그림자·등장 동작·소품으로 공간감을 만든다.
8. 게임 실행 중 `source_image_url`에서 다운로드하지 않는다. 제공 로컬 파일만 사용한다.

## 2. 경험 목표와 재미의 구조

### 2.1 아이가 느끼게 할 것

- **발견:** “우리 집에 정말 티니핑이 왔네!” — 바닥/탁자 위에 고정된 작은 무대, 반짝이는 흔적, 살짝 보이는 친구.
- **이해:** “이 친구는 이걸 원하네.” — 글 대신 요청 그림, 간단한 음성, 한 번의 시범.
- **유능감:** “내가 도와줬어!” — 정답을 고르거나 순서를 기억한 결과가 장면에 바로 보인다.
- **관계:** “아까 만난 친구가 날 기억하네.” — 다시 만났을 때 인사와 정원 반응이 달라진다.
- **소유감:** “내 정원이야.” — 장식을 직접 선택하고 친구를 초대한다.
- **기대:** “다음에는 저 친구를 만나고 싶어.” — 다음 모험의 친구 한 명을 그림으로 예고한다.

캐치는 공격/감금 연출이 아닌 **친구 초대**다. 부탁을 마치면 티니핑이 하트를 보여주고, 열린 마법 하트로 함께 정원에 들어온다. `캐치!`의 짧고 기분 좋은 절정은 유지한다.

### 2.2 반복 구조

```text
정원에서 오늘 할 놀이 선택
  → 친구 3명의 짧은 초대 이야기
  → AR 무대 배치 또는 2D 무대
  → [발견 → 부탁 놀이 → 하트 캐치 → 친구 카드] × 3
  → 이번 모험의 장식 하나 선택
  → 내 정원에 장식 놓기 / 친구 반응 보기
  → 여기서 쉬기 또는 다음 모험 직접 선택
```

동일한 캐치 동작 앞의 **관찰·기억·도움 행동**을 바꿔 반복감을 줄인다. 캐치 자체를 매번 어렵게 만들거나 친구를 확률로 놓치게 하지 않는다. 재미의 중심은 AR 속 친구와 다양한 부탁이고, 도감은 그 결과를 기억하는 장소다.

### 2.3 동기 설계의 경계

- 연속 출석, 사라지는 보상, 일일 숙제, 체력 충전, 랜덤 뽑기, 광고 보상 없음.
- 며칠 쉬어도 친밀도·정원 상태가 떨어지지 않는다.
- 로열/레전드는 원자료의 분류일 뿐 잡기 어려움/확률/능력 우열로 연결하지 않는다.
- 친구를 획득한 뒤 자유 모험에서 다시 만날 수 있다. 전종 수집 후에도 부탁 조합과 정원 놀이를 즐길 수 있다.
- 한 판 종료 화면에서 다음 판을 자동 시작하지 않는다. `정원에서 쉬기`가 기본 주 버튼이다.

## 3. 첫 플레이와 한 판의 흐름

### 3.1 최초 진입

1. 짧은 제목, 하츄핑, 큰 `같이 놀자` 버튼. 첫 화면은 2D이며 권한 요청을 하지 않는다.
2. `우리 집에서 만나기(AR)` / `그림 정원에서 만나기` 두 그림 카드. AR 지원 검사 중에는 2D는 즉시 사용 가능.
3. 보호자가 처음 한 번 `주변이 비어 있는 자리를 골랐어요`를 누른다. AR은 제자리에서 한다는 5초 이하 그림 안내. 이후 매번 긴 동의를 반복하지 않는다.
4. `마법 정원 열기` 버튼의 사용자 입력에서 XR 세션 요청. 브라우저의 권한 설명은 보호자가 확인한다.
5. 책상/바닥 방향으로 폰을 조금 기울이면 꽃 모양 배치 표시. 첫 안내는 `빈 곳에 꽃을 놓아 줘`.
6. 유효한 배치면을 찾으면 `여기에 놓기` 큰 버튼. 기다리는 동안 카운트다운 없음.
7. 배치 후 바로 하츄핑 등장. 첫 친구는 숨지 않는다. 손가락 시범은 1회, 5초 무응답이면 재시범.
8. 첫 부탁은 하트 그림 하나 누르기. 첫 캐치는 700ms 정도 누르기, 일찍 놓아도 축적 유지.
9. 하츄핑 친구 카드와 `함께 놀자!` 음성. 다음 친구로 이어진다.

목표: 권한 처리/스캔을 제외한 실제 놀이 시작 후 30~60초 안에 첫 캐치. 최초 스캔이 15초 이상 지속되면 2D 전환을 더 눈에 띄게 제시하되 강제 전환하지 않는다.

### 3.2 기본 한 판 시간 예산

| 구간 | 목표 시간 | 내용 |
|---|---:|---|
| 시작 이야기 | 8~12초 | 한 문장, 문제 그림 1개, `시작` |
| 배치 | 5~20초 | 신규 AR 세션일 때만 |
| 친구 1 | 35~65초 | 발견·부탁·캐치·반응 |
| 친구 2 | 40~75초 | 다른 부탁 |
| 친구 3 | 45~80초 | 마무리 도움/작은 특별 연출 |
| 모험 마감 | 15~25초 | 변화한 무대와 장식 선택 |
| 정원 놀이 | 자유, 보통 30~90초 | 장식 배치와 인사 |

합계는 플레이 속도에 따라 달라진다. 빠르게 끝난 아이에게 시간을 채우려는 대기를 강요하지 않는다. 느린 아이에게 제한시간을 주지 않는다. 연속 능동 플레이 8분 시 다음 안전한 경계(현재 친구 캐치 직후)에 휴식 카드, 보호자 설정으로 5/8/12분 선택. `이 친구까지만` 또는 `정원으로` 제공, 보상을 잃지 않는다.

### 3.3 중도 종료와 재개

캐치 한 번마다 즉시 저장한다. `그만 놀기`를 누르면 AR을 종료하고 현재까지 얻은 친구와 진행을 남긴다. 재개는 미완료 친구의 발견 단계부터 시작하며 이미 완료한 친구를 다시 요구하지 않는다. 저장된 현실 좌표는 재사용하지 않고 AR 무대를 다시 놓는다.

## 4. 조작과 미니게임의 정확한 규칙

### 4.1 공통 입력 규칙

- 한 번에 행동 지시는 하나. 선택지는 기본 2개, 최고 단계에서도 3개.
- 모든 인터랙션 영역 최소 64×64 CSS px, 주요 버튼 높이 72px, 버튼 사이 12px 이상.
- 한 손으로 폰을 들고 다른 손가락으로 조작할 수 있어야 한다. 멀티터치 요구 없음.
- 대상은 누르는 동안 위치 이동을 멈춘다. `pointerdown` 후 이동 18px 이하인 `pointerup`을 탭으로 인정한다.
- 도움 버튼은 항상 존재하고 성공 보상에 불이익이 없다. 자동 도움과 수동 도움은 같은 경로로 동작한다.
- 각 요청의 진행은 올바른 행동마다 유지된다. 틀린 입력으로 완료된 부분을 리셋하지 않는다.
- '캐치 확률'은 없다. 완료 조건을 만족하면 100% 캐치한다.

### 4.2 발견 — 반짝 숨바꼭질 (`peek`)

실제 가구 뒤가 아니라 **가상 꽃·구름·선물상자 뒤**에 친구가 숨어 있다. 현실 공간을 인식해 숨었다고 표현하지 않는다.

1. 무대 중앙 부근에 소품 1~3개. 친구의 귀/몸 일부와 반짝임이 정답 소품에서 보인다.
2. 올바른 소품 탭 → 500ms 열림 → 친구 등장. 다른 소품 탭 → 꽃잎/방울 반응, 처벌 없음.
3. 5초 무응답이면 정답 소품에 반짝임. 10초면 정답 소품이 흔들리고 친구 60% 노출. 15초면 `여기 있네!` 후 친구를 드러내며 누르면 진행.
4. 소품 위치는 현재 보이는 작은 무대 안에만 배치한다. 찾기 위해 걷거나 몸을 뒤로 돌릴 필요가 없다.
5. 발견은 전 친구 공통 도입이며, 별도 보상이나 난이도 성공률 계산에는 넣지 않는다.

### 4.3 부탁 놀이 5종

모든 놀이에는 `설명 → 시범(첫 등장만) → 입력 → 작은 결과` 네 단계가 있다. 시범 중 탭은 정답/오답 통계에 넣지 않는다. 테마는 달라도 같은 식별자의 규칙은 유지한다.

| ID / 이름 | 기본 규칙 | 성공 조건 | 변화 요소 |
|---|---|---|---|
| `gift` 그림 선물 | 말풍선의 모양과 같은 선물 선택. 기본 하트/별 2개 | 요청 1~3개를 순서대로 맞춤 | 모양·테마 재질·요청 순서 |
| `bubbles` 방울 톡톡 | 캐릭터 주변의 큰 비눗방울 탭. 위험 물체/가짜 방울 없음 | 2~4개 제거 | 배치·정지/느린 이동·동시 표시 수 |
| `memory` 반짝 순서 | 2~3개 모양판 중 불이 켜지는 순서를 본 뒤 같은 순서로 탭 | 길이 1~3의 순서 완료 | 판 모양·길이·순서. 색 단독 구분 금지 |
| `bloom` 꽃 피우기 | 큰 물방울 버튼을 누르면 꽃에 물이 감 | 1~3송이의 누적 물주기 완료 | 꽃 모양·개수·동작 연출 |
| `echo` 따라 인사 | 친구가 별/하트/음표 판을 하나씩 보여주면 같은 판 탭 | 동작 1~3개 따라 하기 | 요청 모양·순서·친구 동작 |

`memory`는 전부 보여준 다음 재현, `echo`는 한 개를 보여줄 때마다 응답하는 차이다. `echo`는 박자 제한이 없는 따라하기이며 음악을 못 들어도 완료할 수 있다.

#### `gift` 세부

- 동일 모양 아이콘이 말풍선과 선택지에 나타난다. 하트/별/꽃을 기본 사전으로 사용한다.
- 요청 수는 L0/L1=1, L2=2, L3=3. 선택지 수는 L0=1, L1/L2=2, L3=3.
- 답이 항상 같은 위치에 오지 않게 seeded shuffle. 정답 테두리나 크기로 답을 미리 표시하지 않는다.
- 오답에는 `이 그림을 찾아볼까?`와 말풍선 확대 1회. 두 번째 오답이면 선택지 1개 제거, 세 번째면 정답만 남김.
- 마지막 정답 선물이 친구에게 날아가는 600ms 연출. 요청은 이 게임의 놀이 설정이다.

#### `bubbles` 세부

- L0=2개 정지·한 번에 하나, L1=3개 정지·한 번에 둘, L2=3개·최대 8 CSS px/s, L3=4개·최대 12 CSS px/s.
- 지름 L0/L1=88px, L2=80px, L3=72px. 화면 공간이 부족하면 자동으로 순차 표시한다.
- 방울이 누르기 시작한 손가락에서 도망가지 않는다. 선택 즉시 정지, 탭 완료 시 제거.
- 이동 범위는 각 생성점 ±16px. UI 위나 화면 밖으로 나가지 않는다.
- 8초간 하나도 못 누르면 모두 정지하고 가까운 방울 강조. 무효 탭 3회면 충돌 영역을 25% 확대.

#### `memory` 세부

- L0=1개 순서/2판, L1=2개 순서/2판, L2=2개 순서/3판, L3=3개 순서/3판.
- 순서 제시: 각 모양 켜짐 800ms, 사이 350ms, 끝에 500ms 쉼. 3판에는 서로 다른 모양·무늬·색을 함께 사용한다.
- 입력 대기시간 무제한. 틀리면 이미 맞힌 접두 순서는 유지하고 다음 정답만 800ms 힌트로 보여준다.
- 동일 위치 3회 연속 순서는 생성하지 않는다. 순서를 재생하는 `한 번 더 보여 줘` 버튼 제공.
- 누적 오답 2회 또는 재생 요청 2회면 남은 순서를 `echo`처럼 한 개씩 안내한다. 이 전환은 도움 성공으로 기록한다.

#### `bloom` 세부

- 꽃 수 L0/L1=1, L2=2, L3=3. 한 송이당 누적 hold 700ms. L0만 500ms.
- 중간에 떼어도 진행 유지, 250ms 이하 탭은 최소 150ms만큼 물주기 진행. 연타도 완료 가능하되 속도 경쟁은 없음.
- 꽃별로 큰 단일 버튼 하나. 여러 꽃을 동시에 누를 필요가 없다.
- 8초 무응답이면 누르는 손가락 시범. 도움 탭 시 한 번 탭으로 남은 현재 꽃 완성.

#### `echo` 세부

- L0=1동작/1선택지, L1=2동작/2선택지, L2=3동작/2선택지, L3=3동작/3선택지.
- 시범 900ms → 입력 무제한 → 맞으면 친구가 450ms 반응 → 다음 동작.
- 오답 시 시범 다시 1회. 같은 동작에 오답 2회면 정답 판이 커진다. 3회면 정답 하나만 남긴다.
- 흔들기/점프하기 같은 실제 신체 동작이나 마이크 입력을 요구하지 않는다.

### 4.4 하트 캐치 (`capture`)

1. 부탁을 마친 친구가 하트를 내밀며 `친구가 되어 줘!`.
2. 하단 96×96px 하트 버튼이 나타난다. 버튼 둘레에 3칸 꽃잎 게이지.
3. 총 900ms 누적 누르기(첫 튜토리얼 700ms). 1회 누름은 최대 900ms까지. 중간에 떼어도 감점/감소 없음.
4. 일반 탭 1회는 최소 300ms의 진행을 준다. 따라서 3회 탭으로도 완료. 실제 hold 시간과 최소 탭 진행 중 큰 값만 더해 중복 가산하지 않는다.
5. 완료 즉시 캐치 이벤트를 한 번만 확정·저장 → 700ms 하트 리본 → 800ms 친구 인사 → 카드 표시. `다음 친구` 버튼은 카드 표시와 동시에 활성화.
6. 이미 친구인 경우 `또 만나서 반가워!`와 친밀도 반응. 새 친구일 때만 `새 친구!` 배지.
7. 모든 단계에서 캐치 길이는 동일. 어려움은 부탁의 선택/기억에만 둔다.

## 5. 난이도 조절과 도움 시스템

### 5.1 난이도 정책

- 전역 레벨 하나 대신 `gift`, `bubbles`, `memory`, `bloom`, `echo`별 level 0~3을 저장한다. 시작은 L1, 첫 하츄핑만 L0.
- 새로 소개하는 놀이의 첫 encounter는 L0로 시범 후 수행, 두 번째부터 저장 level 사용. 이야기의 cap을 넘지 않는다.
- 정원 1의 cap=1, 정원 2~3 cap=2, 정원 4~7 cap=3. 뒤 정원이라고 L3로 강제하지 않는다.
- 목표 체감은 '대부분 스스로 해내고, 가끔 힌트를 보면 해낼 수 있음'. 초기 운영 목표는 독립 완료율 70~90%이지만 실제 아이에게 맞춰 조정한다.
- 미니게임을 잘해도 더 빠른 캐치, 더 작은 버튼, 줄어든 제한시간으로 보상하지 않는다.

### 5.2 자동 조정 알고리즘

`independent = errors == 0 && !hintUsed && !manualAssist && !autoAssist`.

```text
각 미니게임 종료:
  기술/추적 문제로 중단한 encounter는 난이도 통계에 넣지 않는다.
  independent이면 cleanStreak += 1, assistedStreak = 0
  그 외이면 cleanStreak = 0
  autoAssist 또는 manualAssist 또는 errors >= 2 이면 assistedStreak += 1
  그 외이면 assistedStreak = 0

  cleanStreak >= 3이고 '한 단계 바꿔볼까?' 제안을 아이가 선택하면:
      다음 동일 미니게임 level을 +1 (최대 3), streak 초기화
  제안에서 '지금처럼' 선택 시:
      level 유지, 다음 3회 완료 동안 재제안하지 않음
  assistedStreak >= 2이면:
      다음 동일 미니게임 level을 -1 (최소 0), streak 초기화

  실제 encounter level = min(저장 level, 이야기 cap)
```

첫 레벨업 제안은 해당 모험 종료 후 정원에서 한 번만. 여러 놀이가 조건 충족이면 가장 먼저 충족한 하나만 제안하고 나머지는 다음 모험 뒤 순서대로 처리한다. 이야기 cap 때문에 높은 level을 경험하지 않았다면 cap 위로 추가 상승시키지 않는다. 속도만으로 난이도를 올리지 않는다.

### 5.3 막힘 구조

- 단계별 무응답 5초: 시선 유도 1회. 10초: 다음 행동 시범. 15초: 더 쉬운 입력 제공.
- 실제 오답/도움 기준은 4절 미니게임별 규칙이 우선. 두 체계의 힌트가 겹치면 강한 단계 하나만 보여준다.
- `도와줘`를 누르면 현재 남은 행동을 정답 하나/큰 탭 하나로 바꾼다. 아이의 마지막 한 번 행동은 남긴다.
- 아무 입력이 30초 이상 없으면 게임 정지, 음성 반복 중지. 중앙 `다시 놀자`만 표시. 방치 중 자동 캐치/자동 보상 없음.
- 추적 불안정, 탭 배경화, 설명/시범/음성 재생, 보상 연출 시간은 무응답 시간과 난이도 측정에서 제외한다.
- 보호자 설정 `편안하게`는 모든 level cap=1, `자동 맞춤`은 위 기본 규칙. 자녀에게 쉬움/어려움 평가 문구를 표시하지 않는다.

## 6. 콘텐츠: 7개 정원과 21개 이야기

### 6.1 테마와 친구

정원 테마는 원본 폴더의 시즌 분류에서 착안한 **게임용 무대**다. 각 정원은 6명의 친구 A~F로 구성한다. 표의 순서는 스토리 생성 규칙에 사용하므로 고정한다. 실제 이미지 선택은 부록 A의 매핑을 따른다.

| 정원 ID | 테마 / 무대 변화 | A | B | C | D | E | F |
|---|---|---|---|---|---|---|---|
| `w1` | 하트 꽃밭 / 작은 꽃문 완성 | 하츄핑 | 차차핑 | 바로핑 | 라라핑 | 부끄핑 | 키키핑 |
| `w2` | 보석 연못 / 반짝 다리 완성 | 조아핑 | 방글핑 | 믿어핑 | 뚝딱핑 | 메모핑 | 토닥핑 |
| `w3` | 열쇠 놀이터 / 선물문 열기 | 나나핑 | 꾸래핑 | 솔찌핑 | 파티핑 | 퐁당핑 | 행운핑 |
| `w4` | 디저트 소풍 / 작은 잔칫상 | 말랑핑 | 포실핑 | 샤샤핑 | 마카핑 | 새콤핑 | 달콤핑 |
| `w5` | 별빛 정원 / 별자리 등불 | 빛나핑 | 빤짝핑 | 초롱핑 | 왕자핑 | 루루핑 | 오로라핑 |
| `w6` | 리본 궁전 / 리본 꽃문 | 아름핑 | 사뿐핑 | 뽀니핑 | 야옹핑 | 다이아나핑 | 이클립스핑 |
| `w7` | 무지개 무대 / 모두의 공연 | 라임핑 | 레몬핑 | 체리핑 | 냐냥핑 | 빠밤핑 | 아리아핑 |

### 6.2 이야기 배치 규칙

정원마다 3개 모험. 첫 모험 `A → B → C`, 두 번째 `D → E → A`, 세 번째 `B → D → F`. 모든 완료는 도움 사용 여부와 관계없이 인정한다.

- 정원 완료 전 9번의 만남으로 6종을 반드시 만난다. 미획득 캐릭터가 운 때문에 남지 않는다.
- 첫 완주 전체는 63번의 만남, 42종 친구. 미완료 모험을 다시 열어도 완료 slot은 건너뛴다.
- 다음 정원은 현재 정원의 세 모험을 모두 완료하면 열림. 각 정원 첫 모험은 앞 모험 완료 순서에 따라 해금.
- 자유 모험은 w1 첫 모험 이후 열림. 현재 해금된 정원, 이미 친구인 캐릭터만 출현한다. 이야기 캐릭터를 미리 빼앗아오지 않는다.
- 하츄핑 시즌별 모습은 해당 정원 첫 모험을 완료하면 해금. w1 모습은 최초 캐치 시 획득. 새 친구 수에는 영향 없음.
- 원작 등급과 무관하게 F는 '이 모험의 마지막 초대 손님'이다. F가 반드시 레전드여야 하는 것은 아니다.

### 6.3 모험 상세표

각 칸의 미니게임은 해당 순서 친구의 부탁이다. 장식 후보/지급은 7절 규칙을 따른다. 각 모험은 도입 한 문장과 마지막 변화 한 가지를 갖는다. 장면의 소품/모양은 테마에 맞게 바꾸되 규칙은 4절 그대로다.

| 모험 ID / 제목 | 도입 음성·자막 | 친구별 부탁 1 → 2 → 3 | 완료 시 무대 변화 |
|---|---|---|---|
| `w1-e1` 첫 친구가 왔어 | “작은 꽃밭에 친구들을 초대하자!” | A `gift`(하트) → B `bloom` → C `bubbles` | 꽃 3송이와 작은 길 등장 |
| `w1-e2` 수줍은 인사 | “꽃 뒤에 누가 숨어 있을까?” | D `echo` → E `gift`(꽃) → A `bloom` | 꽃길에 리본 묶임 |
| `w1-e3` 꽃문을 열자 | “친구들이 지나갈 꽃문을 꾸미자!” | B `bloom` → D `echo` → F `bubbles` | 꽃문 열리고 6명 사진 카드 |
| `w2-e1` 반짝 돌멩이 | “연못에 예쁜 보석을 놓아 주자!” | A `gift`(별 보석) → B `bubbles` → C `memory` | 보석 발판 3개 |
| `w2-e2` 다리를 잇자 | “반짝 다리의 빈 곳을 채워 줄래?” | D `gift` → E `memory` → A `echo` | 다리 아치 등장 |
| `w2-e3` 다정한 다리 | “모두가 건널 다리를 밝혀 주자!” | B `bubbles` → D `memory` → F `bloom` | 다리에 꽃등 켜짐 |
| `w3-e1` 어떤 열쇠일까 | “그림이 같은 열쇠를 찾아보자!” | A `gift` → B `memory` → C `bubbles` | 열쇠 받침 3개 |
| `w3-e2` 선물의 준비 | “친구들과 작은 파티를 준비하자!” | D `echo` → E `bubbles` → A `gift` | 선물문에 색 리본 |
| `w3-e3` 두근두근 선물문 | “반짝 순서대로 문을 깨워 보자!” | B `memory` → D `echo` → F `gift` | 문 열림, 꽃가루 소량 |
| `w4-e1` 소풍 바구니 | “소풍에 가져갈 그림 간식을 골라 줘!” | A `gift` → B `bloom` → C `echo` | 작은 바구니와 돗자리 |
| `w4-e2` 방울 속 간식 | “간식에 붙은 비눗방울을 톡톡!” | D `bubbles` → E `gift` → A `memory` | 테이블과 접시 |
| `w4-e3` 같이 나눠 먹자 | “친구들의 자리를 예쁘게 꾸며 주자!” | B `bloom` → D `memory` → F `echo` | 완성된 잔칫상, 인사 |
| `w5-e1` 잃어버린 별빛 | “작은 별등을 하나씩 깨워 보자!” | A `bubbles` → B `memory` → C `gift` | 별등 3개 |
| `w5-e2` 별에게 인사 | “반짝이는 친구의 인사를 따라 해 보자!” | D `echo` → E `gift` → A `bloom` | 별빛 길 연결 |
| `w5-e3` 오로라의 초대 | “모은 별빛으로 정원을 밝혀 주자!” | B `memory` → D `bubbles` → F `echo` | 연한 오로라 리본 2초 |
| `w6-e1` 리본 꽃씨 | “궁전 앞에 리본 꽃을 심어 주자!” | A `bloom` → B `gift` → C `echo` | 꽃받침 등장 |
| `w6-e2` 궁전의 손님 | “손님에게 어울리는 그림 선물을 주자!” | D `gift` → E `memory` → A `bubbles` | 작은 의자와 리본 |
| `w6-e3` 함께 여는 문 | “친구들과 꽃문을 활짝 열어 보자!” | B `echo` → D `bloom` → F `memory` | 리본 꽃문 개방 |
| `w7-e1` 공연 준비 | “무대에 작은 반짝이를 달아 주자!” | A `gift` → B `bubbles` → C `bloom` | 작은 무대와 커튼 |
| `w7-e2` 즐거운 연습 | “친구가 보여주는 인사를 따라 해 보자!” | D `echo` → E `memory` → A `gift` | 무대 별 장식 켜짐 |
| `w7-e3` 우리의 반짝 축제 | “모두 함께 마지막 인사를 해 보자!” | B `bubbles` → D `memory` → F `echo` | 6명 공연·전체 정원 기념 카드 |

테마 연출은 최대 3초. 6명 동시 표시가 필요한 축하는 AR 종료 후 2D 카드로 처리한다. AR에서 작은 캐릭터 6명을 한꺼번에 움직여 프레임과 집중을 떨어뜨리지 않는다.

### 6.4 자유 모험 생성

자유 모험도 3명·3부탁이다. 세션 seed는 시작 시 생성·저장하여 재개 시 바뀌지 않는다. 이야기 진행에는 영향 없다.

```text
입력: 선택 정원, 친구 소유 목록, 최근 6 encounter, favoriteId, RNG seed
후보 = 선택 정원의 이미 친구인 캐릭터
후보가 3명 이상이므로 중복 없이 3명 선택
  좋아하는 친구가 후보이고 최근 2 encounter에 없으면 1번 자리에 우선 배치
  나머지 가중치 = 1 + 최근 6 encounter에 없으면 2 + 친밀도 3 미만이면 1
부탁 선택:
  각 친구 기본 부탁(부록 A) 또는 허용 대체 부탁에서 선택
  한 모험에서 동일 부탁 ID를 중복 사용하지 않음
  직전 encounter와 같은 부탁 금지
  최소 1개는 gift/bubbles/bloom 중 하나
  memory는 최대 1개
  새로 배울 규칙은 한 모험에서 최대 1개
조건 충돌 시 최근 부탁 회피만 완화 → 그래도 충돌하면 기본 세트 gift/bubbles/echo
```

완료한 이야기를 다시 보기로 플레이할 때는 해당 고정 순서·부탁을 그대로 사용한다. 신규 장식 보상 대신 자유 모험 보상 규칙을 적용한다. 이야기 완료 보상을 중복 지급하지 않는다.

## 7. 수집, 친밀도, 장식과 정원 놀이

### 7.1 도감

- v1 친구 42종만 보여준다. 199개 이미지 전체를 빈 실루엣으로 늘어놓지 않는다.
- 기본은 `내 친구`와 `다음에 만날 친구`. 시즌/등급은 상세 카드의 보조 정보, 읽기 능력에 의존하는 메뉴 금지.
- 카드에는 캐릭터 그림, 이름, 이름 읽어주기, 친밀도 꽃 3개, 정원 초대 버튼.
- 미획득 친구는 흐릿한 그림과 등장 정원만 보여주며 '놓쳤어요' 같은 표현 없음.
- 이미지 로딩 실패 시 이름과 하트 카드 대체. 친구 획득 자체를 취소하지 않는다.

### 7.2 친밀도

`friendshipPoints`: 최초 캐치 포함 서로 다른 encounter를 완료할 때 +1. 한 encounter 중복 이벤트는 무시한다. 최대 6점, 감소 없음.

| 포인트 | 표시 | 정원에서 해금되는 반응 |
|---:|---|---|
| 1 | 꽃 1개 | 탭하면 인사 |
| 3 | 꽃 2개 | 인사 뒤 해당 테마 소품 작은 반응 |
| 6 | 꽃 3개 | 1.5초 축하 춤·반짝 배지 |

친밀도는 플레이 성능이나 수집 확률을 바꾸지 않는다. 친구를 만날 이유가 되지만 특정 친구를 반복해야 다음 정원이 열리는 조건은 없다. 정원에서 그냥 탭하는 것은 점수를 올리지 않으며 제한 없이 반응만 즐길 수 있다.

### 7.3 장식 보상

각 정원은 장식 6개를 가진다. 3개 이야기를 처음 완료할 때마다 아직 없는 2개를 후보로 보여주고 하나를 선택한다. 고르지 않은 것은 사라지지 않는다.

| 정원 | 장식 ID suffix 1~6 (prefix는 정원 ID) |
|---|---|
| w1 | `flower-pot` 꽃화분, `heart-bench` 하트벤치, `ribbon-tree` 리본나무, `petal-lamp` 꽃잎등, `tiny-gate` 작은문, `picnic-mat` 돗자리 |
| w2 | `gem-lamp` 보석등, `pond` 연못, `crystal-seat` 수정의자, `pebble-path` 돌길, `fountain` 작은분수, `gem-arch` 보석아치 |
| w3 | `key-tree` 열쇠나무, `gift-box` 선물상자, `ribbon-post` 리본기둥, `swing` 그네, `toy-door` 작은문, `pinwheel` 바람개비 |
| w4 | `cake-table` 케이크상, `macaron-seat` 마카롱의자, `cookie-house` 쿠키집, `candy-lamp` 사탕등, `tea-set` 찻잔세트, `picnic-basket` 바구니 |
| w5 | `star-lamp` 별등, `moon-seat` 달의자, `comet` 꼬리별, `cloud-bed` 구름침대, `star-tree` 별나무, `aurora-ribbon` 오로라리본 |
| w6 | `ribbon-arch` 리본아치, `crown-seat` 왕관의자, `flower-stair` 꽃계단, `pearl-lamp` 진주등, `bow-tree` 나비매듭나무, `mini-castle` 작은궁전 |
| w7 | `mini-stage` 작은무대, `note-lamp` 음표등, `rainbow-gate` 무지개문, `curtain` 커튼, `star-mic` 별마이크, `flower-speaker` 꽃스피커 |

후보 알고리즘: 해당 정원의 미소유 장식 목록을 고정 ID 순서로 순회해 아직 제시하지 않은 것을 우선 2개 선택. 둘 다 보여준 적 있으면 가장 오래전에 제시한 순. 마지막 하나만 남으면 한 후보. 모든 장식이 있으면 축하 스티커 선택만 제공.

자유 모험 또는 이야기 재플레이를 완료하면 **공통 꽃잎 1개**를 얻는다. 꽃잎 지급만 있는 모험은 장식 두 개 선택 화면을 띄우지 않고 `꽃잎 하나를 받았어` 결과 뒤 정원으로 간다. 3개가 모이면 **현재 해금된 정원의 미소유 장식 중 원하는 하나**를 직접 고른다. 무작위가 아니다. 꽃잎이 3개 이상이면 결과/정원 화면에 `장식 고르기`를 표시한다. 아이가 누를 때 현재 고를 수 있는 전체 장식 ID를 후보로 가진 `petal-redemption` pendingReward를 만든다. 꽃잎은 소비 승인 시 정확히 3개 차감, 자동 소비 없음. 이 선택 화면은 2개 후보인 이야기 보상과 달리 2열 목록이다. 나중에 고르기를 선택하면 pendingReward를 해제하고 꽃잎을 유지한다. 모든 장식을 얻으면 꽃잎은 3개까지만 유지하고 대신 기념 스티커를 고른다. 스티커는 별/하트/꽃 3종의 꾸미기 선택이며 신규 수집 카운트에 포함하지 않는다.

### 7.4 내 정원

AR 놀이 이후 휴대폰을 내려놓고도 할 수 있는 **2D 디오라마 편집 화면**을 기본으로 한다.

- 정원 배경은 해금한 7종 중 선택 가능. 장식은 어떤 테마끼리도 섞을 수 있다.
- 장식 배치 슬롯 6개, 친구 자리 3개. 자유 드래그 대신 `물건 선택 → 빛나는 자리 누르기`로 배치.
- 이미 찬 자리를 누르면 기존 물건을 보관함으로 돌리고 교체. 아이템 삭제/소멸 없음.
- 선택 중 빈 배경 탭 또는 뒤로 버튼은 취소. `되돌리기` 1단계 제공.
- 친구 탭 → 친밀도별 반응. 인접한 두 친구의 반응을 3초 이내 탭하면 두 친구가 같이 1초 흔들리는 작은 발견 요소. 점수 없음.
- `정원 보기`로 편집 UI를 숨겨 감상. `우리 집에 놓기` 선택 시 현재 배치의 저사양 AR 미리보기(친구 최대 3, 장식 6)를 사용한다. 이 미리보기는 출시 후 확장 항목이며 v1 필수는 2D 정원이다.
- 사진 기능은 v1에서 가상 정원만 PNG로 내보내기. XR 카메라 화면을 canvas 스크린샷으로 얻을 수 있다고 가정하지 않는다.

## 8. 화면 설계와 시각·음향 방향

### 8.1 디자인 언어

**컨셉:** 크림색 그림책 + 분홍 하트 + 민트 잎 + 반짝이는 작은 장난감. 캐릭터는 제공 이미지를 중심으로, UI는 둥글고 단순하게 제작한다. 모든 배경을 분홍색으로 채워 캐릭터가 묻히게 하지 않는다.

| 토큰 | 값 / 사용 |
|---|---|
| `cream` | `#FFF8EE` 기본 배경 |
| `pink` | `#F58AB5` 장식/하트 면 |
| `pinkDeep` | `#AC315D` 버튼 글자·선택 강조 |
| `mint` | `#BDEAD5` 보조 패널 |
| `lavender` | `#DAD0F6` 마법 요소 |
| `yellow` | `#FFE49A` 보상 강조 |
| `ink` | `#49354F` 본문/버튼 글자 |
| `surface` | `#FFFFFF` 카드; AR HUD는 흰색 94% 불투명 |
| 모서리 | 카드 24px, 버튼 22px, 원형 버튼 50% |
| 그림자 | `0 6px 0 rgba(109,70,95,.14)` 장난감 같은 얕은 그림자 |
| 간격 | 8px 단위, 주요 화면 좌우 20px |
| 글자 | 로컬 배포 한국어 sans-serif. 제목 28~32px, 지시 22~24px, 버튼 20~22px, 보조 16px |

작은 흰 글자를 연한 분홍 위에 놓지 않는다. 중요한 글자는 짙은 ink, 주요 대비는 실제 렌더 후 검사한다. 색깔뿐 아니라 모양·아이콘·이름으로 구분한다. 시스템 이모지를 최종 UI 아이콘으로 쓰지 않고 일관된 SVG 하트/꽃/별/음표를 만든다.

### 8.2 화면 목록

| 화면 | 중심 콘텐츠 | 주 행동 | 보조 행동 |
|---|---|---|---|
| 홈/내 정원 | 친구 1~3명과 내 장식 | `모험 가자` | 도감, 꾸미기, 보호자 |
| 모험 선택 | 지금 이야기 큰 카드 1개 | `시작` | 정원 선택, 자유 모험 |
| 모드 선택 | 집/그림정원 두 그림 | 선택 모드 시작 | 뒤로 |
| AR 배치 | 꽃 모양 배치 표시 | `여기에 놓기` | 그림 정원으로, 나가기 |
| 발견 | 가상 소품과 일부 드러난 친구 | 소품 탭 | 도움, 쉬기 |
| 부탁 | 친구 + 요청 그림 + 큰 선택지 | 해당 입력 | 다시 듣기, 도움 |
| 캐치 | 친구와 하트 게이지 | 하트 누르기 | 쉬기 |
| 친구 카드 | 초상, 이름, 인사 | `다음 친구` | 다시 듣기 |
| 모험 완료 | 완성된 장면, 친구 3명 카드 | 첫 이야기 `선물 고르기`, 자유/재플레이 `정원으로` | 꽃잎 3개면 `장식 고르기` |
| 선물 선택 | 장식 두 개 | 탭 후 `이걸로 할래` | 비교 선택 변경 |
| 도감 | 2열 큰 카드 | 친구 상세 | 정원 필터 |
| 보호자 | 소리/난이도/저장/기기 상태 | 설정 저장 | 닫기 |

아동 화면에 앱 버전, FPS, XR 세션 상태, JSON 오류 등을 노출하지 않는다. 기술 정보는 보호자 진입 후 상세 상태에만 표시한다.

### 8.3 AR 화면 배치 (390×844 CSS px 기준)

```text
┌─────────────────────────────┐
│ [쉬기]    꽃 ● ● ○    [소리] │ 상단 안전영역 + 16px
│      “같은 별을 골라 줘”     │ 최대 2줄 지시 / 다시 듣기
│                             │
│       현실 카메라 배경        │
│        가상 꽃 / 친구         │ 인터랙션 중심: 높이 30~65%
│            ✧                │
│                             │
│   [ 별 선물 ]   [ 하트 선물 ] │ 선택지 영역: 높이 68~86%
│                [도와줘]      │ 바닥 안전영역 + 16px
└─────────────────────────────┘
```

상단의 꽃 3개는 '이번 모험의 친구 3명' 진행만 나타낸다. 점수·타이머·체력바 없음. 캐치 화면에서는 선물 선택지 자리에 큰 하트 버튼 1개. 기기 높이 부족 시 지시 영역을 줄이고 캐릭터 위치를 재계산하되 터치 목표 크기는 유지한다. `env(safe-area-inset-*)`, `100dvh`, 화면 회전 이벤트를 반영한다. 가로 회전을 막는 API에 의존하지 않고 가로에서도 조작이 가능하게 재배치한다.

### 8.4 애니메이션

- idle: 2.8초 주기 위아래 4px, 회전 ±2도. 발 그림자는 고정.
- 발견: 450ms 뒤로 살짝 기울었다 1.08배로 등장, 250ms 안정.
- 정답: 150ms 눌림 → 300ms 원위치, 해당 소품 변화.
- 오답: 빨간 X/경고음/큰 흔들기 없음. 정답 요청 그림이 1.08배로 강조.
- 캐치: 하트 리본 700ms, 파티클 최대 24개. 화면 플래시/카메라 흔들기 없음.
- 모션 줄이기: idle/회전/이동 파티클 제거, 150ms 페이드로 대체. 진행 규칙은 동일.
- 캐릭터 표정을 새로 그릴 필요 없음. 제공 한 장 이미지에 위치·크기·소품·말풍선으로 생기를 준다.

### 8.5 음향·읽기 접근성

v1 최종 배포에는 직접 준비한 짧은 한국어 안내 파일을 로컬로 포함한다. 원작 성우/대사를 흉내 내는 것을 요구하지 않는다. 음성 자산을 아직 준비하지 못한 개발 단계에서는 `speechSynthesis`의 한국어 음성을 선택적으로 쓰되, 설치된 음성이 없거나 재생 실패해도 시범·아이콘·자막으로 전체 진행 가능해야 한다.

| cue ID | 한국어 문구 |
|---|---|
| `start` | “티니핑 친구들을 만나러 가자!” |
| `place` | “빈 곳에 꽃을 놓아 줘.” |
| `peek` | “반짝이는 곳을 눌러 볼까?” |
| `gift` | “같은 그림을 골라 줘.” |
| `bubbles` | “방울을 톡톡 눌러 줘.” |
| `memory` | “반짝이는 순서를 보고 눌러 줘.” |
| `bloom` | “물방울을 꾹 눌러 줘.” |
| `echo` | “친구와 같은 그림을 눌러 줘.” |
| `capture` | “하트를 눌러 친구가 되자!” |
| `success` | “도와줘서 고마워!” |
| `hint` | “같이 해 볼까?” |
| `pauseTracking` | “친구가 잘 보이게 잠깐 기다려 줘.” |
| `rest` | “친구들과 정원에서 쉴까?” |

추가 음성: 21개 도입 문장(6절), 42개 이름(부록 A), `새 친구야`, `또 만나서 반가워`, `정원으로 돌아가자`. 이름 발음은 보호자가 검수한다. `audio-manifest.json`에 cue별 파일·자막·예상 길이 기록. 음성 제공 여부를 README에 명확히 표시한다.

효과음은 단순 합성 팝/종/물소리로도 충분하다. BGM은 짧은 잔잔한 자체 루프 1개 또는 무음, 원작 음원은 필요하지 않다. 기본 BGM 0.18, 효과 0.35, 음성 0.8의 상대 게인. 음성 중 BGM 50% duck, 동시 음성 1개. 화면 전환 시 낡은 음성 취소. 안내를 읽는 동안 입력은 가능하되 정답 입력 시 음성을 중단한다. 사용자가 첫 시작 버튼을 누를 때 AudioContext를 활성화한다.

## 9. WebXR 구현 명세

### 9.1 지원 조건과 기능 선택

Android Chrome의 AR은 지원 기기/AR 런타임과 보안 컨텍스트 조건에 영향을 받는다. Chrome이라는 이름만 보고 가능하다고 판단하지 않는다. HTTPS에서 실행하고 런타임 검사를 한다. 개발 중 PC의 HTTP LAN 주소를 폰으로 여는 방식은 적절하지 않으며, 신뢰 가능한 HTTPS 또는 Android Chrome의 localhost 포트 포워딩을 사용한다. [Google WebXR requirements](https://developers.google.com/ar/develop/webxr/requirements)

| 기능 | v1 결정 |
|---|---|
| `immersive-ar` | 실제 AR 경로에 필수 |
| `hit-test` | 무대 배치에 필수 |
| `dom-overlay` | 큰 HTML 터치 UI를 위해 AR 경로에 필수 |
| `local` reference space | 렌더링 좌표 기준. 바닥 높이를 0이라고 가정하지 않음 |
| `viewer` reference space | 화면 중앙 hit-test ray의 기준 |
| anchors / plane detection / depth | v1 의존하지 않음 |
| 손 추적·이미지 추적·geolocation | 사용하지 않음 |
| `getUserMedia` | 별도로 호출하지 않음. XR과 카메라를 동시에 열지 않음 |
| Raw Camera Access | 사용하지 않음 |

DOM Overlay는 immersive 세션에 DOM UI를 겹치는 기능이다. 지원 실패 시 보이지 않는 UI로 게임을 계속하지 않고 세션을 정리한 뒤 2D 경로를 제시한다. 중복 XR select 입력은 `beforexrselect` 취소로 막는다. [WebXR DOM Overlays](https://immersive-web.github.io/dom-overlays/)

### 9.2 세션 시작 의사코드

아래 코드는 핵심 순서 예시이며 수명주기·오류 처리는 이어지는 요구사항을 함께 구현한다. 실제 버전의 타입과 API는 구현 시 공식 문서로 재확인하고 lockfile에 고정한다.

```ts
// 페이지 진입 때 검사. 실패하면 false로 저장하고 2D는 항상 허용.
const supported = window.isSecureContext && !!navigator.xr &&
  await navigator.xr.isSessionSupported('immersive-ar').catch(() => false);

// overlayRoot/renderer/필수 텍스처는 버튼을 활성화하기 전에 준비.
// 사용자 제스처를 잃지 않도록 requestSession 앞에 비동기 로딩을 넣지 않는다.
function onStartARClick() {
  if (starting || activeSession) return;
  starting = true;
  void audio.resumeFromGesture();
  const pendingSession = navigator.xr!.requestSession('immersive-ar', {
    requiredFeatures: ['hit-test', 'dom-overlay'],
    domOverlay: { root: overlayRoot },
  });
  void attachSessionOrShowFallback(pendingSession);
}

async function attachSessionOrShowFallback(pending: Promise<XRSession>) {
  let session: XRSession | undefined;
  try {
    session = await pending;
    activeSession = session;
    session.addEventListener('end', onSessionEnd, { once: true });
    if (!session.domOverlayState) throw new Error('overlay-unavailable');
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local');
    await renderer.xr.setSession(session);
    localSpace = renderer.xr.getReferenceSpace();
    if (!localSpace) throw new Error('reference-space-unavailable');
    const viewerSpace = await session.requestReferenceSpace('viewer');
    hitSource = await session.requestHitTestSource!({ space: viewerSpace });
    if (!hitSource) throw new Error('hit-source-unavailable');
    // hit pose와 scene 렌더링에 같은 localSpace를 사용한다.
    renderer.setAnimationLoop(onFrame);
    dispatch({ type: 'XR_READY' });
  } catch (error) {
    if (session) await session.end().catch(() => {});
    cleanupSessionResources();
    showFallbackChoice(error); // 자동 재권한 요청하지 않음
  } finally {
    starting = false;
  }
}
```

코드 주석의 의미: **hit-test pose와 장면 렌더링은 반드시 같은 localSpace를 사용한다.** `session.end()`가 콜백과 예외 처리 양쪽에서 정리를 유발해도 안전하도록 cleanup은 멱등적으로 작성한다. 지원 검사 통과는 권한 허용이나 필요한 feature 지원의 보장이 아니다.

### 9.3 배치 알고리즘

Hit-test는 광선과 현실 공간 표면의 교점을 구하는 용도로 사용한다. 현실 가구의 이름이나 안전성, 완전한 표면 범위를 제공한다고 가정하지 않는다. [WebXR Hit Test Module](https://immersive-web.github.io/hit-test/)

1. 각 XR frame에서 `frame.getViewerPose(localSpace)`와 `frame.getHitTestResults(hitSource)`를 확인한다. 결과가 없으면 배치 버튼 비활성.
2. 각 hit의 `getPose(localSpace)`로 matrix를 구한다. 로컬 +Y 축의 월드 방향과 월드 up의 내적이 `cos(20°)` 이상인 표면을 우선 채택한다. 벽면은 제외한다.
3. 카메라와 후보점 거리 0.6~1.5m 이내. 스마트폰/앉은 위치에 맞춰 보호자가 탁자 또는 바닥을 골라 준다. 이 검사는 안전한 빈 공간 여부를 보장하지 않는다.
4. 최근 400ms 동안 후보점 위치 편차 5cm 이하, 법선 변화 10도 이하일 때 안정 후보. 표시만 지수평활하고 실제 확정 transform은 최근 안정 후보를 사용한다.
5. 꽃 표시의 크기는 무대 지름 0.45m. 단일 hit 결과로 전체 원이 표면에 들어간다고 추정하지 않는다. 보호자가 빈 영역임을 확인하는 배치 안내를 유지한다.
6. `여기에 놓기`를 누르면 해당 위치와 카메라를 향한 yaw를 저장하고 `stageRoot` 배치. 법선의 미세 기울기는 무시해 무대 up을 월드 Y로 둔다.
7. 배치 후 hit-test 결과로 무대를 매 프레임 이동시키지 않는다. 결과가 나중에 없어져도 이미 배치한 무대는 유지한다. 원하면 `다시 놓기`로 배치 상태에 돌아간다.
8. 배치가 8초 걸리면 “무늬가 있는 밝은 바닥이나 탁자를 비춰 줘”를 보호자 보조 안내로 표시. 15초 이후 `그림 정원에서 계속`을 강조, 무한 대기만 남기지 않는다.

### 9.4 좌표와 캐릭터 렌더링

- `stageRoot`는 실제 공간에 고정. 카메라 자식으로 넣지 않는다.
- 무대 지름 0.45m, 주요 상호작용 캐릭터 한 명, 보조 친구 최대 한 명, 소품 최대 6개.
- 캐릭터 기준 높이 0.18m(필요 시 0.16~0.24m). 지면에서 0.01m 띄운 발 그림자. 중앙에서 좌우 이동은 ±0.10m 내.
- 캐릭터 PlaneGeometry는 원본 종횡비를 보존. bottom-center pivot, 이미지 alpha bbox/발 기준으로 정렬. `MeshBasicMaterial`로 안정적 색 유지, sRGB 텍스처, 투명도·depthWrite 설정으로 정렬 문제 점검.
- yaw만 카메라 쪽으로 향하는 billboard를 기본. 카메라 pitch를 그대로 복사해 누운 캐릭터가 되지 않게 한다. 화면상 얼굴이 잘 안 보이면 최대 ±12도 pitch 보정.
- 그림자는 단순 반투명 타원. 실제 그림자/실시간 광원/포스트프로세싱 의존 없음.
- virtual 소품과 캐릭터의 숨바꼭질은 자체 depth/order로 구현한다. 현실 가구에 가려지는 기능은 약속하지 않는다.
- 화면에서 친구가 너무 작으면 '가까이 가'가 아니라 캐릭터/무대를 제한 범위에서 키우거나 `가운데로 부르기`를 제시한다.
- `가운데로 부르기`는 현재 진행을 보존한 채 재배치 모드로 전환한다. 카메라 앞 허공에 몰래 순간이동시켜 공간 고정처럼 보이게 하지 않는다.

### 9.5 입력 경로 — 한 가지 방식으로 통일

v1 AR은 DOM Overlay를 필수로 요구하므로 **모든 게임 입력을 overlay의 Pointer Events로 처리**한다. XR `select` 입력을 동시에 사용하지 않는다. overlay 루트의 `beforexrselect`에서 `preventDefault()`를 호출해 이중 입력을 막는다.

- HUD 버튼은 일반 DOM 버튼. 무대 입력은 투명한 `stage-input-layer`의 좌표를 받아 처리한다.
- 해당 frame의 `getViewerPose(localSpace).views[0]`에서 projectionMatrix와 transform.inverse.matrix를 읽어 캐릭터와 소품의 모서리를 화면 좌표로 투영한다. 렌더러가 이전 frame에 갱신한 카메라 행렬을 읽어 UI가 한 프레임 늦게 따라오지 않도록 한다. 일반 perspective camera의 고정 FOV를 가정하지 않는다.
- v1은 단안 handheld AR만 타깃. 화면 좌표는 overlay의 실제 bounding rect 기준 CSS px이며 devicePixelRatio를 다시 곱하지 않는다.
- 월드 물체의 투영 bounds를 최소 64×64px로 확장해 탭 검사. 뒤에 있는 대상/clip 밖 대상은 제거하고, 겹치면 화면 중심거리 및 앞쪽 z 기준으로 하나만 선택한다.
- 투영 대상이 HUD/선택지에 가려지는 경우 상호작용 후보에서 제외하고 소품 배치를 조정한다. 큰 투명 전체 화면 버튼으로 HUD까지 먹지 않는다.
- 방울·선택지처럼 정밀 터치가 필요한 요소는 캐릭터의 투영 위치에 연결된 DOM 요소로 그린다. DOM 표시 위치와 충돌 영역이 같아야 한다.
- `pointercancel`, `lostpointercapture`, 탭 숨김, XR pause에서 누르기 상태를 해제. 완료 전까지 쌓인 hold만 보존하며 보이지 않는 동안 누르기가 누적되지 않는다.
- pause/배치/보상 상태에서 남은 pointerup이 다음 게임의 탭으로 전달되지 않도록 inputEpoch를 변경한다.

### 9.6 프레임 루프와 추적 중단

Three.js의 `renderer.setAnimationLoop`를 사용하며 XR 카메라와 reference space는 WebXRManager의 실제 값을 따른다. [Three.js WebXRManager](https://threejs.org/docs/pages/WebXRManager.html), [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html)

`onFrame(time, frame)` 순서: 세션 상태 검사 → viewer pose 확인 → 배치 hit-test(배치 중만) → game clock 진행 가능 판정 → scene animation → projection/UI 위치 동기화 → 렌더. React 전체 state를 매 프레임 갱신하지 않고 scene/UI transform을 필요한 곳에서 직접 갱신한다.

- `frame.getViewerPose()`가 null이면 즉시 입력/게임 시간을 정지. 500ms 지속되면 안내 표시. WebXR 표준에 없는 범용 `trackingstate` 이벤트를 지어내지 않는다.
- 세션 `visibilityState !== 'visible'`, document hidden, 운영체제 중단은 즉시 pause.
- 유효 pose가 500ms 안정적으로 돌아오면 `계속 놀자` 버튼으로 재개. 갑자기 캐치나 보상이 자동 실행되지 않는다.
- reference space `reset` 또는 눈에 띄는 큰 pose 불연속은 안전한 재배치 경로로 보낸다. 불연속 초기 기준: 1 frame에서 이동 0.5m 초과; 실제 기기에서 튜닝.
- 중단 10초 이후에는 `다시 놓기` / `그림 정원으로` / `그만 놀기`를 함께 제시한다.
- AR에서 2D로 바꿀 때 session 종료 완료를 기다린 뒤 동일 logical encounter를 렌더링. 모델 상태는 유지, 무대 좌표만 새로 구성.
- OS가 XR을 강제 종료하면 현재 상태 저장 후 홈에 `이어서 놀기`. 자동으로 세션을 다시 요청하지 않는다.

### 9.7 정리와 회복

세션 종료 시 hit-test source cancel, 이벤트 listener 제거, hold 해제, frame loop 전환, XR 전용 material/geometry 해제, 오디오 중단. 공유 텍스처는 참조 카운트/LRU로 유지하되 메모리 예산 내에서만 유지한다. 사용자 종료·시스템 종료·예외 정리 경로는 동일한 함수를 쓴다.

WebGL context lost 시 default 복원을 허용하고 게임 pause. 복원되면 scene을 저장된 논리 상태로 재생성하되 WebXR 재진입은 사용자 버튼으로 진행한다. 복원이 실패하면 저장된 모험을 2D에서 재개할 수 있게 한다.

## 10. 2D 대체 모드

- 이름: `그림 정원`. AR 불가를 실패 화면으로 만들지 않는다.
- 카메라 접근 없이 가상 정원 배경과 동일 캐릭터를 표시한다. 단순 카메라 배경 합성을 AR로 가장하지 않는다.
- 동일 `GameCore`, 미니게임, seed, 저장, 보상, 친구/장식 진행을 사용한다. renderer adapter만 다르다.
- 발견 대상은 한 화면 안에 배치, 터치는 AR과 같은 Pointer Events action을 보낸다.
- AR → 2D 전환 시 완료된 미니게임/캐치 진행을 유지한다. 새로고침을 거친 재개는 미완료 친구의 발견부터다.
- 데스크톱 개발/자동화 테스트도 이 모드 사용. 마우스 클릭과 키보드 Tab/Enter로 전체 완료 가능.
- 미지원 기기 안내: “여기서는 그림 정원에서 만날 수 있어!” 보호자 상세에만 `HTTPS`, `ARCore`, 권한 상태의 가능한 원인을 보여준다. API 오류만으로 ARCore 설치 여부를 확정하지 않는다.

## 11. 상태 머신과 모듈 구조

### 11.1 앱 상태

```text
BOOT → HOME → ADVENTURE_SELECT → MODE_SELECT
  MODE_SELECT → AR_REQUEST → AR_PLACEMENT → INTRO
  MODE_SELECT → TWO_D_READY → INTRO
  INTRO → FIND → REQUEST → CAPTURE → FRIEND_CARD
  FRIEND_CARD → FIND                    (다음 친구가 남음)
  FRIEND_CARD → ADVENTURE_COMPLETE      (세 친구 완료)
  ADVENTURE_COMPLETE → REWARD_CHOICE → GARDEN (선물 선택 있음)
  ADVENTURE_COMPLETE → GARDEN                (꽃잎 지급만 있음)
  플레이 중 ↔ PAUSED                    (진행 상태 보존)
```

다음 표가 상태 전이의 기준이다.

| 현재 상태 | 이벤트 | 다음 상태 / 부작용 |
|---|---|---|
| `BOOT` | 저장/자산 검사 성공 | `HOME` |
| `HOME` | 모험 선택 | `ADVENTURE_SELECT` |
| `ADVENTURE_SELECT` | 선택 확정 | 새 run 생성 또는 저장 run 재개, `MODE_SELECT` |
| `MODE_SELECT` | AR 시작 | `AR_REQUEST` |
| `MODE_SELECT` | 2D 시작 | `TWO_D_READY` → `INTRO`(재개면 `FIND`) |
| `AR_REQUEST` | 준비 성공 | `AR_PLACEMENT` |
| `AR_REQUEST` | 실패/거부 | `MODE_SELECT`, 재시도·2D 선택 유지 |
| `AR_PLACEMENT` | 배치 확정 | `INTRO` 또는 복원된 encounter 상태 |
| `INTRO` | 시작 탭 | 첫 미완료 slot `FIND` |
| `FIND` | 친구 발견 | `REQUEST` |
| `REQUEST` | 부탁 완료 | `CAPTURE` |
| `CAPTURE` | 게이지 완료 | 원자적 저장 성공 후 `FRIEND_CARD` |
| `FRIEND_CARD` | 다음 탭 | 다음 slot `FIND`, 없으면 `ADVENTURE_COMPLETE` |
| `ADVENTURE_COMPLETE` | 마감 표시 완료 | XR 종료 후 pendingReward가 있으면 `REWARD_CHOICE`, 없으면 꽃잎 결과를 표시하고 `GARDEN` |
| `REWARD_CHOICE` | 선택 확정 | 원자적 저장 후 `GARDEN` |
| 플레이 중 | pause/추적 중단 | 이전 상태를 가진 `PAUSED` |
| `PAUSED` | 재개 | 이전 상태. AR 재배치 필요하면 `AR_PLACEMENT` 경유 |
| 어느 상태든 | 사용자 종료 | 진행 저장 → XR 종료 → `HOME` |

상태 머신은 순수 reducer + side-effect service로 구현한다. `PAUSED`는 returnState와 pauseReason을 가진 wrapper로 둔다. 기술 중단은 실패 처리하지 않는다. 이야기 보상 `REWARD_CHOICE` 미확정 상태에서는 새 모험 시작 대신 미수령 선물을 먼저 이어서 고르게 한다. 꽃잎 교환은 취소 가능하며 취소 시 꽃잎은 차감하지 않는다.

### 11.2 권장 디렉터리

```text
package.json
index.html                         # 새 게임 앱 엔트리
vite.config.ts
scripts/
  build-assets.ts                  # manifest 읽기, 경로 정규화, 검증·복사
  validate-content.ts              # 모든 참조/해금/콘텐츠 수 검사
public/
  assets/characters/               # 파생 ASCII 경로
  assets/audio/                    # 로컬 cue
  assets/ui/                       # SVG·로컬 폰트
  game-content.json
src/
  app/App.tsx
  ui/{Home,AdventureSelect,AROverlay,FriendCard,Garden,Album,ParentPanel}.tsx
  core/{gameReducer,actions,types,clock,rng}.ts
  core/minigames/{gift,bubbles,memory,bloom,echo,capture}.ts
  core/{difficulty,encounterPlanner,rewards,progression}.ts
  render/{ScenePort,XRScene,FlatScene,CharacterSprite,StageBuilder}.ts
  xr/{capabilities,sessionLifecycle,placement,projection}.ts
  input/{pointerRouter,holdAccumulator}.ts
  audio/{AudioService,cues}.ts
  storage/{db,schema,migrations,SaveRepository,backup}.ts
  content/{roster,worlds,episodes,decorations}.ts
  styles/{tokens,global,screens}.css
  debug/DebugPanel.tsx
 tests/
  unit/                            # 논리·저장·콘텐츠
  e2e/                             # 2D 전체 흐름·오류 시나리오
 docs/
  DEVICE_TEST_REPORT.md
  PLAYTEST_NOTES.md
```

React와 Three.js 사이에 프레임별 상태를 왕복시키지 않는다. GameCore가 논리의 단일 원천이고 ScenePort는 모델 스냅샷을 표시한다. XR/2D 각각에 보상·정답 판정을 복제하지 않는다. 물리엔진·서버·상태관리 대형 프레임워크는 필요 없다.

## 12. 데이터 계약

### 12.1 타입 정의

다음 핵심 구조는 이름/의미를 유지한다. 부가 필드는 추가할 수 있다. ID는 영문 소문자 kebab-case, 이름과 무관하게 저장 이후 변경하지 않는다. 캐릭터 목록의 ID는 부록 A가 기준이다.

```ts
type GameMode = 'ar' | 'flat';
type MiniGameId = 'gift' | 'bubbles' | 'memory' | 'bloom' | 'echo';
type Level = 0 | 1 | 2 | 3;
type SourceGrade = '일반' | '로열' | '레전드' | '기타·미분류';

interface AppearanceDef {
  id: string;
  characterId: string;
  sourcePath: string;            // manifest의 원본 상대 경로
  assetUrl: string;              // /assets/characters/<id>.webp
  sourceSha256: string;
  seasonKey: string;
  grade: SourceGrade;
  classificationStatus: string;
  notes: string[];
  width: number;
  height: number;
  renderStyle: 'cutout' | 'card'; // 배경 실제 검수 후 확정
  alphaBounds?: [number, number, number, number]; // 정규화 x,y,w,h
  footPivot: [number, number];   // 원본 UV, 미검수 기본 [0.5,1]
}
interface CharacterDef {
  id: string;
  nameKo: string;
  worldId: string;
  primaryAppearanceId: string;
  appearanceIds: string[];
  defaultMiniGame: MiniGameId;
  allowedMiniGames: MiniGameId[];
  requestShapes: ('heart'|'star'|'flower'|'note')[];
  nameCueId: string;
  contentProvenance: 'game-authored'; // 부탁/모양 설정의 출처
}
interface EpisodeDef {
  id: string;
  worldId: string;
  order: 1 | 2 | 3;
  titleKo: string;
  introCueId: string;
  encounterSlots: [EncounterSlot, EncounterSlot, EncounterSlot];
  decorationPoolId: string;
}
interface EncounterSlot {
  characterId: string;
  miniGameId: MiniGameId;
  variantId: string;             // 테마 소품/요청 그림 조합
}
interface SkillState {
  level: Level;
  completedCount: number;
  cleanStreak: number;
  assistedStreak: number;
  offerCooldown: number;
  pendingLevelOffer: boolean;
}
interface RunSave {
  id: string;                    // crypto.randomUUID(), run 생성 시 1회
  kind: 'story' | 'free' | 'replay';
  episodeId?: string;
  worldId: string;
  seed: number;
  slots: EncounterSlot[];         // 생성 후 저장, 재개 시 다시 생성하지 않음
  completedSlots: number[];
  activeSlotIndex: number;
  modePreference: GameMode;
}
interface SaveV1 {
  schemaVersion: 1;
  contentVersion: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
  settings: {
    sound: boolean; voice: boolean; music: boolean;
    reducedMotion: boolean;
    comfortMode: boolean;
    breakMinutes: 5 | 8 | 12;
    preferredMode: GameMode;
  };
  friends: Record<string, {
    firstCaughtAt: string;
    friendshipPoints: number;     // 1..6
    unlockedAppearanceIds: string[];
    activeAppearanceId: string;
  }>;
  completedEpisodeIds: string[];
  ownedDecorationIds: string[];
  offeredDecorationIds: string[];
  petals: number;
  favoriteCharacterId: string | null;
  garden: {
    backgroundWorldId: string;
    decorationSlots: (string|null)[]; // 길이 6
    friendSlots: (string|null)[];     // 길이 3, 동일 친구 중복 불가
  };
  skills: Record<MiniGameId, SkillState>;
  recentEncounters: {characterId: string; miniGameId: MiniGameId}[]; // 최대 6
  activeRun: RunSave | null;
  pendingReward: null | {
    id: string;
    kind: 'story-decoration' | 'petal-redemption' | 'sticker';
    candidateIds: string[];
    originatingRunId?: string;
  };
  appliedEventIds: string[];
}
```

원본 `season`/`season_label` 등 부록에 생략한 출처 필드는 별도 `sourceCatalog`에 보존한다. 런타임 정의에서 필요한 항목만 사용하는 것과 원본 정보를 삭제하는 것은 다르다.

### 12.2 한 모험 JSON 예시

```json
{
  "id": "w1-e1",
  "worldId": "w1",
  "order": 1,
  "titleKo": "첫 친구가 왔어",
  "introCueId": "intro-w1-e1",
  "decorationPoolId": "w1-decorations",
  "encounterSlots": [
    {"characterId":"hachuping","miniGameId":"gift","variantId":"heart-first"},
    {"characterId":"chachaping","miniGameId":"bloom","variantId":"flower-garden"},
    {"characterId":"baroping","miniGameId":"bubbles","variantId":"flower-garden"}
  ]
}
```

`heart-first`는 첫 생애 encounter일 때 선택지 하트 하나·캐치 700ms를 강제한다. 재플레이에서는 일반 gift 규칙으로 돌아온다. `flower-garden` 등 variant는 추가 로직이 아니라 소품/아이콘/배경 token을 선택하는 데이터다. 21개 모험은 6.3 표를 빠짐없이 데이터로 옮긴다.

### 12.3 핵심 상수

```ts
const GAME_CONFIG = {
  encounterCount: 3,
  stageDiameterM: 0.45,
  placementDistanceM: [0.6, 1.5],
  placementStableMs: 400,
  placementJitterM: 0.05,
  minTouchPx: 64,
  primaryButtonHeightPx: 72,
  captureHoldMs: 900,
  captureTapMinMs: 300,
  hintAtMs: [5000, 10000, 15000],
  inactivityPauseMs: 30000,
  trackingNoticeMs: 500,
  trackingRecoveryStableMs: 500,
  trackingFallbackOfferMs: 10000,
  defaultBreakMinutes: 8,
  friendshipThresholds: [1, 3, 6],
  petalsPerDecoration: 3,
  maxARCharacters: 2,
  maxParticles: 24,
  textureBudgetMiB: 32
} as const;
```

모든 시간은 wall clock과 game active clock을 구분한다. 무응답/hold/시범은 game clock, 저장 일시는 wall clock, 추적 복구 지속시간은 frame timestamp 사용. 프레임 dt는 최대 50ms로 clamp하여 복귀 직후 큰 애니메이션 점프를 막는다.

## 13. 저장, 복구와 오프라인

### 13.1 저장 계약

IndexedDB의 하나의 readwrite transaction에서 현재 save와 event ledger를 함께 갱신한다. 캐치 확정 UI는 transaction 성공 후 보여준다. 점수만 저장하고 slot을 나중에 저장하는 방식은 금지한다.

| 이벤트 | 이벤트 ID | 같은 트랜잭션에서 반영 |
|---|---|---|
| 친구 캐치 | `catch:<runId>:<slotIndex>` | 친구 등록, 친밀도 +1, slot 완료, 최근 기록, skill 결과 |
| 모험 완료 | `finish:<runId>` | story 최초면 episode 완료·모습 해금·장식 pending, 그 외 꽃잎 +1 |
| 장식 선택 | `reward:<pendingRewardId>` | 장식 소유, 필요 시 꽃잎 -3, pending 해제 |
| 정원 편집 | 별도 revision 쓰기 | 슬롯 변경, 즉시 또는 300ms debounce |

- `finish`는 3개 catch 저장 완료 후에만 가능. story 최초 여부는 트랜잭션 내부에서 `completedEpisodeIds`를 확인한다.
- 마지막 catch 뒤 브라우저가 닫혀도 시작 시 completedSlots=3인 activeRun을 찾아 finish를 멱등적으로 수행하고 선물 선택을 복구한다. finish의 동일 트랜잭션에서 activeRun은 null로 정리한다. pendingReward에는 필요한 originatingRunId와 후보를 남긴다.
- activeRun이 미완료면 홈은 `이어서 놀기`를 우선 제공한다. 다른 모험을 새로 시작해 기존 activeRun을 덮어쓰지 않는다. v1은 진행 중인 모험 하나만 유지하며, 세 친구를 마친 뒤 다른 모험을 선택한다.
- 선물 선택 전에 닫혀도 같은 후보를 다시 보여준다. 랜덤 보상을 다시 뽑지 않는다.
- 종료 직전 이벤트가 중복 와도 appliedEventIds로 중복 친밀도/꽃잎/장식 지급을 막는다.
- 오래된 event ledger는 완료 run 단위 요약을 만든 뒤에만 정리한다. v1 소규모 개인 게임에서는 단순히 유지해도 된다.
- 외형, 설정, 정원 배치는 의미 있는 변경 직후 저장. scene transform과 frame-by-frame 위치는 저장하지 않는다.
- 두 탭이 동시에 실행되면 한 탭만 쓰기 가능한 single-writer 정책. BroadcastChannel로 다른 탭을 감지해 두 번째 탭을 `다른 창에서 놀고 있어요` 상태로 둔다. 최종 원자성은 DB transaction과 revision 검증으로 보장한다.

### 13.2 저장 실패와 백업

- 매 정상 저장 전 최근 정상 스냅샷 1개를 `backup` store에 유지한다. 기본 저장 파싱/스키마 검증 실패 시 자동 초기화하지 않고 백업 복구 선택을 제공한다.
- 저장 실패 시 게임 상태는 메모리에 유지하고 pause. `다시 저장`/`보호자에게 알려 주기`로 연결하며 저장 성공으로 거짓 표시하지 않는다.
- 보호자 메뉴에 JSON 내보내기/가져오기. schema·ID·배열 길이·숫자 범위·파일 크기(최대 1MiB) 검증. 임의 URL/스크립트/원본 HTML은 가져오지 않는다.
- import는 현재 데이터 백업 후 교체. 내보내기 파일에 사진/실명/기기 식별자는 없다.
- 브라우저 사이트 데이터 삭제 시 기록이 지워질 수 있음을 보호자 저장 화면에 짧게 안내한다. 자동 클라우드 백업을 약속하지 않는다.

### 13.3 오프라인 정책

v1은 정적 웹앱 + 서비스 워커로 앱 셸, 데이터, 42종과 하츄핑 모습 이미지, 필요한 UI를 캐시한다. 음성은 필요한 테마를 선로딩한다. 모든 캐시는 로컬 제공 파일만 포함한다.

첫 다운로드 전에는 오프라인 실행을 보장할 수 없다. 캐시가 완료되면 2D 모험·저장·정원은 오프라인 동작해야 한다. AR 오프라인 가능 여부는 기기에 필요한 런타임 설치/초기화 상태에 따라 달라지므로 실기기에서 별도 확인한다. 런타임 설치를 오프라인 상태에서 해결하려고 무한 재시도하지 않는다.

새 버전이 발견되어도 플레이 중 서비스 워커를 강제 교체하지 않는다. 홈에서 `새 버전 준비됐어요` 보호자 안내 후 적용. 자산 파일명/캐시 키에 contentVersion을 포함하고 저장 스키마 마이그레이션은 데이터를 잃지 않게 한다.

## 14. 보호자 설정과 아이의 사용 환경

기본 놀이 장소는 집 안에서 앉거나 서서 움직이지 않는 한 자리다. AR은 주변 장애물이나 실제 안전 구역을 자동 판정하지 못한다. 화면 밖의 친구를 찾아 걸어가게 하거나 실제 가구 뒤에 숨은 것처럼 유도하지 않는다.

- 보호자 메뉴: 작은 톱니 버튼 2초 누르기. 이는 실수 방지용이지 인증/보안 기능이 아니다.
- 설정: 음성/BGM/효과, 편안하게/자동 맞춤, 모션 줄이기, 5/8/12분 휴식, 기본 모드, 좋아하는 친구, 저장 백업.
- 재설정은 보호자 화면 안에서 한 번 더 확인하고 기존 저장 JSON 내보내기를 제시한다. 아이 화면에 초기화 버튼 없음.
- 일반 수집/도감/정원은 카메라 없이 동작. 앱은 위치·마이크·연락처를 요청하지 않는다.
- 외부 분석 SDK·광고 SDK·로그인·채팅·실명 입력 없음. 디버그 로그는 로컬 메모리의 기술 이벤트와 오류 코드만 보관하고 영상/좌표 원본을 전송하지 않는다.
- 보호자가 폰을 들고 아이가 누르는 협동 사용도 가능하게 모든 주요 조작은 화면 터치로 완료된다.

## 15. 성능 예산과 기술 실패 처리

### 15.1 초기 성능 목표

기기 모델을 아직 알 수 없으므로 아래는 출시 전 검증할 예산이다. 측정 보고서에 모델/Android/Chrome/AR 런타임 버전과 실제 결과를 남긴다.

| 지표 | 목표 / 초과 시 행동 |
|---|---|
| 첫 사용 가능 화면 | 일반 Wi-Fi·중급 기기에서 3초 이내 목표. 실제 측정 기록 |
| 필수 초기 다운로드 | 앱 셸·초기 이미지 합계 압축 전송 2MiB 이내 목표; 음성/후속 테마는 지연 로딩 |
| AR frame | 가능한 기기에서는 60fps, 지원 검증 기기에서 안정적인 30fps 이상 목표 |
| 30fps 기준 p95 frame time | 33.3ms 이내 목표, 5분 모험 동안 측정 |
| 상호작용 반응 | 탭 시각 반응 100ms 이내, 저장 대기와 누름 피드백 분리 |
| draw calls | 일반 encounter 40 이하 목표 |
| 동시 GPU texture | 약 32MiB 이하 목표. WebP 파일 용량과 GPU 크기는 별개 |
| 활성 파티클 | 24개 이하, 낮은 품질 8개 |
| AR 노출 친구 | 주요 1 + 보조 1 이하 |
| 재진입 누수 | 10회 진입/종료 후 지속 증가하는 renderer texture/geometry 없음 |

비XR renderer pixel ratio는 최대 1.5. XR은 DPR만으로 품질을 제어할 수 있다고 가정하지 않는다. XR framebuffer scale은 세션 시작 전 선택하고 세션 중 변경에 의존하지 않는다. 느린 상태가 5초 지속되면 입자/투명 레이어/idle 효과부터 줄인다. 다음 세션에서 낮은 framebuffer 품질을 적용할 수 있다. 충분히 개선되지 않으면 현재 친구 뒤 `그림 정원에서 계속`을 제안한다. 브라우저에서 배터리 온도 API가 제공된다고 가정하지 않는다.

### 15.2 오류별 UX

| 상황 | 아이에게 보일 안내 | 복구 |
|---|---|---|
| AR 미지원 | “그림 정원에서 친구를 만나자!” | 2D 시작, 보호자 상세 |
| 권한 거부 | “다른 정원에서도 놀 수 있어.” | 2D 또는 사용자가 재시도 |
| 밝기/스캔 문제 | “꽃을 놓을 자리를 찾고 있어.” | 배치 도움, 2D 선택 |
| 추적 중단 | “친구가 잘 보이게 잠깐 기다려 줘.” | 입력 정지, 재개/재배치 |
| 이미지 실패 | 이름 있는 마법 카드 | 재시도, 진행 유지 |
| 음성 없음 | 시범과 아이콘·자막 | 게임 계속, 보호자 표시 |
| 저장 실패 | “친구를 기억할 시간이 필요해.” | 저장 재시도, 보호자 호출 |
| 네트워크 끊김 | 이미 받은 자료로 계속 | 누락 테마만 다운로드 재시도 |
| XR 시스템 종료 | 홈의 `이어서 놀기` | 새 AR 세션 또는 2D |

## 16. 검증 계획과 완료 판정

### 16.1 자동화할 핵심 테스트

1. 자산/콘텐츠 검증: 231개 source 항목 분석, 42개 character ID 중복 없음, 모든 primary appearance 존재·SHA 일치, 참조 경로가 빌드 산출물에서 200 응답.
2. 21개 episode 각각 slot 3개, 정원별 A/B/C → D/E/A → B/D/F 패턴, 총 고유 친구 42종, 해금 그래프에 순환/막다른 길 없음.
3. story 최초 완료 보상과 replay/free 보상이 다름. 반복 `catch`, `finish`, `reward` 이벤트는 한 번만 적용.
4. 마지막 캐치 직후 종료, 선물 선택 직전 종료, 선물 선택 직후 종료 각각에서 친구/보상 손실·중복 없음.
5. 난이도: 3회 독립 성공 후 제안, 거절 cooldown, 2회 도움 후 하향, cap·comfortMode 준수, 추적 실패 제외.
6. 미니게임: 오답 시 완료 부분 유지, memory→echo 도움 전환, hold와 tap 최소 기여 중복 없음, pointercancel 후 진행 중지.
7. 자유 모험 seed 재현, 친구 중복 없음, memory 최대 1개, 같은 미니게임 중복 없음, fallback 생성 항상 종료.
8. 2D E2E: 새 저장에서 w1-e1 완료 → 친구 3 → 장식 1 → 새로고침 후 동일 → 나머지 20개 이야기 완료까지 데이터 참조 정상.
9. 2D E2E: 음성 없음/이미지 하나 실패/저장 quota 오류/기존 저장 오류에서 명시된 복구 가능.
10. 저장 import의 악성 문자열/미지의 ID/초과 크기 거부, 과거 스키마 마이그레이션 및 백업 보존.

디자인의 작은 CSS 숫자를 그대로 확인하는 테스트는 만들지 않는다. 보상 무결성과 실제 플레이 흐름이 핵심이다.

### 16.2 반드시 실기기로 검증할 항목

데스크톱 모킹/에뮬레이션은 실제 hit-test·AR 안정성의 검증을 대신하지 않는다. 최소 실제 사용할 Android 폰 한 대에서 모든 P0를 통과하고, 가능하면 다른 성능 등급의 ARCore 지원 Android 한 대에서 반복한다. 기기 미확보 상태에서는 `AR 실기기 미검증`으로 명시한다.

| 등급 | 시나리오 | 합격 조건 |
|---|---|---|
| P0 | HTTPS 신규 방문·허용 | AR 배치→3명 캐치→장식→정원까지 오류 없음 |
| P0 | 권한 거부/AR 불가 | 2D로 같은 게임 완료 가능 |
| P0 | UI 터치 | 캐치 버튼 1회에 중복 이벤트 0, 화면 대상과 hit 영역 일치 |
| P0 | 폰 이동·재배치 | 무대가 공간에 유지되고 재배치 시 진행 보존 |
| P0 | 앱 전환/화면 잠금/복귀 | 숨김 중 시간·hold 정지, 의도한 재개 필요 |
| P0 | 세 번째 캐치 순간 새로고침 | 정확히 3명과 선물 선택 복구 |
| P0 | XR 종료 후 재진입 10회 | 카메라 중복 점유·세션 잔류·중복 리스너 없음 |
| P0 | 뒤로/회전/화면 비율 | 종료/재개 가능, 버튼 잘림·입력 오프셋 없음 |
| P1 | 5분 연속 플레이 | 목표 frame time 확인, 급격한 성능 저하 없음 |
| P1 | 어두움/무늬 적음/스캔 없음 | 배치 무한 잠금 없이 2D 선택 가능 |
| P1 | 캐시 이후 오프라인 | 2D 모험·정원·저장 가능, 미캐시 자산 안내 |
| P1 | 음성 끔·모션 줄이기 | 처음 보는 놀이도 시범·아이콘으로 해결 가능 |

### 16.3 아이와의 플레이테스트

아이에게 설계자가 답을 가르치지 말고 먼저 해보게 한다. 보호자는 폰 고정/권한만 돕고 무엇을 눌러야 하는지의 개입 횟수를 기록한다. 6살 한 아이의 반응을 전체 연령의 검증으로 확대해석하지 않는다.

**1회차: 5~8분, w1-e1과 정원.** 관찰: 첫 입력 이해, 같은 그림 인식, 캐치 만족감, 손 크기, 폰 무게, 시범 이해. 종료 후 “어떤 친구가 제일 좋았어?”, “다음에는 뭘 하고 싶어?” 두 질문만.

**2회차: 다른 날 w1-e2/e3 또는 자유 모험.** 관찰: 돌아와서 스스로 시작하는지, 반복 인사를 좋아하는지, 보상 선택을 이해하는지, 자동 도움 빈도.

**3회차: w2 memory와 좋아하는 친구 자유 모험.** 관찰: 기억 놀이가 재미 있는 도전인지 막힘인지, 너무 쉽다는 행동(무의미한 연타/시선 이탈), 너무 어렵다는 행동(반복 부탁/포기).

초기 합격 가설: 첫 판 입력 설명을 위한 성인 개입 2회 이하, 한 미니게임에서 20초 이상 막힘 없음(도움 포함), 3명 캐치와 장식 선택을 이해, 스스로 원하는 다음 활동을 고름. '계속 하고 싶다'만으로 성공 판정하지 않고 기분 좋게 멈출 수 있는지도 본다.

조정 우선순위: 입력 오류/작은 버튼 → 설명/시범 → 한 판 길이 → 부탁 난이도 → 보상 빈도. 지루하다고 캐릭터 이동 속도를 올리기 전에 요청 종류와 정원 반응을 늘린다.

## 17. 범위와 확장 정책

### v1 필수

- 실제 WebXR AR, 안정 배치, DOM 터치, 중단/종료/2D 전환.
- 5종 부탁 + 공통 발견/캐치, 미니게임별 도움/적응형 난이도.
- 42종 친구와 7개 하츄핑 모습(하츄핑 1종 포함), 21개 이야기, 자유 모험.
- 42종 장식, 2D 정원 슬롯 편집, 친밀도 반응, 도감.
- 한국어 아이콘/시범/자막, 효과음, 로컬 한국어 cue 준비 경로. 음성 미제공은 완성도 제한으로 보고.
- 로컬 저장/백업/복구, 보호자 설정, 오프라인 2D, 실제 기기 검증 기록.

### 출시 후 확장

원본의 나머지 캐릭터는 데이터 매핑·알파 검수·요청 설정을 마친 팩만 추가한다. 199개 파일을 자동 포획 풀에 넣지 않는다. 이후 정원 AR 미리보기, 둘이 함께 인사하는 공동 카드, 새 부탁(간단한 길 연결), 보호자가 고르는 친구 세트 등을 확장할 수 있다.

### 도입하지 않을 것

랜덤 포획 실패, 친구를 잃는 벌칙, 실제 집 전체를 걷는 퀘스트, 실제 사물 촬영 제출, 음성인식 필수 조작, 결제/광고/일일 출석 강제. 네트워크 멀티플레이·3D 리깅·현실 깊이 가림은 이 프로젝트의 완성을 위한 선행조건이 아니다.

## 18. Claude Code 작업 지시와 단계별 인수 조건

이 절을 그대로 첫 작업 프롬프트로 사용할 수 있다.

> 이 문서를 구현 명세로 사용해 현재 프로젝트에 `티니핑 반짝 정원`을 구현하라. `teenieping_images/`는 읽기 전용 원본으로 보존하고 manifest 기반 파생 자산을 만들어라. 단계 0부터 순서대로 진행하고 각 단계의 인수 조건을 검증한 다음 확장하라. 실제 기기가 필요한 검증은 모킹 결과로 통과 처리하지 말고 미검증 항목으로 명시하라. 문서에 정해진 규칙은 그대로 구현하고, API 불일치가 있으면 공식 문서를 확인하여 같은 제품 행동을 유지하라. 최종 목표는 v1 전체이며 단계 1의 데모를 최종 완성으로 보고하지 마라.

### 단계 0 — 실행 기반과 자산 계약

작업: 기존 파일 조사, 앱 초기화, TS strict, 자산 생성기, 명시적 roster, source→appearance 매핑, 2D 홈과 하츄핑 표시.

인수: 원본 변경 0, 모든 참조 이미지 빌드 성공, 390×844와 360×740에서 홈의 주 버튼 잘리지 않음. README에 개발/빌드/검증 명령을 정확히 기록. 사용할 의존성 버전을 설치 후 lockfile 고정.

### 단계 1 — 실제 AR 세로 한 판

작업: supported 체크, 세션 진입, DOM Overlay, hit-test 배치, 투명 캐릭터, 직접 터치, `gift → capture`, XR 종료, 2D 경로. 이 단계에서는 하츄핑 한 명만으로 충분하다.

인수: 실제 폰의 HTTPS에서 배치하고 캐치, 동일 탭 중복 없음, 권한 거부 후 2D 가능, 종료 후 카메라 세션 정리. 미검증이면 보고서에 남기고 테스트 가능한 구현을 이어가되 AR 완료라고 표현하지 않는다.

### 단계 2 — 온전한 첫 정원

작업: w1 3개 모험, 5종 중 w1에 쓰이는 gift/bloom/bubbles/echo, 발견/도움, 친구/장식 저장, 정원, 중단 복구.

인수: 6종 친구와 3개 이야기 장식, 중복 이벤트 방지, 모험 도중 종료·재개, 첫 플레이 가독성. 가족 테스트에서 인터랙션 수정 사항 반영.

### 단계 3 — 전체 콘텐츠와 반복 재미

작업: memory, 21개 모험, 42종 친구, 42종 장식, 하츄핑 모습, 자유 모험, 친밀도, 난이도 조정, 다음 친구 예고.

인수: 전 모험 데이터 자동 검증, story 완주 42종 보장, 자유 모험 생성 안정, 한 번에 하나의 난이도 제안, 보상 후보 복구.

### 단계 4 — 마감·기기 검증·전달

작업: 로컬 음성/효과, 모션 줄이기, 이미지 검수, 오프라인 캐시, 백업 import/export, 성능/메모리 정리, 실기기 오류 수정.

인수: 16절 P0 전부 통과, P1 결과 기록, 아이 테스트 반영 내역, 실제 기기 제한과 음성 준비 상태를 명시. 최종 전달물은 실행 가능한 소스·lockfile·배포 build·실행 README·기기 테스트 보고서·남은 제한 목록. 앱은 HTTPS 정적 호스팅으로 배포 가능한 상태로 만든다.

### 권장 명령 계약

아래 명령이 실제로 동작하도록 package scripts를 제공한다. 구현 과정에서 문서만 만들고 명령은 비워두지 않는다.

```sh
npm install
npm run assets:build
npm run content:validate
npm run dev
npm run typecheck
npm run test
npm run test:e2e
npm run build
npm run preview
```

`assets:build`와 `content:validate`는 build 전에도 실행되게 연결한다. 모바일 접속용 신뢰 HTTPS 또는 Chrome 포트 포워딩의 실제 설정 절차를 README에 적고, 단순 `http://<PC IP>:5173`를 AR 실행 주소로 안내하지 않는다.


## 부록 A. 실제 이미지 기반 42종 캐릭터 매핑

아래 경로는 **`teenieping_images/` 기준 manifest 상대 경로**다. 2026-11-10 현재 파일 존재를 확인했다. 이름으로 추정한 경로가 아니다. sourcePath로 조인해 `AppearanceDef`를 생성하고, 메타데이터의 등급·해상도·SHA는 원본에서 가져온다. 렌더 스타일과 footPivot은 실제 검수 후 확정한다.

`allowedMiniGames` 기본값은 `[defaultMiniGame, gift, bubbles, echo]`의 중복 제거 집합. 이야기에서는 6.3의 고정 미니게임을 추가로 허용하므로 roster 생성 시 해당 캐릭터의 모든 이야기 미니게임도 합집합으로 넣는다. 이 규칙으로 `memory`/`bloom`을 하는 이야기 캐릭터의 데이터 검증이 실패하지 않아야 한다. `requestShapes` 기본은 `[heart, star, flower]`, echo의 세 번째 판은 note로 대체 가능하며 같은 encounter 안에서 모양 의미를 바꾸지 않는다.

| 위치 | 이름 | characterId | primaryAppearanceId | 기본 부탁 | sourcePath |
|---|---|---|---|---|---|
| w1/A | 하츄핑 | `hachuping` | `hachuping-s1` | `gift` | `characters/01_1기_큐브/02_로열_티니핑/하츄핑.webp` |
| w1/B | 차차핑 | `chachaping` | `chachaping-main` | `bloom` | `characters/01_1기_큐브/02_로열_티니핑/차차핑.webp` |
| w1/C | 바로핑 | `baroping` | `baroping-main` | `bubbles` | `characters/01_1기_큐브/02_로열_티니핑/바로핑.webp` |
| w1/D | 라라핑 | `lalaping` | `lalaping-main` | `echo` | `characters/01_1기_큐브/02_로열_티니핑/라라핑.webp` |
| w1/E | 부끄핑 | `bukkeuping` | `bukkeuping-main` | `gift` | `characters/01_1기_큐브/01_일반_티니핑/부끄핑.webp` |
| w1/F | 키키핑 | `kikiping` | `kikiping-main` | `bubbles` | `characters/01_1기_큐브/01_일반_티니핑/키키핑.webp` |
| w2/A | 조아핑 | `joaping` | `joaping-main` | `gift` | `characters/02_2기_보석/02_로열_티니핑/조아핑.webp` |
| w2/B | 방글핑 | `bangeulping` | `bangeulping-main` | `bubbles` | `characters/02_2기_보석/02_로열_티니핑/방글핑.webp` |
| w2/C | 믿어핑 | `mideoping` | `mideoping-main` | `memory` | `characters/02_2기_보석/02_로열_티니핑/믿어핑.webp` |
| w2/D | 뚝딱핑 | `ttukttakping` | `ttukttakping-main` | `gift` | `characters/02_2기_보석/01_일반_티니핑/뚝딱핑.webp` |
| w2/E | 메모핑 | `memoping` | `memoping-main` | `memory` | `characters/02_2기_보석/01_일반_티니핑/메모핑.webp` |
| w2/F | 토닥핑 | `todakping` | `todakping-main` | `bloom` | `characters/02_2기_보석/01_일반_티니핑/토닥핑.webp` |
| w3/A | 나나핑 | `nanaping` | `nanaping-main` | `gift` | `characters/03_3기_열쇠/02_로열_티니핑/나나핑.webp` |
| w3/B | 꾸래핑 | `kkuraeping` | `kkuraeping-main` | `memory` | `characters/03_3기_열쇠/02_로열_티니핑/꾸래핑.webp` |
| w3/C | 솔찌핑 | `soljjiping` | `soljjiping-main` | `bubbles` | `characters/03_3기_열쇠/02_로열_티니핑/솔찌핑.webp` |
| w3/D | 파티핑 | `partyping` | `partyping-main` | `echo` | `characters/03_3기_열쇠/01_일반_티니핑/파티핑.webp` |
| w3/E | 퐁당핑 | `pongdangping` | `pongdangping-main` | `bubbles` | `characters/03_3기_열쇠/01_일반_티니핑/퐁당핑.webp` |
| w3/F | 행운핑 | `haengunping` | `haengunping-main` | `gift` | `characters/03_3기_열쇠/03_레전드_티니핑/행운핑.webp` |
| w4/A | 말랑핑 | `mallangping` | `mallangping-main` | `gift` | `characters/04_4기_디저트/02_로열_티니핑/말랑핑.webp` |
| w4/B | 포실핑 | `posilping` | `posilping-main` | `bloom` | `characters/04_4기_디저트/02_로열_티니핑/포실핑.webp` |
| w4/C | 샤샤핑 | `shashaping` | `shashaping-main` | `echo` | `characters/04_4기_디저트/02_로열_티니핑/샤샤핑.webp` |
| w4/D | 마카핑 | `makaping` | `makaping-main` | `bubbles` | `characters/04_4기_디저트/01_일반_티니핑/마카핑.webp` |
| w4/E | 새콤핑 | `saekomping` | `saekomping-main` | `gift` | `characters/04_4기_디저트/03_레전드_티니핑/새콤핑.webp` |
| w4/F | 달콤핑 | `dalkomping` | `dalkomping-main` | `echo` | `characters/04_4기_디저트/03_레전드_티니핑/달콤핑.webp` |
| w5/A | 빛나핑 | `bitnaping` | `bitnaping-main` | `bubbles` | `characters/05_5기_스타/02_로열_티니핑/빛나핑.webp` |
| w5/B | 빤짝핑 | `ppanjjakping` | `ppanjjakping-main` | `memory` | `characters/05_5기_스타/02_로열_티니핑/빤짝핑.webp` |
| w5/C | 초롱핑 | `chorongping` | `chorongping-main` | `gift` | `characters/05_5기_스타/02_로열_티니핑/초롱핑.webp` |
| w5/D | 왕자핑 | `wangjaping` | `wangjaping-main` | `echo` | `characters/05_5기_스타/02_로열_티니핑/왕자핑.webp` |
| w5/E | 루루핑 | `luruping` | `luruping-main` | `gift` | `characters/05_5기_스타/01_일반_티니핑/루루핑_02.webp` |
| w5/F | 오로라핑 | `auroraping` | `auroraping-main` | `echo` | `characters/05_5기_스타/03_레전드_티니핑/오로라핑.webp` |
| w6/A | 아름핑 | `areumping` | `areumping-main` | `bloom` | `characters/06_6기_프린세스_프린스/02_로열_티니핑/아름핑.webp` |
| w6/B | 사뿐핑 | `sappunping` | `sappunping-main` | `gift` | `characters/06_6기_프린세스_프린스/02_로열_티니핑/사뿐핑.webp` |
| w6/C | 뽀니핑 | `pponiping` | `pponiping-main` | `echo` | `characters/06_6기_프린세스_프린스/02_로열_티니핑/뽀니핑.webp` |
| w6/D | 야옹핑 | `yaongping` | `yaongping-main` | `gift` | `characters/06_6기_프린세스_프린스/01_일반_티니핑/야옹핑.webp` |
| w6/E | 다이아나핑 | `dianaping` | `dianaping-main` | `memory` | `characters/06_6기_프린세스_프린스/03_레전드_티니핑/다이아나핑.webp` |
| w6/F | 이클립스핑 | `eclipseping` | `eclipseping-main` | `memory` | `characters/06_6기_프린세스_프린스/03_레전드_티니핑/이클립스핑.webp` |
| w7/A | 라임핑 | `limeping` | `limeping-main` | `gift` | `characters/07_7기_스테이지/02_로열_티니핑/라임핑.webp` |
| w7/B | 레몬핑 | `lemonping` | `lemonping-main` | `bubbles` | `characters/07_7기_스테이지/02_로열_티니핑/레몬핑.webp` |
| w7/C | 체리핑 | `cherryping` | `cherryping-main` | `bloom` | `characters/07_7기_스테이지/02_로열_티니핑/체리핑.webp` |
| w7/D | 냐냥핑 | `nyanyangping` | `nyanyangping-main` | `echo` | `characters/07_7기_스테이지/01_일반_티니핑/냐냥핑.webp` |
| w7/E | 빠밤핑 | `ppabamping` | `ppabamping-main` | `memory` | `characters/07_7기_스테이지/01_일반_티니핑/빠밤핑.webp` |
| w7/F | 아리아핑 | `ariaping` | `ariaping-main` | `echo` | `characters/07_7기_스테이지/01_일반_티니핑/아리아핑.webp` |

### 하츄핑의 추가 모습

하츄핑 친구 ID는 언제나 `hachuping`. 아래 appearance ID는 서로 다르며 같은 친구의 그림만 바꾼다. 슬롯 위치·친밀도·최초 획득 여부는 공유한다.

| appearanceId | 해금 시점 | sourcePath |
|---|---|---|
| `hachuping-s1` | 최초 캐치 | `characters/01_1기_큐브/02_로열_티니핑/하츄핑.webp` |
| `hachuping-s2` | w2-e1 최초 완료 | `characters/02_2기_보석/02_로열_티니핑/하츄핑_02.webp` |
| `hachuping-s3` | w3-e1 최초 완료 | `characters/03_3기_열쇠/02_로열_티니핑/하츄핑_03.webp` |
| `hachuping-s4` | w4-e1 최초 완료 | `characters/04_4기_디저트/02_로열_티니핑/하츄핑_04.webp` |
| `hachuping-s5` | w5-e1 최초 완료 | `characters/05_5기_스타/02_로열_티니핑/하츄핑_05.webp` |
| `hachuping-s6` | w6-e1 최초 완료 | `characters/06_6기_프린세스_프린스/02_로열_티니핑/하츄핑_06.webp` |
| `hachuping-s7` | w7-e1 최초 완료 | `characters/07_7기_스테이지/02_로열_티니핑/하츄핑_07.webp` |

루루핑은 `루루핑_02.webp`를 기본으로 선택했다. 원본 `루루핑.webp`의 alpha_flag는 null, `_02`는 true이며 후자는 그림을 직접 확인했다. 최종 렌더 검수는 별도로 필요하다. 하츄핑 1기 이미지도 직접 확인했으며 이미지마다 배경 상태와 투명 여백이 다를 수 있으므로 일괄 누끼 가정을 하지 않는다.

## 부록 B. 구현자가 남겨야 할 미확정 사항

아래 사항은 구현을 멈추기 위한 질문 목록이 아니다. 명시된 기본값으로 구현하고 실제 확인 후 기록한다.

| 확인 항목 | 지금 사용할 기본값 | 검증 후 기록 |
|---|---|---|
| 실제 폰 모델/OS/Chrome | 기능 감지와 2D 대체 경로 | 실기기 보고서에 실제 버전과 결과 |
| 아이가 좋아하는 친구 | 처음에는 하츄핑 | 정원에서 아이가 변경 가능 |
| 이미지 배경/알파 품질 | 원본 보존, 문제 이미지는 마법 카드 | cutout/card, alphaBounds, footPivot |
| 한국어 음성 파일 | 아이콘/시범/자막 + 개발용 선택 TTS | 실제 포함 cue와 발음 검수 |
| 한 판 길이·기억 난이도 | 4~6분 목표, L1 시작 | 관찰 결과와 변경한 상수 |
| 장기 반복 재미 | 자유 모험·정원 반응·새 모험 예고 | 여러 날의 사용 관찰 결과 |
| 실제 AR 오프라인 | 2D 오프라인 우선 보장 | 런타임 준비 후 실제 기기 테스트 |

## 부록 C. 확인한 기술 자료

기술 확인일: 2026-11-10. 아래 문서의 기능 설명을 참조했으며 **실제 폰에서 이 게임을 실행해 검증한 상태는 아니다.** Android XR 헤드셋의 지원표를 Android 스마트폰 Chrome의 보장으로 대체하지 않는다. 실험 플래그를 켜야만 하는 기능을 v1의 필수 기능으로 추가하지 않는다.

1. [Google — WebXR requirements](https://developers.google.com/ar/develop/webxr/requirements): 보안 컨텍스트, Android AR 실행 조건, 개발 시 localhost 포트 포워딩.
2. [Immersive Web — DOM Overlays](https://immersive-web.github.io/dom-overlays/): immersive AR의 DOM UI, beforexrselect 중복 입력 방지.
3. [Immersive Web — Hit Test](https://immersive-web.github.io/hit-test/): 표면 교차점·pose를 이용한 배치.
4. [Three.js — WebXRManager](https://threejs.org/docs/pages/WebXRManager.html): 세션·XR 카메라·reference space 관리.
5. [Three.js — WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html): animation loop와 렌더러 수명주기.

로컬 자료: `teenieping_images/README.txt`, `manifest.json`, `classification_summary.json`, `image_list.csv`와 위 표에 대응하는 이미지 파일. 캐릭터 분류는 해당 저장 자료에 따른 것이며 최신 원작 설정을 별도로 조사해 덮어쓰지 않았다.

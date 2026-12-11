# Shuttle Park 개발자 가이드

> **이 문서는 살아 있는 문서다.** 기능·서버 경로·데이터 구조·규칙을 바꾸면 같은 작업 안에서 이 문서의 해당 절도 고친다.
> 맨 아래 [변경 이력](#12-변경-이력)에 한 줄을 남긴다. (사용자 지시 2026-12-06)
>
> - 처음 보는 개발자: 1 → 2 → 3절을 읽은 뒤 필요한 기능 절로 간다.
> - 파일 단위 지도는 [`docs/SYSTEMS.md`](SYSTEMS.md)에 있다. 이 문서는 **기획·설계·로직·서버 연결**을 설명한다.
> - 작업 이력은 [`docs/motion-lab-task.md`](motion-lab-task.md)에 있다.

최종 갱신: 2026-12-06 (2차)

---

## 목차

1. [기획 요약](#1-기획-요약)
2. [전체 구조(설계도)](#2-전체-구조설계도)
3. [실행 환경과 주소](#3-실행-환경과-주소)
4. [화면 흐름](#4-화면-흐름)
5. [경기 엔진(규칙·물리·AI)](#5-경기-엔진규칙물리ai)
6. [조작(키보드·모바일)](#6-조작키보드모바일)
7. [등급·승급 포인트](#7-등급승급-포인트)
8. [온라인 대전(친구 대전·대회 출전)](#8-온라인-대전친구-대전대회-출전)
9. [라이브 공원](#9-라이브-공원)
10. [계정·저장 데이터](#10-계정저장-데이터)
11. [서버 API·소켓·DB 레퍼런스](#11-서버-api소켓db-레퍼런스)
12. [변경 이력](#12-변경-이력)

---

## 1. 기획 요약

| 항목 | 내용 |
|---|---|
| 한 줄 소개 | 브라우저에서 바로 하는 **배드민턴 간단 웹 온라인 게임** |
| 대상 기기 | PC 브라우저(키보드), 휴대폰 브라우저(터치). 웹과 모바일이 같은 서버에서 같이 논다 |
| 핵심 재미 | 콕 위치에 맞는 샷이 자동으로 나가는 **3키 조작**과 **타이밍 5단계 판정**. 등급을 올리는 성장 |
| 로비 | 강변 **배드민턴 공원**. 건물 세 곳(대회 신청·레슨장·상점)과 접속자가 걸어 다니는 **라이브 공원** |
| 경기 | 15점 단판(2점 차, 최대 21점), 단식·복식. 싱글(AI), 멀티(친구 대전·대회 출전) |
| 성장 | 8단계 등급(초심 → 국가대표). 승급 포인트 100P면 승급, 0P 밑이면 강등 |
| 수익/상점 | 상점 네 칸: 라켓·옷·신발(능력치 소폭 영향) · **기타**(배너 꾸미기·닉네임 변경권·프로필 꾸미기, 디자인만) |

### 용어

| 용어 | 뜻 |
|---|---|
| 싱글 정규전 | 내 등급 AI와 하는 경기. 승급 포인트 반영 |
| AI 연습 | 원하는 난이도 AI와 하는 연습. 포인트 없음 |
| 헌볼 레슨 | 코치가 콕을 계속 올려 주는 샷 연습 |
| 친구 대전 | 방 코드로 친구와 하는 온라인 경기. **포인트 없음** |
| 대회 출전 | 자동 매칭(빠른 대전) 온라인 경기. **싱글과 같은 승급 포인트·강등** |
| 라이브 공원 | 로비에 접속한 사람들이 3D 아바타로 걸어 다니는 공간 |

---

## 2. 전체 구조(설계도)

```mermaid
flowchart LR
  subgraph Browser["브라우저 (웹 · 모바일)"]
    Park["공원 로비<br/>index.html · lobby/park.js"]
    Live["라이브 공원<br/>lobby/park-live.js"]
    Court["경기 화면 (iframe)<br/>play/ · m/ → game/screen/match.js"]
    Rules["경기 규칙<br/>game/rules/*"]
    Park --> Live
    Park -->|iframe| Court
    Court --> Rules
  end
  subgraph Vercel["Vercel (정적 사이트)"]
    Static[".cache/playtest-public<br/>(tools/build-playtest.mjs)"]
  end
  subgraph CF["Cloudflare Worker mwg-server"]
    API["server/src/index.js<br/>/api/*  /ws/*"]
    Acc["accounts.js"]
    Room[("Room DO<br/>방 1개 = 1개")]
    Queue[("Queue DO<br/>global · park-15")]
    ParkDO[("Park DO<br/>main 1개")]
    D1[("D1 mwg")]
    API --> Acc --> D1
    API --> Room
    API --> Queue
    API --> ParkDO
    Room --> D1
    Room --> Rules2["game/rules/* (같은 코드)"]
  end
  Browser -->|HTML/JS| Static
  Browser -->|/api/* (Vercel이 프록시)| API
  Browser -->|WebSocket 직접| Room
  Browser -->|WebSocket 직접| Queue
  Browser -->|WebSocket 직접| ParkDO
```

설계 원칙

- **규칙 코드는 하나.** `game/rules/`를 브라우저(싱글·화면 예측)와 Worker(온라인 판정)가 그대로 같이 쓴다. 규칙을 바꾸면 서버 번들도 바뀐다.
- **온라인은 서버 판정.** Room Durable Object가 120Hz로 경기를 돌리고 25ms마다 상태를 보낸다. 클라이언트는 입력만 보내고 화면은 보간한다.
- **로비와 경기 분리.** 공원(`index.html`)이 경기 화면을 iframe으로 띄우고 `postMessage`로 시작·결과·HUD를 주고받는다.
- **API는 같은 도메인처럼.** 브라우저는 `/api/*`만 부른다. 배포에서는 Vercel이, 로컬에서는 `dev-server.mjs`가 Worker로 넘긴다. 쿠키가 1st-party로 유지된다.
- **소켓은 티켓으로.** `/api/...`가 HMAC 서명 티켓(2분 유효)을 주고, 브라우저는 Worker 주소로 WebSocket을 직접 연다(`server/src/tickets.js`).

---

## 3. 실행 환경과 주소

### 로컬

| 무엇 | 명령 | 주소 |
|---|---|---|
| Worker(계정·방·대기열·공원) | `cd server && npm run dev` (처음엔 `npm run db:local`) | `http://127.0.0.1:8787` |
| 웹 서버 + Worker 연결 | `MWG_WORKER=http://127.0.0.1:8787 node dev-server.mjs` | `http://localhost:5173` |
| 두 번째 웹 서버(선택) | `MOTION_LAB_PORT=5174 MWG_WORKER=… node dev-server.mjs` | `http://localhost:5174` |
| 휴대폰 확인 | 같은 와이파이에서 PC의 LAN IP:5173 | |

- `MWG_WORKER`가 없으면 `dev-server.mjs`가 `/api/account/*`를 로컬 SQLite(`lobby/accounts.mjs`)로 처리한다. 방·대기열·공원은 Worker가 있어야 한다.
- `dev-server.mjs`는 **허용 목록** 방식이다. `game/` 아래 런타임 파일은 자동 허용. `lobby/`에 새 파일을 만들면 `dev-server.mjs`와 `tools/build-playtest.mjs` 목록에 추가해야 한다(안 하면 404).
- Worker의 `ALLOWED_ORIGINS`(`server/wrangler.toml`)에 없는 주소에서 오는 요청은 403이다.

### 배포

| 무엇 | 어디 | 방법 |
|---|---|---|
| 정적 사이트 | Vercel 프로젝트 `shuttlepark`(12-08 `badminton-web-game`에서 이름 변경), 주소 `shuttlepark.vercel.app` (예전 주소 `badminton-web-game.vercel.app`도 같은 배포로 연결) | `vercel.json`: 빌드 `node tools/build-playtest.mjs`, 출력 `.cache/playtest-public` |
| API 프록시 | Vercel rewrite | `/api/:path*` → `https://mwg-server.mwg-server.workers.dev/api/:path*` |
| Worker | Cloudflare `mwg-server` | `cd server && npx wrangler deploy` |
| DB | Cloudflare D1 `mwg` | `cd server && npm run db:remote` (새 마이그레이션이 있을 때 **배포 전에**) |

배포 전 확인: `npm test`, `node tools/build-playtest.mjs`, `cd server && npx wrangler deploy --dry-run`.

### Android 앱 (2026-12-08)

자세한 빌드·설치·출시 방법은 [`APP.md`](APP.md)에 있다.

- `app/`: Capacitor 8 Android 껍데기. 앱은 웹 주소를 그대로 열어서 **서버·계정·DB·방·공원이 웹과 하나**다. 웹을 배포하면 앱도 바로 바뀐다.
- 정식 앱 `com.shuttlepark.app`(flavor `prod`)는 `https://shuttlepark.vercel.app`을 연다.
- 테스트 앱 `com.shuttlepark.app.test`(flavor `staging`, 이름 "셔틀파크 테스트")는 `https://shuttlepark-staging.vercel.app`(Vercel `staging` 브랜치)을 연다. 아이콘을 길게 눌러 PC 개발 서버로 바꿀 수 있다.
- 앱 전용 기능: 전체 화면, 세로·가로 자동 회전, 뒤로가기(경기 중엔 일시정지 메뉴), 내 타구 진동, 오프라인 안내(`app/www/offline.html`), 화면 꺼짐 방지, 글자 크기 고정.
- 웹 코드의 앱 연결은 `window.Capacitor`가 있을 때만 돈다: `lobby/park.js` `nativeApp`(뒤로가기·연결 끊김 안내), `game/screen/match.js` `buzz`(진동)·`park-back`(뒤로가기). 앱이 쓰는 네이티브 호출은 `Capacitor.addListener('App','backButton')`, `Capacitor.nativePromise('Haptics','impact')`(경기 iframe에서도 최상위 창의 Capacitor로)이고, 앱 안 로컬 페이지 `offline.html`은 `window.ShuttleNative`(`MainActivity`의 WebMessageListener)를 쓴다.
- 앱의 요청도 출처가 웹 주소와 같아서 Worker 설정을 따로 바꿀 필요가 없다. staging 주소는 `ALLOWED_ORIGINS`에 추가했다.

---

## 4. 화면 흐름

```mermaid
flowchart TD
  P[공원 로비] -->|대회 신청 간판| A[신청서]
  P -->|레슨장 간판| L[레슨 신청서]
  P -->|상점 간판| S[상점 피팅]
  P -->|아바타 클릭| M[대화 · 대결 신청 · 프로필]
  A -->|싱글 플레이| G1[AI 정규전 경기]
  A -->|멀티 · 친구 대전| R[방 코드 대기] --> VS[매치 로딩: 메달 VS · 게이지] --> D[체육관 입장 영상] --> G2[온라인 경기]
  A -->|멀티 · 대회 출전| Q[자동 매칭] --> VS
  M -->|대결 수락| R
  L --> G3[AI 연습 / 헌볼 레슨]
  G1 & G2 & G3 --> RES[결과 카드] --> P
```

| 단계 | 파일 | 요점 |
|---|---|---|
| 공원 | `index.html`, `lobby/park.js`·`park.css`, `lobby/park-season.js` | 데스크톱은 1568×1100 원화(봄 `park-riverside-v2.webp`, 여름·가을·겨울 `park-<계절>.webp`), 휴대폰 세로는 `park-mobile-full[-<계절>].webp`(세로 원화 `park-mobile*.webp` 위로 하늘을 이어 그린 1024×2304, 화면 폭에 맞춰 아래에 붙여 건물이 잘리지 않음. 간판은 원화 위치 `--fx/--fy`, 공원 사람은 `park-live.js` `measure`가 같은 배치로 계산. 만들기 `tools/extend-park-sky.py`). 계절은 지금 달로 자동(3~5 봄, 6~8 여름, 9~11 가을, 12~2 겨울), `?season=spring|summer|autumn|winter`로 미리보기. 날씨(눈·낙엽·햇빛)는 공원 위 캔버스 한 장. 목적지 외관·문 열림 영상은 `destArt()`가 계절 파일을 고름(휴대폰 세로는 `-portrait` 판, 아래 '휴대폰 화면'). 간판 좌표는 원화 기준 %. 로고는 `lobby/park/shuttlepark-logo.png` |
| 신청서 | `park.js` `arenaBoard`·`lessonBoard` | 종목(단식/복식) → 방식(싱글/멀티) → 멀티 방식(친구/대회). 제출 시 도장 → 입장 영상 |
| 경기 | `park.js` `mountCourt` → iframe `play/`(PC) 또는 `m/`(모바일) → `game/screen/match.js` | 공원이 iframe에 `park-start`를 보내면 시작. 코트는 신청 단계에서 미리 띄워 둔다 |
| HUD·결과 | `match.js` `notifyPark` → `park.js` `message` 이벤트 | `{type:'minton-court', event:'ready'|'room'|'started'|'hud'|'result'|'exit'|…}` |
| 선수 배너 | `match.js` `placeParkLabels` → `park.js` `park-player-anchors` | 아래 참고 |
| 매치 로딩 | `lobby/park-vs.js` `showMatchLoading`, `park.js` `matchLoading` | 아래 참고 |

### 휴대폰 화면 (2026-12-08, 앱과 모바일 웹 공통)

사용자 결정(12-08): **앱과 모바일 웹은 같은 화면, PC 웹은 그대로**. 공원 페이지(`index.html`)는 머리 스크립트가 `<html data-device="touch">`를 붙이고(규칙은 `park.js` `touchCourt`와 같음: `?device=touch` 또는 `(pointer:coarse) and (hover:none)`), 휴대폰 전용 CSS는 모두 `html[data-device=touch]` 아래(`park.css` 맨 끝 블록)에 있다. 경기 화면 `m/`은 원래 휴대폰 전용이라 그대로 고친다.

| 항목 | 휴대폰에서 | 어디 |
|---|---|---|
| 시설 그림·영상 | 세로로 들면 `-portrait` 판(720×1080): Codex가 만든 세로 원화(외관·실내, 봄, 건물은 가운데 66% 폭 안)를 공원과 같은 SegFormer 계절 칠하기로 여름·가을·겨울로 바꾸고, 문 열림 영상은 그 정지 그림 두 장에서 렌더. 블러 없음. 대회장·레슨장·상점 × 사계절의 영상(`<곳>[-계절]-portrait.mp4`), 외관(`-portrait-0.jpg`), 실내(`<곳>-portrait-in.jpg`, 레슨장만 계절별) | `park-season.js` `tallArt`·`destArt`, 영상 `tools/render-door-portrait.py`, 원화·계절 그림·계절 스크립트 `.cache/portrait-art/`(git 제외) |
| 폰 돌리기 | 시설 안에서 세로↔가로가 바뀌면 그림을 맞는 판으로 바꿈 | `park.js` `matchMedia('(orientation:portrait)')` |
| 신청서·레슨 접수 | 세로에서 제목 바로 아래(150px)부터, 아래는 LAB 버튼 자리를 비움. 가로로 눕히면 오른쪽에 붙이고 세로 가운데(`top:50%`)에 두어 왼쪽 위 시설 제목과 겹치지 않음 | `park.css` |
| 레슨 접수 AI 연습 | 종목은 단식·복식 두 칸과 작은 '15점 고정' 표시를 한 줄로, 조는 4칸 × 2줄 버튼(조 이름 + 입문·기초…). 레슨 방식 카드는 고른 뒤 설명을 숨겨 작게, 조 설명은 아래 요약 한 곳에서(`.tier-blurb` 숨김). 체크 동그라미는 레슨 방식에만. 360×748 세로에서 스크롤 없이 다 보임 | `park.js` `lessonBoard`(`.lesson-board`, `.fmt-row` 클래스만 추가), `park.css` |
| 도장 | 종이 안쪽에 작게(종이 밖 짙은 판 위에서는 곱하기 색이 사라져 잘려 보였음) | `park.css` `.stamp` |
| 키 안내 | `kbd`(Esc·Enter·숫자·샷 키) 숨김. 돌아가기는 화면의 뒤로 버튼·폰 뒤로가기 | `park.css` |
| 선수증 | 아래 버튼 세 개 한 줄, 메달 줄은 두 줄이 고리 한 점에서 만나는 V자 | `park.css` `.lanyard::before/::after` |
| 공원 | 세로 화면은 원화 전체 폭(위는 이어 그린 하늘) | 위 '공원' 행 |
| 설정 | 키 설정·'기본 키로 되돌리기' 대신 터치 조작 안내(이동·대시·공격·올리기·놓기·점프 칸마다 움직이는 SVG 그림: 누르는 곳 + 하는 일, `TOUCH_HELP`·`touchArt`) + 버튼 위치 설정, 저장 안내는 쉬운 말로. 경기 중 설정도 같은 창 | `park.js` `renderSettings` |
| 안내 문구 | LAB 노트의 '마우스·드래그' 문구, 상점 '드래그해서 돌려 보기'를 터치 말로 | `park.js` |
| 경기 상단 버튼 | 조작법 `circle-help`(?) · 설정 `settings`(톱니) · 일시정지, 46px 둥근 버튼 | `m/index.html`, `court.css`, `vendor/lucide/court.svg` |
| 파워 게이지 | 세로 화면에서는 오른쪽 가장자리, 화면 높이 17%(상단 버튼 아래)부터 세로 10칸(시작 때 선수 이름 배너와 겹치지 않게 12-08 위로 올림), 아래에서 위로 차고 '파워 · %'는 그 아래. 가로 화면은 예전처럼 점수판 아래 가로 줄 | `court.css` 끝 |

### 매치 로딩 화면 (2026-12-06)

멀티(친구 대전·대회 출전) 신청서를 내면 체육관 입장 영상 **전에** 나온다(`submitArena`).
- 배치: 왼쪽 상대 팀 메달(선수 카드), 오른쪽 우리 팀 메달(나 → 파트너 순), 가운데 VS와 경기 종류, 아래 로딩 게이지. 빈 자리는 "AI 선수"와 방 평균 급수.
- 게이지는 실제 단계를 따른다: 서버 연결 확인(`roomState`) → 경기장 불러오기(iframe `ready`) → 선수 입장 확인(`arenaReady`) → 연결 안정화(앞 단계가 0.9초 유지). 모두 끝나고 최소 2.6초가 지나면 100% → 입장 영상 → 경기. 20초 안에 준비되지 않거나 방 연결이 끊기면 안내 후 공원으로 돌아간다.
- 배경 3종 무작위(`BACKDROPS`): 사용자가 준 참고 그림을 그대로 쓰고, 메뉴 버튼(게임 시작·AI 연습·튜토리얼)과 오른쪽 위 사용자 표시만 지웠다. `lobby/park/vs-tunnel.webp`(코트 01로 가는 터널), `vs-callroom.webp`(콜룸, 안내판은 빈 화면), `vs-entrance.webp`(공원 체육관 입구). 레드 vs 블루 그림은 사용자 요청으로 뺐다(12-06). 배경을 바꾸려면 같은 이름의 webp 파일만 바꾸면 된다.
- 가운데 경기 종류는 실제 설정을 쓴다: "복식 · 15점 · 친구 대전"처럼 단식/복식, 15점, 친구 대전/대회 출전. VS 글자는 기울어진 S가 잘리지 않게 좌우 여백을 둔다.
- 긴 이름·등급: 선수 카드의 이름과 등급, 신청서 등급 메달은 글자 수에 따라 글자 크기를 줄인다(`park.js` `fitScale`, CSS `--fit`).

### 선수 배너 (2026-12-06 기준)

- 경기 시작 후 **4초만** 보이고 0.6초 동안 사라진다. 랠리마다 다시 뜨지 않는다. 모든 게임(정규전·AI 연습·레슨·온라인)에 적용된다.
- 디자인: 원본 배너 그림(`lobby/park/player-banner.png`)을 그대로 쓴다. 투명 프레임 `player-banner-frame.png`(260×61)를 세 조각으로 나눠 그린다(border-image).
  - 왼쪽 82px 조각: 얼굴
  - 가운데 조각: 이름 / 등급이 들어가는 패널. 이 부분만 글자 길이에 맞춰 늘어난다.
  - 오른쪽 40px 조각: 화살표 꼬리
- 화살표는 늘어나지 않고 **항상 선수를 가리킨다**. 배너가 선수 오른쪽에 있으면 프레임을 좌우로 뒤집는다(`.flip`). 글자는 뒤집지 않는다.
- 위치: 화살표 끝이 선수 **머리 높이(1.35m)**에 오고, 몸 옆 바깥쪽에 붙는다(몸 반폭 × 1.1 + 4px). 복식에서는 같은 팀 둘 중 왼쪽 선수는 왼쪽, 오른쪽 선수는 오른쪽에 둔다. 같은 팀이 없으면(단식·헌볼 레슨) 상대·코치 배너는 **왼쪽**, 내 배너는 **오른쪽**에 둔다(12-06 3차). 웹과 모바일(가로·세로)이 같은 규칙이다. 공간이 없으면 반대쪽에 둔다. 위치 계산은 `park.js`의 `park-player-anchors`, 높이는 `match.js`의 `placeParkLabels`에 있다.
- 표시 내용: 상대가 AI면 등급만 보이고, 온라인이면 이름과 등급이 보인다. 온라인의 빈 자리 AI는 방 평균 급수로 표시한다(서버 AI와 같은 값). 레슨장에서는 상대 쪽을 **"코치님"**으로 표시한다. 헌볼 레슨은 등급 없이 "코치님"만, AI 연습은 "코치님 / 고른 조"로 표시한다. 헌볼 레슨에는 나와 코치 배너만 나온다.

---

## 5. 경기 엔진(규칙·물리·AI)

| 기능 | 위치 | 로직 요약 |
|---|---|---|
| 득점·서브 순서 | `simulation.js` | 15점 단판, 14:14부터 2점 차, 21점 상한. 복식 서브 위치·로테이션 |
| 셔틀 비행 | `physics.js` `integrate` | 중력 + 속도 제곱 항력. 샷별 발사 각·속도 |
| 키 샷 결정 | `simulation.js` `keyShot` | 누른 키(공격/올리기/놓기) + 콕 높이·위치로 샷 종류 결정(아래 표) |
| 타이밍 판정 | `simulation.js` `gradeFive`·`timingError`·`contactRing` | EARLY · GOOD · PERFECT(±0.07초) · BAD · LATE. 판정별 파워·삑샷 확률. 판정 오차(`timingError`: 실제 타점 시각, 튜토리얼 보정 포함)와 화면 원(`game.timing()`)이 같은 값을 쓴다. 안쪽 원은 초당 40px(`RING_SPEED`)로 움직여 20px 목표에 맞는 순간이 PERFECT다(PERFECT 경계 2.8px, EARLY 경계 7.2px). 판정 글자는 `lastShot.grade`(장비 판정 폭 포함) |
| 코스 | `simulation.js` `laneX`·`aimShot` | 누르는 순간 방향키: ← 왼쪽, ↑/없음 가운데, → 오른쪽. 상대 위치 기준 빈 곳 |
| 랠리 압박 | `simulation.js` `pressure`·`killChance` | 강한 공이 이어지면 받는 쪽 실수 확률 증가 |
| 파워 게이지 | `simulation.js` | 스매시·드라이브를 타이밍 맞춰 치면 충전. 가득 차면 다음 스매시가 파워 샷 |
| 장비 효과 | `gear.js` + `simulation.js` `gearEffect` | 라켓·신발 능력치. 온라인에서는 서버가 id로 다시 조회(클라이언트 값 불신) |
| AI | `simulation.js`, 수치 `ranks.js` `tiers` | 등급별 발 속도·반응·실수율·공격성 |
| 레슨 코치 | `simulation.js` `FEEDS`·`coachReturn`, `match.js` `LESSONS`·`tutTick` | 아래 "헌볼 레슨" 참고 |

### 헌볼 레슨 (2026-12-06 기준)

| 레슨 | 방식 | 코치가 하는 일 |
|---|---|---|
| 스매시 · 클리어 · 드롭 | **랠리** (`rally:true`) | 높게 올려 주고, 내가 친 공을 따라가 다시 올려 준다 |
| 커트 · 드라이브 · 헤어핀 · 언더 · 수비 | **매번 새 콕** (`rally:false`) | 내가 친 공은 받지 않고 다음 콕을 준다. 헤어핀은 네트 앞 무작위 위치에 떨군다. 수비는 여러 코스로 스매시한다 |

- 각 콕은 앞 콕이 떨어지고 **1.5초 뒤**에 나온다(`FEED_GAP`). 준비할 시간을 주기 위해서다.
- 신청서에서 고른 순서대로 진행한다. 한 레슨에서 3번 치면 다음 레슨으로 넘어간다.
- 레슨이 시작되거나 바뀔 때마다 화면 위쪽에 **"레슨 n / 전체 · 이름 · 설명"** 안내가 2.8초 동안 나온다(`announceLesson`). 코치는 안내가 끝난 뒤에 시작한다.
- 설명은 **무엇을 눌러 보라고** 알려 준다(12-06). 컴퓨터에서는 지금 설정된 키 이름(예: "W(공격) 키를 눌러 내리꽂아 보세요", 방향키), 휴대폰에서는 화면 버튼 이름("공격 버튼을", "이동 스틱으로")을 쓴다. `LESSONS[].how()`가 `pressKey`·`moveBy`·`crossBy`로 문장을 만들며, 레슨 목록 설명에도 같은 문장이 쓰인다.

### 경기 선수와 상점 피팅 모델

경기 선수 네 명과 상점 피팅은 같은 Blender 모델 `game/assets/club-player.glb`를 사용한다. 기본 복장은 클럽 블루와 검은 반바지다. 기존 흰 티도 상점에서 무료로 장착할 수 있다. 유니폼과 신발 색은 선수별 재질에 적용한다.

`game/render/figure.js`의 `poseLimbs`는 몸통의 어깨·골반에서 기존 스윙의 그립과 풋워크의 발목까지 팔꿈치·무릎 위치를 구한다. 표시는 손과 발의 현재 좌표를 따라가며, 판정은 기존 경기 엔진이 처리한다. AI의 모션 원본은 `player.glb`, 편집용 캐릭터 제작 스크립트는 `game/assets/source/build_club_player.py`다.

### 로컬 모션 비교 실험실

`node tools/pose-lab-server.mjs 5180`로 실험실 서버를 실행한 뒤 `/motion-lab/club/`을 연다. `club-player.glb`에 `player.glb`의 기존 타구 및 풋워크 9종을 재생한다. 타구 시점은 `clip-contacts.json`에서 가져오며 해당 프레임의 줄 중심을 미리보기 콕의 접촉점으로 삼는다. 몸통 회전과 발 디딤은 원래 골격에서 가져오고 큰 머리 주변 손 위치는 피규어 비율에 맞춘다.

퍼펙트 스매쉬에서는 캐릭터·라켓·콕의 재생 시간을 함께 멈추고 타점에 링을 한 번 그린다. 기본 정지는 50ms이며 0~300ms로 조절한다. 일반·점프 스매쉬는 준비, 백스윙 끝, 타점, 팔로스루의 손 위치와 라켓 회전을 뽑아 키 사이에서 되튐 없이 보간한다. 스매쉬·점프 스매쉬·클리어·드롭(`OVERHEAD`)은 이 경로를 쓰고 타점 키를 직접 정한다. 손은 머리 오른쪽 바깥, 어깨 위(`CONTACT_HAND`, 가슴 기준 0.40·0.06·-0.12m)에 두고, 라켓은 바깥으로 10° 기울인다. 클리어·드롭은 자루를 세워 줄 중심이 머리 바로 위에 오고, 스매쉬는 앞으로 25°(`SMASH_LEAN`) 눕혀 줄 중심이 머리보다 약 0.45m 앞에 온다. 줄 면은 네트를 향한다. 몸은 타점 0.3초 전부터 돌아 임팩트 때 네트를 정면으로 보고, 0.25초 동안 원래 동작의 회전으로 돌아가며 왼쪽으로 약 25~30° 돈다. 타점 시각은 `clip-contacts.json` 그대로이며 경기용 데이터는 바꾸지 않았다. 헤어핀과 언더(`LOW_PATHS`)도 같은 경로를 쓴다. 헤어핀은 타점 0.1초 전부터 0.25초 뒤까지 라켓을 바닥과 평행하게 눕혀 오른쪽 앞(자루 0.82, 0, -0.57)으로 뻗는다. 언더는 오른쪽 앞 낮은 곳(손 가슴 기준 0.36·-0.28·-0.12m, 줄 중심 바닥 위 약 0.54m)에서 맞고 그 자리에서 앞위로 올라가며, 라켓 끝은 바닥 위 0.42m 아래로 내려가지 않는다. 줄 면은 앞뒤가 같아 보이므로 직접 정한 키마다 자루를 축으로 반 바퀴 돌릴지 골라 키 사이 회전 합이 가장 작게 한다. 모든 동작에서 라켓 머리 테두리의 가장 낮은 점이 바닥 위 5cm(`FLOOR_CLEAR`)보다 내려가면 손잡이를 축으로 라켓을 들어 올린다.

실험실의 대쉬 스텝(`DASH_STEPS`)은 방향키(WASD)를 누른 채 L-Shift를 누르거나 방향 버튼을 눌러 시연한다. 방향이 없으면 앞이다. 네트 쪽 45° 안(대각선 앞 포함)은 런지 스텝, 좌우는 사이드 스텝, 뒤쪽 45° 안(대각선 뒤 포함)은 게임의 기존 대쉬를 그대로 쓴다. 런지는 `lunge` 클립의 내딛기(0.40→0.96초)를 0.22초에, 사이드 스텝은 `shuffle`의 0.15→0.95초를 0.26초에 재생하고 잠깐 버틴 뒤 준비 자세로 돌아온다(전체 0.82초·0.72초). 런지는 무대(`stage`)를 돌려 대쉬 방향으로 내딛되, 회전은 처음 0.12초에 들어오고 복귀하며 풀린다. 왼쪽 사이드 스텝은 오른쪽 클립을 x축 대칭으로 뒤집는다(좌우 다리 교체, 자세 쿼터니언 (x, -y, -z, w), 라켓 손은 원래 빈손 경로). 게임 경기 이식은 아래 절을 본다. 일반 시연과 직접 타격으로 비교할 수 있다. 직접 타격의 판정 창은 클립 시간 기준 접촉 직전 90ms다. 이 효과는 사용자 검토 중이며 경기 엔진과 연결하지 않았다.

### 실험실 동작의 경기 이식 (2026-12-07)

사용자 결정(12-07): 내 선수 라켓도 실험실 규칙을 따른다. 12-03 기준이던 "타점에서 줄 면을 타구 방향에 정면으로 맞춘다"는 드라이브에만 남고, 나머지 샷은 아래 모양으로 바뀌었다.

- **퍼펙트 정지**: `game/racket/config.js`의 `timing.hitStopMs`(50ms). `game/screen/match.js`의 `holdImpact()`가 내 선수(id 0)의 스매쉬가 화면 판정 `Perfect`(`qualityLabel`)일 때 50ms 동안 프레임 진행을 멈춘다. 오프라인은 120Hz 틱 루프를 임팩트 틱에서 바로 끊어, 멈춘 화면에 콕이 아직 줄에 붙어 있다(스매쉬는 한 프레임에 1m 넘게 날아가므로 다음 프레임에서 멈추면 정지가 느껴지지 않았다). 샷은 `lastShot.seq`로 구분한다(온라인 스냅숏은 `lastShot`을 매번 새로 복사한다). 온라인은 화면 시계만 멈추고 서버 판정에는 영향이 없다.
- **팔로스루 복귀**(12-07 사용자): 점수와 상관없이 임팩트 0.3초(`CUT_AFTER`, 헤어핀 등 짧은 타구는 0.16초) 뒤 바로 준비 자세로 돌아온다. 전에는 끝 자세를 약 1.1초 유지하고 다음 콕이 넘어올 때만 끊어서, 랠리가 끝나면 라켓이 그대로 멈춰 점수를 딴 것이 티가 났다.
- **판정 글자**: 내 타구 이름표(`#shot-tag`) 위에 판정을 작은 영어(첫 글자만 대문자) `Perfect`·`Good`·`Early`·`Late`·`Bad`로 표시한다. 서브는 판정 없이 이름만 나온다. 기술명은 흰색이고 판정 글자만 색을 입힌다: Perfect 초록 `#74ff9b`, Good 노랑 `#ffe066`, Bad 주황 `#ffab57`, Early 파랑 `#7cc8ff`, Late 빨강 `#ff6963`(`court.css`).
- **내 선수 스윙**(`game/racket/swing.js` `LAB` 표): 실제 타점 위치는 그대로 두고 타점에서의 자루·줄 면 방향만 정한다. 스매쉬는 자루 (sin10°, cos25°·cos10°, -sin25°·cos10°)로 바깥 10°·앞 25°, 클리어·드롭·커트는 바깥 10°로 세운다. 이 세 가지는 줄 면이 네트를 향하고, 임팩트 뒤 몸이 왼쪽으로 `FOLLOW_TURN`(25°) 돈 뒤 복귀한다. 헤어핀(net·crossNet)은 자루 (0.82, 0, -0.57) 수평에 면이 위를 향하며 팔로스루도 눕힌 채 끝난다. 언더(lift)는 오른쪽 앞 낮은 곳에서 맞고 `RISE` 키로 앞위로 올라간다. 롱 서브는 숏 서브와 같은 모션이며 보내는 길이만 다르다(12-07 사용자). 방향은 타점이 몸 왼쪽이면 좌우 대칭으로 뒤집는다. 손이 닿는 범위(`GRIP_REACH`·`GRIP_CLEARANCE`)는 기존 그대로다.
- **AI 스윙**(`game/render/court.js` `AI_LAB`): 포핸드 클립에만 적용한다. 스매쉬·점프 스매쉬는 앞 25°, 하이 클리어·플랫 클리어·드롭·커트는 세운 자루로, 클립의 줄 중심 위치는 유지한 채 타점 0.25초 전부터 모양에 섞여 들어가 0.15초 뒤 클립으로 돌아간다. 이때 몸은 타점 0.3초 전부터 네트 정면으로 돌고 0.25초 동안 클립의 회전(왼쪽)으로 돌아간다. 헤어핀은 -0.1~+0.25초 수평, 언더는 타점 뒤 0.15·0.3초 키로 위로 올라간다. 백핸드 클립은 바꾸지 않았다.
- **바닥 닿음 방지**: `keepOffFloor()`가 내 라켓과 AI 라켓 모두 매 프레임 머리 테두리 16점 중 최저점이 바닥 위 5cm(`FLOOR_CLEAR`)보다 낮으면 손잡이를 축으로 들어 올린다. 먼저 손잡이 높이에서 라켓 최대 길이(`ring.reach`)를 빼 바닥에 닿을 수 없으면 바로 끝내고, 라켓 자신의 행렬만 갱신한다(메시 하위 노드는 렌더러가 갱신).
- **임팩트 면 규칙**: 12-03의 '임팩트 ±0.15초 동안 줄 면을 콕 쪽으로 정면'은 드라이브에만 적용한다(`squareFace`). 실험실 모양 샷은 타점에서 정한 줄 면(오버헤드는 네트, 헤어핀·언더는 위)을 유지한다. 이전에는 실제 경기에서 들어오는 콕 방향이 이 면을 덮어써 헤어핀 라켓이 세워질 수 있었다.
- **대쉬 스텝**(내 선수): `match.js`의 `startDash(d)`가 `court.dash(x, y)`를 부른다(x 오른쪽, y 앞, 몸 기준). 앞 45° 안은 런지(오른발 0.55m 내딛고 왼발 뒤로, 골반 0.12m 낮춤, 내딛기 0.22초·버팀 0.1초·복귀 0.23초), 좌우는 사이드 스텝(진행 쪽 발 바깥으로, 반대발 따라 붙음, 0.26초), 뒤 45° 안은 기존 대쉬 보폭 그대로다. 이동 속도·판정은 바꾸지 않았고 발·골반 표시만 바뀐다. AI는 기존 풋워크 클립을 쓴다.

### 라켓 크기

모든 선수의 라켓을 같은 크기로 그린다(`court.js` `RS = 1.9`, PC·모바일 공통). 손잡이에서 줄 중심까지 `stringBedHeight(0.455) × 1.9`다. 다른 선수의 GLB 라켓도 같은 길이가 되도록 배율을 맞춘다.

### 3키 샷 표

| 키 | 머리 위(1.55m 이상) | 가슴~허리 | 네트 앞 | 서브 |
|---|---|---|---|---|
| 공격(W) | 2.0m 이상 스매시, 아래 드라이브 | 드라이브 | 1.25m 이상 푸시 | 롱 서브 |
| 올리기(Q) | 클리어 | 언더 | 언더 | 롱 서브 |
| 놓기(E) | 코트 뒤쪽 드롭, 중간~앞 커트 | 커트 | 헤어핀(←/→ 함께면 크로스) | 쇼트 서브 |

---

## 6. 조작(키보드·모바일)

PC는 **키보드만** 쓴다. 마우스 조작은 2026-12-06 사용자 지시로 삭제했다. 시뮬레이션의 흔들기 판정 코드(`readFlick`)는 규칙 파일에 남아 있지만 화면에서는 쓰지 않는다.

| 동작 | PC 기본 키 | 모바일 |
|---|---|---|
| 이동 | 방향키 | 왼쪽 아래 고정 조이스틱 |
| 대시 | L-Shift (또는 같은 방향키 두 번) | 조이스틱을 **같은 방향으로 두 번 빠르게** 밀기 |
| 점프 | Space | **점프 버튼**(놓기 오른쪽, 올리기 왼쪽 아래) |
| 공격 · 올리기 · 놓기 | W · Q · E | 오른쪽 아래 세 버튼. 버튼 아래에 지금 나갈 기술 이름 표시 |
| 메뉴 | Esc | Ⅱ 버튼 |

- 키 바꾸기: 설정 → 키 설정 (`settings.keys`, 로그인 시 계정에도 저장).
- 모바일 버튼 위치: 설정 → 터치 버튼 위치 설정 (`game/screen/touch-layout.js`). 휴대폰 설정 창에는 키 설정 대신 터치 조작 안내가 나온다(12-08).
- 대시 곡선: 0.3초 동안 사인 곡선으로 최대 2.1배(`match.js` `dashInput`). 키보드·터치·온라인 공통.
- 조작 안내 창: `game/guide/guide.js` `thirdGuide`. 상세 규칙: [`docs/keyboard-controls.md`](keyboard-controls.md).

---

## 7. 등급·승급 포인트

파일: `game/rules/ranks.js`(공통 규칙). 서버 기록은 `server/src/accounts.js` `career`, 게스트 기록은 브라우저 `localStorage`의 `minton-ranked-log`에 둔다.

| 규칙 | 값 |
|---|---|
| 등급(8) | 초심 → D조 → C조 → B조 → A조 → 자강조 → 실업 선수 → 국가대표 |
| 시작 | **모든 신규 유저는 초심 0P** |
| 승리 | `10 + 1.5 × 점수 차`, 최소 12P, 최대 40P |
| 패배 | `-(5 + 1.2 × 점수 차)`, 최소 -6P, 최대 -30P |
| 승급 | 100P 도달 → 다음 등급, 넘친 포인트는 최대 30P까지 이월 |
| 강등 | 0P 미만 → 아래 등급 60P (초심은 0P에서 멈춤) |
| 반영되는 경기 | 싱글 정규전(**내 등급** AI), **대회 출전**(빠른 대전) |
| 반영 안 되는 경기 | AI 연습, 헌볼 레슨, 친구 대전, 내 등급보다 낮은 AI 정규전 |

```mermaid
sequenceDiagram
  participant C as 경기 화면(match.js)
  participant W as Worker
  participant D as D1
  Note over C: 싱글 정규전 종료
  C->>W: POST /api/account/result {match, rank, won, margin}
  W->>D: INSERT ranked_log
  W-->>C: standing {rank, points, last}
  Note over C: 대회 출전 종료 (온라인)
  W->>D: Room.finish → 각 계정 현재 등급으로 INSERT ranked_log
  W-->>C: {t:'over', score, winnerTeam}
  C->>C: applyResult로 같은 계산 → 결과 카드 (게스트는 localStorage에 기록)
```

- 등급은 **기록을 처음부터 다시 계산**(`replay`)해서 정한다. 따라서 기록(`ranked_log`)만 있으면 언제든 같은 결과가 나온다.
- 대회 출전 기권: 나간 사람은 목표 점수(15)만큼 진 것으로, 남은 상대 팀은 승리로 기록한다. 같은 팀이 나가서 진 사람은 기록하지 않는다.
- 12-04 이전 기록(`ranked_wins`)은 승리 1회 = +10P로 다시 계산한다(`legacyEvents`).

### 급수 색 (2026-12-06)

급수를 보여 주는 모든 곳은 `class="tier-fx" data-tier="0~7"` 하나로 칠한다(정의: `lobby/park.css` 맨 아래). 글자만 칠할 곳(선수 카드 앞면 등급)은 `.tier-text`.
적용 위치: 공원 툴팁·메뉴·프로필 카드(`park-live.js` `who()`), 경기 배너(`park.js` `prepareBadges`), 로비 오른쪽 위 배지와 선수 카드(`data-bind="tier"` → `bind()`가 `data-tier`를 넣음), 계정 패널(`home.js` `tierBadge`).

| 등급 | 색 | 효과 |
|---|---|---|
| 초심 | 브론즈 | 빛 띠가 지나감(모든 등급 공통, 3.4초) |
| D조 | 실버 | 〃 |
| C조 | 골드 | 〃 |
| B조 | 플래티넘(하늘) | 〃 |
| A조 | 다이아(파랑) | 빛 띠가 더 빠름(2.4초) |
| 자강조 | 자수정(보라) | 〃(3.4초) |
| 실업 선수 | 루비(빛나는 빨강) | 붉은 면 위로 흰 반짝임이 지나가고 붉은 빛이 숨 쉬듯 번짐(`tier-ruby`) |
| 국가대표 | 무지개 | 무지개가 흐르며 반짝임(`tier-rainbow`) |

움직임 줄이기 설정(`prefers-reduced-motion`)에서는 애니메이션을 끈다. 색은 각 `[data-tier]`의 CSS 변수(`--t-bg`, `--t-ink`, `--t-edge`, `--t-glow`)만 바꾸면 된다.

---

## 8. 온라인 대전(친구 대전·대회 출전)

클라이언트: `game/online/online.js` (`connectOnline`, `findMatch`), 화면 쪽은 `match.js` `onlineStep`·`onlineOver`.
서버: `server/src/room.js`(경기), `server/src/queue.js`(매칭).

```mermaid
sequenceDiagram
  participant A as 플레이어 A
  participant B as 플레이어 B
  participant W as Worker
  participant Q as Queue DO (park-15)
  participant R as Room DO
  A->>W: POST /api/match/quick {mode, target:15}
  W-->>A: {ticket, ws}
  A->>Q: WS /ws/queue?mode=&target=15&t=
  B->>W: POST /api/match/quick
  B->>Q: WS /ws/queue
  Q->>R: /init {target, doubles, quick:true, need}
  Q-->>A: {t:'matched', code, ticket, ws}
  Q-->>B: {t:'matched', code, ticket, ws}
  A->>R: WS /ws/room/CODE?t=
  B->>R: WS /ws/room/CODE?t=
  R-->>A: hello / lobby / start / state(25ms) / over
  A->>R: input · swing · jump · aim · ping
```

- **친구 대전**: `POST /api/room/create`로 방을 만들고 코드(5자리)를 공유한다. 상대는 `POST /api/room/join {code}`로 들어온다. 둘 다 신청서를 제출(ready)하면 시작한다.
- **대회 출전**: 대기열 이름은 15점 공원 대회 `park-15`, 21점 기본 `global`이다. 단식은 2명, 복식은 4명(20초 뒤 2~3명이면 AI가 채움). **기기 구분 없이** 웹과 모바일이 함께 매칭된다.
- 스냅샷 크기 (12-06 최적화): 상태 메시지의 숫자는 소수 4자리(0.1mm·0.1ms)로 줄여 보낸다(`room.js` `round4`). 복식 랠리 기준 1.5KB → 1.1KB 정도다.
- 서버 시뮬레이션: `TICK = 1/120`, 스냅샷 `SNAP_MS = 25`. 서버는 클라이언트 위치를 속도 검사 후 받아들인다(내 화면은 즉시 반응). 스윙에는 보였던 시각을 실어 보내고, 서버가 그 시각의 콕으로 판정한다(지연 보정).
- **점수판** (12-06): 경기 중 왼쪽 위 점수판이 커졌다. 온라인(친구 대전·대회 출전)에서는 "우리/상대" 대신 닉네임을 쓴다. 복식은 첫 줄 "내 닉네임 / 파트너 닉네임", 둘째 줄 "상대1 / 상대2", 단식은 "내 닉네임" / "상대 닉네임"이다. 빈 자리는 "AI", 경기 중 나간 자리는 "AI 급수"로 바뀐다. 좌석 번호로 팀을 나눈다(`seat>>1`이 팀, 파트너는 `seat^1`). 코드는 `match.js` `roster`·`scoreNames()`(`lobby`·`left` 메시지에서 갱신), 긴 이름은 말줄임(…)으로 줄인다. 오프라인 게임은 그대로 "우리/상대"다. 모바일은 파워 게이지를 점수판 아래로 내렸고(12-08부터 세로 화면은 오른쪽 가운데 세로 게이지, 4절 '휴대폰 화면'), 서브 안내 같은 문구(`#match-hud`)는 웹처럼 화면 아래 가운데에 둔다(세로 화면은 조작 버튼 위).
- 결과: 계정 플레이어는 `online_results`에 기록한다. 대회 출전이면 `ranked_log`에도 기록한다(7절).
- **AI 실력** (12-06): 빈 자리와 대신 들어가는 AI는 방에 있는 사람들 급수의 **평균**(반올림, `Room.averageRank`)으로 경기한다. 예전에는 B조 고정이었다.
- **나가기·끊김** (12-06):
  - 단식, 또는 복식에서 그 팀에 남은 사람이 없으면 → 기권. 나간 팀이 진다(7절 규칙).
  - 복식에서 파트너가 남아 있으면 → 나간 자리를 AI(평균 급수)가 맡고 경기가 이어진다(`simulation.js` `release(id, rank)`, `room.js` `leave`). 나간 사람만 그 자리에서 목표 점수 차 패배로 기록(`recordLeaver`)하고, 남은 사람들은 경기가 끝난 뒤 평소처럼 기록한다. 화면에는 "AI ○○조가 대신합니다" 안내가 뜬다(`left` 메시지의 `ai`).
- **경기 중 재접속** (12-06): 경기가 시작된 뒤 연결이 끊기면 바로 나간 것으로 치지 않는다.
  - 서버(`room.js`): `hello`에 자리별 비밀 키 `resume`(UUID)를 준다. 소켓이 닫히거나 `SILENT_MS`(6초) 동안 아무 메시지도 없으면 `drop(seat)` → 그 자리를 AI(평균 급수)가 잠시 맡고(`release`) 모두에게 `away {seat, ai, grace}`를 보낸다. `GRACE_MS`(60초) 안에 `/ws/room/:code?resume=키`로 다시 들어오면(`resume`) 자리를 돌려받고(`simulation.js` `claim`) 모두에게 `back`을 보낸다. 다시 들어온 사람에게는 `hello {resumed:true}`와 최신 `state`(끝났으면 `over`)를 바로 보낸다. 60초가 지나면 그때 `leave`(위 나가기 규칙: 단식 기권, 복식 AI 대체)를 한다.
  - 연결된 사람이 아무도 없으면 경기 시계를 멈춘다(AI끼리 점수를 내지 않게).
  - 일부러 나가는 경우(공원으로 돌아가기·결과 화면 나가기)는 공원이 경기 창을 닫기 전에 `mintonLeave()`를 불러(`park.js` `stopMatch`) `bye`와 닫기 코드 4000을 보내고, 서버가 바로 `leave`한다. 새로고침·탭 닫기는 나가기로 치지 않는다.
  - **새로고침 재접속** (12-06, 사용자 "새로고침해도 경기 재접속"): 경기 중에는 `match.js`가 브라우저 저장소 `localStorage['minton-resume']`에 `{code, key, ws, seat, doubles, target, quick, at}`을 둔다(시작할 때, 2초마다, `pagehide` 때). 공원(`park.js` `resumeOnline`)이 열릴 때 57초 안의 기록이 있으면 대기실·로딩 화면 없이 `/play/?online=resume`(모바일 `/m/`)을 열고, `connectOnline({resume})`이 `?resume=키`로 바로 붙는다. 서버는 `hello {resumed, players…}`를 보내고, 화면은 `handlers.resumed` → 점수판 이름·배너를 채운 뒤 경기로 들어간다("경기로 돌아왔습니다"). 소리·마우스 고정에는 클릭이 한 번 필요해 일시정지 창이 뜰 수 있으며, 그때 문구는 "경기로 돌아왔습니다. 경기 계속을 누르면 바로 이어서 칩니다."다. 실패(60초 초과)하면 공원에 안내 토스트를 띄우고 경기 창을 닫는다. 기록은 경기가 끝나거나 나가면 지운다. 재접속한 경기는 플레이 횟수를 다시 세지 않는다(`started.resumed`).
  - 클라이언트(`online.js` `connectOnline`): 경기 중 소켓이 닫히거나 3.5초 동안 아무것도 못 받으면 0.3→0.6→1.2…최대 3초 간격으로 다시 붙는다. 한 번의 시도는 4초까지 기다린다. 인터넷이 돌아오거나(`online`) 탭으로 돌아오면(`visibilitychange`) 바로 시도한다. 핸들러는 `reconnecting`·`reconnected`·`away`·`back`, 60초가 지나면 `closed`.
  - 화면(`match.js`): 끊긴 사람에게는 "연결 끊김 · 다시 연결하는 중…" 안내가 떠 있고(`.lesson-call.hold`), 붙으면 "다시 연결됐습니다". 다른 사람들에게는 "상대/파트너 연결 끊김 · 최대 60초 동안 AI ○○가 대신 칩니다"와 "복귀"가 뜬다. 60초가 지나면 끊긴 사람 화면은 "패배 · 연결이 60초 넘게 끊겨 경기에서 빠졌습니다"로 끝난다.
  - **탭을 닫았다 다시 열어도** (12-06 2차): 저장소가 `localStorage`라 탭·창을 닫고 57초 안에 사이트를 다시 열면 같은 방식으로 돌아간다. 경기 중인 탭은 Web Lock `minton-match`를 쥐고 있고(`holdMatchLock`), 공원은 잠금이 비어 있을 때만 재접속한다(`matchLockFree`). 그래서 경기 중에 다른 탭을 열어도 자리를 빼앗지 않고 "다른 창에서 경기 중입니다" 토스트만 띄운다. 그래도 다른 곳에서 같은 키로 들어오면 서버가 예전 소켓을 4003으로 닫고, 그 화면은 "다른 창에서 이 경기를 이어서 하고 있습니다"로 공원에 돌아간다(저장 기록은 지우지 않음).
  - **다른 기기에서도** (12-06 3차, 로그인한 계정만): 경기가 시작되면 방이 D1 `active_games(account, code, at)`에 계정마다 지금 방을 적고(`room.js` `listActive`), 끝나거나 나가면 지운다(`unlistActive`). 공원은 이 기기에 재접속 기록이 없으면 `GET /api/match/active`를 부른다. Worker는 세션 계정의 방에 `/seat?account=`로 물어 그 자리의 키를 받아 돌려준다(자리가 없거나 경기가 끝났으면 행을 지우고 `game:null`). 그 자리가 끊겨 있으면(`away`) 바로 재접속하고, 다른 기기에서 아직 경기 중이면 "다른 기기에서 경기 중입니다 · 이 기기에서 이어서 하기 / 그대로 두기" 창을 띄운다(`park.js` `checkActive`·`askTakeOver`, `.resume-ask`). 열려 있던 경기 창을 먼저 닫은 뒤 기록을 저장한다(닫히는 창의 `mintonLeave`가 기록을 지우므로). 기록 없이 `?online=resume`이 열리면 혼자 하는 경기를 시작하지 않고 공원에 "이어할 경기 정보를 찾지 못했습니다"를 알린다. 가져오면 원래 기기는 4003으로 닫히고 공원에 "다른 창이나 기기에서 이 경기를 이어서 하고 있습니다"가 뜬다. 끊긴 뒤 60초 안이어야 한다(방의 유예 시간). 손님(로그인 안 함)은 같은 브라우저에서만 이어진다.
  - 서버를 배포하면 진행 중인 방이 새로 시작되므로 그 순간의 경기는 이어지지 않는다(재접속 키가 사라짐 → `error expired`).
  - 재접속은 경기가 시작된 뒤에만 받는다. 시작 전에 끊긴 자리는 바로 비워지므로 그때의 `?resume=`은 `error expired`로 거절한다.

---

## 9. 라이브 공원

클라이언트: `lobby/park-live.js` (`startLive`), 연결은 `lobby/park.js` 끝부분. 서버: `server/src/park.js` (`Park` Durable Object, 인스턴스 `main` 하나).

### 기획

- 로비에 접속한 사람이 웹·모바일 구분 없이 공원을 **자동으로 걸어 다닌다**(NPC처럼).
- 마우스를 올리면 프로필 툴팁(이름 옆 등급, 포인트, 전적, 접속 기기)이 뜬다.
- 누르면 **대화하기 / 대결 신청 / 프로필 보기** 메뉴가 열린다. 내 아바타를 누르면 내 선수증이 열린다.
- 대화는 1:1이다. 상대 머리 위 말풍선(5초)과 알림으로 보이고, 80자로 제한된다.
- 대결 신청은 단식 15점 친구 대전으로 이어진다. 20초 안에 응답이 없으면 거절로 처리한다. 경기 중인 사람은 자동으로 "경기 중" 응답을 보낸다.

### 설계: 위치를 보내지 않는 동기화

```mermaid
flowchart LR
  S["Park DO<br/>입장 시 seed·since 부여"] -->|welcome / join| C1["화면 1"]
  S -->|welcome / join| C2["화면 2"]
  C1 --> W1["walker(seed, since).at(now)"]
  C2 --> W2["walker(seed, since).at(now)"]
  W1 -.같은 위치.- W2
```

- 서버는 각 접속자에게 `seed`(난수 씨앗)와 `since`(입장 시각)만 준다. 모든 화면이 같은 씨앗으로 **같은 산책 경로**(길 그래프의 노드 사이 이동 + 쉬는 시간)를 재생한다.
- 그래서 위치 패킷이 없다. 네트워크가 느려도 끊기거나 버퍼링되지 않는다. 서버 시각과의 차이(`offset`)는 `welcome.now`로 맞춘다.
- 길 그래프: `GRAPHS.web`(데스크톱 원화 %)과 `GRAPHS.touch`(모바일 세로 원화 %). 그림이 다르므로 같은 사람이 각 그림의 다른 길을 걷는다. 쉬는 지점은 노드에서 조금씩 흩어진다.
- 공원 그림을 바꾸면 **노드 좌표를 다시 찍어야 한다.**
- 걷는 길 (12-06 2차): 그림의 포장된 길을 모두 그래프에 넣었다. 웹 그림은 체육관 왼쪽 산책로(W1~W4), 계단 앞 광장(P·A·B), 난간과 잔디 사이 강변 길(R1~R4), 레슨장 앞길과 야외 코트(C1~C3·CT), 상점 앞길(S1·G), 아래로 이어지는 큰 길(M1~M3·H~L)이다. 모바일 그림은 체육관 계단 앞, 다리(r1~r3), S자 길(c1~c5), 상점 앞 디딤돌(s), 강변 길(m1~m5)이다. 노드를 찍을 때는 그림 위에 격자와 그래프를 그려 모든 노드가 포장 위에 있는지 확인했다.
- 건물 출입 (12-06 2차): 대회장·레슨장·상점 문 앞이 `doors` 노드다(웹 `AD D SD`, 모바일 `AD LD SD`). 문으로 가는 사람은 문 위치로 정확히 걸어가며 마지막 0.7초 동안 작아지며 사라지고(들어감), 안에서 5~15초 머문 뒤 다시 커지며 나온다. 안에 있는 동안은 그림·이름표·클릭 영역을 숨긴다. 이것도 씨앗으로 정해지므로 모든 화면에서 같은 사람이 같은 때 드나든다.
- 내 정보 바뀜 (12-07): 공원 입장(`POST /api/park/enter`)은 그 순간의 로그인 세션으로 이름(계정이면 닉네임)과 급수를 정한다. 공원에서 로그인·로그아웃해 이름·급수·포인트가 바뀌면 `park.js` `restoreProfile`이 `parkLive.rejoin()`을 불러 소켓을 닫고 바로 다시 입장한다(`minton-account`는 계정 새로고침마다 오므로 실제로 바뀔 때만). 내 캐릭터 이름표는 닉네임만 보이고, "(나)"는 마우스를 올린 프로필 카드에만 붙는다.

### 연결 안정화 (2026-12-08)

- 화면을 30초 넘게 내리면(앱을 백그라운드로, 화면 꺼짐, 다른 탭) 공원에서 나가고, 돌아오면 바로 다시 들어온다(`park-live.js` `away`). 다른 사람 화면에 없는 사람이 걸어 다니지 않고 폰은 소켓을 열어 두지 않는다. 앱 에뮬레이터에서 내리면 접속자 수가 줄고 다시 열면 돌아오는 것을 확인.
- 돌아왔을 때 30초 넘게 아무 소식이 없던 소켓(폰이 잠든 사이 끊긴 연결)은 60초 ping 확인을 기다리지 않고 바로 바꾼다.
- 입장 요청(`POST /api/park/enter`)은 10초가 지나면 포기하고 백오프로 다시 시도한다.
- 서버(`Park.sweep`): 누군가 들어올 때, 들어온 지 90초가 지났는데 90초 동안 ping(자동 응답 시각 `getWebSocketAutoResponseTimestamp`)이 없는 소켓을 내보낸다. 망을 잃은 폰이 남기는 '유령'을 정리한다. 알람을 쓰지 않아 빈 공원은 여전히 비용이 없다. 테스트 `tests/park-sweep.test.mjs`. 12-08 Worker 배포(Version `cc368937`)로 적용됐다.

### 아바타와 성능

- 모양 (Codex 12-06, Claude가 이어받아 확인): 경기 선수와 같은 클럽 선수 모델(`game/assets/club-player.glb`)에 기본 라켓을 쥐여 작게 그린다. `game/render/park-miniatures.js` `loadMiniatures(capacity, scene)`가 모델을 몸·셔츠·왼다리·오른다리 4묶음의 InstancedMesh로 합친다. `place(i, world, stride, color)`로 위치·보폭·셔츠 색을 넣고 `update(count)`로 반영한다. 다리 묶음은 엉덩이(0.47m)를 축으로 보폭만큼 돌려 걷는 모습을 만든다.
- 색: 사람마다 `seed`로 정한 무작위 색이라 모든 화면에서 같다(`colourOf`). 내 아바타는 발밑에 민트 링이 있다.
- 모션: 높이의 약 4%만큼 떠서 ±1.5% 둥실거린다(약 2.6초 주기). 걸을 때는 진행 방향으로 살짝 기운다.
- 렌더: three.js 직교 카메라 오버레이. **InstancedMesh**를 써서 묶음마다 draw call 1번이다(선수 4묶음 + 그림자, 최대 256명). 매 프레임 그리고 프레임을 건너뛰지 않는다. 픽셀 비율은 최대 1.5다.
- DOM: 클릭 영역·이름표는 `transform`으로만 움직인다. 화면 크기는 리사이즈 때만 다시 잰다. 휴대폰 세로 화면은 좁아서 내 이름표만 보인다.
- 서버: 하이버네이션 WebSocket을 써서 접속자가 가만히 있으면 비용이 없다. 클라이언트가 25초마다 보내는 `ping`에는 서버가 깨지 않고 자동으로 `pong`을 응답한다. 3초에 6개를 넘는 메시지는 버리고 `slow`를 돌려준다. 최대 200명이다.

### 동시 접속과 부하 시험 (12-06)

- 공원 DO는 접속자 목록을 한 번 만들어 두고 누가 들어오거나 나갈 때만 다시 만든다(`park.js` `people()`). 메시지마다 모든 소켓을 다시 읽지 않는다. 최대 200명.
- 계정 읽기는 동시에 보낸다: `career()` 3개, 프로필 4개+경력, 공원 입장 시 경력+온라인 기록(`Promise.all`). 로비 첫 화면과 공원 입장의 기다림이 줄어든다.
- 경기 방은 방마다 Durable Object 하나라서 방끼리 서로 느려지게 하지 않는다.
- 공원 연결(`park-live.js`): 60초 넘게 아무 응답이 없으면 닫고 다시 붙는다. 끊긴 동안 인터넷이 돌아오거나 탭으로 돌아오면 대기 시간을 건너뛰고 바로 다시 붙는다.
- 부하 시험: 서버를 켠 뒤 `node tools/load-test.mjs --park 100 --rooms 25 --seconds 30`. 공원에 손님 N명을 넣어 입장 시간을 재고, 복식 친구 방 R개(방마다 4명)가 입력을 초당 30번 보내는 동안 각자 받는 스냅샷 간격을 잰다. 계정은 만들지 않는다.
- 재접속 추가 뒤 다시 잰 결과 (12-06 2차): 공원 100명 모두 입장(p95 0.59초), 방 25개·100명 모두 시작, 스냅샷 초당 41.9회, 간격 p50 23ms · p99 50ms · 최대 83ms, 100ms 넘는 끊김 0회. 3D 경기 화면을 띄운 브라우저를 같은 컴퓨터에서 함께 돌리면 수치가 크게 나빠지므로 시험할 때는 닫는다.
- 결과 (12-06, 로컬 `wrangler dev` 한 프로세스): 공원 100명 모두 입장(입장 p95 0.5초). 방 25개·100명 모두 시작, 스냅샷 초당 41.6회, 간격 p50 29ms · p99 49ms · 최대 78ms, 100ms 넘는 끊김 0회. 두 배(공원 200명·방 50개·200명)에서도 모두 시작했지만, 방 50개가 한 프로세스를 나눠 써서 초당 31회로 줄었다. 운영 환경에서는 방마다 따로 실행된다.

### 시뮬레이션(가짜 유저)

- `?bots=N`(최대 60)을 붙이면 **그 화면에만** 가짜 유저 N명이 나온다. 로컬 개발 주소(localhost, 127.x, 192.168.x, 10.x)에서는 기본 14명이고, `?bots=0`으로 끈다. 배포 주소에서는 붙인 경우에만 나온다.
- 가짜 유저는 프로필을 보여 주고, 대화하면 정해진 문장으로 답하고, 가끔 말풍선을 띄운다. 대결 신청은 할 수 없다.

### 대결 신청 흐름

```mermaid
sequenceDiagram
  participant A as 신청자
  participant P as Park DO
  participant B as 받는 사람
  A->>P: {t:'challenge', to:B}
  P->>B: {t:'challenge', from:A}
  B->>B: 수락 → friendMatch(null): 친구 방 생성
  B->>P: {t:'reply', to:A, ok:true, code}
  P->>A: {t:'reply', from:B, ok:true, code}
  A->>A: friendMatch(code): 같은 방 입장
  Note over A,B: 둘 다 신청서 제출 → VS → 경기 (포인트 없음)
```

- 화면 배치 (12-06): 1:1 대화창(`.live-chat`, `park-live.js`)은 **오른쪽 아래**, 변경 노트 버튼(`.lab-fab`)과 노트 창(`.lab-notes`, `park.css`)은 **왼쪽 아래**에 있다. 컴퓨터와 휴대폰 모두 같다.

---

## 10. 계정·저장 데이터

| 데이터 | 게스트 | 계정 |
|---|---|---|
| 등급 기록 | `localStorage` `minton-ranked-log` | D1 `ranked_log`(+ 예전 `ranked_wins`) |
| 설정·키·버튼 위치 | `astra-third-settings`(PC), `astra-mobile-settings`(모바일) | D1 `player_data` JSON(`lobby/sync.js`가 동기화) |
| 장비 | `astra-equipment` | `player_data` |
| 플레이 횟수(신청서 번호) | 브라우저 기록 | D1 `play_entries` |
| 온라인 전적 | 없음 | D1 `online_results` |
| 금화 · 산 품목 (12-09) | 없음(경기 뒤 "로그인하면 ○○금화"만 표시) | D1 `gold_log`(잔액 = 합계), `owned_items` |

- 로그인 세션: 쿠키 `astra_session`(30일, 마스터는 1년). 비밀번호는 PBKDF2-SHA256 10만 회로 저장한다.
- **로그인 유지** (12-06, 사용자 "각 유저들 로그인 저장"): 로비가 열릴 때마다 부르는 `GET /api/account/me`가 세션 기한을 다시 30일(마스터 1년)로 늘리고 쿠키를 새로 보낸다(하루 한 번까지). 한 달에 한 번 이상 들어오는 사람은 그 기기에서 다시 로그인할 일이 없다. 로그인 기록은 계정마다 최근 20회가 `logins`에 남는다. 만료된 세션은 로그인할 때마다 지운다(`sessions(expires)` 색인, 0006).
- **아이디와 닉네임** (12-06): 아이디(`accounts.name`)는 로그인과 저장 데이터 키에만 쓰고, 다른 사람에게 보이는 이름은 닉네임(`accounts.nickname`)이다.
  - 규칙(`game/rules/nickname.js`): 한글·영문·숫자·밑줄 2~12자, 대소문자 구분 없이 **중복 불가**(DB 유일 인덱스). `게스트…`, `코치님`, `파트너`, `아우라` 같은 게임이 쓰는 말은 금지.
  - 가입: 아이디·닉네임·비밀번호 입력 → **중복 확인**(`GET /api/account/nickname?name=`) 통과한 닉네임 그대로여야 가입 버튼이 켜진다. 서버가 가입 때 한 번 더 확인한다(409).
  - 화면 이름: `/api/account/me`의 `nickname`. 방·대기열·공원 티켓 이름도 서버가 닉네임으로 넣는다(`sessionAccount`). 게스트가 보낸 이름도 닉네임 규칙을 따라야 한다.
  - 닉네임 변경권(상점 기타): `POST /api/account/nickname {nickname}`. 12-09부터 **1,000금화**를 바꾸는 순간 낸다(마스터 무료). 금화가 모자라면 402, 바뀌지 않는다.
- 개발자 마스터 계정 `game/rules/masters.js`(kimjaemin, kimjaemin1):
  - 닉네임 **아우라**(DB `nickname`이 NULL이면 아우라, 변경권으로 바꿀 수 있고 `아우라`를 넣으면 되돌림), 등급 **국가대표 100P 고정**(`career`), 금화 **9,999**(장부에 쓰지 않는 표시값), 모든 상점 품목 보유.
  - 자동 로그인: 한 기기에서 한 번 로그인하면 세션이 1년 유지되어 다음부터 자동으로 들어간다. 비밀번호 없이 마스터로 들어가는 길은 만들지 않았다(누구나 마스터가 될 수 있기 때문).
  - 비밀번호 최소 길이는 아이디에 따라 다르다(`minPassword`: 마스터 4자, 그 외 8자). 서버(`server/src/accounts.js`)와 로비 로그인 창(`lobby/home.js`, 아이디를 입력하는 동안 `minLength` 갱신)이 같은 규칙을 쓴다. 4자는 `MASTER_ACCOUNTS`의 두 아이디로 로그인할 때만 허용되고, 새 계정 만들기 창은 항상 8자다. 12-07 전에는 로그인 창이 항상 8자를 요구해 마스터가 브라우저에서 막혔다.

### 상점 기타 탭 (12-06)

| 칸 | 품목(`game/rules/gear.js`) | 적용 |
|---|---|---|
| 배너 꾸미기 | `BANNER_LOOKS` 기본·황금·네온·벚꽃·불꽃·오로라 | 경기 시작 때 **내 배너** 원화에 색·빛 필터(`.bdeco-*`, `park.js` `prepareBadges`). 다른 선수에게는 아직 전송하지 않는다 |
| 닉네임 변경권 | `RENAME_TICKET` | 중복 확인 → 변경(`renameForm`) |
| 프로필 꾸미기 | `PROFILE_LOOKS` 기본·홀로그램·골드·벚꽃·별빛·불꽃 | 선수 카드에 코팅과 빛(`.pdeco-*`, `openProfile`) |

장착값은 장비와 같이 `astra-equipment`의 `banner`, `card`에 저장되고 계정이면 `player_data`로 동기화된다. 상점 단축키 1~4.

### 금화 (2026-12-09 사용자 확정 설계, 같은 날 구현)

화면 이름은 **금화**. PC 웹·모바일 웹·앱 모두 같은 규칙이다. 금화와 구매는 서버(D1)가 처리한다.

**버는 곳**: 싱글 정규전(AI) 단식·복식, 대회 출전(자동 매칭) 단식·복식. 친구 대전·AI 연습·헌볼 레슨은 없음. 로그인하지 않은 손님은 금화 없음(경기 후 "로그인하면 ○○금화" 안내). 가입 축하금 500.

| 한 판 | 승리 | 패배 |
|---|---|---|
| 싱글 정규전 | 100 + 점수 차 × 5 | 20 + 내 점수 × 1 |
| 대회 출전 | 150 + 점수 차 × 6 | 40 + 내 점수 × 2 |

- 싱글 복식은 80%. 대회 복식은 두 사람 모두 같은 금액.
- 내 급수 배율을 곱한다: 초심 1.0 · D 1.1 · C 1.2 · B 1.3 · A 1.45 · 자강 1.6 · 실업 1.8 · 국가대표 2.0.
- 대회 출전: 오늘의 첫 승 +100, 3연승부터 승리마다 +30. 상대가 나가서 이긴 경우는 기본금만(점수 차·급수 차 보너스 없음).
- 싱글 하루 한도: 하루 3,000을 넘으면 그 뒤로는 절반만 준다(싱글 결과는 브라우저가 보내므로). 대회 출전은 한도 없음.

**급수 차이 보정(대회 출전)**: 급수 차 = 상대 급수 − 내 급수, 복식은 팀 평균 급수.

| 상황 | 금화 |
|---|---|
| 낮은 급수가 높은 급수를 이김 | 승리 금화 + 급수 차 × 40 (현상금) |
| 높은 급수가 낮은 급수에게 짐 | 패배 금화를 급수 차 1당 25% 줄임, 최소 10 |
| 높은 급수가 낮은 급수를 이김 | 승리 금화를 급수 차 1당 10% 줄임, 최대 30% |
| 낮은 급수가 높은 급수에게 짐 | 패배 금화 + 급수 차 × 10 |

**급수 혜택** (12-11 사용자: 아직 확정 아님. 승급 축하금·월급은 `TIER_BENEFITS = false`로 꺼 두고 배포, 확정되면 켠다)

- 승급 축하금(그 급수에 처음 오를 때 한 번): D 300 · C 500 · B 800 · A 1,200 · 자강 2,000 · 실업 3,000 · 국가대표 5,000.
- 월급(매달 1일, 지난달 대회 출전 4판 이상, 지난달 마지막 급수 기준): A 800 · 자강 1,600 · 실업 2,800 · 국가대표 4,000.
- 급수 보상 7개(`lobby/catalog.js`)를 금화와 함께 연다.
- 시그니처 배너·카드: 자강조 이상만 살 수 있음(자강 2,000 · 실업 3,000 · 국가대표 4,000). 산 뒤에는 강등돼도 계속 쓴다. 디자인은 UI/UX 작업공간 Claude 담당(12-09 사용자 지시).
- 보류: 경기 입장 연출, 공원 존재감(상위 선수 게시판 등) - 나중에 함께 제작.

**구현 (12-09)**

| 파일 | 하는 일 |
|---|---|
| `game/rules/gold.js` | 금액 계산(`singleGold`, `capSingle`, `tourGold`), 상수(배율·축하금·월급), 한국 시간 하루·한 달 경계, 상점 품목 가격표(`catalogItem`: `racket:` `shoes:` `uniform:` `banner:` `card:` `head:` `face:` `grip:<색>`, `rename`), `ownsItem`. 서버·로컬 서버·화면이 같이 쓴다 |
| `server/src/gold.js` | 장부(`gold_log`). `balance`, `settle`(가입·승급·월급 지급), `paySingle`, `payTour`, `buy`, `payRename` |
| `server/src/accounts.js` | `me`·모든 응답의 `user`에 `coins`(잔액), `owned`(산 품목) 추가. `result`가 금화 지급, `buy` 추가, `nickname`이 금화 결제 |
| `server/src/room.js` | 대회 출전 경기가 끝나면(`finish` → `payGold`) 남아 있던 로그인 선수마다 지급하고 `{t:'gold', total, parts}`를 보낸다. 상점 장비는 산 것만 경기에 반영(안 산 라켓·신발은 기본으로) |
| `lobby/accounts.mjs` | 로컬 서버도 같은 `server/src/gold.js`를 쓴다(node:sqlite를 D1 모양으로 감싼 어댑터) |
| `game/screen/match.js` | 싱글 정규전 결과에 `score`·`doubles`를 같이 보내고 받은 `gold`를 결과로 넘김. 대회 출전은 `gold` 메시지를 공원에 전달. 손님은 받을 금액을 계산만 해서 `guest: true`로 넘김 |
| `lobby/park.js`, `index.html`, `lobby/park.css` | 결과 카드 아래 금화 줄(합계 + 항목), 상점 보유·가격·급수 잠금 표시, 미리보기 중인 품목의 구매 바, 닉네임 변경권 금화 결제 |

- **한 번만 지급**: `gold_log`는 `UNIQUE(account, ref)`. ref는 `signup`, `promote:<급수>`, `salary:<YYYY-MM>`, `single:<경기 id>`, `tour:<방 id>`, `buy:<품목>`, `rename:<시각>`. 같은 경기 결과를 두 번 보내도 한 번만 들어간다.
- **잔액** = `gold_log` 합계. 구매·닉네임 변경은 "잔액이 가격 이상일 때만 쓰는" 조건부 INSERT와 품목 기록을 한 트랜잭션(`db.batch`)으로 처리해 두 번 눌러도 마이너스가 되지 않는다. 오류: 없는 품목 400, 급수 부족 403, 이미 보유 409, 금화 부족 402.
- **늦게 지급(정산)**: 가입 축하금(항상), 승급 축하금·월급(`TIER_BENEFITS`가 켜져 있을 때만, 12-11 현재 꺼짐. 켜면 승급 축하금은 지금 급수까지 아직 안 받은 것 전부), 지난달 월급은 `me`를 부를 때(`settle`) 빠진 것을 넣는다. 월급의 "4판"은 지난달 `gold_log`의 `tour-win`·`tour-loss` 행 수, 급수는 지난달 말까지의 `ranked_log`로 계산한 급수다.
- **싱글 결과 검사**: `score = [내 점수, 상대 점수]`가 0~30 정수, 큰 쪽이 11 이상, `won`과 맞아야 지급한다. 급수 배율은 `min(경기한 급수, 지금 급수)`.
- **대회 출전**: 급수는 입장 때의 급수, 급수 차는 상대 팀 평균 − 우리 팀 평균(AI 자리는 방의 AI 급수). 오늘의 첫 승은 오늘 `tour-win`이 없을 때, 연승은 최근 대회 행을 거꾸로 센다. 나간 사람은 금화 없음(대회 행도 안 남아 월급 판수에도 안 들어감).
- **반올림**: 항목마다 반올림하고 합계는 항목의 합(화면의 항목을 더하면 합계와 같다).
- **상점 화면**: 산 품목·무료 기본 품목은 '보유', 나머지는 가격, `minTier`가 있는 품목은 급수가 모자라면 '🔒 ○○부터'. 안 산 품목을 누르면 캐릭터에 입혀 보고 아래 구매 바가 뜬다(손님: 로그인 후 구매, 모자람: ○○금화 부족). 사면 바로 장착. 그립 색은 첫 색 무료, 나머지 200.
- **아직 안 한 것**: 급수 보상 7개(`lobby/catalog.js`) 열기, 시그니처 배너·카드 품목(UI/UX 작업공간 Claude 작업 중 - `gear.js` 품목에 `minTier`를 넣으면 가격표·잠금·구매가 그대로 동작).
- 시험: `tests/gold.test.mjs`(금액 표, 하루 한도, 가격표, 한국 시간, 로컬 장부: 가입 500·한 번만 지급·구매·402/409/400·닉네임 결제·승급 축하금, 월급).

---

## 11. 서버 API·소켓·DB 레퍼런스

### HTTP (`server/src/index.js`)

| 메서드 · 경로 | 요청 | 응답 · 동작 |
|---|---|---|
| `GET /api/lobby/status` | | `{waiting, courts}` 대회 대기 인원·경기 중 코트 |
| `GET /api/account/me` | 쿠키 | `{user}` 이름·등급·전적·온라인 기록·`coins`(금화 잔액)·`owned`(산 품목). 빠진 가입·승급 축하금과 지난달 월급을 이때 지급. 세션 기한을 다시 늘리고 쿠키를 새로 보냄(하루 한 번) |
| `POST /api/account/register` · `login` · `logout` | `{name, password, nickname}`(가입만 nickname) | 세션 쿠키 |
| `GET /api/account/nickname?name=` | - | `{available, message}` 닉네임 중복 확인 |
| `POST /api/account/nickname` | `{nickname}` | 닉네임 변경, 1,000금화(마스터 무료, 모자라면 402), `{user}` |
| `POST /api/account/result` | `{match, rank, won, margin, score:[내, 상대], doubles}` | 싱글 정규전 결과 → `ranked_log`, `standing`. 금화 지급 → `{user, gold:{total, parts}}`(이미 받았거나 점수가 안 맞으면 `gold: null`) |
| `POST /api/account/buy` | `{item}` 예: `racket:thunder`, `grip:#e23b3b` | 금화로 품목 구매 → `{user}`. 400 없는 품목 · 401 손님 · 403 급수 부족 · 409 이미 보유 · 402 금화 부족 |
| `GET/POST /api/account/data` | JSON(최대 32KB) | 설정·장비 저장 |
| `POST /api/account/play` | `{match}` | 실제 시작한 경기 수 |
| `POST /api/room/create` | `{target, doubles, name}` | `{code, ticket, ws}` |
| `POST /api/room/join` | `{code, name}` | `{code, ticket, ws}` (없음 404, 시작됨/가득 409) |
| `GET /api/match/active` | 쿠키 | `{game}` 로그인한 계정의 진행 중 온라인 경기 `{code, ws, key, seat, away, doubles, target, quick}` 또는 `null`(다른 기기 재접속) |
| `POST /api/match/quick` | `{mode, target, name}` | `{ticket, ws}` 대회 출전 대기열 |
| `POST /api/park/enter` | `{name}`(게스트만 의미 있음) | `{name, ticket, ws}` 라이브 공원 |

클라이언트 시간 제한(12-08): 공원 시작은 `/api/account/me`를 최대 6초만 기다리고(요청은 계속, 늦게 오면 `minton-account`로 갱신), 방·대기열 요청(`online.js` `post`) 12초, 공원 입장·계정 데이터 받기 10초, 진행 중 경기 확인 8초에서 포기한다. 예전에는 서버나 망이 응답 없이 멈추면 라이브 공원·재접속 확인·`?entry` 바로가기가 계속 기다렸다.

### WebSocket

| 경로 | 받는 곳 | 클라이언트 → 서버 | 서버 → 클라이언트 |
|---|---|---|---|
| `/ws/room/:code?t=` · `?resume=` | Room DO(방 코드별) | `ready`, `gear`, `input`, `swing`, `jump`, `aim`, `ping`, `bye` | `hello`(`resume` 키, 재접속이면 `resumed`), `lobby`, `start`, `state`, `over`, `gold`(대회 출전, 그 선수의 금화 `{total, parts}`), `left`, `away`, `back`, `error`, `pong` |
| `/ws/queue?mode=&target=&t=` | Queue DO(`global`/`park-15`) | `"ping"` | `matched {code, ticket, ws}`, 대기 상태 |
| `/ws/park?t=&device=&rank=&points=` | Park DO(`main`) | `chat`, `challenge`, `reply`, `"ping"` | `welcome`, `join`, `leave`, `chat`, `challenge`, `reply`, `slow`, `full`, `"pong"` |

- 모든 소켓은 `ALLOWED_ORIGINS` 검사와 서명 티켓 검사를 거친다(경기 재접속 `?resume=`만 티켓 대신 그 자리의 비밀 키를 방이 확인한다). 이름·계정·등급은 **티켓/서버 기록**에서 오고 클라이언트 값을 믿지 않는다. 게스트의 공원 등급만 브라우저 값을 표시용으로 쓴다.

### Durable Object (`server/wrangler.toml`)

| 바인딩 | 클래스 | 인스턴스 | 마이그레이션 태그 |
|---|---|---|---|
| `ROOMS` | `Room` | 방 코드마다 1개 | v1 |
| `QUEUE` | `Queue` | `global`, `park-15` | v2 |
| `PARK` | `Park` | `main` | v3 |

### D1 테이블 (`server/migrations/`)

| 테이블 | 열 | 용도 | 마이그레이션 |
|---|---|---|---|
| `accounts` | id, name, salt, verifier, created, nickname(NOCASE 유일) | 계정 | 0001, 0005 |
| `sessions` | token(해시), account, expires | 로그인 세션(만료 색인 `session_expiry`) | 0001, 0006 |
| `logins` | account, at | 최근 로그인 | 0001 |
| `ranked_wins` | account, match, rank, at | 12-04 이전 승리 기록 | 0001 |
| `player_data` | account, data(JSON), updated | 설정·장비 | 0001 |
| `online_results` | room, account, won, score, at | 온라인 전적 | 0001 |
| `ranked_log` | account, match, rank, won, at, margin | 등급 기록(싱글 정규전 `match`=경기 id, 대회 출전 `tour:<room id>`) | 0002, 0003 |
| `play_entries` | account, match | 신청서 번호(실제 시작한 경기) | 0004 |
| `active_games` | account, code, at | 계정별 진행 중 온라인 경기(다른 기기 재접속) | 0007 |
| `gold_log` | id, account, amount(+/−), reason, ref, at, `UNIQUE(account, ref)` | 금화 장부. reason: signup, promote, salary, single, tour-win, tour-loss, buy, rename | 0008 |
| `owned_items` | account, item, at | 금화로 산 품목 | 0008 |

새 테이블·열은 새 번호의 마이그레이션 파일로만 추가한다. 배포 전에 `npm run db:remote`.

---

## 12. 변경 이력

| 날짜 | 작성 | 내용 |
|---|---|---|
| 2026-12-11 | Claude | 운영 배포(사용자 지시): 원격 D1 0008 적용 → Worker `mwg-server` Version `40936e51` → main `ea7c30d`. 운영 PC·휴대폰 상점 금화 표시, 실패 요청 0 확인 |
| 2026-12-11 | Claude | 작업 원칙(사용자): 기능은 PC 웹·모바일 웹·앱 셋 다 같이 넣는다(AGENTS.md). 12-08 'PC 웹은 따로' 대체 |
| 2026-12-11 | Claude | 금화 운영 배포 준비(사용자 지시): 급수 혜택(승급 축하금·월급)은 `game/rules/gold.js` `TIER_BENEFITS = false`로 끔. 버는 곳·가입 축하금 500·상점·닉네임 결제만 켬 |
| 2026-12-09 | Claude | 금화 구현: `game/rules/gold.js`, `server/src/gold.js`, D1 0008(`gold_log`, `owned_items`), `/api/account/buy`, 결과 카드 금화 줄, 상점 구매 바, 닉네임 변경권 1,000금화, 대회 `gold` 메시지. 운영 반영 전 `npm run db:remote` 필요 |
| 2026-12-09 | Claude | 금화 설계 확정(사용자): 10절 '금화' - 버는 곳, 한 판 금액, 급수 배율, 급수 차이 보정, 싱글 하루 한도(초과분 절반), 승급 축하금·월급·시그니처 배너·카드. 구현 전 |
| 2026-12-08 | Claude | 배포(사용자 지시): main `1616b1b`(휴대폰 세로 파워 게이지 오른쪽 위). Worker 변경 없음. 운영 360×748에서 위치 y 127~333 확인 |
| 2026-12-08 | Claude | 휴대폰 세로 경기 화면: 파워 게이지를 왼쪽 위 가로 줄에서 오른쪽 가운데 세로 게이지로(사용자가 표시한 자리). 가로 화면·PC 그대로 |
| 2026-12-08 | Claude | 배포(사용자 지시): main `c5baca0`(레슨 접수 AI 연습·가로 판 위치). Worker 변경 없음. 운영 360×748에서 스크롤 없음·오류 0 확인 |
| 2026-12-08 | Claude | 휴대폰 레슨 접수 AI 연습을 한 화면에(단식·복식 한 줄, 조 4칸 × 2줄, 요약 한 곳). 가로 폰에서 신청서가 107px 위로 밀려 잘리던 문제(아래 붙이기 규칙과 겹침) 수정. PC 그대로 |
| 2026-12-08 | Claude | 배포(사용자 지시): Worker `mwg-server` Version `cc368937`(`Park.sweep`, D1 변경 없음) → main `d8896b4`. 운영 PC·휴대폰 공원 실패 요청·콘솔 오류 0 확인 |
| 2026-12-08 | Claude | PC 그대로(사용자 결정): 경기 창 blur 0.3초 유예와 공원 전체 폭 세로 원화는 휴대폰만(PC 창을 세로로 좁히면 예전 cover). 서버 연결 안정화: 공원 시작의 계정 대기 최대 6초, 요청 시간 제한, 라이브 공원 백그라운드 30초면 나감·복귀 즉시 재입장, 서버 `Park.sweep`(90초 무응답 소켓 정리, Worker 배포 대기). 9절 '연결 안정화', 11절 |
| 2026-12-08 | Claude | 시설 세로 그림을 블러 판(`-tall`)에서 새 세로 원화 판(`-portrait`, Codex 원화 + 계절 칠하기 + 세로 문 열림 영상 12개)으로 교체, 캐시 때문에 새 이름. `tools/make-tall-media.py` 삭제, `tools/render-door-portrait.py` 추가 |
| 2026-12-08 | Claude | 휴대폰 화면 2차: 공원 세로 원화를 하늘 이어 그린 판으로(건물 전부 보임, 간판·공원 사람 위치 다시 계산), 가로 폰 신청서를 오른쪽으로(제목 겹침), 설정 터치 조작을 움직이는 그림으로, 경기 시작 때 일시정지 메뉴가 열리던 문제(`match.js` 창 blur는 300 ms 뒤에도 포커스가 없을 때만 일시정지) |
| 2026-12-08 | Claude | 휴대폰 화면(앱·모바일 웹 공통, PC 그대로): `html[data-device=touch]`, 시설 영상·그림 세로판 30개(`-tall`, `tools/make-tall-media.py`)와 회전 시 교체, 신청서·레슨 접수 위로, 도장 종이 안쪽, 키 안내 숨김, 선수증 버튼 한 줄·V자 메달 줄, 설정은 터치 조작 안내(키 설정 없음), 터치 문구, 경기 상단 아이콘(? · 톱니 · 일시정지). 4절 '휴대폰 화면' |
| 2026-12-08 | Claude | Android 앱(`app/`, Capacitor 8): 웹 주소를 여는 방식(서버·계정 통일), 정식·테스트 앱 두 개(flavor `prod`/`staging`, 테스트 앱은 PC 개발 서버 전환), 전체 화면·세로/가로 자동 회전·뒤로가기·진동·오프라인 안내·화면 꺼짐 방지·글자 크기 고정. 웹은 `park.js` `nativeApp`, `match.js` `buzz`·`park-back`만 추가(브라우저에서는 동작 없음). Worker `ALLOWED_ORIGINS`에 staging 주소. 공원 안내 문구 `#toast`를 모든 화면 밖으로 옮김(시설 화면 안에 있어 공원에서 보이지 않던 문제). 에뮬레이터에서 실행·서버 전환·뒤로가기·회전·진동·오프라인 확인. 문서 `docs/APP.md` |
| 2026-12-08 | Claude | 게임 이름을 Shuttle Park로: 탭 제목·앱 이름(manifest)·공원 로고(`shuttlepark-logo.png`, 캐시 때문에 새 파일 이름)·모바일/복식 상단·경기장 광고판·'SHUTTLE PARK ARENA/OPEN'·선수 카드 뒷면·README. 저장 키(`minton-*`)·Worker 이름(`mwg-server`)·아이콘 파일명은 기록·주소 보존을 위해 유지, 레슨장 '민턴 아카데미'는 그림 간판과 맞춰 유지(사용자 결정). 개인정보 처리방침의 로그인 유지 기간을 실제 서버 값(30일, 접속 때 연장)으로 고침. README 스크린샷 교체, GitHub 저장소 소개·홈페이지 주소, Vercel 프로젝트 이름 `shuttlepark` |
| 2026-12-07 | Claude | 공개 주소 `shuttlepark.vercel.app` 추가(예전 주소 유지), Worker `ALLOWED_ORIGINS`에 새 주소, GitHub 저장소 이름 `shuttlepark`. 실험실 `motion-lab/`은 GitHub에서 제외(로컬 전용) |
| 2026-12-07 | Claude | 공원 선수 카드(메달) 등장 애니메이션을 감쇠 진자로(구간마다 끝에서 부드럽게 멈춤, 같은 변형 함수 구성, `will-change`), 로그인·가입 성공 시 프로필 창 대신 창을 닫고 공원으로, 프로필의 최근 로그인 기록은 3개만 표시(서버 저장은 20건 그대로) |
| 2026-12-07 | Claude | 공원: 로그인·로그아웃(이름·급수가 바뀔 때) 라이브 공원에 바로 다시 접속해 내 캐릭터가 계정 닉네임·급수로 바뀜(`parkLive.rejoin`), 내 이름표는 "나 · " 없이 닉네임만 |
| 2026-12-07 | Claude | 로그인 창 비밀번호 최소 길이를 아이디별 규칙(`minPassword`)으로 - 마스터 4자 비밀번호가 브라우저 검사에서 막히던 문제 |
| 2026-12-07 | Claude | 롱 서브를 숏 서브와 같은 모션으로(배포본에서 언더 모양이던 것 되돌림, 배포 전에도 롱 서브만 큰 팔로스루였던 차이 제거) |
| 2026-12-07 | Claude | 배포(`98eb51e`, Worker `f30d1272`) 뒤 안정화: 실험실 모양 샷은 임팩트 정면 규칙 제외(헤어핀 수평 유지), 바닥 검사 조기 종료·하위 노드 행렬 갱신 제거, 대쉬 스텝 벡터 재사용, 온라인 타구 이름표를 `seq`로 구분(사라지지 않던 문제), 판정 글자 색만 타이밍별·기술명 흰색 |
| 2026-12-07 | Claude | 타이밍 원 재계산: 원과 판정이 같은 오차(`timingError`)를 쓰고, 원 속도를 초당 14px→40px로 올려 GOOD·EARLY가 원에서 보이게 함 |
| 2026-12-07 | Claude | 내 라켓 팔로스루를 0.3초 뒤 바로 준비 자세로(끝 자세 유지 제거), 퍼펙트 정지를 임팩트 틱에서 걸고 `seq`로 구분(온라인 반복 정지 방지), 타구 이름 위에 작은 영어 판정 글자 |
| 2026-12-07 | Claude | 실험실 동작 경기 이식: 퍼펙트 스매쉬 정지 50ms(`hitStopMs`), 내 선수·AI 라켓 타점 모양(스매쉬 앞 25°, 클리어·드롭 세움, 헤어핀 수평, 언더 위로) 및 임팩트 뒤 왼쪽 회전, 라켓 바닥 5cm 방지, 내 선수 대쉬 스텝(앞 런지·좌우 사이드 스텝). 12-03 줄 면 정면 기준은 드라이브만 유지(사용자 결정) |
| 2026-12-06 | Claude | 실험실 라켓 바닥 닿음 방지(모든 동작, 5cm), 대쉬 스텝 시연(앞 런지·좌우 사이드 스텝·뒤 기존 대쉬), 가슴 기준점 매 자세 갱신 |
| 2026-12-06 | Claude | 실험실 헤어핀 라켓 수평으로 눕힘, 언더 타점을 오른쪽 앞 낮은 곳으로 두고 바로 위로 팔로스루(바닥 닿음 제거) |
| 2026-12-06 | Claude | 실험실 머리 위 타구 4종(드롭 추가): 오른쪽 어깨 위 타점·라켓 바깥 10°, 스매쉬 라켓 앞 25°, 임팩트 때 몸 정면 뒤 왼쪽 회전 |
| 2026-12-06 | Claude | (Codex 중단분 이어받음) 실험실 퍼펙트 정지 기본 50ms, 스매쉬 타점을 머리 앞(가슴 기준 25° 앞)으로, 클리어는 머리 위 유지 |
| 2026-12-06 | Codex | 실험실 스매쉬의 백스윙과 전방 스윙 연결 보정, 퍼펙트 정지 기본 150ms |
| 2026-12-06 | Codex | 로컬 클럽 선수 모션 비교 실험실, 기존 9개 모션과 퍼펙트 스매쉬 정지 시연 |
| 2026-12-06 | Claude | 전체 점검: 경기 시작 전 `?resume=` 거부(`room.js`), 그림자 `PCFShadowMap`(three 경고 제거), `dev-server.mjs`가 로컬 전용 `motion-lab/review` 없이도 실행, `.gitignore` 허용 목록에 빌드·테스트 필수 파일 추가, README·SYSTEMS 최신화 |
| 2026-12-06 | Claude | 손님용 이어하기 코드(방 코드+숫자 6자리, `POST /api/match/rejoin`)를 사용자 요청으로 제거. 계정 재접속 기록 저장 순서 수정과 기록 없는 `?online=resume` 안내는 유지 |
| 2026-12-06 | Claude | 재접속 유예 시간 30초 → 60초(`room.js` `GRACE_MS`, `online.js` `RESUME_MS`, 공원 재접속 기록 57초, 안내 문구) |
| 2026-12-06 | Claude | 다른 기기에서도 경기 재접속(로그인 계정): D1 `active_games`(0007), `GET /api/match/active`, 방 `/seat`, 방 init에 `code`, 공원 `checkActive`·가져오기 확인 창 |
| 2026-12-06 | Claude | 탭을 닫았다 열어도 경기 재접속(`localStorage`), 경기 중인 탭 Web Lock `minton-match`, 4003(다른 창이 이어 받음) 처리 |
| 2026-12-06 | Claude | 새로고침해도 경기 재접속(`sessionStorage` `minton-resume`, `?online=resume`, `handlers.resumed`, 공원 `resumeOnline`), 일부러 나가기는 `mintonLeave`·닫기 코드 4000, `pagehide` bye 제거 |
| 2026-12-06 | Claude | 경기 중 재접속(30초 동안 AI가 자리 유지, `resume` 키, `away`·`back`·`bye`, `simulation.js` `claim`), 로그인 30일 유지·방문 시 자동 연장(0006 색인), 공원 연결 빠른 재접속·무응답 감지 |
| 2026-12-06 | Claude | 공원 길 전체를 걷는 길 그래프(웹·모바일), 건물 출입(문 노드), 서버 최적화(스냅샷 소수 4자리, 공원 목록 캐시, D1 읽기 병렬), 부하 시험 도구 `tools/load-test.mjs`, 운영 배포 |
| 2026-12-06 | Claude | 급수 색 재교체(실업 선수 루비 `tier-ruby`, 국가대표 무지개), 로딩 배경 3종(레드 vs 블루 삭제)·VS 글자 잘림 수정, 단식·레슨 배너 상대 왼쪽/나 오른쪽(웹·모바일 공통), 모바일 안내 문구 아래로 |
| 2026-12-06 | Claude | 매치 로딩 배경을 사용자 참고 그림 4장(버튼만 지움, `vs-*.webp`)으로 교체, 헌볼 레슨 배너(코치 왼쪽·나 오른쪽)와 키/버튼 안내 설명, 온라인 점수판 닉네임·크기 확대(모바일 포함), 공원 채팅 오른쪽 아래·LAB 왼쪽 아래, 온라인 빈 자리 AI 배너 급수=방 평균, Codex 공원 미니어처 선수(`park-miniatures.js`) 인계·문서화 |
| 2026-12-06 | Codex | 후면 참고 이미지 기반 클럽 선수 GLB, 경기·상점 공용 모델, 클럽 블루 기본 복장과 손·발 연결 |
| 2026-12-06 | Claude | 매치 로딩 화면(메달 VS·실제 준비 게이지·배경 4종, 입장 영상 전), 선수 카드 이름·등급과 신청서 메달 글자 자동 축소 |
| 2026-12-06 | Claude | 계정 창·경기 메뉴 창 디자인을 남색 유리+금빛으로 통일, 실업 선수(무지개)↔국가대표(검정+빨강) 색 교체, 복식 이탈 시 평균 급수 AI 대체, 온라인 AI 실력 = 방 평균 급수 |
| 2026-12-06 | Claude | 닉네임(아이디와 분리, 중복 확인, `nickname` 열·API), 상점 기타 탭(배너·프로필 꾸미기, 닉네임 변경권), 마스터 아우라·국가대표·9,999코인·1년 자동 로그인 |
| 2026-12-06 | Claude | 급수 색 8종(`.tier-fx`), 단식·레슨 배너 왼쪽 배치, AI 연습 상대도 "코치님", 공원 메뉴 이름–급수 간격 |
| 2026-12-06 | Claude | 배너를 원본 그림 3분할(화살표가 선수를 가리킴, 머리 높이 1.35m), 코치님 배너, 헌볼 레슨 방식(랠리 3종·나머지 새 콕)·안내·1.5초 간격, 라켓 크기 통일, 아바타 팔 제거 |
| 2026-12-06 | Claude | 문서 처음 작성. 라이브 공원(가짜 유저 시뮬레이션·새 아바타·인스턴싱), 대회 출전 승급 포인트, 새 선수 배너, 키보드 전용 조작 반영 |

<div align="center">

# 🏸 Shuttle Park

**배드민턴 간단 웹 온라인 게임**<br>
설치 없이 브라우저에서 바로. 샷 키 3개로 치고, AI 파트너와 복식을 하거나 친구와 온라인으로 대전합니다.

[![Play Now](https://img.shields.io/badge/▶_지금_플레이-shuttlepark.vercel.app-ddff58?style=for-the-badge&labelColor=0a171f)](https://shuttlepark.vercel.app/)
[![Feedback](https://img.shields.io/badge/피드백_보내기-Google_Form-2b4552?style=for-the-badge&labelColor=0a171f)](https://docs.google.com/forms/d/e/1FAIpQLScbD-jT6Vie694ulgbSymw9GH7G_T7qb0W_ov8afK24jioXFw/viewform)

![Status](https://img.shields.io/badge/status-playtest-ffb84d?style=flat-square)
![Three.js](https://img.shields.io/badge/Three.js-r187-000000?style=flat-square&logo=threedotjs)
![Node](https://img.shields.io/badge/Node.js-22.5+-5fa04e?style=flat-square&logo=nodedotjs&logoColor=white)
![Cloudflare](https://img.shields.io/badge/online-Cloudflare_Workers-f38020?style=flat-square&logo=cloudflare&logoColor=white)
![Tests](https://img.shields.io/badge/tests-129_passing-ddff58?style=flat-square&labelColor=2b4552)

<img src="docs/images/lobby.jpg" alt="Shuttle Park 공원 로비 - 봄·여름·가을·겨울" width="100%">
<sub>계절마다 바뀌는 배드민턴 공원 · 봄 | 여름 | 가을 | 겨울</sub>

</div>

---


> 개발자용 설명(기획·설계도·로직·서버 경로): **[docs/DEVELOPER_GUIDE.md](docs/DEVELOPER_GUIDE.md)** · 파일 지도: [docs/SYSTEMS.md](docs/SYSTEMS.md)

## 목차

- [게임 소개](#-게임-소개)
- [스크린샷](#-스크린샷)
- [게임 모드](#-게임-모드)
- [조작법](#-조작법)
- [타구표](#-타구표)
- [타이밍과 파워](#-타이밍과-파워)
- [랠리 압박](#-랠리-압박)
- [등급 · 승급 · 강등](#-등급--승급--강등)
- [상점과 장비](#-상점과-장비)
- [시작하기](#-시작하기)
- [프로젝트 구조](#-프로젝트-구조)
- [기술 스택](#-기술-스택)
- [에셋과 출처](#-에셋과-출처)
- [로드맵](#-로드맵)

---

## 🎮 게임 소개

Shuttle Park(셔틀파크)는 **가볍게 즐기는 배드민턴 웹 게임**입니다. 내 선수 뒤에서 코트를 내려다보며, 콕을 따라 움직이고 타이밍에 맞춰 칩니다.

| | |
|---|---|
| ⌨️ **샷 키 3개** | 공격 · 올리기 · 놓기. 콕이 어디 있는지에 따라 스매시·드라이브·푸시·클리어·언더·드롭·커트·헤어핀이 알아서 나갑니다. 모바일은 같은 3개 버튼으로 칩니다. |
| 🎯 **코스 고르기** | 누르는 순간의 방향키로 왼쪽·가운데·오른쪽. 복식은 상대 두 명의 위치를 보고, 단식은 코트 기준으로 보냅니다. |
| ⏱️ **타이밍 5단계** | EARLY · GOOD · PERFECT · BAD · LATE. 파워와 정확도(삑샷)가 달라집니다. |
| 🔥 **랠리 압박** | 같은 쪽에서 계속 몰아치면 수비가 짧아지고, 네트에 가까울수록 결정구가 됩니다. 수비는 좌우로 흔들어 공격을 무디게 만듭니다. |
| 🏸 **살아 있는 라켓** | 콕을 따라가는 준비 자세, 짧은 백스윙, 임팩트, 반대쪽으로 크게 뻗는 팔로스루와 복귀. |
| 🎓 **레슨** | 샷을 골라 실수하지 않는 코치와 연습합니다. 친 콕은 코트 바닥에 계속 남습니다. |
| 🛍️ **장비** | 라켓(파워·컨트롤·수비·스피드)과 신발(안정감·전진·좌우) 능력치가 경기에 반영됩니다. 유니폼·그립 색·코스튬도 있습니다. |
| 🏆 **8단계 등급** | 초심부터 국가대표까지. 10승이면 승급, 3연패마다 1승이 빠지고 1/10에서 3연패면 강등. |
| 🌐 **온라인 대전** | 방 코드로 친구 대전 또는 자동 매칭(대회 출전). 단식·복식, 웹과 모바일이 함께. 서버가 경기를 돌려 모두 같은 장면을 봅니다. |
| 🔌 **재접속** | 경기 중 연결이 끊기거나 새로고침·탭을 닫아도 60초 안에 돌아오면 같은 자리에서 이어집니다(그동안은 AI가 대신). 로그인하면 다른 기기에서도 이어서 할 수 있습니다. |
| 🔐 **로그인 유지** | 한 번 로그인하면 30일 동안 유지되고, 들어올 때마다 다시 30일로 늘어납니다. |
| 🏞️ **라이브 공원** | 접속한 사람들이 웹·모바일 구분 없이 공원을 3D 아바타로 돌아다닙니다. 마우스를 올리면 프로필, 누르면 대화·대결 신청·프로필 보기. |
| 🌸 **사계절 공원** | 지금 달에 맞춰 봄(벚꽃)·여름·가을(단풍·낙엽)·겨울(눈) 풍경과 날씨가 바뀝니다. 체육관·아카데미·상점 외관과 문 열림 장면도 계절을 따릅니다. |
| 🪪 **선수 카드** | 프로필은 줄에 걸린 홀로그램 선수증입니다. 닉네임과 등급이 앞면에, 뒤집으면 전적·승급 포인트·최근 경기가 나옵니다. |

## 📸 스크린샷

<table>
  <tr>
    <td width="50%"><img src="docs/images/arena.jpg" alt="대회 참가 신청서"><br><sub><b>대회 신청</b> · 단식/복식, 싱글 플레이 또는 멀티(친구 대전 · 대회 출전)</sub></td>
    <td width="50%"><img src="docs/images/match.jpg" alt="경기 화면"><br><sub><b>경기 화면</b> · AI 파트너와 복식, 왼쪽 위 점수, 아래 샷 안내</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/lesson.jpg" alt="헌볼 레슨"><br><sub><b>헌볼 레슨</b> · 고른 샷을 코치가 띄워 주는 공으로 연습</sub></td>
    <td width="50%"><img src="docs/images/shop.jpg" alt="상점"><br><sub><b>상점</b> · 라켓·옷·신발·모자를 캐릭터에 입혀 보는 미리보기</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/profile.jpg" alt="선수 카드 앞면"><br><sub><b>선수 카드</b> · 닉네임과 등급이 적힌 홀로그램 선수증</sub></td>
    <td width="50%"><img src="docs/images/profile-back.jpg" alt="선수 카드 뒷면"><br><sub><b>카드 뒷면</b> · 전적·승률·승급 포인트·장비</sub></td>
  </tr>
</table>
<table>
  <tr>
    <td width="40%"><img src="docs/images/match-intro.jpg" alt="경기 시작"><br><sub><b>경기 시작</b> · 선수 이름표와 등급</sub></td>
    <td width="40%"><img src="docs/images/controls.jpg" alt="조작법"><br><sub><b>조작법</b> · 샷 키 3개와 이동·대시·점프</sub></td>
    <td width="20%"><img src="docs/images/mobile.jpg" alt="모바일 공원"><br><sub><b>모바일</b> · 세로 화면 공원</sub></td>
  </tr>
</table>

## 🕹️ 게임 모드

모든 모드는 **라이브 공원 로비**에서 간판을 눌러 들어갑니다(대회 신청 · 레슨장 · 상점).

| 모드 | 설명 |
|---|---|
| **정규전 (대회 신청 › 싱글)** | 내 등급의 AI와 15점 단판. 단식 또는 복식(AI 파트너). 점수 차만큼 승급 포인트가 쌓입니다. |
| **친구 대전 (대회 신청 › 멀티)** | 방 코드나 링크로 친구와 15점 경기. 공원에서 아바타를 눌러 대결 신청도 할 수 있습니다. 승급 포인트 없음. |
| **대회 출전 (대회 신청 › 멀티)** | 접속한 사람들과 자동 매칭. 결과가 승급 포인트에 반영됩니다. 빈 자리는 방 평균 급수의 AI가 맡습니다. |
| **AI 연습 (레슨장)** | 파트너·상대 급수를 따로 골라 연습합니다. 등급에는 반영되지 않습니다. |
| **헌볼 레슨 (레슨장)** | 스매시·클리어·드롭·커트·드라이브·헤어핀·언더·수비 중 고른 샷을 코치가 띄워 주는 공으로 연습합니다. |

## ⌨️ 조작법

**키보드 (기본)** — 설정 → 키 설정에서 모든 키를 바꿀 수 있습니다.

| 키 | 동작 |
|---|---|
| <kbd>←</kbd> <kbd>↑</kbd> <kbd>↓</kbd> <kbd>→</kbd> | 이동 (↑ = 네트 쪽) |
| <kbd>Shift</kbd> | 대시 (누르고 있는 방향으로, 같은 방향 두 번 눌러도 대시) |
| <kbd>Space</kbd> | 점프 |
| <kbd>W</kbd> **공격** | 머리 위 → 스매시 · 옆이나 수비 → 드라이브 · 네트 앞 높은 콕 → 푸시 |
| <kbd>Q</kbd> **올리기** | 머리 위 → 클리어 · 아래 → 언더 · 서브 → 롱 서브 |
| <kbd>E</kbd> **놓기** | 머리 위: 코트 뒤쪽 → 드롭, 중간~앞 → 커트(더 빠름) · 네트 앞 → 헤어핀(←/→ 함께면 크로스) · 수비 → 수비 커트 · 서브 → 쇼트 서브 |
| <kbd>Esc</kbd> | 메뉴 |

- 콕이 몸 가까이 올 때 샷 키를 **누르는 순간** 빠르게 백스윙하고 바로 칩니다. 누르고 있을 필요가 없습니다.
- **코스**: 누르는 순간의 방향키 — ← 왼쪽, ↑(또는 안 누름) 가운데, → 오른쪽. 샷 키와 동시에, 살짝 먼저, 또는 0.16초 안에 늦게 눌러도 됩니다. 샷 키를 누르는 동안에는 방향키로 움직이지 않습니다.
- 경기 중 화면 아래에 지금 공에서 세 키가 각각 어떤 샷이 되는지 나옵니다.

**모바일** — 왼쪽 아래 고정 조이스틱으로 이동하고, 오른쪽 아래 **공격 · 올리기 · 놓기** 버튼으로 치고 **점프** 버튼으로 뜁니다. 대시는 조이스틱을 같은 방향으로 두 번 빠르게 밉니다. 규칙은 키보드와 같고, 누르는 순간의 조이스틱 방향이 코스입니다. 버튼 아래에 지금 나갈 샷 이름이 나옵니다.

## ⏱️ 타이밍과 파워

| 판정 | 타이밍 | 파워 | 삑샷 |
|---|---|---|---|
| EARLY | 많이 이름 (0.18초 넘게) | 약함 | 자주 |
| GOOD | 조금 이름 | 준수 | 가끔 |
| **PERFECT** | ±0.07초 | 셈 | 없음 |
| BAD | 조금 늦음 | 준수 | 가끔 |
| LATE | 많이 늦음 | 약함 | 자주 |

- **삑샷**은 정확도가 무너진 공입니다. 코스가 빗나가고 짧고 힘없이 갑니다.
- 파워는 판정과 콕까지의 거리로 정해집니다.
- **파워 게이지**: 스매시·드라이브를 타이밍 맞춰 치면 찹니다. 가득 차면 다음 공격이 파워 샷이 됩니다.

## 🔥 랠리 압박

- **같은 쪽에서 계속 공격**(오른쪽에서 친 뒤 다시 오른쪽이나 가운데로 온 공)하면 압박이 쌓여, 수비가 올리는 공이 점점 짧아지고 계속 수비만 하는 쪽은 삑샷이 늘어납니다.
- **수비가 좌우로 번갈아 보내면** 압박이 쌓이지 않고, 공격 속도와 결정력이 점점 떨어집니다. 그때 앞으로 들어가 공격으로 바꾸세요.
- **네트에 가까울수록 결정구**: 네트 앞 공격은 대부분 득점, 코트 중간의 스매시·푸시는 약 65%. 수비가 타이밍을 맞추면 받아낼 수 있습니다.
- **스매시와 드롭을 섞으면** 수비가 흔들립니다. 한 가지만 반복하면 효과가 없습니다.

## 🏆 등급 · 승급 · 강등

싱글 플레이는 **8단계 등급**입니다. 현재 등급에서 **10승**하면 승급하고, **9/10승**이면 다음 경기가 `승급전`으로 표시됩니다. 내 등급 경기에서 **3연패**하면 1승이 빠지고(예: C조 3/10 → 2/10), **1/10에서 3연패**하면 한 단계 아래로 내려갑니다(5/10에서 시작). 한 번이라도 이기면 연패가 끊깁니다.

| # | 등급 | 상대 특징 |
|:-:|---|---|
| 01 | 초심 | 느린 발과 잦은 실수. 랠리에 익숙해지는 단계 |
| 02 | D조 | 기본 리턴은 하지만 코스가 단조롭습니다 |
| 03 | C조 | 빈 곳을 노리기 시작하고 실수가 줄어듭니다 |
| 04 | B조 | 스매시가 섞이고 수비 범위가 넓어집니다 |
| 05 | A조 | 빠른 반응과 공격적인 결정구. **여기서부터 어렵습니다** |
| 06 | 자강조 | 실수가 거의 없고 코스를 정확히 찌릅니다 |
| 07 | 실업 선수 | 프로 수준의 발과 공격 전개 |
| 08 | 국가대표 | 거의 모든 공을 받아내는 최상위 상대 |

- 싱글 플레이에서는 **내 등급부터 초심까지** 고를 수 있습니다. 낮은 등급과의 경기는 승급에 집계되지 않습니다.
- 로그인하면 등급이 계정에 저장되고 이름 옆에 표시됩니다 (예: `셔틀러버 B조`). 게스트는 이 브라우저에만 저장됩니다.

## 🛍️ 상점과 장비

| 분류 | 내용 |
|---|---|
| **라켓** 12종 | 파워 · 컨트롤 · 수비 · 스피드. 공격형(파워·스피드↑), 수비형(수비·컨트롤↑), 컨트롤형, 스피드형, 올라운드. 기본은 능력치가 낮은 하얀 입문 라켓입니다. |
| **신발** 7종 | 안정감(삑샷↓) · 전진 속도 · 좌우 속도 |
| **유니폼** 8종 | 색과 디자인만 (능력치 없음). 기본은 흰 티 |
| **그립** | 12색 또는 원하는 색으로 직접 |
| **코스튬** | 모자 6종(머리) · 안경 3종(얼굴) |

> 코인 획득과 구매는 다음 업데이트에서 열립니다. 지금은 기본 장비를 쓸 수 있습니다. 승급 보상(프로필 꾸미기)도 준비 중입니다.

## 🚀 시작하기

### 바로 플레이

설치 없이 **[shuttlepark.vercel.app](https://shuttlepark.vercel.app/)** 에서 플레이할 수 있습니다. PC는 Chrome·Edge와 키보드, 휴대폰은 `/m/` 모바일 페이지를 권장합니다.

### 로컬에서 실행

[Node.js](https://nodejs.org/) **22.5 이상**이 필요합니다. 게임 실행에 필요한 라이브러리는 저장소에 포함되어 있습니다.

```sh
git clone https://github.com/kimjm11034-boop/shuttlepark.git
cd shuttlepark
npm install        # 테스트가 쓰는 three 패키지 (게임 화면은 vendor/의 같은 버전을 씀)
npm run dev
```

브라우저에서 **http://localhost:5173** 을 엽니다. 혼자 하는 경기와 로컬 계정(`.local/accounts.sqlite`)은 이것만으로 동작합니다.

온라인 대전까지 로컬에서 확인하려면 게임 서버를 함께 띄웁니다.

```sh
cd server && npm install && npm run db:local     # 처음 한 번: 로컬 D1에 테이블 만들기
npm run dev                                      # Cloudflare Worker (http://127.0.0.1:8787)
MWG_WORKER=http://127.0.0.1:8787 npm run dev     # 다른 터미널, 저장소 루트에서
```

| 명령 | 설명 |
|---|---|
| `npm run dev` | 개발 서버 실행 (파일 저장 시 자동 새로고침) |
| `npm test` | 규칙·물리·로테이션·라켓·등급·계정·멀티 테스트 |
| `node tools/load-test.mjs` | 게임 서버 부하 시험 (공원 접속자 · 복식 방 동시 경기) |
| `node tools/build-playtest.mjs` | 배포용 정적 파일을 `.cache/playtest-public`에 생성 |

### 배포

- **웹:** `main` 브랜치에 푸시하면 Vercel이 `tools/build-playtest.mjs`로 빌드해 자동 배포합니다. `/api/*` 요청은 게임 서버로 전달됩니다.
- **게임 서버:** `server/`(Cloudflare Workers · D1 · Durable Objects)는 `npx wrangler deploy`로 따로 배포합니다.

## 📁 프로젝트 구조

```text
shuttlepark/
├─ index.html · play/ · m/      # 로비 · 경기(PC) · 경기(모바일) 페이지
├─ lobby/                       # 라이브 공원 로비: 신청서, 상점, 프로필, 매치 로딩, 계정 동기화
├─ game/                        # 경기 (시스템별 폴더)
│  ├─ rules/                    #   규칙·AI·물리·등급·장비·랠리 압박 (서버와 공용)
│  │                            #     simulation.js · physics.js · ranks.js · gear.js · masters.js
│  ├─ screen/                   #   경기 화면 흐름·입력(키보드·터치)·HUD·레슨
│  ├─ render/                   #   3D 코트·카메라·선수·라켓 모델·바닥의 콕
│  ├─ racket/                   #   내 라켓 준비 자세·추적·스윙·팔로스루
│  ├─ guide/ · audio/ · online/ #   조작법 그림 · 타구음 · 온라인 클라이언트
│  └─ assets/                   #   선수·셔틀 GLB, 타구음
├─ server/                      # 게임 서버 (Cloudflare Worker · D1 · Durable Objects)
├─ tests/                       # node:test 테스트
├─ tools/                       # 배포 빌드, 모델·모션 제작 도구
├─ vendor/                      # Three.js, Lucide 아이콘
├─ court-studio/                # Blender 원본·모션 데이터 (보관용 연구 자료, 실험실 motion-lab/은 로컬 전용)
├─ archive/                     # 이전 버전 보관
└─ docs/                        # 시스템 지도(SYSTEMS.md), 키보드 조작 명세, 작업 기록, 이미지
```

시스템별로 어떤 파일을 열면 되는지는 [docs/SYSTEMS.md](docs/SYSTEMS.md)에, 기능·설계·서버 연결 경로(API·소켓·DB)는 [docs/DEVELOPER_GUIDE.md](docs/DEVELOPER_GUIDE.md)에 정리되어 있습니다.

<details>
<summary><b>보관한 이전 버전</b></summary>

예전 시점 방식의 경기 코드와 관련 지식, 초기 시제품, 최초 단식 프로토타입(SHUTTLE LAB, 설명은 [docs/legacy-prototype.md](docs/legacy-prototype.md))은 [archive/](archive/README.md)에 보관되어 있습니다. 개발 중 한 번씩 쓴 검증 스크립트는 `tools/archive/`에 있습니다.

</details>

## 🧰 기술 스택

| 영역 | 사용 기술 |
|---|---|
| 렌더링 | [Three.js](https://threejs.org/) r187 (WebGL, GLTF, SkeletonUtils) |
| 게임 로직 | Vanilla JavaScript (ES Modules), 고정 시간 간격 물리 시뮬레이션 |
| UI | HTML · CSS, 네이티브 `<dialog>` 모달, [Lucide](https://lucide.dev/) 아이콘 |
| 사운드 | Web Audio API (거리·방향에 따른 음량과 좌우 위치) |
| 온라인 | Cloudflare Workers · D1(계정·진행 중 경기) · Durable Objects(방·대회 매칭·라이브 공원), WebSocket |
| 로컬 서버 | Node.js `http` + `node:sqlite` |
| 3D 제작 | Blender, [TripoSR](https://huggingface.co/stabilityai/TripoSR) (Tripo AI · Stability AI) |
| 테스트 · 배포 | `node:test`, Vercel, Wrangler |

## 🎨 에셋과 출처

| 에셋 | 출처 |
|---|---|
| 셔틀콕 3D 모델 | Stanislas Perrin의 퍼블릭 도메인 사진을 TripoSR로 복원하고 Blender에서 보정 · [자세히](game/assets/SOURCES.md) |
| 선수 3D 모델 | 가상 선수 원화를 TripoSR로 복원하고 Blender에서 리그에 맞춤. 얼굴·손·신발 바탕은 [GameMog](https://gamemog.com/library) MakeHuman 기반 메시 (MIT) · [자세히](game/assets/SOURCES.md) |
| 선수 모션 | 공개 배드민턴 전신 센서 기록과 경기 영상의 관절 추정을 바탕으로 Blender에서 67개 동작 제작 · [자세히](court-studio/SOURCES.md) · [라이선스 고지](court-studio/build/ATTRIBUTION.txt) |
| 라켓 | 내 라켓은 참고 디자인 시트를 바탕으로 코드로 만든 모델(`game/render/racket-model.js`), 다른 선수 라켓은 Blender 작업장에서 제작 (`court-studio/Astra-Court.blend`) |
| 타구음 | Joseph Sardin, [BigSoundBank #0537](https://bigsoundbank.com/badminton-volant-sur-raquette-s0537.html) · [편집 기록](game/assets/audio/SOURCE.txt) |
| 공원 · 시설 풍경 | 사용자가 고른 봄 원화. 여름·가을·겨울은 같은 원화를 SegFormer(ADE20K)로 하늘·나무·잔디·물 등으로 나눠 계절별로 다시 칠함 |
| 로비 배경 | 게임 경기장 3D 렌더 |
| 로비 선수 일러스트 | 사용자 제작 3D 피규어 |
| 아이콘 | Lucide (ISC License) · 라켓 아이콘은 같은 선 스타일로 자체 제작 |
| 3D 엔진 | Three.js (MIT License) |

## 🗺️ 로드맵

- [x] 키보드 3키 조작 · 모바일 버튼, 키 설정 (마우스 조작은 12-06 삭제)
- [x] 타이밍 5단계와 삑샷, 상대 위치를 보는 코스
- [x] 라켓 추적 · 백스윙 · 임팩트 · 팔로스루 메커니즘
- [x] AI 파트너 · 상대, 복식 로테이션, 랠리 압박
- [x] 8단계 등급 · 승급 · 강등, 계정 저장
- [x] 온라인 대전 (친구 대전 · 대회 출전), 지연 보정
- [x] 라이브 공원 로비 (웹·모바일 함께, NPC 산책·건물 출입, 대화·대결 신청)
- [x] 경기 중 재접속 (새로고침·탭 다시 열기, 로그인 시 다른 기기), 로그인 30일 유지
- [x] 레슨(튜토리얼)
- [x] 장비 능력치(라켓·신발), 유니폼·그립·코스튬
- [x] 사계절 공원(지금 달에 맞춘 풍경·날씨), 홀로그램 선수 카드
- [x] 이름을 Shuttle Park(셔틀파크)로, 주소 shuttlepark.vercel.app
- [ ] 코인 획득과 장비 구매
- [ ] 등급 보상으로 프로필 꾸미기
- [ ] 친구 목록과 알림

---

<div align="center">

**문의** · [GitHub @kimjm11034-boop](https://github.com/kimjm11034-boop) · [kimjm11034@gmail.com](mailto:kimjm11034@gmail.com)

<sub>플레이 후기와 버그 제보는 언제든 환영합니다. 🏸</sub>

</div>

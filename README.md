<div align="center">

# 🏸 Minton Web Game

**배드민턴 간단 웹 온라인 게임**<br>
설치 없이 브라우저에서 바로. 마우스를 한 번 흔들면 라켓이 휘둘러지고, AI 파트너와 복식을 치거나 친구와 온라인으로 대전합니다.

[![Play Now](https://img.shields.io/badge/▶_지금_플레이-badminton--web--game.vercel.app-ddff58?style=for-the-badge&labelColor=0a171f)](https://badminton-web-game.vercel.app/)
[![Feedback](https://img.shields.io/badge/피드백_보내기-Google_Form-2b4552?style=for-the-badge&labelColor=0a171f)](https://docs.google.com/forms/d/e/1FAIpQLScbD-jT6Vie694ulgbSymw9GH7G_T7qb0W_ov8afK24jioXFw/viewform)

![Status](https://img.shields.io/badge/status-playtest-ffb84d?style=flat-square)
![Three.js](https://img.shields.io/badge/Three.js-r187-000000?style=flat-square&logo=threedotjs)
![Node](https://img.shields.io/badge/Node.js-22.5+-5fa04e?style=flat-square&logo=nodedotjs&logoColor=white)
![Cloudflare](https://img.shields.io/badge/online-Cloudflare_Workers-f38020?style=flat-square&logo=cloudflare&logoColor=white)
![Tests](https://img.shields.io/badge/tests-93_passing-ddff58?style=flat-square&labelColor=2b4552)

<img src="docs/images/lobby.jpg" alt="Minton Web Game 로비 화면" width="100%">

</div>

---

## 목차

- [게임 소개](#-게임-소개)
- [스크린샷](#-스크린샷)
- [게임 모드](#-게임-모드)
- [조작법](#-조작법)
- [타구표](#-타구표)
- [타이밍과 파워](#-타이밍과-파워)
- [등급과 승급](#-등급과-승급)
- [상점과 등급 보상](#-상점과-등급-보상)
- [시작하기](#-시작하기)
- [프로젝트 구조](#-프로젝트-구조)
- [기술 스택](#-기술-스택)
- [에셋과 출처](#-에셋과-출처)
- [로드맵](#-로드맵)

---

## 🎮 게임 소개

Minton Web Game은 **가볍게 즐기는 배드민턴 웹 게임**입니다. 내 선수 뒤에서 코트 전체를 내려다보며, 콕을 따라 움직이고 마우스를 흔들어 칩니다. 클릭할 필요가 없습니다.

| | |
|---|---|
| 🖱️ **흔들기 한 번으로 스윙** | 마우스를 흔든 방향과 크기, 그리고 콕의 높이로 샷이 정해집니다. 키보드·모바일 터치도 지원합니다. |
| 🏸 **살아 있는 라켓** | 공이 넘어오면 라켓이 콕을 따라가고, 백스윙 → 임팩트 → 팔로스루 → 복귀가 한 동작으로 이어집니다. 임팩트 순간에는 라켓 면이 콕을 정면으로 봅니다. |
| ⏱️ **타이밍 판정** | 콕이 타점에 올 때 휘두르면 PERFECT, 조금 어긋나면 GOOD·EARLY·LATE. 정확할수록 빠르고 깊게 날아갑니다. |
| 🤝 **AI 파트너와 복식 로테이션** | 공격 때는 앞뒤, 수비 때는 양옆으로 서고, 파트너가 내 반대 사선을 맡습니다. |
| 🏆 **8단계 등급** | 초심부터 국가대표까지, 10승마다 승급합니다. |
| 🌐 **온라인 대전** | 방 코드로 친구 초대, 또는 빠른 대전. 단식·복식 모두 됩니다. |
| 📱 **모바일** | 전용 페이지에서 조이스틱 이동과 드래그 스윙으로 플레이합니다. |

## 📸 스크린샷

<table>
  <tr>
    <td width="50%"><img src="docs/images/match.jpg" alt="경기 화면"><br><sub><b>경기 화면</b> · 점수판, 파워 게이지, 미니맵</sub></td>
    <td width="50%"><img src="docs/images/match-intro.jpg" alt="경기 준비"><br><sub><b>경기 준비</b> · 단식/복식, 파트너·상대 난이도</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/follow-through.jpg" alt="팔로스루"><br><sub><b>팔로스루</b> · 드라이브 뒤 반대쪽으로 뻗어 잠시 멈추는 라켓</sub></td>
    <td width="50%"><img src="docs/images/controls.jpg" alt="조작법"><br><sub><b>조작법</b> · 움직이는 그림으로 보는 스윙과 구역</sub></td>
  </tr>
</table>

<table>
  <tr>
    <td width="33%"><img src="docs/images/tier-select.jpg" alt="난이도 선택"><br><sub><b>난이도 선택</b> · 내 등급 이하만 선택 가능</sub></td>
    <td width="33%"><img src="docs/images/shop.jpg" alt="상점"><br><sub><b>상점</b> · 장비 미리 보기 (잠금)</sub></td>
    <td width="33%"><img src="docs/images/profile.jpg" alt="프로필"><br><sub><b>프로필</b> · 등급과 꾸미기 보상 (잠금)</sub></td>
  </tr>
</table>

## 🕹️ 게임 모드

| 모드 | 설명 |
|---|---|
| **싱글 플레이** | AI와 21점 경기. 단식 또는 복식(AI 파트너)을 고르고, 상대 난이도를 내 등급 이하에서 선택합니다. 이기면 등급에 반영됩니다. |
| **AI 연습** | 코치가 샷별로 콕을 보내 주고 랠리가 이어집니다. 11·15·21점, 파트너·상대 난이도를 따로 정할 수 있고 8개 등급을 모두 고를 수 있습니다. 같은 등급이라도 랭크 경기보다 상대가 강합니다. |
| **멀티 플레이** | 친구 초대(방 코드) 또는 빠른 대전으로 다른 사람과 온라인 경기. 단식·복식. |
| **튜토리얼** | 샷마다 코치가 공을 보내고, 내 스윙 크기와 타이밍 습관을 저장해 경기 판정에 맞춥니다. |

## ⌨️ 조작법

**마우스 (기본)**

| 입력 | 동작 |
|---|---|
| <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> | 이동 (같은 방향 두 번이면 대시) |
| <kbd>Shift</kbd> | 대시 |
| <kbd>Space</kbd> | 점프 |
| **마우스 흔들기** | 스윙. 클릭 없이 빠르게 흔든 방향·크기로 샷이 정해집니다. |
| <kbd>Esc</kbd> | 일시정지 · 설정 · 조작법 |

**키보드** (설정 → 조작 방식에서 전환)

샷 키는 3개뿐이고, 콕이 어디 있는지에 따라 알맞은 샷이 나갑니다.

| 키 | 이름 | 나가는 샷 |
|---|---|---|
| <kbd>W</kbd> | 공격 | 머리 위 → 스매시 · 옆·수비 → 드라이브 · 네트 앞 높은 콕 → 푸시 |
| <kbd>Q</kbd> | 올리기 | 머리 위 → 클리어 · 아래 → 언더 · 서브 → 롱 서브 |
| <kbd>E</kbd> | 놓기 | 머리 위: 코트 뒤쪽 → 드롭, 중간~앞 → 커트(더 빠름) · 네트 앞 → 헤어핀(←/→ 함께면 크로스) · 수비 → 수비 커트 · 서브 → 쇼트 서브 |
| 방향키 · <kbd>Shift</kbd> · <kbd>Space</kbd> | | 이동 · 대시 · 점프 |

콕이 몸 가까이 올 때 샷 키를 **누르는 순간** 빠르게 백스윙하고 바로 칩니다. 누른 타이밍은 EARLY · GOOD · PERFECT · BAD · LATE 5단계로 판정해 파워가 정해지고(PERFECT가 가장 세고 삑샷 없음, EARLY·LATE는 약하고 삑샷이 잘 남), 샷 키를 누르는 동안은 방향키로 캐릭터가 움직이지 않습니다. 누르는 순간 방향키로 코스를 고릅니다. ← 왼쪽 상대의 바깥, ↑(또는 안 누름) 두 상대 사이, → 오른쪽 상대의 바깥이고, 상대가 앞뒤 한 줄이거나 단식이면 코트의 왼쪽·가운데·오른쪽입니다. 조금 늦게 눌러도 방금 지나간 콕을 칠 수 있습니다.

**키 설정**: 설정 → 키 설정에서 마우스·키보드 방식 모두 이동·대시·점프 키를, 키보드 방식은 샷 키까지 원하는 키로 바꿀 수 있습니다.

**모바일** — 왼쪽 아래 고정 조이스틱으로 이동하고, 오른쪽 아래 버튼으로 칩니다. 버튼은 키보드와 같은 **공격 · 올리기 · 놓기** 3개와 대시입니다. 버튼을 누르는 순간 스윙하고, 그때 조이스틱 방향이 코스입니다(왼쪽·가운데·오른쪽). 각 버튼 아래에 지금 나갈 샷 이름이 나옵니다.

## 🏸 타구표

마우스를 흔든 **방향과 크기**, 그리고 **콕의 높이**로 샷이 정해집니다.

| 흔들기 | 샷 | 조건 |
|---|---|---|
| 위로 크게 | **클리어** | 높은 콕(1.55m 이상). 파워가 클수록 엔드라인 가까이 |
| 아래로 크고 빠르게 | **스매시** | 2m 이상 높은 콕, 파워 60% 이상 (1.55~2m면 공격 드라이브) |
| 아래로 짧게 | **드롭** | 높은 콕, 파워 60% 미만. 네트를 살짝 넘어 1~2m |
| 옆·대각선으로 크게 | **드라이브** | 어떤 높이에서도. 흔든 쪽이 코스 |
| 옆·대각선으로 작게 | **커트** | 1.25m 이상이면 공격 커트, 아래면 수비 커트 |
| 위로 | **언더(리프트)** | 낮은 콕(1.55m 아래). 길게 흔들수록 깊게 |
| 네트 앞에서 작게 | **헤어핀** | 옆으로 작게면 크로스 헤어핀 |
| 네트 앞 높은 콕을 아래로 | **푸시** | 미드코트로 눌러 보내기 |

콕 높이별로 쓸 수 있는 샷: **위(1.55m 이상)** 스매시·드롭·클리어·드라이브·푸시·커트 / **중간(0.8~1.55m)** 커트·드라이브·언더·헤어핀 / **아래(0.8m 미만)** 수비·언더 리프트·수비 커트.

## ⏱️ 타이밍과 파워

- **타이밍:** 콕이 타점에 오는 순간에 맞을수록 PERFECT. 이르면 EARLY(뜨고 코스가 흔들림), 늦으면 LATE(짧고 느림).
- **라켓:** 공이 네트를 넘어오기 전에는 준비 자세, 넘어오면 콕을 따라가고, 치기 직전 백스윙, 임팩트 앞뒤 0.3초는 라켓 면이 콕을 정면으로 봅니다. 친 뒤에는 반대쪽으로 크게 뻗어 잠시 멈췄다가 돌아옵니다.
- **파워 게이지:** 스매시·드라이브를 타이밍 맞춰 치면 찹니다(PERFECT가 가장 많이). 빨간색까지 차면 다음 스매시나 드라이브가 파워샷이 됩니다.

## 🏆 등급과 승급

싱글 플레이는 **8단계 등급**으로 이루어져 있습니다. 현재 등급에서 **10승**하면 다음 등급으로 승급하고, **9/10승**일 때는 다음 경기가 `승급전`으로 표시됩니다.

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
- 로그인하면 등급이 계정에 저장되고 이름 옆에 표시됩니다 (예: `민턴러 B조`). 게스트는 이 브라우저에만 저장됩니다.

## 🛍️ 상점과 등급 보상

> 🔒 아래 기능은 **미리 보기**입니다. 지금은 모두 잠겨 있으며 추후 업데이트에서 열립니다.

- **상점**: 경기에서 이기면 코인을 얻고, 라켓·유니폼·신발을 구매합니다. 장비마다 무게, 밸런스, 소재 같은 사양과 능력치 효과가 있습니다.
- **등급 보상**: 승급할 때마다 프로필 테두리, 닉네임 색상, 자기소개 문구, 칭호, 프로필 배경, 네임플레이트, 국가대표 엠블럼 등 프로필 꾸미기 아이템을 얻습니다.

## 🚀 시작하기

### 바로 플레이

설치 없이 **[badminton-web-game.vercel.app](https://badminton-web-game.vercel.app/)** 에서 플레이할 수 있습니다. PC는 Chrome·Edge와 마우스(또는 키보드), 휴대폰은 `/m/` 모바일 페이지를 권장합니다.

### 로컬에서 실행

[Node.js](https://nodejs.org/) **22.5 이상**이 필요합니다. 게임 실행에 필요한 라이브러리는 저장소에 포함되어 있습니다.

```sh
git clone https://github.com/kimjm11034-boop/badminton-web-game.git
cd badminton-web-game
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
| `node tools/build-playtest.mjs` | 배포용 정적 파일을 `.cache/playtest-public`에 생성 |

### 배포

- **웹:** `main` 브랜치에 푸시하면 Vercel이 `tools/build-playtest.mjs`로 빌드해 자동 배포합니다. `/api/*` 요청은 게임 서버로 전달됩니다.
- **게임 서버:** `server/`(Cloudflare Workers · D1 · Durable Objects)는 `npx wrangler deploy`로 따로 배포합니다.

## 📁 프로젝트 구조

```text
badminton-web-game/
├─ index.html · play/ · m/   # 로비 · 경기(PC) · 경기(모바일) 페이지
├─ lobby/                    # 로비: 메뉴, 상점·보상, 프로필, 계정 동기화
├─ game/                     # 경기 (시스템별 폴더)
│  ├─ rules/                 #   규칙·AI·로테이션·셔틀 물리·등급 (서버와 공용)
│  ├─ screen/                #   경기 화면 흐름·입력·HUD·메뉴
│  ├─ render/                #   3D 코트·경기장·카메라·선수·모션
│  ├─ racket/                #   내 라켓 준비 자세·추적·스윙·팔로스루
│  ├─ guide/ · audio/ · online/  # 조작법 그림 · 타구음 · 온라인 클라이언트
│  └─ assets/                #   선수·라켓·셔틀 GLB, 타구음
├─ server/                   # 게임 서버 (Cloudflare Worker · D1 · Durable Objects)
├─ tests/                    # node:test 테스트
├─ tools/                    # 배포 빌드, 모델·모션 제작 도구
├─ vendor/                   # Three.js, Lucide 아이콘
├─ motion-lab/ · court-studio/  # 관절 데이터·모션 연구, Blender 원본 (보관용 연구 자료)
├─ archive/                  # 이전 버전 보관
└─ docs/                     # 시스템 지도(SYSTEMS.md), 작업 기록, 이미지
```

시스템별로 어떤 파일을 열면 되는지는 [docs/SYSTEMS.md](docs/SYSTEMS.md)에 정리되어 있습니다.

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
| 온라인 | Cloudflare Workers · D1(계정) · Durable Objects(방·빠른 대전), WebSocket |
| 로컬 서버 | Node.js `http` + `node:sqlite` |
| 3D 제작 | Blender, [TripoSR](https://huggingface.co/stabilityai/TripoSR) (Tripo AI · Stability AI) |
| 테스트 · 배포 | `node:test`, Vercel, Wrangler |

## 🎨 에셋과 출처

| 에셋 | 출처 |
|---|---|
| 셔틀콕 3D 모델 | Stanislas Perrin의 퍼블릭 도메인 사진을 TripoSR로 복원하고 Blender에서 보정 · [자세히](game/assets/SOURCES.md) |
| 선수 3D 모델 | 가상 선수 원화를 TripoSR로 복원하고 Blender에서 리그에 맞춤. 얼굴·손·신발 바탕은 [GameMog](https://gamemog.com/library) MakeHuman 기반 메시 (MIT) · [자세히](game/assets/SOURCES.md) |
| 선수 모션 | 공개 배드민턴 전신 센서 기록과 경기 영상의 관절 추정을 바탕으로 Blender에서 67개 동작 제작 · [자세히](court-studio/SOURCES.md) · [라이선스 고지](court-studio/build/ATTRIBUTION.txt) |
| 라켓 | 이 프로젝트의 Blender 작업장에서 제작 (`court-studio/Astra-Court.blend`) |
| 타구음 | Joseph Sardin, [BigSoundBank #0537](https://bigsoundbank.com/badminton-volant-sur-raquette-s0537.html) · [편집 기록](game/assets/audio/SOURCE.txt) |
| 로비 배경 | 게임 경기장 3D 렌더 |
| 로비 선수 일러스트 | 사용자 제작 3D 피규어 |
| 아이콘 | Lucide (ISC License) · 라켓 아이콘은 같은 선 스타일로 자체 제작 |
| 3D 엔진 | Three.js (MIT License) |

## 🗺️ 로드맵

- [x] 마우스 흔들기 스윙과 타이밍 판정, 키보드·모바일 조작
- [x] 라켓 추적 · 백스윙 · 임팩트 정면 · 팔로스루 메커니즘
- [x] AI 파트너 · 상대, 복식 로테이션
- [x] 8단계 등급과 10승 승급, 계정 등급 저장
- [x] 온라인 대전 (친구 초대 · 빠른 대전)
- [ ] 코인 획득과 상점 장비 구매
- [ ] 등급 보상으로 프로필 꾸미기
- [ ] 친구 목록과 알림

---

<div align="center">

**문의** · [GitHub @kimjm11034-boop](https://github.com/kimjm11034-boop) · [kimjm11034@gmail.com](mailto:kimjm11034@gmail.com)

<sub>플레이 후기와 버그 제보는 언제든 환영합니다. 🏸</sub>

</div>

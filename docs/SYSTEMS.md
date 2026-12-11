# 시스템 지도 (Shuttle Park)

> 기획·설계·로직·서버 경로 설명은 [`DEVELOPER_GUIDE.md`](DEVELOPER_GUIDE.md)에 있다(기능을 바꾸면 함께 갱신).
>
> 2026-12-03 정리. 작업할 때는 **이 표에서 해당 시스템의 폴더만 열어** 수정한다. 다른 폴더는 그 시스템의 공개 함수만 참고하고 통째로 읽지 않는다.
> 게임 이름은 Shuttle Park(셔틀파크, 12-07 사용자 지시로 Minton Web Game에서 변경), 소개는 **배드민턴 간단 웹 온라인 게임**으로 통일한다(사용자 지시 12-03, '3인칭'이라는 말은 쓰지 않음). 예전 1인칭 게임은 삭제되었고 원본·지식은 `archive/`에 있다.

## 한눈에 보기

| 시스템 | 폴더 | 파일 | 맡는 일 | 관련 테스트 |
|---|---|---|---|---|
| 경기 규칙·AI·물리 | `game/rules/` | `simulation.js` | 득점·서브 순서, 타구 판정(readFlick·**keyShot 3키**), 타이밍 5단계·삑샷(`gradeFive`), 코스(`laneX`·`aimShot`), **랠리 압박**(`pressure`·`killChance`), 장비 효과(`gearEffect`), 착지 계산, AI 이동·로테이션·타구, **레슨 코치**(`feed`·`lesson`·`coachReturn`) | `doubles`, `rotation`, `focus`, `multiplayer`, `three-keys`, `pressure` |
| | | `physics.js` | 셔틀 비행(항력·적분), 샷별 발사 조건 | `physics`, `controls-v2`, `v6` |
| | | `ranks.js` | 8단계 등급, 승급 포인트·강등(`applyResult`·`replay`, 싱글 정규전과 대회 출전), AI 연습 강화(`practiceSkill`) | `ranks` |
| | | `gear.js` | 상점 장비 목록: 라켓·신발 능력치, 유니폼, 그립 색, 코스튬 (서버도 id로 조회) | `gear` |
| | | `masters.js` | 개발자 마스터 계정 이름 | `lobby` |
| 경기 화면·입력·HUD | `game/screen/` | `match.js` | 경기 시작·메뉴·설정·난이도 모달, **키보드·모바일 버튼(점프·조이스틱 두 번 대시)** 입력과 키 설정, HUD(점수·파워·판정), **레슨**(샷 선택 창·코치·콕 남기기), 온라인 진행(내 위치 우선·화면 보간) | (브라우저 확인) |
| | | `court.css` | 경기 화면 스타일 | |
| 3D 장면·카메라·선수 | `game/render/` | `court.js` | 코트·경기장 렌더, **카메라(`preset`·`chase`)**, 내 라켓 표시(`poseOwn`), 착지 표시, **바닥의 콕(미끄러짐·레슨 때 남기기)**, 콕을 가리는 선수 반투명 | `racket-face`(일부) |
| | | `racket-model.js` | 내 라켓 모델(참고 디자인 시트: 프레임·네온 띠·스트링·그립) | |
| | | `arena.js` · `crowd.js` | 관중석·전광판 · 관중 | |
| | | `figure.js` | 장난감 선수 몸(머리·몸통·손·발), 유니폼 색(`paintFigure`), 코스튬(`dressHead`) | |
| | | `player-motion.js` · `motion-rules.js` | 상대·파트너 모션(클립 재생·발놀림·타점 맞춤) | `player-motion`, `doubles-player` |
| 라켓 스윙 | `game/racket/` | `swing.js` | 내 라켓의 **준비 자세·콕 추적·백스윙·스윙 경로·임팩트 면 정렬·팔로스루와 마무리 유지·손 도달 48cm**, 마우스 제스처 추적 | `racket-face`, `third` |
| | | `config.js` | 스윙 감도 등 조정값 | |
| 조작법 그림 | `game/guide/` | `guide.js` | 조작법 창: 키보드 3키·타이밍 5단계·코스 그림, 모바일 버튼 | |
| 타구음 | `game/audio/` | `impact-audio.js` | 타구음 재생(세기·거리·방향) | |
| 온라인 | `game/online/` | `online.js` | 방·대회 매칭 소켓 클라이언트, 경기 중 재접속(끊김 감지·다시 붙기·`resume` 키) | `multiplayer` |
| 모델·소리 | `game/assets/` | `*.glb`, `audio/`, `clip-contacts.json` | 선수·라켓·셔틀 모델, 타구음. 제작 원본은 `player-source/`, `source/` (서버·배포 제외) | |
| 로비 | `lobby/` | `park.js` · `park.css` · `park-season.js`(사계절 원화·날씨) · `park-avatar.js` · `park-live.js` · `park/` · `home.js` · `sync.js` · `accounts.mjs` | 강변 공원(라이브 공원 아바타·대화·대결 신청은 park-live.js, 휴대폰 전용 모양은 `html[data-device=touch]` CSS), 입장 영상과 신청서, 상점 피팅·장착, 선수증, 경기 HUD와 결과 카드. 계정·도움말 대화상자는 home.js | `lobby`, `ranks` |
| 페이지 진입점 | `index.html` · `play/` · `m/` | | 공원 로비. PC·모바일 경기 주소는 `game/screen/entry.js`에서 공원으로 연결하고 공원 내부 프레임에서 실제 코트를 시작 | |
| 멀티 서버 | `server/` | `src/*.js`, `migrations/*.sql`, `wrangler.toml` | Cloudflare Worker(계정·등급 기록·방·대기열·라이브 공원 `park.js`). 등급 누적 스냅샷 `standing.js`(12-11), 로그인 횟수 제한 DO `limiter.js`(12-11), 서명 티켓 `tickets.js`(시크릿 없으면 503). `game/rules/`를 그대로 가져다 쓴다. DB 변경은 `wrangler d1 migrations apply mwg --remote` | `multiplayer`, `tour-rank`, `server-standing`, `server-room`, `server-queue`, `server-security`(도우미 `tests/d1-sqlite.mjs`: 실제 마이그레이션을 적용한 node:sqlite D1) |
| Android 앱 | `app/` | `android/app/src/main/java/.../MainActivity.java` · `www/offline.html` · `capacitor.config.json` | 웹 주소를 여는 Capacitor 앱(정식·테스트), 전체 화면·회전·뒤로가기·진동·오프라인 안내. 설명은 `docs/APP.md` | |
| 개발·배포 | 루트 · `tools/` | `dev-server.mjs` · `tools/build-playtest.mjs` · `vercel.json` | 로컬 서버(5173) · 배포 빌드 · Vercel 설정. `game/` 아래 런타임 파일은 **자동 허용·자동 배포** | |
| 제작 도구 | `tools/` | 모델·모션 제작 스크립트 · `render-door-portrait.py`(시설 세로 문 열림 영상) · `extend-park-sky.py`(공원 세로 원화 하늘 잇기) | 선수 모델·모션 제작. `tools/archive/`는 일회성 스크립트 보관 | |
| 연구·데이터(보관) | `motion-lab/` · `court-studio/` | | 관절 데이터·모션 연구·Blender 원본. 게임 실행에는 쓰지 않음. `motion-lab/`은 12-07부터 로컬 전용(GitHub에 올리지 않음) | |
| 보관 | `archive/` | | 1인칭 게임, 초기 프로토타입 (`archive/README.md`) | |

## 자주 하는 작업 → 열 파일

| 하고 싶은 것 | 열 곳 |
|---|---|
| 키보드 샷 종류·코스·판정·파워 | `game/rules/simulation.js` → `keyShot`, `laneX`, `gradeFive`, `GRADE_EFFECT`; 키 입력은 `game/screen/match.js` → `keyboardShot` |
| 랠리 압박·득점 확률 | `game/rules/simulation.js` → `pressure`, `killChance` |
| 상점 장비·능력치 | `game/rules/gear.js` (목록), `simulation.js` → `gearEffect` (효과), `lobby/park.js` → `openShop`·`renderShop` (화면) |
| 랭킹 급수(대회 출전, 공개)·시즌 | `game/rules/ladder.js` (규칙·시즌 `seasonOf`/`replayLadder`), `lobby/home.js` → `rankCard`·`seasonRecord`·`rewardList` (계정 창), `server/src/accounts.js` → `ladder` (기록 `ranking_log`), `server/src/room.js` → `finish` (기록), `lobby/park.js` → `me.tier`/`me.single`, `rankingRows` (화면) |
| 금화(벌기·구매·월급·시즌 보상) | `game/rules/gold.js` (금액·가격표), `server/src/gold.js` (장부 `gold_log`·구매·`settle` 정산), `server/src/room.js` → `payGold` (대회), `lobby/park.js` → `showGold`·`buyBar`·`buyItem` (화면) |
| 레슨(튜토리얼) | `game/screen/match.js` → `LESSONS`·`startLesson`·`tutTick`, `simulation.js` → `FEEDS`·`coachReturn` |
| 라켓 준비 자세·추적·스윙 모양·면 각도 | `game/racket/swing.js` (+ 넘겨주는 값은 `game/render/court.js`의 `poseOwn` 아래 `toyMotion.update` 호출부) |
| 카메라 거리·높이·시야 | `game/render/court.js` → `preset()`, `chase()` |
| 상대·파트너 AI 실력, 로테이션 | `game/rules/simulation.js` (AI 이동·타구), `game/rules/ranks.js` (등급 수치) |
| 타구 판정(어떤 샷이 나가는지)·타이밍 | `game/rules/simulation.js` → `readFlick`, `keyShot`, `swing`, `strike` |
| 셔틀 궤적·속도 | `game/rules/physics.js` |
| 메뉴·설정·HUD 문구·조작 | 공원 UI는 `index.html`·`lobby/park.js`·`lobby/park.css`, 실제 경기 입력과 상태 전달은 `game/screen/match.js` |
| 조작법 그림 | `game/guide/guide.js` |
| 로비 화면 | `lobby/` |
| 온라인 대전 | `game/online/online.js` + `server/src/` |
| 라이브 공원 | `lobby/park-live.js` (아바타·경로·메뉴) + `server/src/park.js` (접속자·대화·대결 중계) |

## 규칙

- 새 런타임 파일은 `game/<시스템>/`에 둔다. 개발 서버와 배포 빌드는 `game/` 아래 `js·css·glb·wav·json·webp·png`를 자동으로 포함한다(제작 원본 폴더 제외).
- `.gitignore`는 허용 목록 방식이다. `game/`, `archive/`는 통째로 허용되어 있고, 다른 곳에 새 파일을 만들면 허용 줄을 추가해야 커밋된다.
- `game/rules/`는 멀티 서버도 쓴다. 바꾸면 `server/`에서 `npx wrangler deploy --dry-run`으로 번들을 확인한다.
- 작업 기록은 `docs/motion-lab-task.md`에 덧붙인다(과거 기록의 경로는 당시 기준이다. 예: `doubles/` → 지금 `game/`).

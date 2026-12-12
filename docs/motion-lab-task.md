# Astra: Badminton Human Motion Lab

사용자는 Astra 에이전트로 사람 모션 제작/검증에 사용할 전용 3D 렌더링 작업장을 요청했습니다. 사용자의 최우선 목표는 실제 배드민턴 선수처럼 자연스러운 몸/관절/풋워크를 먼저 완성하는 것입니다. 기존 게임 기능을 계속 늘리는 것보다 이 작업이 우선입니다. 단순 계획이 아니라 실행 가능한 화면을 제작하고 브라우저 검증까지 완료하세요.

## Workspace and existing implementation

- Workspace: C:/Users/Owner/orca/projects/배드민턴 웹 게임 개발
- 현재 게임: http://localhost:5173, `node server.mjs` / `npm run dev`. 라이브 SSE 변경 반영.
- `motion.js`: Two-bone IK, buildPose/updateMotion. 현재도 인형처럼 보이는 문제가 있으므로 이것을 완성형이라고 전제하지 말 것.
- `renderer3d.js`: Three.js WebGL 경기장/절차적 성인 남성 메시. `vendor/three.module.js` + `three.core.js`, Three 0.187.0 로컬 번들.
- `physics.js`, `game.js`, `index.html`, `style.css`: 기존 마우스 조작 게임. 루트 경기 화면의 행동과 진행 상태를 깨뜨리지 말 것.
- `data/footwork-reference.json`: 사용자 영상 https://www.youtube.com/watch?v=iqxuxEubedU 의 90~101초에서 12개 샘플 프레임에 MediaPipe Full을 적용한 18개 주요 관절의 이미지/추정 3D 좌표와 가시성/각도. 연속 모션 캡처나 모델 재훈련은 아님.
- `data/pose-contact-sheet.jpg`: 원본에 관절점이 표시된 검증 이미지.
- `footwork-clips.js`, `tools/retarget_pose.py`: 프레임별 골반 중심 + 해부학적 우측/전방/상방 좌표. 선수 정면 영상의 화면좌우를 단순 미러하지 않고, 플레이어/상대를 월드에서 각각 0/180도 회전. 이 규칙을 유지하세요.
- 참고 경기 영상: https://www.youtube.com/watch?v=7Cq6jc-8QzQ, BWF TV Watanabe vs Vitidsarn. 참고 시 실제 본 내용만 보고.
- 저장소의 프로젝트 파일 다수가 아직 untracked지만 모두 사용자 작업입니다. reset/clean/stash/delete를 하지 말 것.

## Deliverable

기존 경기와 독립된 `/motion-lab/` 경로의 한국어 3D 모션 실험실을 제작하세요. 모션 실험실용 파일은 `motion-lab/` 아래에 두세요. 작업에 필요하면 모션 전용 모듈을 추가하세요. 루트 `server.mjs`에는 `/motion-lab/`와 필요한 정적 파일을 안전하게 제공하도록 최소 변경이 허용됩니다. 경기 `game.js`, `physics.js` 등은 수정하지 마세요. 기존 `motion.js`를 바꾸기보다 실험실 전용 개선 리그로 먼저 검증하여 후속 게임 이식을 쉽게 만드세요.

### Essential scene and model

- 단색 또는 차분한 무대/코트, 한 명의 성인 남성 선수와 정교한 배드민턴 라켓. 관중은 필요 없음.
- 건장한 성인 남성 비율, 가슴/골반/어깨/상완/전완/손/허벅지/종아리/발의 부피, 자연스러운 관절 방향과 조명/접지 그림자. 단순 2D 선이나 둥근 관절을 과장한 막대 인형 수준에서 끝내지 말 것. 실제 가능한 아티큘레이션이 우선.
- 준비 자세/스플릿 스텝/사이드 셔플 또는 샤세/후방 크로스오버/전위 런지와 회복/오버헤드 스윙/점프 스매시와 착지 중 핵심 클립 선택 재생. 재생/일시정지, 0.25x/0.5x/1x 속도, 타임라인 스크럽/단계별 정지, 반복.
- 후면/정면/측면/자유 궤도 회전과 줌. 우리 게임 후면 기준에서 반드시 확인 가능해야 함.

### Motion quality and diagnostics

- 무릎은 발 방향에 맞게 굽히고, 지지발은 접지하는 동안 미끄러지지 않으며, 무게중심이 지지 다리를 통해 이동하도록 구현.
- 런지는 오른손 라켓 선수의 리드 발, 발목/무릎/골반/몸통의 순서와 회복을 구별. 교차 스텝에서 좌우 뼈가 뒤집히거나 관절 이름이 바뀌지 않아야 함.
- 오버헤드는 준비/몸통 회전/팔꿈치 선행/전완/손목/라켓 회전/팔로스루와 반대팔 균형을 구별. 점프는 이륙/공중/무릎 충격 흡수/회복.
- 관절점/뼈대/이름 표시 토글, 발 접지/중심 위치 등 실제 검증에 필요한 시각화. 선택 프레임의 관절 좌표 또는 각도를 확인/JSON 내보내기 가능하게 구성하면 유용함.
- 원본 추정 좌표를 활용할 경우 어느 클립/관절에 실제 사용했는지 기록. 새 학습이나 완전한 모션 캡처로 과장하지 말 것. 직접 작성한 키프레임/IK와 영상 추정 데이터의 역할을 명시.

## Autonomy and verification

- 상세 요청과 기존 문맥으로 구현 선택은 위임되어 있습니다. 디자인 승인 질문으로 멈추지 말고 실행 가능한 결과까지 완성하세요.
- 실제 브라우저로 장면, 카메라, 슬로 재생/스크럽, 관절 토글을 검증하세요. 브라우저/Orca 스킬을 따르세요.
- 기본 자세와 런지/스윙의 유한 좌표, 뼈 길이, 발 지면 등 의미 있는 확인을 수행. 기존 테스트 `npm test`도 필요한 변경에 맞게 확인.
- 기존 개발 서버가 있으면 재사용. 서버 코드 변경으로 재시작 필요 시 해당 게임 개발 서버만 다루고 다른 터미널은 건드리지 말 것.
- 최종 보고: 접속 URL, 변경 파일, 모델/모션 구현 방식, 실제 검증한 동작과 근거 스크린샷 경로, 남은 한계. 결과를 coordinator에 worker_done으로 보고하세요.

가능하다면 사용자에게 결과 화면을 열어두세요. 배포/외부 유료 서비스/모션 자산 결제 없이 로컬에서 수행하세요.

## 2026-11-27 로컬 복식 플레이테스트 체크포인트

- 담당 writer는 GPT/Codex다. 사용자는 공개 배포를 나중으로 미루고 경기 화면, 조작, 서브 대기, 타구음과 경기장을 로컬에서 바꾸도록 요청했다. 공개판의 마지막 확인 커밋은 018de79이며 그 뒤의 작업은 로컬에 있다.
- 기준선은 1인칭 복식 게임, 기존 타구 분류와 선수 모션, 독립된 모션 실험실이다. 경기 진입점은 index.html, doubles/match.js, doubles/simulation.js, doubles/court.js이고 로컬 서버는 dev-server.mjs다.
- 선수 복원을 재개해 doubles/assets/player.glb에 새 전신을 바인딩했다. 몸통과 유니폼은 TripoSR, 안면·손·신발의 정밀 부위는 기존 아티스트 메시를 활용했다. 정면 원화, 원시 복원, Blender 원본과 처리 스크립트는 doubles/assets/player-source/에 있다. 단일 시점에서의 깊이 및 뒷면 추정 한계가 있다.
- 화면은 전체 창 코트와 HUD로 변경했다. 설정·조작법·일시정지는 네이티브 dialog를 쓰고 경기 중 메뉴가 열리면 시계가 멈춘다. 마우스 상대 이동은 시점을 회전시키고 버튼을 누른 구간의 궤적은 타구에만 쓰인다. 상대 자동 서브 준비 시간은 3.5초다. 18.15 m 지붕, 빈 관중석, 녹색 코트, 적색 주변 바닥과 점수를 반영하는 전광판을 넣었다. BigSoundBank 0537의 실제 타격 세 샘플을 사용한다.
- 이번 실제 변경은 index.html, doubles/court.css, doubles/court.js, doubles/arena.js, doubles/match.js, doubles/simulation.js, doubles/impact-audio.js, doubles/assets/audio/, doubles/assets/SOURCES.md, vendor/lucide/, dev-server.mjs, tools/build-playtest.mjs, .gitignore, tests/doubles.test.mjs, tests/doubles-player.test.mjs 및 위 선수 자산과 doubles/evidence/의 로컬 증거 이미지다.
- npm test 27건 통과. node tools/build-playtest.mjs 성공. ego-browser로 두 도움말/설정 메뉴, 일시정지에서 설정 진입·복귀, 점프, 드래그 롱 서브, 상대 리턴, 녹음 재생을 확인했다. 독립 Chrome에서 Pointer Lock 획득, 마우스 회전, 드래그 중 시선 유지, 포인터 해제 시 일시정지를 확인했다. 같은 물리 엔진으로 계산한 클리어 최고점 8.339 m를 로컬 렌더러 중앙에 투영했다. 증거는 doubles/evidence/arena-lobby.png, arena-play.png, arena-settings.png, arena-pause.png, arena-clear.png와 player-motions.png에 있다.
- 외부 설문 관리자 화면을 조회한 시점에 응답은 0개였다. 이 변경은 채팅으로 받은 피드백을 사용했다. 외부 서비스에 새 커밋이나 배포를 보내지 않았다. 다음 단계는 사용자 로컬 플레이테스트에서 마우스 감도·콕 가독성·음량 체감을 확인하는 것이다. 배포 재개 시점은 사용자 결정 대기다.

## 2026-11-27 코트 로비와 스윙 시점

- 담당 writer는 GPT/Codex. 사용자가 로컬 경기 전 로비, 스윙을 따라가는 약한 시점 이동, DB 로그인 기록을 요청했다. 후속 답변에서 왼쪽 아래 연락처를 GitHub와 이메일로 지정했다. 저장소 origin의 소유자와 커밋 작성자의 주소를 적용했다.
- 기준선은 기존 1인칭 복식 경기와 모션 실험실이다. 로비는 /, 기존 경기는 /play/, 점수 없이 상대 AI가 반복해서 서브하는 모드는 /play/?mode=practice 이다. 멀티와 친구 초대는 업데이트 안내로 연결된다. 장비 판매는 준비 중이다.
- 일반 회전 대비 스윙 기본 회전량은 30%다. 설정에서 5~80%로 변경할 수 있다. 버튼을 누르면 호환 mousemove 이벤트가 억제되는 현상을 브라우저에서 재현한 뒤, 포인터 잠금 여부에 따라 pointermove와 mousemove를 분리했다. 타구 판정에는 전체 거리와 궤적을 전달한다.
- 변경 파일은 index.html, play/index.html, lobby/home.css, home.js, progress.js, accounts.mjs, doubles/match.js, simulation.js, court.css, doubles/assets/lobby.webp, vendor/lucide/lobby.svg, dev-server.mjs, tools/build-playtest.mjs, .gitignore, tests/lobby.test.mjs, 이 체크포인트다. 로비 배경은 이 화면용으로 생성한 스포츠 이미지이고 아이콘은 Lucide다. 계정 저장 위치 .local/accounts.sqlite는 정적 파일 제공 및 버전 관리 범위 밖이다. 비밀번호 확인은 salt를 포함한 scrypt, 세션 확인은 난수 토큰의 해시를 사용한다.
- 검증 결과 npm test 29건 통과, 정적 플레이테스트 빌드 성공. ego-browser에서 로비 메뉴 10개, 가입·로그아웃·다시 로그인·최근 기록 2건·새로고침 후 세션 유지(격리 DB), 싱글 및 AI 연습 진입과 AI 서브를 확인했다. 동일 50픽셀 이동 시 일반 -0.121 rad, 드래그 -0.0363 rad로 측정했다. 독립 Chrome 포인터 잠금에서도 30픽셀 드래그 -0.0198 rad와 포핸드 롱 서브, 잠금 해제 시 일시정지를 확인했다. 390px 폭 검증, 화면 증거 doubles/evidence/home-lobby.png, home-mobile.png. 테스트 계정은 실제 로컬 DB에 만들지 않았다.
- 로컬 게임 로비를 열어 두었다. 실제 배포는 이전 사용자 결정에 따라 보류 중이다. 공개 로그인은 영속 백엔드 연결이 필요하다. 다음 검토 대상은 사용자가 느끼는 스윙 감도다.

## 2026-11-27 로비 등급 표시·경기장 배경·선수 스포트라이트 (Claude 교대 수행)

- 담당 writer: Claude(GPT/Codex 세션 한도로 교대). 사용자 요청: 로그인 시 이름 뒤 싱글 등급 표시(예: `아이디 B조`), 로비 배경을 축구장 같은 이미지에서 배드민턴 경기장으로 교체, 사용자가 보낸 사진 2~8번만 사용해 선수·라켓만 분리하고 자세·체형은 유지한 채 게임 배경에 맞게 화질·색감 보정, 15초 간격 전환. 후속 요청: 8번 몸통 중간 빈 부분 채우기. 모바일은 나중에, 웹 우선.
- 시작 시 상태: index.html/home.js가 lobby/spotlight.js를 참조했지만 파일이 없어 로비 스크립트가 깨져 있었다(이전 세션 중단). 이번에 작성해 복구했다.
- 등급: doubles/ranks.js에 `standing(wins)` 공용 함수 추가. lobby/accounts.mjs에 `ranked_wins(account,match,rank,at)` 테이블과 `POST /api/account/result`(로그인 필요, 경기 ID 형식 검증, 현재 등급에서 이긴 경기만 1회 집계)를 추가했고 프로필 응답에 `standing`을 포함한다. doubles/match.js는 로그인 시 계정 등급을 불러와 결과를 서버에 저장하고, 게스트는 기존 localStorage 방식을 쓴다. home.js는 헤더와 프로필에 `이름 + 등급 배지`, 등급 카드(승수 진행 막대·다음 등급)를 표시한다. 게스트 시절 브라우저 등급은 계정으로 옮기지 않는다(미결).
- 배경: 기존 공개 사진(venue.webp)은 관중·광고·선수가 많아 쓰지 않고, 게임 경기장 모델(doubles/arena.js와 court.js의 코트 구성)을 헤드리스 Chrome으로 2560×1440 렌더해 lobby/photos/arena.webp로 사용했다. 렌더 페이지는 .cache/lobby-photos/arena-render.html.
- 선수 사진: 원본은 .cache/lobby-photos/src/user-2..8.png. 처리 순서는 Real-ESRGAN x4plus(spandrel), BiRefNet-general(rembg 2.0.88) 누끼, 다른 선수 조각 제거, 가장자리 배경색 번짐 제거(pymatting), 경기장 색보정과 윤곽광, 원본 테두리에 잘린 면 페이드다. 8번은 네트 띠에 가려진 허리 구간을 위쪽 상의 원단으로 채우고 네트 그물 무늬를 정리했다(fill8.py). 6번은 흰 재킷이 회색 배경으로 오인돼 생긴 구멍을 원본 픽셀로 복원했다. 6번 사진 위의 공식 엠블럼은 지우지 않았다. 스크립트는 .cache/lobby-photos/*.py에 있다. 이전 BWF/Wikimedia 사진 7장과 credits는 .cache/lobby-photos/retired/로 옮겼다.
- 선수 이름은 사진만으로 확인할 수 없어 캡션을 동작 설명으로 달았다(예: 리시브 준비 자세). 이 사진들은 언론·공식 사진으로 보여 공개 배포 전에 사용 허락 확인이 필요하다고 credits.json과 '사진 안내' 패널에 적었다. 배포 여부는 사용자 결정 대기 중이다.
- 변경 파일: index.html, lobby/home.js, lobby/home.css, lobby/spotlight.js(신규), lobby/accounts.mjs, lobby/photos/(arena.webp 등 선수 7장, credits.json), doubles/ranks.js, doubles/match.js, vendor/lucide/lobby.svg(pause 아이콘), tools/build-playtest.mjs(gallery.backdrop), tests/ranks.test.mjs(신규), 이 체크포인트.
- 검증: npm test 31건 통과. node tools/build-playtest.mjs 성공. 개발 서버 5173은 accounts.mjs 반영을 위해 재시작했다. 임시 DB를 쓰는 별도 서버(5174)에서 ego-browser로 가입, 초심 10승 후 D조 승급, 헤더 '검증선수 D조', 프로필 '1 / 10승 · 다음 등급 C조'를 확인했다. 7장 순환 표시, 다음·일시정지 버튼, 15초 진행 막대, 390px 가로 넘침 0도 확인했고 검증 DB는 삭제했다. 증거: doubles/evidence/lobby-spotlight.png, lobby-spotlight-all.jpg, lobby-tier-header.png, lobby-tier-profile.png, lobby-mobile.png.
- 다음 단계: 사용자 피드백 반영. 모바일 레이아웃은 사용자 지시에 따라 보류한다(겹침 수정 2줄만 적용). 배포·GitHub 반영은 사용자가 요청하면 진행한다.
- 후속(같은 날): 사용자가 2~8번 사진 작업을 철회하고 새 이미지 한 장(점프 스매시, 원본 우측 하단 표식으로 보아 AI 생성 추정)으로 대체하도록 지시했다. 결과 7장과 이전 credits는 .cache/lobby-photos/retired-user-photos/로 옮겼다. 원본은 src/user-jump.png, 결과는 lobby/photos/jump-smash.webp(845×1116)이다. 896×1200 원본이 깨끗해서 업스케일 없이 BiRefNet 누끼와 같은 색보정을 적용했고, 셔틀콕을 함께 남겼다(jump_mask.py, jump_grade.py). spotlight.js는 사진별 `fit`(full이면 하단 페이드 없이 공중 배치)과 한 장 모드를 지원한다. 한 장일 때는 타이머와 넘김 버튼을 숨긴다. tools/build-playtest.mjs는 빌드 때마다 lobby/photos 출력 폴더를 비워 철회한 사진이 배포물에 남지 않게 했다. npm test 31건 통과, 빌드 결과 사진은 arena.webp와 jump-smash.webp만 있음. 화면 증거는 doubles/evidence/lobby-spotlight.png(1600×900)다.
- 후속: 사용자가 사진 설명 박스와 출처를 없애라고 지시했다(AI로 만든 이미지라 출처가 필요 없음). index.html의 figcaption(캡션·버튼·사진 안내), home.js의 사진 안내 패널, credits.json의 설명·출처 문구, 관련 CSS를 제거했다. spotlight.js는 사진 표시와 여러 장일 때의 15초 자동 전환만 남겼다. npm test 31건 통과, 빌드 성공. 브라우저에서 캡션 없는 화면과 프로필 패널 동작을 확인했다(doubles/evidence/lobby-spotlight.png).

## 2026-11-27 난이도 모달·뒤로가기·상점/보상 미리보기 (Claude)

- 사용자 요청: 경기 화면과 로비 창에 뒤로 가기 추가. 난이도 드롭다운을 게임식 모달 등급 목록으로 바꾸고 내 등급 이하만 선택 가능하게. `승급전`은 9/10승일 때만 표시. 등급별 프로필 꾸미기 보상과 상점(코인·라켓·유니폼·신발)은 미리 보기만 두고 전부 잠금("추후 업데이트"). AI 연습은 원하는 난이도로 훈련.
- 구현: ranks.js에 등급 설명(blurb), promotionMatch, selectable 추가. simulation.js의 start()가 연습에서도 상대 능력치를 적용하되 s.rank는 null로 둔다(승급 집계 없음). play/index.html에 '로비로' 버튼, 등급 선택 버튼, 메뉴 dialog 안의 tier-view 추가. match.js는 select 대신 chosen과 renderTiers를 쓰고, 잠긴 행은 disabled에 "X조 승급 후" 표시. 로비 index.html과 home.js에는 패널 뒤로가기(내부 이동은 한 단계씩, 아니면 닫기), 상점 탭·목록, 프로필 등급 보상 목록을 넣었다. 데이터는 lobby/catalog.js(신규, 가상 장비명)에 있다. Lucide 0.460.0 아이콘을 lobby.svg와 court.svg에 추가했고, 라켓 아이콘만 같은 선 스타일로 직접 그렸다. dev-server.mjs와 build-playtest.mjs에 lobby/catalog.js를 등록했다. CSS는 doubles/court.css와 lobby/home.css에 있다.
- 검증: npm test 34건 통과(승급전 9/10, 선택 범위, 난이도 지정 연습의 무득점 반복 테스트 추가). 빌드 성공. ego-browser에서 임시 게스트 기록(C조 9/10)으로 '승급전' 배지, 초심~C조만 열림, 초심 선택 시 '하위 등급 대전 · 승급 집계 제외', 연습 8개 등급 모두 열림과 국가대표 선택, 상점 탭 전환, 보상 7개 잠금, 프로필→로그인→뒤로→프로필→뒤로 닫힘, 멀티 뒤로를 확인했다. 임시 기록 29건은 삭제했다. 증거: doubles/evidence/play-intro-tier.png, play-tier-modal.png, play-practice-tier.png, lobby-shop.png, lobby-profile-rewards.png.
- 미결: 코인 획득, 장비 효과, 보상 해제는 사용자 지시대로 잠금 상태다. 모바일은 보류 중이다.
- 배포(사용자 지시): f4e626c를 main에 커밋하고 푸시했다. Vercel 프로젝트 3개(badminton-web-game, -cica, -blt6) 모두 success. 공개 주소 https://badminton-web-game.vercel.app/에서 로비, 점프 스매시 이미지, 상점 4개 항목, /play/ 경기장 로딩, 난이도 모달(게스트 초심: 초심만 열림)을 확인했다. 정적 배포라 /api/account는 404이고 로그인 창에는 "계정 서버에 연결할 수 없습니다" 안내가 뜬다. 증거는 doubles/evidence/public-lobby.png, public-play.png. 이 기록 줄은 아직 커밋하지 않았다.

## 2026-11-28 GitHub 저장소 정리 (Claude)

- 사용자 요청: 게임 프로젝트답게 GitHub 사용 설명을 쓰고, 저장소를 깔끔하게 정리하고, 디자인도 다듬기.
- 변경: README.md를 Minton Web Game 기준으로 새로 썼다(소개, 스크린샷, 모드, 조작, 타구, 등급, 상점·보상, 실행·배포, 구조, 기술, 출처, 로드맵). 이전 SHUTTLE LAB README는 docs/legacy-prototype.md로 옮겨 보존했다. README 이미지는 docs/images/*.jpg 6장이다. 실수로 추적되던 court-studio/build/__pycache__/*.pyc는 추적만 해제했다. 참조가 없는 일회성 검증 스크립트 58개는 tools/archive/로 옮겼다. .gitignore에 README, docs/images, __pycache__ 규칙을 추가했다.
- 동시 작업: 정리하는 동안 Codex 프로세스가 doubles/match.js, doubles/simulation.js, physics.js, play/index.html을 수정하고 있었다(스매시 기준과 타구 세기 power 등). 한 파일에 한 명만 쓴다는 규칙에 따라 이 파일들은 건드리지 않았고 커밋에도 넣지 않았다. 해당 작업의 writer는 Codex다.
- 루트의 game.js, style.css, renderer3d.js, motion.js, footwork-clips.js와 motion-lab/, court-studio/ 이동은 구조 변경이라 하지 않았고 README에 '이전 버전 파일'로만 안내했다.

## 2026-11-28 타구 파워와 셔틀콕 궤도 (GPT/Codex)

- 기준선은 Claude가 공개한 f4e626c 및 위 배포 기록이다. 사용자 피드백에 따라 로컬 싱글/AI 연습의 타구 조작과 셔틀 비행을 수정했다.
- 상대 콕 또는 내 서브를 받을 때 하단 HUD가 예상 구질과 드래그 파워를 보여 준다. 120 CSS 픽셀을 최대 파워로 정했다. 높은 타점(1.55m 이상)의 위 드래그는 클리어, 아래 드래그는 파워 60% 미만 드롭·그 이상 스매시다. 낮은 타점의 위 드래그는 40%부터 언더 클리어다. 이전 타구에는 실제 파워와 속도가 표시된다.
- 복식 엔진에서 구질별 목표 길이와 클리어 발사각을 파워에 연결했다. 타이밍은 비행 해를 구하기 전에 목표 깊이에 반영한다. 공통 물리는 중력·속도 제곱 항력을 중점법으로 적분한다. 드롭의 네트 통과 각도를 직접 탐색하며 직전 0.16초의 실제 비행 위치를 잔상으로 그린다.
- 변경 파일은 physics.js, doubles/simulation.js, doubles/match.js, doubles/court.js, doubles/court.css, play/index.html, tests/doubles.test.mjs 및 이 기록이다. npm test 36건 통과, node tools/build-playtest.mjs 및 git diff --check 성공. 기본 코트의 같은 타점에서 드롭 20%/54%의 네트 통과 높이는 1.667/1.635m, 착지는 1.312/1.725m였다. 클리어 25/60/100%의 최고점은 4.973/6.595/9.505m, 착지는 4.370/5.332/6.425m였다.
- ego-browser로 실제 코트에서 롱 서브 70% 프리뷰와 릴리스 기록 일치, AI 연습에서 포핸드 드롭 30%와 클리어 80% 리턴 성공을 확인했다. 증거 doubles/evidence/stroke-power.png, doubles/evidence/shot-curves.png. 로컬 연습 진입 화면을 열어 두었다. 실제 셔틀 촬영 데이터로 계수를 맞춘 것은 아니며 이번 변경은 배포 전 로컬 버전이다. 다음 단계는 사용자 플레이 체감 확인이다.

## 2026-11-28 스매시·드라이브·커트 임팩트 궤도 (GPT/Codex 작업 → Claude 인계 마무리)

- 요청(2026-11-28 00:26): 스매시를 직선 궤적과 게이지·임팩트에 따른 속도로 구분, 커트는 내 코트 2~4m 타점에서 낮은 타점은 네트까지 떠올랐다 떨어지고 높은 타점은 거의 직선으로 네트 뒤 0~3m 착지, 임팩트가 나쁘면 더 뜨거나 네트, 드라이브는 정타면 직선·하향이고 빗맞으면 살짝 뜸, 수비·중간 볼 고려.
- Codex 구현(미커밋, 같은 파일): physics.js `impactFlight`(스매시·드라이브·커트·블록은 발사 조건만 맞추고 이후 자유 비행, 커트 항력 증가, 타이밍 품질로 속도·면 각도 변화), doubles/simulation.js(구질별 파워 깊이, AI는 스매시를 받으면 블록·높은 드롭은 커트), doubles/match.js(하단 파워 HUD, 직전 타구에 파워·방향·타이밍 표시), play/index.html 조작법, tests 4건, 증거 doubles/evidence/impact-shot-curves.png.
- 인계: Codex가 00:34:59 사용량 한도로 종료됨을 세션 로그로 확인한 뒤 Claude가 이어 받았다(writer: Claude).
- Claude 수정 2건
  - physics.js: 늦은 커트가 GOOD 판정(0.085~0.25초)인데 네트에 걸리던 불일치 수정. GOOD 범위의 늦은 커트는 테이프를 스치며 넘어가고(여유 3~8cm) BAD에서만 면이 닫혀 네트에 걸린다. 이른 커트가 더 뜨는 동작은 그대로. tests/doubles.test.mjs에 0.12·0.2초 늦은 커트가 네트를 넘는 단언 추가.
  - doubles/match.js: 직전 타구 문구의 정타 기준(±0.08초)을 판정 함수(±0.085초 PERFECT)와 같게 맞춤. 'PERFECT · 이른 타점' 같은 표시 불일치 제거.
- 측정(기본 코트, 내 코트 3m, 85% 커트): 타이밍 −0.28/−0.12/0/+0.12/+0.2/+0.28초에 높은 타점(2.4m) 네트 여유 0.61/0.23/0.08/0.05/0.03/−0.29m(마지막만 네트 실점), 낮은 타점(1.1m) 0.65/0.27/0.12/0.08/0.03/−0.25m. 착지 네트 뒤 약 2.6m(50% 파워 1.8m). 85% 드라이브(1.5m 타점) 정타 102km/h·4.7° 상향(네트보다 낮은 타점이라 상향 필요), ±0.28초 81km/h·12.5°. 100% 스매시 정타 252km/h·−13.5°, ±0.28초 199km/h·−10.1°.
- 검증: `npm test` 39/39 통과, `node tools/build-playtest.mjs` 성공, `git diff --check` 성공. ego-browser 실제 경기(Codex 스크립트 .cache/doubles/impact-playtest.mjs)에서 플랫·강타 스매시, 드라이브, 공격·수비 커트를 마우스로 쳐 직전 타구 HUD(파워·방향·판정·타이밍) 일치 확인. 한 번은 AI 공 배급 상황을 기다리다 드라이브 단계에서 시간 초과, 재실행에서 5종 모두 통과.
- 제한: 실제 셔틀 측정으로 계수를 맞춘 것은 아니다. 플레이테스트는 AI 공 배급에 따라 상황이 달라진다. 커밋·배포하지 않았다(로컬 상태).
- 다음 한 단계: 사용자 플레이 체감 확인 후 커밋·배포 여부 결정.

## 2026-11-28 타점 높이대 수정 (Claude, 사용자 지시)

- 지적: 궤적 그래프에서 스매시·드라이브·공격 커트의 타점이 모두 2.4m로 같았다. 사용자 기준: 스매시 2.0~2.5m, 드라이브·공격 커트 1.25~2.0m. 게임 판정도 높이 기준이 1.55m 하나라 1.55m부터 스매시·공격 커트가 나갔다.
- 변경: doubles/simulation.js에 `smashHeight=2.0`, `attackCutHeight=1.25`. 아래 드래그 60% 이상은 2.0m 이상에서만 스매시, 1.55~2.0m에서는 공격 드라이브(하향 가능). 반원 스윙은 1.25m 이상 공격 커트, 미만 수비 커트. 스매시 목표 깊이는 2.0~2.5m 구간에서 보간. physics.js 드라이브의 하향 각도는 네트 높이 위에서 시작해 2.0m에서 최대(기존 1.82~2.67m). doubles/match.js 하단 힌트와 play/index.html 조작법 문구를 높이대에 맞춤. AI는 이미 2.0m 초과에서만 스매시.
- 측정(내 코트 3m, 정타): 드라이브 85% 타점 1.25/1.5/1.75/2.0m → +9.2/+4.7/+0.2/−3.6°, 102km/h. 공격 커트 85% 1.5/1.75/2.0m → +8.4/+2.9/−2.6°, 착지 2.6m. 강타 스매시 2.25/2.5m → −10.7°·223km/h / −15.3°·252km/h. 1.8m 강한 아래 드래그는 드라이브 −1.3°·112km/h.
- 검증: `npm test` 40/40(높이대 테스트 1건 추가, 드라이브 테스트 타점 1.9m, 커트 테스트 1.1·1.8m), `node tools/build-playtest.mjs`, `git diff --check` 성공. 그래프 doubles/evidence/impact-shot-curves.png 재생성(.cache/doubles/impact-curves.mjs, impact-plot.py의 타점 변경).
- 관찰(미변경): 65% 플랫 스매시(2.45m)는 79km/h로 85% 드라이브(102km/h)보다 느리다. 높은 여유로 직선에 가깝게 넘기도록 설계된 결과다. 1.8m 이하에서 짧은 커트는 네트를 넘으려면 살짝 떠오를 수밖에 없다(물리적 제약).
- 상태: 커밋·배포하지 않음. writer: Claude.

## 2026-11-28 타구 위치·착지 범위와 네트 아래 타점 궤적 (Claude, 사용자 지시)

- 지시: 플랫 스매시(하프 스매시와 같은 개념)는 제거하고 나중에 검토. 타구 위치(네트 기준 내 코트 음수)와 착지 범위: 스매시·드롭·클리어 −6~−4, 드라이브 −5~−2 → 3~6, 공격 커트 −5~−3 → 1~3.5, 수비 커트 −5~−3 → 1~3. 네트보다 낮은 타점의 드라이브·커트는 네트까지 살짝 올라 네트 위치에서 1.55~2.0m를 지나고, 드라이브는 그대로 뻗다 떨어지며, 커트는 네트를 타고 넘어 0.5~0.7m 지점부터 떨어진다. 판정이 어려운 곳은 그래프와 샷 이름으로 보고.
- 변경
  - physics.js: 플랫 스매시 여유 계산 삭제(스매시 하나, 파워는 속도 78~100%에만 반영). 네트보다 낮은 타점의 커트는 항력 0.22~0.72 중 속도 120km/h 이하에서 정점이 네트 뒤 0.6m에 가장 가까운 값을 고른다. 드라이브는 같은 발사각에서 속도를 조정해 착지를 네트 뒤 3~6m로 맞춘다.
  - doubles/simulation.js: 착지 목표 공격 커트 1.0+2.5×파워, 수비 커트 1.0+2.0×파워(m).
  - doubles/match.js·play/index.html: '플랫/강타 스매시' 문구 제거, 커트 거리 안내 갱신.
  - tests/doubles.test.mjs: 스매시 테스트를 −6/−5/−4m 단일 스매시로, 커트 테스트를 −3/−4/−5m·착지 범위로, 드라이브 착지 3~6m 테스트 추가(41건).
- 측정(.cache/doubles/shot-ranges.mjs → shot-ranges.json, 그래프 doubles/evidence/shot-ranges.png): 스매시 65%/100% 181~203/224~252km/h, 네트 위 1.63m, 착지 4.4~5.7m. 드롭 착지 1.44~1.74m. 클리어 4.5~6.4m. 드라이브 착지 3.0~6.0m. 공격 커트 1.75~3.25m, 수비 커트 1.6~2.8m.
- 판정이 어려워 사용자 확인 필요
  1. 네트 아래 타점 커트의 정점은 네트 앞 −1.4~+0.4m. 정점을 네트 뒤 0.6m에 두고 1~3m에 떨어뜨리려면 −4~−5m에서 약 250~320km/h가 필요(계산 예: 1.1m 타점 −5m·항력 0.5 → 320km/h·착지 2.4m). 120km/h 이하로 제한해 가장 가까운 궤적을 쓴다.
  2. −5m·약한 드라이브는 3m 이상 보내려면 네트 위 2.09m로 지나(상한 2.0m 초과).
  3. −6~−5m 약한 드롭은 2.5~2.6m까지 먼저 떠올랐다 떨어진다.
  4. 스매시 2.0m 경계: 떨어지는 셔틀은 0.065초 사이 약 0.3m 내려가 늦게 놓으면 드라이브로 판정된다(설계대로).
- 검증: `npm test` 41/41, `node tools/build-playtest.mjs`, `git diff --check` 성공. ego-browser 실제 경기에서 스매시 65%·100%(202·249km/h, '스매시' 단일 표시), 드라이브, 공격·수비 커트 판정 확인. 스매시 타점 2.3m로 둔 첫 실행은 놓는 순간 셔틀이 2.0m 아래로 내려가 드라이브로 판정되어 시간 초과(4번 항목).
- 상태: 커밋·배포하지 않음. writer: Claude. 다음 단계: 위 1~4에 대한 사용자 좌표 조정.

## 2026-11-28 파워·임팩트로 착지 범위 전체 커버, 샷별 궤적 모양 (Claude, 사용자 지시)

- 지시: 같은 타구 위치에서도 파워·임팩트에 따라 범위 전체(최소~최대)에 떨어져야 함(예: −6 스매시 → 4~6, −5 드라이브 → 6까지, −2 드라이브 → 3). 클리어 최고 높이 6~8m. 커트는 약하게 치는 컨트롤 샷(느림). 네트보다 낮은 타점 드라이브는 강하게 쳐 4~6m, 네트까지 살짝 오르고 넘어서 쭉 가다 떨어짐(사용자 빨간선 그림). 드롭은 타점이 최고점, 거의 평평하게 네트를 스치고 떨어짐(빨간선 그림). 스윙할 때 콕이 2.0m 이상이면 접촉 때 조금 내려와도 스매시.
- 변경
  - physics.js `integrate`: 공에 `brake`·`dir`·`early` 필드(선택). 네트를 넘고 하강 중(early면 네트 직후)일 때 수평 속도를 감쇠 → 셔틀이 꺾여 떨어지는 지점을 착지 목표에 맞춘다. brake가 없는 공(기존 game.js 등)은 영향 없음.
  - physics.js `impactFlight` 재작성: 착지 목표(시뮬레이션이 정함)에 맞춰 샷 모양별로 풀이. 스매시=직선 하향, 파워=속도, 네트 위 1.60~2.0m(최대 파워 −6m는 항력 감소로 6m 도달). 클리어=자연 비행, 최고 높이 6+2×파워. 드롭=발사각 0(타점 1.6~1.8m는 1~6° 상향), 네트 1.67~1.83m 후 brake. 드라이브=위 타점 평평/하향, 아래 타점 네트 1.64~1.72m·정점 네트 뒤; 55m/s(198km/h) 이상 필요하면 항력을 줄임. 커트=통과 높이보다 낮은 타점이면 항력 0.05로 느리게 올라 네트 뒤 0.5~0.7m 정점(높이 최소 +0.25m 상승), 높으면 거의 직선 후 네트 직후 brake. 이른 타점 GOOD의 뜸은 네트 위 +0.45m까지, BAD 늦음은 네트.
  - doubles/simulation.js: 착지 규칙 `span(최소,최대,파워)×임팩트`(임팩트 .35~1, GOOD 끝 .35·정타 1): 스매시·클리어 4~6, 드롭 1~2, 드라이브 3~6(네트 아래 타점 4~6), 공격 커트 1~3.5, 수비 커트 1~3(커트 파워는 인식 최소 20%부터 환산). `readSwing(...,release)`: 놓을 때 콕 높이로 스매시 판정. drop·clear도 shaped 경로.
  - play/index.html·doubles/match.js: 안내 문구 갱신.
  - tests/doubles.test.mjs: 범위 테스트 4건 추가(45건).
- 측정: `.cache/doubles/envelope.mjs`(타구 위치×타점 높이×파워×타이밍 PERFECT·GOOD 2,915건, 게임 스텝 1/120) 전 항목 범위 안(결과 `.cache/doubles/envelope.txt`). 그래프 `doubles/evidence/shot-ranges.png`(최장·최단 궤적), `doubles/evidence/landing-ranges.png`(타구 위치별 착지 범위). 브라우저 실제 경기 8샷 확인(스매시 65%/100% 4.25/5.94m, 클리어 정점 7.6m·5.29m, 드롭 1.34m, 드라이브 아래 5.49m·4.72m, 공격 커트 정점 0.65m·2.24m, 수비 커트 정점 0.56m·1.80m).
- 판단 필요(사용자 확인): ① 높은 타점(1.8~1.95m) 공격 커트를 이르게(GOOD) 치면 네트 위 2.03~2.18m로 뜸(벌칙으로 둠). ② 스매시 판정을 놓는 순간 높이로 바꿔, 빠르게 떨어지는 콕은 접촉 1.7m에서도 스매시가 됨. ③ 셔틀이 네트 뒤에서 급히 꺾이는 brake는 게임용 단순화(실제 물리보다 강함, 짧은 커트 1m일 때 특히).
- 검증: `npm test` 45/45, `node tools/build-playtest.mjs`, `git diff --check` 성공.
- 상태: 커밋·배포하지 않음. writer: Claude. 다음 단계: 사용자 확인 후 조정.

### 2026-11-28 사용자 결정 반영 (Claude)
- ① 결정: GOOD 타이밍 커트의 네트 통과 높이는 2.0m 이하로 제한. physics.js 커트: GOOD이면 통과 높이 상한 1.98m, 타점+0.25m가 1.98m를 넘으면(높은 타점) 올라가는 궤적 대신 거의 직선 궤적. 측정: 공격·수비 커트 GOOD 포함 네트 1.54~1.97m, 속도 110km/h 이하. 테스트 1건 추가(46건). BAD 이른 타점은 계속 더 뜸.
- ② 결정: 놓는 순간 높이로 스매시 판정하는 방식은 그대로 유지(접촉 1.7m 스매시 허용).
- 검증: `npm test` 46/46, build, `git diff --check` 성공. 커밋·배포하지 않음. writer: Claude.
- 배포(사용자 지시, 2026-11-28): 1a373d9를 main에 커밋하고 푸시했다(셔틀 궤적 + Codex의 파워 게이지 HUD·셔틀 꼬리). Vercel 3개 프로젝트(badminton-web-game, -cica, -blt6) 모두 success. 공개 주소의 physics.js·simulation.js가 새 코드임을 확인했고, /play/ 연습 모드에서 랠리 시작을 확인했다. 이 기록 줄은 아직 커밋하지 않았다.

## 2026-11-28 3D 선수 재제작·오버헤드 준비 자세 (Claude, 사용자 지시)

- 지시: 이미지 1(A자 정면 원화, `doubles/assets/player-source/concept.png`와 같은 디자인)로 3D 선수를 비율·부피부터 다시 만든다. 이미지 2(로비 점프 스매시 그림)의 자세가 스매시·드롭·클리어 자세이니 모션을 고친다.
- 3D 재제작 경로: 로컬 GPU(RTX 3050 4GB)와 CPU용 torch로는 최신 이미지→3D 모델이 돌지 않는다. Hugging Face 공개 Space(Hunyuan3D-2.1, TRELLIS)는 비로그인 ZeroGPU 한도(요청 270초 초과, 일일 0초 남음)로 실패했다. 사용자 결정: HF 무료 토큰 사용. 토큰 저장 대기 중이며 메시 작업은 그 뒤에 한다. 입력 준비본은 %TEMP%\pm\char3d\input.png(투명 배경 정사각형 1024).
- 모션(완료, 미커밋)
  - `doubles/assets/player-source/overhead-pose.json`: 이미지 2의 MediaPipe 관절 좌표. 단일 이미지 깊이가 모호해 라켓 팔 전완과 라켓 방향은 이미지 형태에 맞춰 `adjust`로 지정.
  - `tools/overhead-pose.mjs`(+ `tools/glb-node.mjs`, sandperch에서 복사): 골반 방향+수직 기준 자세를 각 클립의 접촉 0.24초 전 리그 위에서 풀고(몸통 3개 척추, 양팔, 라켓 손목, 점프 스매시는 다리까지), 접촉 0.60→0.32초 전 들어가 0.18→0.04초 전 빠지게 회전 키만 다시 쓴다. 라켓은 손목 자식이 아니라 별도 노드라 원래 손목 대비 위치로 다시 잡는다. 대상: smash, high-clear, flat-clear, drop, cut, jump-smash. `doubles/assets/player.glb`에 적용.
  - `doubles/court.js`: 타구 클립을 50%에서 0.53초 재생하던 방식 → 클립 접촉 프레임(카탈로그 contact)을 실제 타구 시각에 맞춘다. 계획된 타자(s.plan)는 타점 높이로 계열(오버헤드/드라이브/언더)과 손을 예측해 미리 시작하므로 준비 자세가 타구 전에 보인다. 실제 구질이 정해지면 같은 시각으로 교체.
  - `tests/doubles-player.test.mjs`: 오버헤드 클립은 준비 구간(접촉 0.60~0.04초 전)만 달라지고 접촉·이후는 원본과 같아야 한다로 변경.
- 검증: `npm test` 46/46. 참고 시점 렌더 비교 `doubles/evidence/overhead-loading-pose.png`. 실제 게임(롱 서브 → 상대 클리어)에서 타구 0.73→0.32초 전 상대가 라켓을 들고 몸을 젖히는 연속 화면 확인(%TEMP%\pm\char3d\pose\seq-*.png).
- 다른 세션: claude-46이 `doubles/simulation.js`(복식 로테이션)를 맡음. 이 작업은 그 파일을 수정하지 않았다.
- 상태: 커밋·배포하지 않음. writer: Claude(court.js, player.glb, tools/overhead-pose.mjs, tests/doubles-player.test.mjs). 다음 단계: HF 토큰 저장 확인 → TRELLIS/Hunyuan3D로 메시 생성 → 66본 리그 바인딩 → 오버헤드 자세 도구 재적용.

## 2026-11-28 복식 로테이션 (Claude claude-46, 사용자 지시)

- 요청: 앞뒤(공격)·양옆(수비) 포메이션과 역할 분담. 후위가 드롭·스매시하면 네트 앞은 파트너, 중간은 둘 다. 중간 드라이브는 양옆. 파트너 쪽으로 높이 오면 파트너가 공격하고 사용자가 전위. 공격 커트는 파트너보다 뒤면 후위 유지, 앞이면 전위. 수비 커트 후 앞으로 들어간 사람이 전위, 다른 사람은 후위. BWF 복식 원칙 참고.
- 파일 점유: sandperch-63(다른 Claude 세션, court.js·player.glb·overhead-pose·doubles-player 테스트 담당)과 메시지로 doubles/simulation.js는 claude-46 담당으로 합의. court.js가 읽는 s.plan(actor, target, miss)과 선수 x/y/vx/vy·swing·shot·hand 형식은 바꾸지 않았다. 새 필드는 s.form[팀]={mode:'attack'|'defence'|'transition', front:id|null}와 s.roleClock이다.
- 구현(doubles/simulation.js): `formationAfter`(clear·lift·long → 양옆, short·net·crossNet → 친 사람 전위, smash → 뒤에서면 친 사람 후위·네트 킬이면 전위, drop·slice → 파트너보다 0.3m 이상 앞이면 전위 아니면 후위, drive → 앞 2.6m 안이면 전위 압박·아니면 양옆, block → transition). `duty`(앞뒤: 2.6m 안은 전위 담당, 4.2m 밖은 후위 담당, 그 사이는 공동. 양옆: 두 사람 중간선 기준 자기 절반) → forecast 비용에 +0.85. 띄운 공을 받는 팀은 치러 가는 사람이 후위(front=actor^1). AI가 block하면 바로 전위로 따라 들어간다. 사람의 역할은 실제 위치로 갱신(0.25초 유지): 앞뒤에서 사람이 4.3m보다 뒤로 빠지면 파트너가 전위, 2.4m보다 앞으로 오면 사람이 전위, transition에서 사람이 2.6m 안으로 들어오면 사람이 전위·파트너 후위. 대기 위치 `homeSpot`: 전위 2.15m(콕 x×0.55), 후위 4.45m(콕 x×0.40), 양옆 3.75m·파트너 반대쪽 절반. 상대 AI 팀에도 같은 규칙 적용.
- doubles/match.js: 하단 안내에 내 역할 표시(전위/후위/양옆 수비/수비 커트 후 전환).
- tests/rotation.test.mjs(신규, .gitignore 허용 목록 추가) 8건: 규칙 함수, 담당 구역, 대기 위치, 스매시 후 파트너 전진, 클리어 후 양옆과 상대 앞뒤, 수비 커트 후 사람이 들어가면 파트너 후위, 사람이 깊이 빠지면 파트너 전위.
- 검증: npm test 54/54. 같은 시드로 40점 시뮬레이션(사용자 정지)을 돌린 결과 파트너 타구 29→40회, 그중 헤어핀 8→20회, 전체 타구 99→119회. ego-browser 실제 경기: 롱 서브 후 '수비 · 양옆'과 미니맵 좌우 배치, 상대 클리어 후 '후위 · 파트너 전위', 상대 팀 앞뒤 분리. BWF 원칙 출처: badmintonbible.com/tactics/doubles/positions, open.online.uga.edu/badminton/chapter/strategies.
- 결정 필요: 사용자 문장 "뒤에서 드롭 스매쉬 클리어 … 앞뒤 포지션"에서 클리어 후 포메이션은 BWF 원칙대로 양옆 수비로 구현했다.
- 상태: 커밋·배포하지 않음. writer: claude-46(simulation.js, match.js, tests/rotation.test.mjs).

## 2026-11-28 Claude 교대 후 복식 대각선 커버 마무리 (Codex)

- 사용자 승인 범위는 복식에서 파트너가 사용자 반대 대각선을 맡는 것이다. 기준선은 타구 물리 커밋 1a373d9와 작업 트리의 Claude 전후위·양옆 포메이션 및 오버헤드 준비 자세다. 최신 Claude 세션은 대각선 대기 위치를 구현하다 사용량 한도로 종료됐다.
- 같은 쪽에 모이면 수비 파트너가 계속 그쪽에 서고 공격에서는 사이드라인의 콕에 이끌려 대각선을 비우는 조건을 재현했다. doubles/simulation.js에서 사람이 중앙을 벗어나면 반대편으로 대기 위치를 정하고, 그 범위 안에서만 콕 방향을 반영한다. 중앙 구간은 코트 폭에 비례한다. 담당 타자로 선정된 파트너는 대기 위치보다 콕을 우선한다.
- tests/rotation.test.mjs에 좌우 대칭·전후위·수비 재현과 경기 tick을 통한 대기→추격 전환 검증을 추가했다. 기존 코드에서 같은 쪽 출발 테스트 실패를 확인했다. 수정 후 npm test 58/58, node tools/build-playtest.mjs 및 git diff --check 성공.
- 로컬 /play/ 브라우저에서 백핸드 롱 서브 후 수비 표시와 이동을 확인했다. 기본 코트에서 플레이어 (오른쪽 2.11m, 네트에서 2.77m), 파트너 (왼쪽 1.52m, 네트에서 4.43m). 증거 doubles/evidence/diagonal-rotation.png. 같은 쪽에서 출발하는 극단적인 경우는 자동 테스트로 확인했다.
- 이번 writer는 Codex. 변경 파일은 doubles/simulation.js, tests/rotation.test.mjs, 이 기록, 로컬 증거 화면이다. 배포 전 로컬 상태. 선수 메시 재생성 별도 항목은 HF 계정이 이 PC에 연결되면 이전 인계를 따라 재개할 수 있다.

## 2026-11-28 사용자 피드백 반영 · 중앙 수비와 파트너 난이도 (Codex)

- 직전 대각선 커버와 타구 물리를 기준으로 게임 내부만 수정했다. 3D 선수 재제작은 사용자가 Claude 담당으로 분리했다.
- doubles/simulation.js, doubles/match.js: 사용자 좌우 위치, 상대 예상/실제 타점과 카메라가 향하는 방향으로 양옆 수비 간격을 좁힌다. 상대 타점이 사이드에 있고 그 방향을 보면 파트너가 가운데로 들어오며 깊이 차이도 줄인다. 기본 폭에서 사용자 x=+1.45m, 상대 오른쪽 끝, 우측 시선이면 목표 좌우 간격은 기존 약 2.98m에서 1.74m다. 내 헤어핀·크로스 헤어핀 뒤 전진하면 파트너가 후위 중앙 쪽으로 이동하며 직후 상대 리프트에도 내 전위를 유지한다.
- 선택 등급을 아군·상대 AI의 위치 예측, 이동 속도, 반응 지연, 실수율, 공격·코스 선택에 적용한다. 파트너의 목표 코스는 상대 팀 위치로 계산한다. play/index.html과 난이도 창에 적용 대상을 표시했다.
- tests/rotation.test.mjs에 좌우 대칭 중앙 커버, 헤어핀 전진→후위 리프트 담당, 싱글/연습 8등급 파트너 반응·속도·실수, 상대의 빈 코스로 향하는 공격 검증을 추가했다. npm test 62/62, node tools/build-playtest.mjs 및 git diff --check 통과. 로컬 브라우저에서 난이도 표기와 A조 연습 경기 시작 및 첫 서브 확인.
- 거리감 보조는 사용자가 의견을 요청해 예상 타구 때 서야 할 바닥 위치와 라켓 도달 표시를 제안했다. 채택 여부 대기. 게임 변경은 로컬 반영 상태. writer Codex.

## 2026-11-28 셔틀콕 예상 착지점 · 후위 연속 타구와 전진 로테이션 (Codex)

- 사용자 요청에 따라 앞선 거리 보조 제안을 실제 예상 착지점으로 확정했다. doubles/simulation.js의 타구 예측에서 현재 콕을 경기와 같은 1/120초 간격으로 적분하고 바닥 교차점을 보간한다. 타구나 코트 크기가 바뀌면 다시 계산하고, 네트 충돌과 포인트 종료 시 표시를 지운다. doubles/court.js와 doubles/match.js는 같은 좌표를 코트 바닥과 미니맵에 노란 원으로 그린다. play/index.html 조작법에 의미를 추가했다.
- 이전 로컬 빌드로 재현한 상황은 아군 후위(1번)가 왼쪽에서 스매시하고 상대가 오른쪽 깊숙이 리프트했을 때 담당이 0번으로 바뀌고 1번이 전위로 빠져 실점하는 경우였다. 같은 입력으로 수정 후 1번이 오른쪽 x=2.41m까지 가서 연속 타구했다. 사용자 후위, 상대 후위도 같은 시나리오로 확인했다.
- 양 팀 모두 높은 공이 다시 오면 기존 전후위 역할과 시간 안에 실제로 닿는지를 함께 평가한다. 후위의 스매시·드롭 코스를 기억해 상대 드라이브나 중간볼에는 양옆으로 전환하고, 그 방향의 짧은 공을 따라가 쳤으면 전위가 된다. 사용자의 이동과 스윙은 WASD와 마우스로 직접 조작한다.
- 회귀 검증은 tests/rotation.test.mjs에 추가했다. npm test 65/65, node tools/build-playtest.mjs 및 git diff --check 성공. ego-browser 실경기에서 S로 베이스라인까지 이동한 뒤 상대 쇼트 서브의 바닥 표시와 미니맵 표시를 확인했다. 증거 doubles/evidence/landing-guide.png. 두 팀의 전위 전환은 입력·타구를 통제한 시뮬레이션으로 검증했다.
- 이번 변경은 로컬에 반영했다. writer Codex. 게임 수정 완료. 3D 선수 재제작은 사용자 지정대로 별도 Claude 담당.

## 2026-11-28 대각선 로테이션 인계 확인 (Claude claude-2a, 읽기 전용 검증)

- 사용자 지시: GPT 작업을 확인하고 '포메이션 대각선(파트너는 사용자의 반대 사선)' 요청을 이어서 진행. Codex가 05:58에 대각선 커버, 중앙 수비, 파트너 난이도, 예상 착지점, 후위 연속 타구까지 마친 것을 체크포인트와 코드로 확인했다. 06:05에 새 Codex 프로세스가 떠 있어 쓰기 종료를 확인할 수 없으므로 게임 파일은 수정하지 않았다. sandperch-db(3D 선수 재제작 담당)는 simulation.js, match.js, rotation.test.mjs를 건드리지 않는다고 회신했다.
- 검증(코드 변경 없음): npm test 65/65. homeSpot 정지 계산(.cache/rotation/static.mjs)과 실제 tick 1.5초(.cache/rotation/dynamic.mjs)에서 사용자가 네 귀퉁이에 있을 때 파트너는 항상 반대 사선이었다. 앞뒤 전위·후위는 ±1.36m 반대편(2.15m/4.45m), 양옆은 ±0.84m 반대편에 깊이도 반대(사용자 앞 → 파트너 4.70m, 사용자 뒤 → 3.00m), 사용자가 중앙이면 파트너도 중앙. ego-browser 실제 경기에서 롱 서브 후 WASD로 이동해 미니맵에 반대 사선이 표시됐고, 파트너 담당 공에서는 착지 표시로 추격했다. 증거 doubles/evidence/diagonal-minimap.jpg.
- 참고: 사용자가 2.5초마다 귀퉁이를 옮기는 연속 이동 시뮬레이션(.cache/rotation/diagonal.mjs)의 평균은 이동 지연이 섞여 해석에 쓰지 않았다.
- 미결: 클리어 후 포메이션(현재 BWF대로 양옆) 사용자 확인 대기. Ego Lite 업데이트 알림이 있어 사용자 승인 후 진행. writer: 이번 항목은 기록만(claude-2a).

## 2026-11-28 화면 중앙-콕 거리 표시와 거리별 임팩트 (Claude claude-2a, 사용자 지시)

- 요청: 화면 중앙을 기준으로 콕까지의 거리를 작게 표시. 0에 가까운 곳에서 치면 임팩트가 가장 세고, 멀어질수록 단계적으로 약하게.
- 인계 확인: Codex의 마지막 게임 파일 쓰기 05:58, 이후 12분간 변경 없음, 체크포인트 '게임 수정 완료'. sandperch-db는 court.js·선수 파일 담당이라 court.js는 수정하지 않았다(기존 court.project()의 카메라 좌표만 사용).
- doubles/simulation.js: `focus={sharp:.15,blur:1.0,floor:.55}`, `focusFactor(d)`(0.15m까지 1, 1.0m까지 smoothstep으로 0.55, 그 뒤 0.55, 측정값 없으면 1). `swing(hand,points,seconds,view={})`가 view.distance를 s.pending.centre로 받아 strike에서 기존 타이밍 임팩트(착지 깊이)에 곱하고, launch의 타구 품질에도 곱한다(launch에 8번째 인자 aim=1 추가). s.lastShot.centre에 거리(m) 기록. 서브와 AI 타구는 영향 없음.
- doubles/match.js: centreDistance()는 시선 중심선에서 콕까지의 수직 거리(m)이고 콕이 카메라 뒤면 Infinity다. 스윙 릴리스 때 game.swing에 전달한다. aimReadout()은 콕이 우리 쪽으로 오는 랠리 중에 조준점 아래 `#aim-dist`에 '0.3m'처럼 표시하고, 색은 0.15m 이하 라임, 0.6m 미만 흰색, 그 이상 주황이다. 직전 타구 줄에 '중앙 x.xm'을 추가했다. play/index.html에 표시 요소와 조작법 한 줄을, doubles/court.css에 스타일을 추가했다.
- tests/focus.test.mjs(신규, .gitignore 허용 추가) 2건: 계수 곡선, 같은 스매시의 거리별 속도 감소.
- 측정(같은 타점·타이밍): 스매시(−5.25m, 2.55m) 0/0.3/0.5/0.7/1.0m 거리 → 252/248/234/216/202km/h. 코트 중간 드라이브(−2.95m) 0/0.5/1.0m → 198/178/137km/h, 착지 5.83/5.52/4.99m. 엔드라인 근처 드라이브는 멀리 보내려면 상한 198km/h가 필요해 속도는 같고 착지만 5.76→4.98m로 짧아진다.
- 검증: npm test 67/67. ego-browser AI 연습에서 상대 서브가 오는 동안 조준점 아래 1.8m·0.6m 등의 표시 확인. 증거 doubles/evidence/aim-readout.png.
- 사용자 결정(2026-11-28): 노란 예상 착지점 표시와 중앙 거리 표시를 둘 다 유지. Ego Lite를 사용자 승인으로 0.6.3.17에서 0.6.4.22로 업데이트했고, 업데이트 후 로컬 /play/ 로딩을 확인했다. 커밋·배포하지 않음. writer: claude-2a(simulation.js, match.js, play/index.html, court.css, tests/focus.test.mjs).

### 2026-11-28 3D 선수 v3 적용 (Claude)
- 사용자가 HF 토큰을 저장(로그인 확인). TRELLIS Space로 이미지 1을 두 번 생성(seed 1234; mesh_simplify 0.9 → 6.3k 정점, 0.7 → 19k 정점, 각 약 100초). 0.7 결과 사용.
- 새 도구: `tools/player_v3_prepare.py`(관절 랜드마크·유니폼 면 분리·JPEG 텍스처), `tools/build-player-v3.mjs`(박판 스플라인 가중치 이전, 새 뼈 길이 바인드, 루트/쇄골 이동 배율, 라켓 키 재계산). 렌더 확인용 페이지 `.cache/char/`(view.html, ortho.html, serve.mjs, 비추적).
- `doubles/assets/player.glb` 교체(8.8 MB, 이전 10.4 MB). 키 1.87 m, 다리 배율 1.008, 하퇴 0.91·발 0.88·머리 0.93 등. 바인드 재현 오차 0. 이전 파일 백업 `.cache/char/player-tripo-backup.glb`. 원본·입력·랜드마크는 `doubles/assets/player-source/trellis-*`.
- `tests/doubles-player.test.mjs`: 원본 IBM 동일성 대신 "IBM = 바인드 노드 변환의 역", 회전 키 동일(오버헤드 준비 구간 제외), 번역 키는 길이만 확인, jersey/비jersey 재질, 가중치 합 1로 변경. `npm test` 67/67(다른 세션 변경 포함).
- 게임 확인: 상대 두 명이 새 몸으로 표시되고 주황 팀색 적용. 렌더 확인(바인드·준비·샤세·점프 스매시·스매시·드라이브·런지) 정상, 라켓 손에 붙음.
- 한계: 손가락이 붙은 손, 등 뒷면은 생성 추정, 얼굴 텍스처 해상도 제한. `doubles/assets/SOURCES.md` 선수 항목 갱신.
- 상태: 커밋·배포하지 않음. .gitignore 허용 목록에 새 파일 추가 필요(커밋 시). writer: Claude.

## 2026-11-28 조작법 그림 설명과 거리 표시 확대 (Claude claude-2a, 사용자 지시)

- 요청: 화면 중앙 거리 표시를 조금 더 크게. 조작법은 글보다 그림으로, 마우스 궤적·속도 등을 이미지나 GIF로 간단히.
- doubles/court.css: #aim-dist를 11px에서 15px 굵게 키우고 여백을 넓혔으며 조준점 아래 14px에 둔다. 조작법 창(data-panel=help)은 폭 780px이다. 애니메이션 스타일은 trail(stroke-dashoffset), cursor(offset-path), 누름 링, 타이밍 원, 파워 막대, 마우스 좌우 버튼 교대 강조다. prefers-reduced-motion이면 정지된 완성 궤적으로 보여 준다.
- play/index.html #guides: 문단 설명을 그림 패널로 교체했다. 생성기는 .cache/guide/build_guide.py와 tools/build-guide.py이고, .gitignore에 허용되지 않아 tools 사본은 로컬 전용이다. 구성은 ① 기본 조작(WASD/SPACE/F/ESC 키캡, 마우스 좌=백핸드·우=포핸드), ② 스윙 3단계(끈 길이=파워 약 120px=100%, 원이 겹칠 때 놓기, 중앙 거리 0m=최대 임팩트), ③ 타구표 8행(클릭 드라이브, 좌우 드라이브, 아래 짧게 드롭, 아래 길게 스매시, 사선 대각 스매시, 위로 클리어·언더·수비 커트, 반원 커트, 서브)이다. 각 행에는 시작 원, 끝 화살표, 커서 이동 애니메이션이 있고, 조건은 simulation.js readSwing(1.55/2.0/1.25m, 파워 40/60%, 수평 2.8배, 네트 앞)과 맞춘다. 노란 착지 원 안내는 하단 한 줄로 남겼다. 그림은 인라인 SVG라 dev-server와 빌드 목록 변경은 없다.
- 검증: npm test 67/67, build 성공. ego-browser에서 조작법 창(780×740, 스크롤 1022px) 애니메이션 동작, 클리어(위 화살표)와 스매시(아래 화살표) 구분, 경기 중 '2.5m' 큰 표시를 확인했다. 미리보기 GIF는 doubles/evidence/controls-guide-top.gif, controls-guide-bot.gif이다.
- 상태: 커밋·배포하지 않음. writer: claude-2a(play/index.html, doubles/court.css).

### 2026-11-28 스윙 궤적(트레일) · 참고 자료 조사 (Claude, 사용자 지시)
- 지시: 닌텐도 스위치 스포츠 배드민턴 영상(YouTube Wdt9C-CIVkA, 제목 "HIGH LEVEL Badminton Matches (A Rank)")처럼 스윙의 결이 보이고 휘두르는 모션이 읽히게. 자료 조사 후 활용.
- 조사(공식 개발자 인터뷰·제품 페이지·공략): 스윙 방향 = 셔틀 방향, 스윙 전체 데이터로 의도 방향을 기계학습 추정(인식 90~95%), 늦게 반응하면 나쁘게 느껴짐. 모션은 약 650개 이상(Wii 시절 약 30개): 팔이 몸에 붙어 있어 되받는 각도마다 별도 모션, 이동 방향(앞·대각·뒤)마다, 걷기/달리기 버전. 조작: 위→아래 스매시, 아래→위 로브, ZR+스윙 드롭, 정점 타이밍 스매시는 궤적이 주황색(공략 기사). 원칙: 초심자 직관에 맞춤, 현실 감각과의 연속성, 화려함보다 자연스러움. 시각 효과 자체(궤적 형태 등)에 대한 공식 설명은 없음.
- 원칙: 특정 게임의 모션·외형을 복제하지 않는다. 영상에서 프레임 단위로 동작을 추출해 쓰지 않고, 원리(스윙 궤적, 각도별 리턴, 방향별 이동)만 우리 데이터(전문가 실측·사용자 이미지)로 구현한다.
- 구현(`doubles/court.js`): 라켓 헤드 리본 트레일(28 샘플, 0.16초 소멸, 헤드 속도 5 m/s부터 표시, 가산 블렌딩). 상대·파트너 라켓은 월드 공간(스매시 주황, 그 외 흰색), 1인칭 라켓은 카메라 공간(시선 회전으로 번지지 않음) + 타이밍 판정색(PERFECT 금색, GOOD 흰색, BAD 회청색, physics.js judgeTiming 사용).
- 검증: `npm test` 67/67. 실제 게임에서 1인칭 서브 스윙 궤적, 상대 타구 화면 캡처 확인(%TEMP%\pm\char3d\trail-*.png).
- 제안(사용자 승인 필요, 미반영): 되받는 각도별 상체·팔 변형(조준값 기반), 방향별 풋워크·걷기/달리기, PERFECT 순간 짧은 히트스톱. sandperch player-motion 제어기 연결과 묶어 판단.
- 상태: 커밋·배포하지 않음. writer: Claude.

## 2026-11-28 콕 크기 축소와 랠리 속도 완화 (Claude claude-2a, 사용자 지시)

- 요청: 콕이 커서 박진감이 없으니 줄이기. 랠리가 이어지도록 전체 랠리 속도를 조금 늦추기.
- doubles/simulation.js defaults: bird 1.35→0.95. court.js의 화면 최소 크기 보정(visibilityScale)은 sandperch-db 담당 파일이라 그대로 두었다(최종 크기 = bird × 보정이라 가깝든 멀든 약 30% 작아짐). pace 0.85를 추가했다.
- doubles/match.js: 슬라이더 '콕 표시 크기' 최소 0.85→0.6, '게임 속도' 0.6~1.0 추가. 프레임 루프 누적 acc+=dt*settings.pace로 게임 시계 전체(콕·선수·타이밍 원·서브 대기)를 같은 비율로 늦춘다. 궤적·착지 범위·판정은 그대로다. 설정 v2: 저장값에 v가 없고 bird가 옛 기본값 1.35이면 무시해 새 기본값을 쓰고, 사용자가 고른 다른 값은 유지한다. lobby/home.js 로비 설정에 '게임 속도'를 추가했다.
- 검증: npm test 67/67, build 성공. ego-browser에서 옛 저장값(bird 1.35)을 가진 상태로 열어 bird 0.95 적용, 실제 2초 동안 게임 시간 비율 0.851, 설정 창 '게임 속도 0.85 ×'를 확인했다. 증거 .cache/guide/shots/small-shuttle.png.
- 실수 기록: 검증 중 ego 브라우저의 localhost:5173 localStorage 'astra-doubles-settings'를 시험값으로 덮어쓴 뒤 삭제했다. 원래 값을 백업하지 않았으므로 그 브라우저의 로컬 게임 설정은 기본값으로 돌아갔다(공개 사이트·다른 브라우저 영향 없음). 사용자에게 알렸다.
- 관찰: 내 서브 대기 중 손에 든 콕이 하단 중앙 파워 게이지에 일부 가린다(기존 배치). 커밋·배포하지 않음. writer: claude-2a.

## 2026-11-28 헛스윙 뒤 화면 고정 수정과 파워 게이지 유지·하단 배치 (Claude claude-2a, 사용자 지시)

- 요청: 실수로 클릭해 헛스윙하면 화면이 고정될 때가 있다 → 헛스윙해도 다시 가서 칠 수 있게. 파워 게이지를 아래로 내리고, 표시 후 바로 사라지지 말고 1~2초 뒤 서서히 사라지게. 연속으로 치면 사라지지 않게.
- 원인: 두 버튼이 겹치는 경우(왼쪽 누른 채 오른쪽 누름 → 왼쪽 뗌 → 오른쪽 뗌). Pointer Events는 다른 버튼이 눌려 있는 동안 버튼을 떼면 pointerup이 아니라 pointermove를 보내고, 기존 pointerup 처리기는 버튼이 다르면 무시했다. 그래서 held가 남아 시선이 30%로만 돌고 게이지가 계속 '충전' 상태여서 화면이 고정된 것처럼 보였다.
- doubles/match.js: buttonBit/released(e.buttons에 잡은 버튼 비트가 없으면 뗀 것으로 판정)/finishSwing()을 추가했다. move·pointerup·window pointerup 어디서든 잡은 버튼이 떼어진 순간 스윙을 마무리한다. 다른 버튼만 뗀 경우는 계속 스윙한다. 헛스윙 후 입력이 바로 풀려 다시 스윙할 수 있다(시뮬레이션 쪽 재스윙 제한은 원래 없음).
- 파워 게이지: 놓는 순간의 구질·파워를 lastRelease에 저장해 1.5초 유지한 뒤 0.6초 페이드한다(gaugeHold/gaugeFade, '방금 친 파워', .released 흰 테두리). 누르는 중이거나 상대 공이 오는 중이면 계속 표시한다. doubles/court.css에서 게이지를 하단 clamp(8px,1.4vh,16px)로 내렸다(모바일 18vh 유지).
- 검증: npm test 67/67, build 성공. ego-browser: 롱 서브 후 '롱 서브 86%'가 약 1.5초 유지되다 사라지고, 상대 클리어에 다시 표시됐다. 버튼 겹침 시퀀스가 스윙 1회로 처리된 뒤 일반 클릭도 정상 등록(입력 고착 없음). 서브 대기 중 콕이 게이지 위로 보였다. 증거 .cache/guide/shots/gauge-linger.png, serve-gauge.png.
- 파일 인계: sandperch-db가 PERFECT 히트스톱 3줄을 위해 match.js를 요청해 작업 완료 후 넘겼다(프레임 루프 pace 배율 유지 요청). 커밋·배포하지 않음.

### 2026-11-28 각도별 되받기·방향별 이동·PERFECT 히트스톱 (Claude, 사용자 승인 "1번 2번 3번 다 해줘")
- 선수 모션 제어기 게임 연결: sandperch의 `doubles/player-motion.js`, `doubles/motion-rules.js`, `tests/player-motion.test.mjs`를 본 체크아웃으로 복사. `doubles/court.js`의 단순 클립 타이밍(stroke/contactAt/clipFor)을 `createPlayerMotion`으로 교체. 계획 타점에 접촉 프레임 맞춤, 방향별 풋워크(샤세·전위·후위, 좌측 미러, 속도별 재생), 접촉점으로 몸·팔 뻗기(IK), 발 고정, 시선. 클립 접촉 비율은 `doubles/assets/clip-contacts.json`(catalog에서 id·contact만 추출).
- 이미지 2 자세 유지: motion-rules의 오버헤드 준비 클립을 capture-clear-1 → high-clear, 포핸드 클리어 = high-clear, 오버헤드 기증(expert donor) 비활성(전문가 데이터는 체간 사슬 타이밍에 계속 사용). 테스트 기대값 갱신.
- 1번 각도별 되받기: player-motion.js에 '4. Follow-through toward the shot' 레이어 추가. 타구 후 0~0.45초 셔틀 진행 방향(크로스/직선)으로 흉곽 회전(최대 ±0.33 rad 측정), 라켓은 손목 재부착 전에 적용해 손에 유지.
- 3번 히트스톱: `doubles/match.js` 프레임 루프 — 내 타구(서브 제외)가 PERFECT면 55 ms 동안 tick 정지(pace 배율 유지). claude-9c와 파일 인계 후 수정.
- 배포 목록: dev-server.mjs doublesFiles, tools/build-playtest.mjs에 새 모듈 3개 추가(빌드 산출물 확인). dev 서버 재시작함.
- 검증: `npm test` 73/73(다른 세션 포함). 3인칭 확인 페이지 `.cache/char/rally.html`(실제 시뮬레이션+제어기)로 이동 중 준비 자세, 타점 뻗기, 타구 후 방향 회전 캡처(%TEMP%\pm\char3d\rally-*.png). 게임 페이지 로드·랠리 정상.
- 참고: `git diff --check`는 다른 세션 파일 doubles/court.css 끝 빈 줄만 지적.
- 상태: 커밋·배포하지 않음. .gitignore 허용 목록 추가 필요(새 모듈·테스트·도구·player-source·evidence). writer: Claude(court.js, player-motion.js, motion-rules.js, player.glb, match.js 히트스톱 줄).

### 2026-11-28 손 주먹·팔다리 매끈하게·관절 포인트 설정 페이지 (Claude, 사용자 지시)
- 지시: 손이 기괴 → 주먹 쥔 모양, 손목과 일직선. 팔다리 울퉁불퉁 → 곧게. 무릎-종아리 연결이 휘어 보임. 필요하면 관절 포인트를 직접 찍을 체크용 페이지.
- `tools/build-player-v3.mjs`: (1) 팔·다리 사슬 가중치(뼈 구간 투영 + 팔꿈치/무릎/비틀림 관절 매끈한 혼합, 어깨·고관절 근처는 이전 가중치와 섞음), (2) 손: 손가락 판을 손바닥 쪽으로 말아 주먹 모양(반지름 22 mm, 최대 4.2 rad), 손가락 뼈 영향 제거, 왼손은 전완(lowerarm02)에 고정해 손목과 일직선, 라켓 손은 손목에 고정, (3) 팔다리 피부 Taubin 평활 10회(부피 유지), (4) 가중치 표면 평활 2회, (5) 손 색을 전완 피부색에 맞추는 정점색(COLOR_0, `player_v3_prepare.py`가 hand-tint.json 계산), (6) 수동 관절 포인트(`PREP_DIR/landmarks-manual.json`)가 있으면 자동값 대신 사용, 현재 값은 landmarks-3d.json으로 내보냄. 템플릿은 이전 TripoSR GLB(`.cache/char/player-tripo-backup.glb`, 오버헤드 자세 포함)로 다시 빌드.
- `doubles/player-motion.js`: 무릎-발끝 정렬(knees) 레이어 — 엉덩이-발목 축으로 다리를 돌려 굽힌 무릎이 발 방향을 향하게(85%), 발목 위치·방향 유지.
- 관절 포인트 설정 페이지: `tools/make_joint_marker.py` → `doubles/assets/player-source/joint-marker.html`(정면·측면 정사영 내장, 18점 드래그·휠 확대·방향키 미세조정, JSON 저장/복사, 브라우저 저장). 저장한 joint-points.json을 PREP_DIR/landmarks-manual.json으로 두고 빌더를 다시 실행하면 반영.
- `doubles/assets/player.glb` 교체(9.1 MB). `npm test` 73/73. 확인 이미지 `doubles/evidence/player-v3-hands-legs.png`.
- 상태: 커밋·배포하지 않음. writer: Claude.

### 2026-11-28 사용자 관절 포인트·주먹 모델·손목 일직선·새 라켓 (Claude, 사용자 지시)
- 관절: 사용자가 joint-marker.html로 저장한 joint-points.json(다운로드 폴더) → `.cache/char/v3/landmarks-manual.json`, 사본 `doubles/assets/player-source/joint-points.json`. 주요 이동: 고관절 바깥 5~6 cm, 발목 4 cm 아래·6 cm 뒤, 팔꿈치 안쪽.
- 주먹: 사용자 제공 주먹 참고 이미지(좌상단 주먹 잘라냄 → `player-source/fist-input.png`)를 TRELLIS로 3D화(`player-source/fist-trellis.glb`, 정점 14,545). 빌더(`FIST=` 환경변수)가 생성 손을 손목 1.2 cm 너머에서 잘라내고 주먹을 양 손목에 부착(왼손 거울, 손목→주먹 끝 11.2 cm, 손바닥이 몸 안쪽), 손목 뼈에 강체, 전완 피부색 재질('Athlete hands (fist)').
- 손목 일직선: `player-motion.js` straightWrist — 양 손목 로컬 회전을 바인드(일직선)로 고정. 손목 면 보정(4a) 대신 팔 뻗기 IK(4b)를 손목 일직선 상태로 4회 반복해 접촉 유지(테스트 접촉 오차 < 0.3 m 통과).
- 라켓: 사용자 영상(Tripo 쇼케이스 mp4, 3D 파일 아님, 줄에 브랜드 로고)은 참고만. `tools/build-racket.mjs`로 새 라켓(흰 프레임+파란 포인트·흰 그립·파란 캡, 로고 없음, 기존과 같은 좌표·stringBedHeight 0.455). 줄은 한 면 + 줄 격자 텍스처(메인 22·크로스 24, 사이 옅게 채움)로 끊김 없이 표시. `doubles/assets/racket.glb` 교체, 선수 라켓도 같은 메시(`RACKET=`).
- `doubles/assets/player.glb` 교체(11.0 MB; 주먹 정점 때문에 증가). `npm test` 73/73. 확인 이미지 `doubles/evidence/player-v3-fist-racket.png`.
- SportArc 조사: 사이트 기준 3D 동작 분석은 탁구만 지원(배드민턴·테니스 3D 미지원). 이용약관상 콘텐츠 복제·파생물 금지(10.1, 10.2, 7.2.1.3). 인스타그램은 로그인 없이 일부 영상 목록만 보임. 그들의 3D 모션·모델은 복제하지 않음. 대안: 권리 있는 영상(사용자 촬영 등)으로 같은 방식(영상→3D 관절) 학습.
- 상태: 커밋·배포하지 않음. writer: Claude.

### 2026-11-28 주먹 2안·드롭샷 기준 모션 수정·SportArc 영상 참고 (Claude, 사용자 지시)
- 주먹 2안(사용자: 둘 다 왼손 기준, 오른손은 반대): A = 3D 주먹 이미지, B = 사진 주먹. TRELLIS 일일 무료 한도 소진으로 Hunyuan3D-2 형상 전용(shape_generation, 38~48초)으로 생성 → pyfqmr로 9k 면 축소·Taubin 평활 → B는 37° 세워 손목 아래로. 빌더 옵션 FIST_WRIST/FIST_SIZE/FIST_WIDTH/FIST_HANDED(left=모델 그대로 왼손, 오른손 거울), 소매(커프)를 전완 굵기에 맞춰 넓혀 이음새 숨김, 생성 손은 손목 4 mm 너머에서 절단. 게임 기본 = B(`doubles/assets/player.glb`), A안 = `player-source/player-fistA-option.glb`. 비교 `doubles/evidence/player-fist-AB.png`. 원본 `player-source/fistA|B-input.png`, `fistA|B-hunyuan.glb`.
- 드롭샷 기준(SportArc 블로그: 클리어와 같은 준비, 라켓 쪽 어깨 위·약간 앞 접촉, 멈췄다 찌르지 않기) + 인스타 캡션(구부린 팔 → 위로 뻗기 → 라켓이 앞·아래로 계속, 몸통·상완·전완 회전 순차 가속):
  - 측정: 기존 오버헤드는 접촉 0.25초 전 라켓 헤드 0.2~0.3 m/s로 멈춤(내가 넣은 이미지2 자세 '유지' 때문, 원본엔 없음), 접촉이 엉덩이 중심 오른쪽 0.65~0.72 m(옆으로), 최고속은 접촉 0.07~0.13초 뒤.
  - `tools/overhead-pose.mjs` 개편: SOURCE로 원본 키 복원 후 키 자세를 오프셋으로 통과(유지 없음): 준비(이미지2, 정점 −0.26 s), 접촉 '위로 뻗기'(±0.26 s; 드롭 0.5, 커트 0.6 배), '몸 가로지르는 마무리'(+0.3 s; 스매시·드리븐 클리어·클리어·점프 스매시·커트), 드롭만 접촉 후 0.3 s 0.6배 속도. 접촉 시점을 최고속 근처로 이동(스매시 +0.06, 드리븐 클리어 +0.08, 클리어 +0.10, 커트 +0.04, 점프 스매시 +0.10 s) → `doubles/assets/clip-contacts.json` 갱신. 라켓 재부착 후 클립 트랙도 갱신(커트 86 m/s 튐 수정).
  - 결과: 스매시·클리어 접촉이 어깨 위 0.9~1.0 m·앞 0.3~0.46 m, 최고속 접촉 직후 0.03~0.05 s(24~30 m/s), 접촉 전 멈춤 없음, 마무리 왼쪽 아래로. 드롭 접촉 10 m/s·최고 13 m/s(부드러움). 커트는 원본 캡처 자체 흔들림으로 접촉 직전 작은 감속 남음.
  - 템플릿 `player-source/template-v3.glb`(TripoSR 몸+수정 클립), 선수 재빌드. `tests/doubles-player.test.mjs` 비교 구간을 접촉 0.65 s 전까지로 변경. `npm test` 73/73, 빌드 성공. 비교 `doubles/evidence/overhead-phases.png`.
- SportArc 인스타그램: 사용자 브라우저(로그인 상태)로 프로필(게시물 30)·배드민턴 릴스 6개 프레임과 캡션 확인. 흰색 매끈한 마네킹형 인체, 라켓 헤드 궤적(주황 선), 끊김 없는 큰 루프 스윙, 라켓 드롭·높은 접촉·몸통 회전 강조. 영상 프레임을 추적·복제하지 않고 원리만 우리 클립에 반영.
- 상태: 커밋·배포하지 않음. writer: Claude.

### 2026-11-28 SportArc 전체 게시물 검토와 경기 모션 연결 (Codex)
- 기준선은 Claude의 최신 Hunyuan 주먹 B안, 66관절·67클립 선수 GLB, 수정된 오버헤드 키와 타점표다. 담당 writer는 Codex(게임 런타임·검증), 최신 선수 자산과 타점표는 Claude 산출물을 사용했다. 사용자 요청은 SportArc 동작 참고 및 실게임 적용과 중앙 거리 보조다.
- 로그인된 브라우저에서 해당 계정에 표시된 릴스 30편 재생과 구간 표본 180장, 캡션 및 드롭 훈련 글을 확인했다. 전체 출처·기술·반영 여부는 docs/sportarc-motion-review.md에 기록했다. 과거의 6편 확인 기록을 보완한다.
- doubles/simulation.js에서 후위 하강 리프트를 조기 판정하고, 도달·반응 뒤 0.40초 이상 여유가 있으면 높은 타점과 준비 방향을 선정한다. 난이도 공격 확률과 코스에 따라 점프/지상 스매시, 드롭, 슬라이스, 클리어가 갈린다. doubles/player-motion.js는 점프의 하체 최고점을 타구에 맞추며 타구 후 종목별 첫발과 백핸드 클리어·드롭 궤적을 구분한다. 손목을 유지하고 쇄골·몸통·어깨·팔꿈치와 스트링면을 연결해 타점을 보정한다.
- doubles/court.js, doubles/match.js, doubles/court.css, play/index.html, tools/build-guide.py에서 동작 관찰용 재질과 경기 유니폼 선택을 연결하고 중앙 거리 HUD에 맞춰 옛 착지 원과 도움말을 정리했다. .gitignore에 기존 필수 런타임·클립 정보·테스트 도구 및 증빙 파일을 허용했다.
- tests/player-motion.test.mjs, tests/rotation.test.mjs에 실제 게임 GLB의 타점·하체·라켓손 궤적 및 시뮬레이션의 4종 리턴·늦은 도착을 검사하는 사례를 추가했다. 높이 2.28m의 고정 타점에서 스트링 중심 오차는 백핸드 클리어·드롭 각각 약 3.6cm, 점프 스매시 1mm 미만이었다. 이 수치는 세 사례에 대한 값이다.
- npm test 75/75, node tools/build-playtest.mjs 성공, git diff --check 통과. 브라우저에서 /play/?mode=practice 국가대표 랠리, 선수 3명, 선수 표현 전환 및 중앙 거리(m) 표시를 확인했다. doubles/evidence/sportarc-game.png는 경기 화면, doubles/evidence/sportarc-motion.png는 게임 모델과 컨트롤러를 고정 입력으로 렌더링한 12컷이다. 사용자 브라우저에는 AI 연습 시작 화면을 남겼다.
- 원본 관절·다시점 캡처·학습 가중치는 확보하지 못했고 일치율을 산출하지 않았다. 말레이 스텝 전용 클립과 실선수 다시점 대조는 남아 있다. 후속 시 동일 타구를 여러 방향에서 촬영한 자료로 대응 관절과 지지발부터 대조한다. 별도 배포·커밋 없음.

### 2026-11-28 주먹 B 확정·마네킹 스타일 선수 (Claude, 사용자 지시)
- 주먹: B안(사진 기준) 확정(이미 게임 적용).
- 마네킹: 사용자 요청 "SportArc처럼 매끈한 3D, 색은 흰색이나 회색". 원작 복제가 아닌 우리 자원으로 제작.
  - `tools/export_full_body.py`: court-studio MakeHuman 원본에서 옷에 가려 잘린 면 없이 전신(정점 14,517·면 26,756), v2와 같은 근육 1.0·체지방 감소 0.5·비율 보정 → `player-source/body-full.json/.bin`.
  - `tools/build-mannequin.mjs`: 원본 바인드(평행이동 골격) → 게임 바인드 골격(사용자 관절 비율)으로 LBS 재배치, 전신 가벼운 평활, 머리(가중치 0.78 이상) 제거 후 매끈한 마네킹 머리(약한 달걀형·턱 쪽 좁음·얼굴면 평평, 이음새 뒤쪽) head 뼈에 부착, 손은 손목 너머 제거 후 주먹 B, 머리카락·옷·신발 없음, 재질 'Mannequin'(밝은 회백, 거칠기 0.55). 첫 시도의 구멍(옷 아래 삭제된 면)·얼굴 잔상은 전신 원본과 머리 교체로 해결.
  - `doubles/court.js`: 'Mannequin' 재질은 상대 팀만 회색(#7f878e), 파트너는 흰색.
  - `doubles/assets/player.glb` = 마네킹(8.5 MB). 이전 텍스처 선수는 `player-source/player-textured-option.glb`.
  - `tests/doubles-player.test.mjs`: 팀 색 재질 검사를 jersey 또는 Mannequin으로. `npm test` 75/75(다른 세션 테스트 포함), 빌드 성공. 확인 `doubles/evidence/player-mannequin.png`(게임 화면에서 상대 회색 마네킹 확인).
- 상태: 커밋·배포하지 않음. writer: Claude.

### 2026-11-28 GPT·Claude 결과 통합 검토 (Claude, 사용자 지시: 마네킹은 Claude, 동작은 더 자연스러운 쪽)
- 비교: Codex(GPT)는 실행 단계(점프 정점-타점 동기, 타구 후 종목별 첫발, 백핸드 클리어·드롭 궤적, 손목 편 채 쇄골·어깨·팔꿈치 타점 보정, 관찰용 재질/유니폼 전환), Claude는 클립 단계(준비·위로 뻗기·마무리·드롭 감속·접촉 시점)와 마네킹. 층이 달라 둘 다 유지(Codex가 Claude 클립을 기준선으로 사용함을 확인).
- 통합 수정:
  - `doubles/court.js`: Codex의 '선수 표현' 설정을 마네킹에 연결 — 동작 관찰용 = 파트너 흰색·상대 회색, 경기 유니폼 = 밝은 회색(#d4d8dc)·짙은 회색(#555c63)(사용자 요청 흰/회색 계열 유지).
  - `tools/overhead-pose.mjs`: SportArc 오버헤드에 있고 우리에 없던 '라켓 드롭'(접촉 0.12 s 전 팔꿈치 위·라켓 헤드 등 뒤, 드롭 0.4·커트 0.8배) 추가 → 접촉 직전 멈칫 제거, 라켓 헤드가 연속 가속(스매시 5→12→19→30 m/s, 최고 접촉 직전). 드롭 전용 마무리(접촉 +0.1 s, 팔·라켓이 목표 쪽 앞·아래). 클립 재생성 `player-source/template-v4.glb`, 텍스처 선수 `player-source/player-textured-option.glb`, 마네킹 `doubles/assets/player.glb`.
- 검증: `npm test` 75/75, 빌드 성공. 5단계(준비·라켓 드롭·접촉·+0.15·+0.30) 렌더 `doubles/evidence/overhead-phases.png`.
- 일치율: 원본 관절·다시점 자료가 없어 'SportArc 영상 대비 99%'는 측정 불가. 그들의 애니메이션을 프레임 추적해 복제하지 않는다는 원칙 유지. 대신 단계 순서·접촉 위치·속도 연속성을 수치로 확인함.
- 상태: 커밋·배포하지 않음. writer: Claude.

### 2026-11-28 오버헤드 외 동작 검토: 큰 스윙 vs 짧은 스윙 (Claude, 사용자 지시)
- 근거: BWF Coaches' Manual Level 1(2판, PyMuPDF로 원문 추출 %TEMP%\pm\bwf-l1.txt). 오버헤드(클리어·스매시·드롭)만 "뒷다리로 밀고·팔꿈치 위/앞·상완·전완 외회전→내회전" 전신 던지기. 드롭: "타구 직전 팔 회전 멈추고 밀어주기". 블록: "팔꿈치 앞으로·구부림, 펴면서 밀기"(스윙 거의 없음). 드라이브: "든 채 굽힌 팔꿈치, 펴며 전완 회전, 리바운드로 빠른 복귀", "몸 앞에서 치면 더 짧다". 네트샷: "줄을 셔틀에 대고 밀기". 네트킬: "네트 가까이선 아주 짧게". 리프트: "팔꿈치 약간 굽힘·전완 회전", 수비 리프트만 길게. 백핸드 당기는 드롭(커트): 팔꿈치 들며 라켓 헤드 떨어뜨림, 유지 없이 바로 전진 스윙, 타구 직전 회전 줄여 밀기.
- SportArc 릴스 추가 확인(네트·서브·늦은 포핸드·스플릿): 네트 "Low racket / Forward facing / 큰 스윙 아님", 늦은 포핸드 "어깨·팔 회전, 몸 안정, 비라켓 다리로 밀어 복귀", 스플릿은 상대 접촉에 착지.
- 결론: 오버헤드형 큰 스윙 = 스매시·클리어·드롭·커트(오버헤드). 짧은 스윙 = 드라이브(중간), 블록/수비·헤어핀·푸시·네트킬(매우 짧음), 리프트(중간, 전완).
- 측정(라켓 헤드 경로 접촉 −0.4~+0.3 s, 최고속): 오버헤드 5.8~8.0 m·23~42 m/s. 기존 짧은 동작이 과대(헤어핀 2.0 m, 수비 3.0 m, 푸시 33 m/s, 언더 35 m/s, 네트킬 4.4 m).
- `tools/overhead-pose.mjs` COMPACT: 접촉 자세 기준으로 라켓 팔 사슬(쇄골~손목)과 몸통(절반)의 회전 크기를 축소(헤어핀 0.3, 백헤어핀 0.35, 수비 0.4/0.45, 푸시 0.35/0.55, 네트킬 0.45, 언더 0.45/0.75, 드라이브 0.6/0.8), 구간 접촉 −0.6~+0.6 s. 회전 차를 접촉 키에서 부호 고정·양방향 연속 처리(180° 넘는 스윙 뒤집힘 → 네트킬 55 m/s 튐 수정). 결과: 헤어핀 1.23 m·3.6 m/s, 수비 1.69 m·6.6 m/s, 네트킬 3.4 m·13.9 m/s, 드라이브 3.2 m·16.5 m/s, 푸시 2.7 m, 오버헤드 불변, 접촉 위치 불변.
- 재빌드: `player-source/template-v5.glb` → 텍스처 선수(option) → 마네킹 `doubles/assets/player.glb`. 테스트 비교 목록에 짧은 동작 추가. `npm test` 75/75, 빌드 성공. 전후 비교 `doubles/evidence/compact-strokes.png`.
- 남은 과제: 언더(포핸드 리프트) 원본 캡처에 접촉 후 라켓 튐(최고 34 m/s) 일부 잔존. 말레이 스텝·늦은 포핸드 런지 전용 클립 없음. 99% 일치율은 원본 관절 자료 없이 측정 불가.
- 상태: 커밋·배포하지 않음. writer: Claude.

### 2026-11-28 풋워크 검토·수정 (Claude, 사용자 지시)
- 기준: BWF Coaches' Manual L1 Module 6(이동 기술). 움직임 주기 = 시작(스플릿)·접근·타구·복귀, 상대 타구마다 시작. 스플릿: 상대 타구 직전 얕은 점프, 착지는 타구와 동시/직후, 넓은 기저·무릎 굽힘. 샤세: 한두 번만(장거리는 러닝 스텝). 크로스비하인드: 비라켓 다리가 뒤로. 런지: 앞발이 셔틀 쪽, 무릎·발 같은 방향, 뒷발 바깥으로, 뒷팔 뻗기 — 네트·사이드·후위 타구 때. 복귀: 샤세 또는 뒤로 한 걸음. SportArc 릴스(스플릿 착지=상대 접촉, 늦은 포핸드 = 라켓 다리 런지 후 비라켓 다리로 밀어 복귀)와 일치.
- 측정 도구 `tools/footwork-bench.mjs`(실제 시뮬레이션·제어기, 4명, 시드 3×60초): 이전 — 런지 진입 구간을 이동 걸음으로 반복(전진 이동 중앙값 1.5회, 최대 3.9회 연속 런지), 런지 후 밀어내기 반복(중앙값 2.8회), 상대 타구 때 스플릿 없음 31%.
- 수정: `doubles/motion-rules.js` FOOTWORK에 전진 걸음·밀어내기 거울판 추가, `allowedFootwork` — 런지 진입은 내 앞마당 타구 0.75초 이내 마지막 걸음일 때만, 밀어내기는 타구 후 0.9초 안 1회만, 그 외 이동은 샤세·크로스비하인드/뒤 걸음·전진 걸음. `doubles/player-motion.js`: 위 규칙 적용, 스플릿을 자기 타구 0.25초 후부터 허용, 기지로 천천히(1.8 m/s 미만) 복귀 중에도 착지 전후(−0.3~+0.12초) 스플릿 표시.
- 결과: 런지 반복 0(밀어내기 최대 1.08회), 샤세 2회 초과 5.4%, 스플릿 제때 68.4% → 85.9%, 앞마당 타구 런지 자세 98.7%, 고정 발 미끄러짐 0 m/s. 결과 `doubles/evidence/footwork-bench.json`, 네트 교환 연속 컷 `doubles/evidence/footwork-net-cycle.png`. 테스트 1건 추가, `npm test` 76/76, 빌드 성공.
- 남은 점: 스플릿 누락 약 14%(자기 타구 직후 0.25초 안에 상대가 친 빠른 교환), 러닝 스텝 전용 클립 없음(복귀 걸음 클립으로 대체), 말레이 스텝 전용 클립 없음.
- 상태: 커밋·배포하지 않음. writer: Claude.

### 2026-11-28 스텝 3종(런지·사이드·홉) 정리 (Claude, 사용자 지시: 근거 있는 자료로)
- 말레이 스텝: SportArc 릴스 캡션 기준 = 라운드 더 헤드 코너로 갈 때 비라켓 발(오른손잡이 왼발)의 작은 홉으로 위치·몸 방향을 맞춘 뒤 시저 점프로 이어지는 연결 동작. 즉 홉 스텝을 포함한 복합 동작(홉 + 시저 점프 + 착지·복귀).
- 근거: BWF Coaches' Manual L1 Module 6(샤세 = 한 발이 다른 발을 쫓되 닿지 않음, 발 평행이면 사이드 스텝, 한두 번만 / 홉 = 한 발로 뛰어 같은 발 착지, 피벗과 결합해 거리 이동, 후위로 "비라켓 다리 축 홉/피벗" / 런지 = 큰 보폭, 앞발·무릎 셔틀 방향, 뒷발 바깥, 뒷무릎 굽힘, 대부분 라켓 다리). Peng et al. 2023(Front Bioeng Biotechnol 11:1320404): 1.5 다리길이·최대 런지, 앞무릎 굴곡 제동기 57.3~64.3°, 회복기 46.6~52.2°. Nedergaard et al. 2025(Int J Racket Sports Sci 7(1):32-39): 시저 점프 높이 30.6~48.6 cm, 착지 접촉 342~389 ms.
- 발견: 사진 기반 런지 계열 클립은 앞무릎 약 6°(거의 폄)·뒷무릎 약 89°로 문헌과 반대.
- 수정: `tools/lunge-fix.mjs`(넓은 스탠스 프레임에서 발 고정, 골반 이동 + 2관절 IK, 앞=라켓 다리 목표 66°·뒤 28°, 무릎은 발끝 방향) → 포핸드 런지·헤어핀·언더·푸시·네트킬 최저점 앞무릎 58.7~60.4°(문헌 범위 안), 백핸드 계열 48°(보폭 1.0 다리길이, 회복기 범위). 템플릿 `player-source/template-v6.glb` → 텍스처 선수 → 마네킹 재빌드.
- `doubles/motion-rules.js`: `allowedFootwork` = 사이드(side-*)만 기본, 런지 진입/밀어내기는 해당 상황에만. `HOP`(비라켓 다리 지지, 라켓 다리 접기, 비행 9 cm·0.27 s + 지면 0.15 s), `hopPhase`, `chassePivot`(대각·전진 이동은 몸을 최대 63° 돌려 엉덩이 선 방향 샤세, 라켓 다리 선행). `doubles/player-motion.js`: 뒤로 이동·샤세 1.8회 초과(BWF "한두 번") 시 홉, 홉은 도약 직전부터 시작하고 비행 중엔 끝까지, 홉 상승·라켓 다리 접기, 이동 중 몸 방향 피벗.
- 측정(`tools/footwork-bench.mjs`, 결과 `doubles/evidence/footwork-bench.json`): 사용 스텝 = 사이드 28%·홉 57%·런지 밀어내기 15%(그 외 없음), 샤세 2회 초과 0%, 스플릿 제때 85.9%, 앞마당 타구 런지 97.3%, 고정 발 미끄러짐 0. 화면 `doubles/evidence/three-steps.png`. 테스트 갱신, `npm test` 76/76, 빌드 성공.
- 한계: 홉 높이·주기는 문헌 시저 점프·BWF 정의로 정한 게임용 값(홉 자체의 실측 논문은 찾지 못함). 시저 점프는 점프 스매시 클립 사용.
- 상태: 커밋·배포하지 않음. writer: Claude.

### 2026-11-28 그립 손·준비 자세·라켓 면 회전·오버헤드 공통 자세 (Claude, 사용자 설계도 8장)
- 그립 손: 설계도(포핸드 악수 그립)의 손+그립 그림 2장(정면, 측면)을 Hunyuan3D로 3D화해 봤으나 손과 그립이 한 덩어리로 생성되어 분리 불가(측면 생성본 `.cache/char/gripS-lite.glb`, 도구 `tools/grip_hand_prepare.py`는 미사용으로 남김). 대신 마네킹의 라켓 손을 MakeHuman 해부학 손으로 되돌림(`build-mannequin.mjs` RIGHT_HAND=body; 왼손은 주먹 B 유지) — 손가락 뼈가 클립의 그립을 따름. `doubles/player-motion.js` analyzeLibrary: 손잡이를 굽힌 네 손가락 관절 평균(손가락 터널 중심)에 앉히고, 손잡이 축으로 밀어 스트링 중심까지 거리는 클립과 동일 유지(GRIP_TILT 0: 대각 기울임은 백핸드 타점 오차가 커져 0으로; 0.35면 12 cm, 0이면 4.8 cm). 이후 분석의 라켓 위치도 손목×그립 기준.
- 준비 자세: 설계도 기준 `tools/overhead-pose.mjs` READY — 라켓 팔꿈치 약 90°, 손은 허리~가슴 높이 몸 앞, 샤프트 위·안쪽(헤드가 얼굴 높이), 반대 팔 옆으로·손은 엉덩이 높이 약간 앞. 측정값 상완 [0.12,−0.86,0.50], 전완 [−0.31,0.34,0.89], 샤프트 [−0.38,0.86,0.34](골반 기준 오른쪽·위·앞).
- 오버헤드 공통 자세(설계도 6: 클리어=드롭=스매시 자세, 차이는 타구법): 드롭·커트의 위로 뻗기·라켓 드롭·마무리 배율 제거, 드롭 전용 마무리 키 삭제, 마무리 키를 드롭에도 적용. 드롭은 접촉 후 감속(SOFT)만 유지.
- 라켓 면이 스윙 결 따라 회전(설계도 4·8): 제어기 faceFollow — 라켓 헤드 속도(샤프트 수직 성분)로 샤프트 축 롤: 준비 구간은 날(엣지) 선행, 접촉 0.12초 전~0.25초 후는 스트링 면이 진행 방향을 향함, 최대 ±1.4 rad, 속도 2.5 m/s 이상에서만. 측정: 스매시·클리어·드라이브에서 롤 −0.28~+0.34 rad 변화.
- 말레이 스텝 = 홉 스텝으로 정의(HOP.name).
- 재빌드: 템플릿 `player-source/template-v7.glb`(READY·공통 자세 + 런지 보정) → 텍스처 선수(option) → 마네킹 `doubles/assets/player.glb`. 테스트: 준비 자세 팔 키 예외 추가. `npm test` 76/76(Codex 백핸드 타점 테스트 포함 통과), 빌드 성공, 풋워크 벤치 동일. 화면 `doubles/evidence/ready-grip.png`.
- 한계: 설계도의 검지 갈고리·V홈·척측 편위는 손가락 뼈 회전으로 세부 조정 안 함(MakeHuman 클립 그립 그대로), 설계도는 생성 이미지라 일부 자세(백스윙에서 라켓 낮음, 마무리 높게)는 BWF 기준과 달라 반영하지 않음.
- 상태: 커밋·배포하지 않음. writer: Claude.

### 2026-11-28 복식 코트 폭과 1인칭 랠리 속도 (Codex)
- 사용자가 좌우 플레이 공간을 넓히고 반응할 시간을 늘려 달라고 요청했다. 마네킹 B와 최근 경기 모션을 기준선으로 사용했다.
- doubles/simulation.js의 게임용 코트를 6.10 × 13.40m에서 7.60 × 13.40m로 조정했다. 시야각 72→78도, 경기 시간 배율 0.85→0.75. 똑같은 시뮬레이션 구간의 실제 소요 시간은 약 13.3% 증가한다.
- doubles/match.js는 저장 설정 v3에서 기존 기본값을 갱신하고 직접 지정한 다른 값은 이어 쓴다. tests/doubles.test.mjs는 두 폭 모두에서 양쪽 이동 경계, 새 측면 구역의 득점, 라인 안팎을 검증한다.
- ego-browser 실제 AI 연습 설정 7.60/13.40m·78도·0.75 확인, D키로 코트 중심에서 3.68m까지 이동 후 상대 롱 서브 랠리 확인. npm test 77/77, node tools/build-playtest.mjs 및 변경 코드 git diff --check 통과. 로컬 AI 연습 시작 화면을 열어뒀다.
- 사용자 플레이에 따른 체감 평가는 남아 있다. 다음 조정은 경기 설정의 코트 폭·게임 속도에서 개별 비교할 수 있다. writer Codex, 이번 변경은 로컬에 적용했다.

### 2026-11-28 설계도 그대로: 준비 자세 전신·오버헤드 4단계·양손·그립 세부 (Claude, 사용자 지시)
- 잘린 그립 이미지: 이전 3D 변환 때 내가 라벨을 흰 사각형으로 가려 엄지·손가락 일부까지 잘림(실수). 원본 그대로 변환해도 손과 그립이 붙어 나와 분리 불가 → 해부학 손을 설계도 모양으로 조정하는 방식 유지.
- 준비 자세(설계도 3, 전신): READY에 몸통 27° 앞숙임, 넓은 스탠스·무릎 굽힘(허벅지 [±0.24,−0.78,0.58], 정강이 [±0.10,−0.96,−0.25]), 라켓 헤드가 왼어깨 쪽으로 오는 대각 [−0.40,0.84,0.36], 반대 팔 옆으로. 무릎 굽힌 만큼 루트를 내려 발목을 바닥(8.3 cm)에 맞춤.
- 오버헤드(설계도 4, 클리어=드롭=스매시=커트 공통): t2 백스윙(−0.42 s: 옆으로 선 자세, 라켓 손은 허리 높이 앞, 라켓 위, 반대 팔 앞·위), t3 임팩트(0 s: 라켓 팔 수직, 라켓 수직, 면 열림, 반대 팔 앞·위), t4 높은 마무리(+0.28 s: 라켓이 높게 앞에, 손은 머리 높이, 반대 팔 옆으로). 기존 '몸 가로지르는 마무리'는 t4로 교체. 이미지2 준비 자세(−0.26 s)와 라켓 드롭(−0.12 s)은 t2→t3 사이 연결로 유지. 측정: t2 상완 [0.31,−0.92,0.23]·전완 [0.04,0.32,0.95], t3 상완 [0.14,0.99,0.07]·라켓 [−0.01,0.97,0.26], t4 상완 [0.19,0.29,0.94]·라켓 [−0.12,0.93,0.35]·왼팔 [−0.86,0.22,0.46].
- 양손: 마네킹 HANDS=body로 주먹 제거, 양손 해부학 손. 빈 왼손은 제어기 mirrorHand로 라켓 손의 손가락 자세를 좌우 대칭 복사(라켓 없는 같은 손 모양).
- 그립 세부: 제어기 gripDetail — 검지를 손잡이 위쪽으로 0.22 rad 벌림(방아쇠), 손목 척측 편위 0.17 rad(팔 뻗기 보정 전에 적용해 타점 유지). Codex 백핸드 타점 테스트 오차 4.2 cm(기준 5 cm).
- 재빌드: 템플릿 `player-source/template-v8.glb` → 텍스처 선수(option) → 마네킹 `doubles/assets/player.glb`(8.0 MB). 테스트 준비 자세 예외 확장, `npm test` 77/77(다른 세션 1건 포함), 빌드 성공. 화면 `doubles/evidence/blueprint-pose.png`.
- 남은 점: 엄지 밑동 스킨이 접혀 보이는 부분, 실제 경기 제어기에서는 반대 팔이 셔틀을 가리키는 레이어 때문에 t3에서 왼팔이 설계도보다 높음, t2 라켓 손 높이는 연결 키와 겹쳐 설계도보다 조금 높음.
- 상태: 커밋·배포하지 않음. writer: Claude.

### 2026-11-28 내 타구의 짧은 형광 궤적 (Codex)
- 좌우 확장 코트와 Claude의 최신 마네킹을 기준으로 사용자가 요청한 타구 피드백을 로컬 경기·AI 연습에 적용했다. doubles/simulation.js는 내 랠리 타구의 실제 물리 이동을 최대 2m 기록한다. 네트·바닥 충돌에서 잘라내고, 서브·헛스윙·AI 타구에는 내 임팩트 판정을 붙이지 않는다.
- doubles/court.js는 세 판정에 초록·주황·빨강 형광 선과 얇은 외곽광을 그린다. 2m에 도달하면 시뮬레이션 시간 0.36초에 걸쳐 사라진다. 판정은 기존 타이밍과 타점 품질(조준 및 리치)을 사용하며 파워는 색을 결정하지 않는다. doubles/match.js, play/index.html, tools/build-guide.py에 타이밍 구분과 색상 설명을 반영했다.
- tests/doubles.test.mjs, tests/focus.test.mjs에서 색 등급, 범위, 네트 충돌, 빗나간 조준과 서브를 확인했다. npm test 79/79, node tools/build-playtest.mjs 성공. 실제 브라우저의 게임 시뮬레이션·렌더러에 같은 드라이브의 세 타이밍을 입력해 2m와 세 색이 나타나는 것을 확인했다. 증빙 doubles/evidence/impact-trail.png 및 .gitignore 허용 항목. 남은 사항은 플레이 중 체감 길이와 밝기에 대한 사용자 피드백이다. writer Codex, 배포·커밋 없음.

### 2026-11-28 시점 급변·셔틀 표시·입문 타구 허용 범위 (Codex)
- 이전 확장 코트, 임팩트 궤적 및 Claude의 최근 선수 리그를 기준으로 경기 조작만 조정했다. 브라우저 실험에서 KeyF 반복 이벤트가 즉각 약 0.643rad 회전을 일으켰다. AI의 타구 처리 자체에 카메라 회전 명령은 없었다.
- doubles/court.js와 doubles/match.js에서 F 반복을 무시하고 목표 시야까지 짧은 쪽으로 회전한다. 마우스 수동 조작은 즉시 목표 회전을 넘겨받고 한 프레임의 회전을 제한한다. 득점 뒤 서브 위치 이동은 보간하고 종료 순간의 강제 카메라 컷을 제거했다. physics.js의 예측 궤적 적분에서 매 스텝 객체 복사를 없앴다.
- doubles/simulation.js, doubles/match.js에서 셔틀의 기본 표시 배율 0.95→0.75로 변경하고 저장된 이전 기본값을 갱신했다. 기본 폭·속도 및 사용자가 고른 셔틀 크기는 이어서 쓴다.
- 복식의 타이밍 원·피드백·궤도에 완화된 판정 범위를 적용했다. 정타 약 ±0.131초, GOOD 최대 ±0.40초(게임 시간). 가운데 조준 관용 반경 0.15→0.25m, 사용자 수평 리치 1.23→1.43m. 약간 빠른 입력은 기본 접촉 예정 시점 이후 최대 0.10초까지 실제 도달을 기다리고, 이미 닿는데 곧 지나칠 콕은 즉시 친다. AI 타구 범위는 기존 값을 사용한다.
- tests/doubles.test.mjs 및 tests/focus.test.mjs에서 양방향 타이밍, 짧은 입력 예약과 늦은 즉시 타구, 놓침, 파워·코스 및 새 범위 검증. 고정 횡드라이브 80% 실험에서 정타 189.0km/h, ±0.18초 175.4km/h, 좌우 착지점 차 약 1mm, 깊이 차 0.225m. npm test 81/81, node tools/build-playtest.mjs 및 변경 추적 코드 diff --check 통과.
- 실제 브라우저에서 F 반복 즉시 변화 0, F 단일 입력 후 여러 프레임에 걸쳐 회전, 셔틀 배율 0.75 확인. 정상 경기 렌더러·시뮬레이션에서 고정 입력으로 파트너·상대 2명 각각의 실제 타구 전후 코트 기준점의 화면 좌표 변화 0. 원 사용자의 동일 기기 입력 이벤트 기록은 없어 제보 원인을 특정하지 못했다. 다음 확인은 실제 플레이 체감이다. writer Codex, 로컬 적용.

### 2026-11-28 그림 그대로 2차: 오버헤드 t1~t4·팔꿈치 선·준비 자세 라켓 날·엄지·라켓 설계도 (Claude, 사용자 지시)
- 기준: 사용자 포핸드 클리어 좌표 설계도(t1 Load·t2 Backswing·t3 Upward Open Impact·t4 High Follow-through, 클리어=드롭=스매시=커트 같은 자세), "그림이 젤 가까운 자료라서 무조건 그림에 맞춰줘", "팔꿈치가 어깨하고 일직선", "라켓 날이 정면".
- 오버헤드(tools/overhead-pose.mjs): 이미지2 준비 자세·라켓 드롭 키 삭제(팔꿈치를 어깨선 뒤로 보낸 원인). 그림의 4단계만 키로 넣음: t1 −0.72 s, t2 −0.40 s, t3 0, t4 +0.30 s. 클립 측정 결과 t2 상완 [0.36,−0.91,−0.20]·라켓 [−0.05,0.97,0.24], t3 상완 [0.52,0.85,0](팔꿈치가 어깨선 안), t4 상완 [0.45,0.44,0.78]. 테스트 비교 구간을 접촉 0.95 s 전까지로 조정.
- 제어기(doubles/player-motion.js, motion-rules.js):
  - blueprintRacket: 손목을 곧게 펴는 레이어가 그림의 라켓 각도를 지우던 문제를 수정. 준비 자세와 오버헤드에서는 클립 손목과 그립으로 정한 라켓 방향을 전완 기준으로 유지한다.
  - 오버헤드에서는 반대 팔이 셔틀을 가리키는 레이어를 끔: 그림의 앞 팔(t2 앞으로 수평, t3 앞·위, t4 옆)이 그대로 남는다.
  - elbowLine: 팔꿈치가 어깨선 뒤로 가면 어깨→줄 축으로 팔을 돌려 어깨선으로 되돌린다(줄 위치 유지, 안전장치).
  - 준비 자세에서는 라켓 날이 정면을 향하고 줄 면은 옆(상체 쪽)을 향한다: faceFollow에서 스트로크가 없을 때 목표 면 = 샤프트 × 전방.
  - 커트는 접촉 순간 면을 CUT_SLICE 0.45 rad 비틀어 슬라이스.
  - 샤프트 휨(P4): 접촉 직전 가속 중 최대 0.07 rad 뒤로 휘었다가 접촉 때 0.
- 실제 제어기 측정(.cache/char/t34.mjs, 스트로크 시계): t1 상완 [0.13,−0.86,0.49]·라켓 [−0.43,0.84,0.34]; t2 [0.34,−0.92,−0.19]·라켓 [−0.03,0.97,0.23]·왼팔 [−0.06,0.24,0.97]; t3(셔틀 바로 위) 팔꿈치 뒤쪽 편차 0, 왼팔 [−0.34,0.54,0.77]; t4 [0.44,0.40,0.80]. 준비 자세 줄 면 법선 [−0.93,−0.35,0.10](옆).
- 라켓(tools/build-racket.mjs): 8각 손잡이(지름 약 27.6 mm). doubles/assets/racket.glb와 선수 라켓을 교체했다.
- 엄지(tools/build-mannequin.mjs): 엄지 밑동 스킨 가중치를 손바닥 쪽으로 확산(20회, 4링)하고, 그 영역을 새 가중치로 다시 배치해 고리 모양 접힘을 완화했다. 엄지는 검지에서 0.12 rad 떼어 놓았다(GRIP_DETAIL.thumbOpen).
- 재빌드: 라켓 → overhead-pose → lunge-fix → build-player-v3(RACKET) → 마네킹 HANDS=body → doubles/assets/player.glb (7.95 MB), player-source/template-v8.glb 갱신.
- 검증:
  - npm test 81/81(다른 세션 테스트 포함), node tools/build-playtest.mjs 성공.
  - Codex 백핸드·클리어 타점 오차 4.4 cm, 드롭 4.0 cm, 스매시 0.4 cm(기준 5 cm).
  - 풋워크 벤치는 사이드 28%·홉 57%·미끄러짐 0으로 이전과 같다.
  - 증거 그림(.gitignore로 로컬 보관): doubles/evidence/blueprint-overhead.png(설계도와 옆·정면·준비 자세 비교), doubles/evidence/thumb-base.png.
- 남은 점:
  - t1은 클립의 골반이 이미 옆으로 돌아 있어, 정면에서 볼 때 그림의 정면 자세보다 몸이 돌아가 보인다.
  - 높은 셔틀에서는 팔 뻗기가 우선해 t3 팔이 그림보다 더 수직이 된다.
  - 엄지 옆모습에 약한 음영 주름이 남아 있다.
  - 커트 슬라이스와 샤프트 휨은 실제 경기에서 눈으로 확인하지 않았다.
- 상태: 커밋·배포하지 않음. writer: Claude.

### 2026-11-28 오버헤드 자세 실험실(3D 직접 조작) + 남은 점 수정 (Claude, 사용자 지시)
- 사용자 요청: 남은 점(t1 정면·엄지 주름 등)을 모두 고치고, 시작부터 마무리까지 직접 조정할 수 있는 실험실을 만든다. 3D로 360° 둘러보며 관절을 클릭해 조작하고, 팔로 스윙의 결을 조작하며, 프레임별로 관절을 다룰 수 있어야 한다.
- 실험실 `motion-lab/pose/` (index.html, pose-lab.js, pose-lab.css, blueprint.png = 사용자 설계도). 실행: `node tools/pose-lab-server.mjs` → http://127.0.0.1:5180/motion-lab/pose/
  - 3D 화면:
    - 빈 곳 드래그로 360° 회전, 휠로 확대, 오른쪽 드래그로 이동, 정면/옆/뒤/위/3/4 버튼, 자동 회전.
    - 관절 점 14개를 끌어 조작한다: 골반 방향, 몸통, 머리, 어깨, 팔꿈치, 손목(팔 IK), 무릎, 발목(다리 IK).
    - 라켓 헤드를 끌면 라켓 방향을 유지한 채 팔 전체가 움직이고, Shift+끌기는 손목만 꺾는다.
  - 스윙 궤적: 라켓 헤드의 이동선을 주황 선과 점으로 표시한다. 점을 클릭하면 그 프레임으로 이동하고, 그 프레임에서 라켓을 끌면 궤적이 바뀐다. 프레임 키는 파란 점으로 표시된다.
  - 프레임 키: 조작하면 현재 프레임(60 fps)에 키가 생기고, 키 사이는 slerp로 보간한다. 첫 키 전과 마지막 키 뒤는 fade 시간에 걸쳐 원래 동작으로 돌아간다.
  - 관절 패널: 손가락을 포함한 모든 주요 관절을 고를 수 있고, 굽힘 앞뒤·굽힘 좌우·비틀기 각도 슬라이더가 있다. 이 프레임 초기화와 전체 삭제를 지원한다.
  - 설계도 기본 자세(t1~t4 방향 키): 단계별 시점·지속 시간을 정하고, 부위별(골반 방향·몸통·라켓 팔·라켓·반대 팔·다리)로 켜고 끌 수 있으며 높이/방향 각도 슬라이더로 조정한다.
  - 타임라인:
    - 재생 속도 0.1~1×, 프레임 단위 이동(←/→), 이전·다음 키(Shift+←/→), 반복.
    - 되돌리기/다시(Ctrl+Z/Y).
    - 현재 단계의 설계도 그림 자르기, 원래 동작 겹쳐보기.
    - 팔꿈치 굽힘·어깨선 대비 위치·라켓 헤드 높이 표시.
  - "게임 제어기" 보기: 편집 중인 동작을 실제 게임 모션 제어기로 재생한다. 셔틀 높이를 조절할 수 있고 보기 전용이다.
  - 저장: doubles/assets/overhead-keys.json에 쓴다(서버에서 검증, 이전 파일은 .cache/overhead-keys.backup.json). "게임에 반영"은 tools/rebuild-player.mjs로 doubles/assets/player.glb를 다시 만든다(약 8~15초).
- 공용 모듈 `doubles/pose-keys.js`: 실험실과 tools/overhead-pose.mjs가 같은 계산을 쓴다(방향 키 풀이 solvePose, 골반 yaw, 프레임 키 frameOffsets). overhead-pose.mjs는 이제 키를 overhead-keys.json에서 읽는다(KEYS 환경 변수로 다른 파일 지정 가능).
- 남은 점 수정:
  - t1 정면: t1 키에 골반 yaw 0, 몸통 앞숙임, 준비 자세 다리를 넣었다. 골반·어깨선이 정면 [−1,0,0]이 되어 실험실 편집/게임 제어기 정면 화면 모두 그림처럼 정면이다.
  - 높은 셔틀: 설계도 오버헤드에서 팔 뻗기가 팔꿈치를 최소 20° 굽힌 상태로 유지한다(REACH_MIN_ELBOW 0.35 rad). t3 상완이 옆으로 기울고 타점 오차는 4.4 cm로 같다.
  - 엄지 주름:
    - 원인은 엄지가 검지를 뚫고 지나가던 충돌이었다(가중치 확산 40·60회로는 변화 없음).
    - 엄지를 손바닥 쪽으로 −0.4 rad 돌려(GRIP_DETAIL.thumbSpread) 손잡이를 따라 눕혔다. 옆모습의 고리 주름이 사라졌다.
    - 엄지 밑동 가중치 확산(20회·4링)은 유지한다.
- 버그 수정(실험실): three.js AnimationMixer는 값이 그대로면 다시 쓰지 않아 같은 프레임을 반복 계산하면 조작이 누적되던 문제를 고쳤다. 실험실은 클립 트랙을 직접 샘플링한다.
- 검증:
  - npm test 81/81, build-playtest 성공. 타점 오차 클리어 4.4·드롭 4.0·스매시 0.4 cm. 풋워크 사이드 28%·홉 57%.
  - 실험실 브라우저 확인: 오류 0. t1~t4 측정값이 노드 계산과 같다(t3 상완 [0.552,0.834,0]). 라켓 헤드 끌기로 프레임 키 생성(−0.4 s, 오른팔 3관절), 게임 제어기 보기 재생 확인.
  - API: 저장(같은 내용) 성공, 잘못된 값 거부, 반영 8초 성공. 프레임 키가 클립에 들어가는 것도 확인했다(−0.2 s 키는 그 주변만 변경).
- 상태: 커밋·배포하지 않음. writer: Claude. overhead-keys.json은 사용자가 실험실에서 고칠 기준 파일이다.

### 2026-11-28 실험실 2차: 임팩트 면·손목 축 라켓·단계 이름 (Claude, 사용자 지시)
- 서버: Start-Process로 실험실 서버를 세션과 분리해 계속 켜 둠(127.0.0.1:5180, 로그 .cache/pose-lab-server.log). 끌 때는 node 프로세스를 종료하면 된다.
- 임팩트 면:
  - 빨간 면과 화살표 = 지금 라켓이 치는 면이다. 라켓 헤드가 움직이는 쪽의 줄 면이고, 임팩트 프레임에서는 진하게 표시된다.
  - 흰 면 = 임팩트 순간의 면으로, 항상 그 자리에 표시된다.
  - 표시 창에 "치는 면 방향: 위/아래 °, 네트 쪽 좌/우 °"가 나온다.
- 관절(사용자 그림 1 "팔꿈치–손목–라켓"):
  - 라켓을 끌면 손목 점을 축으로 라켓이 회전한다(손목은 그대로, 헤드는 손목 중심 구 위를 움직임. 브라우저 확인: 손목 이동 0, 반지름 0.5155 m 유지). Shift+끌기는 라켓 방향을 유지한 채 팔 전체를 옮긴다.
  - 뼈대 선을 표시한다(팔꿈치→손목→라켓 헤드는 직선).
  - 실제 손 모델의 손잡이는 손목에서 8 cm 떨어진 손가락 안에 있다. 손잡이를 손목 축으로 옮기면 손 밖으로 빠지므로 손 모델은 그대로 두고, 조작 구조만 그림 1처럼 바꿨다.
- 단계 이름: t1~t4를 준비 자세 / 스윙 시작 / 스윙 / 스윙 마무리로 바꾸고, 각 단계 설명을 붙였다.
  - 타임라인 위에 단계 색 띠를 두었다(클릭하면 이동). 현재 프레임이 어느 단계인지와 그 설명이 표시된다.
  - 스윙 궤적 점이 단계 색으로 표시된다.
  - overhead-keys.json의 이름도 변경했다(내용은 같음).
- npm test 81/81. 상태: 커밋·배포 없음, writer Claude.

### 2026-11-29 스펙 기반 모션 모델 실험실 (Claude, 사용자 지시 — 게임 미적용)
- 사용자 지시: "내가 실험실 작업하는 동안 모델링 강화·업그레이드, 완성될 때까지 게임에 적용하지 마." 참고: 유튜브 쇼츠 BRsuBjBVciw("1인칭 배드민턴의 몰입감", 실제 복식 경기의 역동적 동작), SportArc 인스타 릴스(흰 마네킹·파란 무대), 사용자 제공 고정 노드 JSON 프롬프트(S_COCK·발·무릎·골반·어깨·NECK·CROWN·팔꿈치·손목·RK_P0~P9·N_face·E_edge, t1~t4).
- 게임 보호: 직전에 넣었던 "라켓 손목 관절 일직선" 그립을 게임에서는 끔(GRIP_THROUGH_WRIST=false, 백핸드 손잡이 미끄럼도 그때만). 게임 테스트 81/81, 타점 4.4 cm로 이전과 같음. 게임 파일 변경은 grip seating에서 손가락 터널 중심(library.gripTunnel)을 내보내는 것뿐(동작 변화 없음).
- 스펙 라이브러리 `motion-lab/model/spec/` 19개: 포핸드 8, 백핸드 8, 풋워크 3(사이드·런지·말레이 홉). 대화 원문과 첨부 txt의 JSON을 그대로 추출했다.
- `motion-lab/model/spec-motion.js` (실험실 전용 솔버):
  - 스펙 좌표(x 오른쪽, y 위, z 네트)를 리그(+Z 정면, 오른쪽 −X)로 바꾸고 높이를 ×1.08로 맞춘다.
  - 보간은 키의 interpolation 이징을 쓴다.
  - 하체: 골반 방향은 L/R_HIP으로, 골반 높이와 두 발 사이 슬라이드(최대 20 cm)는 스펙 무릎 굽힘으로 정한다. 공중 발은 스펙 무릎각을 쓴다.
  - 상체: 몸통은 NECK·어깨선, 머리는 CROWN을 따른다.
  - 라켓: 실제 크기의 강체(샤프트 RK_P0→P9, 면 N_face)로, 손목 관절 일직선으로 쥔다.
  - 오른팔은 t1·t2·t4에서 스펙 팔꿈치각, t3에서 줄 면=S_COCK를 따르고, 닿지 않으면 어깨·몸통으로 보정한다. 왼팔은 외전각과 팔꿈치각으로 만든다.
  - bake()로 AnimationClip을 생성할 수 있다(게임 적용용, 아직 미사용).
- 검사 `node tools/model-check.mjs` → motion-lab/model/report.json:
  - 임팩트 오차 최대 1.6 cm(스매시), 나머지 ≤0.5 cm. 팔꿈치는 t1·t2·t4에서 스펙과 일치한다.
  - 무릎: 16개 동작은 0~4° 이내. 헤어핀 2개는 15~20° 차이로, 스펙 발 간격이 다리 길이와 맞지 않는다.
  - 스펙 자체 문제: 19개 모두 N_face가 샤프트에 수직이 아니다(면을 샤프트에 수직으로 다시 만듦). 10개는 RK_P0~P9 길이가 0.36~0.99 m로 라켓(0.675 m)과 다르다(방향만 사용).
- 실험실 화면 `motion-lab/model/` (http://127.0.0.1:5180/motion-lab/model/):
  - 19개 동작 목록, 360° 회전, t1~t4 타임라인, 0.05~1× 속도.
  - 표시: 스펙 노드와 리그 관절, 라켓 포인트, RK_P9 궤적, S_COCK, 치는 면(빨강)과 반대 면(파랑), E_edge.
  - 키별 스펙 대비 결과 표와 스펙 검사 목록. 브라우저 오류 0.
- 상태: 게임 미적용, 커밋·배포 없음. writer Claude. 사용자는 /motion-lab/pose/에서 작업 중.

### 2026-11-29 스펙 JSON 규칙 수정 + 오버헤드 1→2→3→4→5 궤도 + 관통 방지 (Claude, 게임 미적용)
- 사용자 지시:
  - 프롬프트 수정 규칙을 반영해 스펙 JSON을 고친다.
  - 라켓 좌표 체인 일관성(길이·간격·N_face/E_edge 단위·수직, 준비 구간 날 정렬, 손-그립 결합, 발 접지)을 지킨다.
  - 오버헤드는 사용자가 그린 궤도를 따른다: 1 당김(수평) → 2 머리 뒤로 돌며 헤드 하향 → 3 하단 턴, 스윙 시작 → 4 큰 원호 임팩트 → 5 좌전방 아래 팔로스루 → 별도 경로로 준비 자세 복귀. 직선 보간·왕복·얼굴/팔 관통은 금지한다.
- `tools/model-spec-fix.mjs`: spec/original/(원본 보존) → spec/*.json.
  - 라켓을 강체 0.675 m로 만든다(P0 0, P1_P2 0.092, P3 0.182, P4 0.28(+휨×N_face), P5 0.37, P6_P8 0.562, P9 0.675). N_face는 샤프트에 수직으로, E_edge는 N×샤프트로 정한다.
  - R_WRIST.pos = RK_P0(손목 관절에 라켓 일직선)으로 두고, 어깨–손목 거리를 팔꿈치각에 맞추며 R_ELBOW.pos를 기록한다. t3는 줄 면 = S_COCK(닿지 않으면 S_COCK를 닿는 곳으로 옮기고 기록)이다.
  - 체중을 받는 발은 y=0, 체중은 합 1로 정규화한다. 준비 구간은 줄 면이 가슴을 향하면 날이 전방을 향하도록 돌린다.
  - 각 동작에 fix_log와 racket_rules를 남긴다.
- 포핸드 스매시·클리어·드롭·커트: 키를 t1 당김(0) · t2 머리 뒤(0.30) · t2_bottom 하단 턴(0.44) · t2_rise 상승(0.54) · t3 임팩트(0.62) · t4 팔로스루(0.80) · t5_recover 복귀(1.0)로 재구성했다. 1→2→3은 4종이 공통이고 4·5는 원래 샷별 값을 쓴다. 길이 1.4초.
  - 스매시 RK_P9 경로: (0.61, 1.36, −0.14) → (0.41, 1.42, −0.66) → (0.28, 1.00, −0.25) → (0.29, 1.97, −0.47) → 임팩트(0.20, 2.48, 0.70) → (−0.44, 0.66, 0.82) → 처음 위치로.
- 솔버(spec-motion.js):
  - 키 사이를 Catmull-Rom 곡선으로 보간하고(이징은 구간 시간에 적용), t1~t4 외 보조 키를 허용한다. 수정 스펙의 R_WRIST 방향을 쓴다.
  - 관통 방지: 매 프레임 라켓(콘~헤드·림)을 머리·목·몸통·왼팔과 검사한다. 겹치면 손목 축으로 겹침 + 2 cm만큼 비키고, 두 부위 사이에 끼면 양쪽 바깥으로 민다.
  - 검사는 줄 면(P6_P8)–S_COCK 기준으로 바꿨다.
- 결과(node tools/model-check.mjs):
  - 19개 모두 스펙 검사 문제 0. 임팩트 오차 최대 1.2 cm.
  - 관통 잔여 ≤0.3 cm. 포핸드 오버헤드 4종은 비킴 0프레임이다.
  - 백핸드 클리어·스매시·드롭·커트는 스펙 t2에서 라켓이 몸을 가로질러 25~58/121 프레임에서 손목 축 비킴이 작동한다. 백핸드 오버헤드 궤도 재설계가 다음 과제다.
- 실험실 화면: 타임라인에 "1 당김 · 2 머리 뒤 · 3 스윙 시작 · 상승 · 4 임팩트 · 5 팔로스루 · 복귀" 표시, 관통 검사 결과, 스펙 수정 내역 목록, 관통 방지 작동 표시.
- 상태: 게임 미적용(게임 파일 변경 없음), 커밋·배포 없음. writer Claude.

### 2026-11-29 스윙 직후 시점 감도 복귀와 측면 수비 (Codex)
- 사용자 피드백에 따라 버튼을 놓는 순간 일반 감도로 전환되던 처리를 수정했다. doubles/match.js에서 예상 접촉 시점부터 게임 시간 0.16초 동안 사용자의 스윙 감도 배율을 유지하고, 다음 0.34초 동안 양 끝이 완만한 곡선으로 기본 마우스 감도로 돌아간다. 재스윙 시 진행 중인 복귀를 이어받아 스윙 감도로 내려가고, 일시정지·재시작 시 입력 상태를 정리한다. play/index.html과 tools/build-guide.py의 조작 설명을 동기화했다.
- doubles/simulation.js에서 상대 스매시와 시속 60km 이상 드라이브에 대한 사용자 수비 범위를 타원으로 설정했다. 몸 바로 옆에서 한쪽 최대 1.43→1.95m, 바로 앞 1.60m, 뒤쪽 한계 0.54→0.72m. 일반 타구와 AI의 기본 범위는 기존 값을 사용한다. 빠른 공이 스윙 준비 중 범위 안을 가로지르는 경우 실제 120Hz 물리 위치에서 타구한다.
- 브라우저에서 실제 쇼트 서브 버튼을 놓은 뒤 감도 배율이 0.30(게임 시간 0.117초)→0.635(0.325초)→1.00(0.525초)으로 단조 증가하는 것을 확인했다. 복귀 중 재스윙, 브라우저의 고정 스매시 입력에서 좌우 각각 1.85m 수비 커트를 확인했다. tests/doubles.test.mjs에 좌우 공격구·일반구·범위 밖·빠른 통과 테스트 추가. npm test 82/82, node tools/build-playtest.mjs 성공. AI 연습 시작 화면을 남겼다.
- 사용자 체감에 따른 추가 조정 여지는 감도 복귀 시간과 수비 반경이다. writer Codex, 로컬 적용, 배포·커밋 없음.

### 2026-11-29 오버헤드 세부 재설계 — 사용자 단계 지시 그대로 (포핸드·백핸드, Claude, 게임 미적용)
- 사용자 지시(포핸드):
  - 준비 자세에서 몸 전체가 90° 오른쪽으로 돈다. 동시에 어깨와 팔꿈치가 수평이 되며 라켓을 당긴다. 여기까지가 스윙 전 준비 자세다.
  - 스윙 시작은 "들기"다. 손목이 위로 가며 라켓도 같이 들린다.
  - 라켓 헤드는 뒤로 넘어가며 아래로, 손목은 아래로, 팔꿈치는 위로 간다.
  - 어깨 → 팔꿈치 → 손목 → 라켓 헤드 순으로 임팩트 구간 라인(어깨 위 수직선)에 도달한다(그림 1~4단계). 임팩트에서 일직선이 된다.
  - 그 직선을 고정한 채 화살표 방향(앞·아래)으로 내려와 준비 자세로 돌아온다.
  - 백핸드 오버헤드도 같은 방식으로 설계한다.
- `tools/overhead-design.mjs` (model-spec-fix가 사용):
  - 포핸드 11키: 준비 → 회전·당김 → 준비 완성(옆으로 90°, 상완 수평, 전완 위, 라켓 머리 뒤 수평) → 들기(라켓 직립) → 라켓 드롭(헤드 뒤·아래, 팔꿈치 위) → ①팔꿈치 라인 → ②손목 라인 → ③임팩트(일직선) → 팔로스루(직선 그대로 앞 30° 위) → 내림(앞 아래) → 복귀. 1.8 s.
  - 4종 공통이고, 임팩트 면·휨·마무리 방향만 샷별로 다르다(스매시 면 전방 하향, 클리어 상향, 드롭 수평, 커트 28° 깎기).
  - 백핸드 9키: 준비 → 등 돌림 → 백핸드 장전(팔꿈치 앞 어깨높이, 전완 가슴 가로, 헤드 왼 골반 아래) → ①팔꿈치 라인 → ②손목 라인 → ③임팩트(일직선, 면 네트, 회외) → 짧은 멈춤 → 되돌기 → 복귀. 1.6 s.
  - 팔 길이를 맞춘 관절 좌표(R/L_ELBOW.pos, WRIST.pos)와 0.675 m 라켓 포인트를 기록한다.
- 솔버:
  - 스펙의 팔꿈치 위치를 팔꿈치 방향(pole)으로 쓰고, 왼팔은 팔꿈치·손목 위치를 따른다.
  - 임팩트는 리그 어깨 기준(팔+라켓 길이 비율)으로 배치해, 스펙상 일직선 팔이 그대로 닿는다.
  - duration_s를 지원한다.
- 검증:
  - 19개 모두 스펙 문제 0, 임팩트 오차 ≤0.3 cm, 남은 관통 0.
  - 오버헤드는 손목 축 비킴 5~6/121 프레임이다.
  - 포핸드 스매시 라인 이탈(수평 거리): ①팔꿈치 3 cm·손목 26 cm·헤드 78 cm → ②1·1·48 cm → ③1·1·16 cm(스매시 면 15° 전방 기울임). 임팩트 직선도 172°/171°, 팔로스루 직선 175°/175°. 준비 완성 팔꿈치는 어깨 +4 cm(수평).
  - 렌더 확인: 포핸드 옆, 백핸드 3/4.
- 상태: 게임 미적용, 커밋·배포 없음. writer Claude.

### 2026-11-29 라켓 헤드 궤적 조사 및 AI 제작 자료 (Codex)
- 사용자가 요청한 헤드를 라켓 헤드로 해석했다. Chalmers 2017 그림 4.1·4.2의 실측 최상단 마커 점선에서 클리어·스매시 각 1회의 3축 변위를 추출하고 BWF와 스매시·드롭 생체역학 원문을 대조했다. 끝점과 면 중앙을 분리하고 실험실 축, 타점선 및 팔로스루 기록 한계를 명시했다.
- 자료는 docs/racket-head/prompt.md, guide.md, tip-paths.csv, tip-paths.png, tip-motion.gif 및 racket-head-kit.zip에 있다. .gitignore에 해당 자료 폴더를 추가했다. 게임 동작 변경 및 배포는 이번 조사 범위 밖이다.
- 검증은 Python으로 원 PDF 주도표와 확대도의 타점 좌표 6개를 비교(판독 차이 각 0.1 mm 미만), CSV 252+301행의 유한값·시간 증가·단일 타점과 마지막 20 ms 호 길이(0.686/0.802 m)를 확인했다. PNG와 125프레임 GIF를 열어 그림 및 타점 프레임을 확인했고 ZIP의 다섯 파일 CRC가 통과했다.
- 다음 단계는 모델 제작 담당자가 별도 리그에서 Tip과 StringCentre를 표시하고 동일 시각의 궤도를 대조하는 것이다. 코트 절대축 정합 및 나머지 기술의 실측 시계열은 미확인이다. writer Codex, 사용자 요청 범위 완료.
- 사용자 요청으로 3D 선수 모션을 작업 중인 Orca Claude 세션에 guide.md, prompt.md, CSV, PNG, GIF의 열람을 요청했다. Orca 전달 확인 msg_45e506acd263. 이번 요청은 자료 숙지까지이며 열람 회신 대기. 기록 담당 Codex.
- Claude 열람 회신(msg_e955d9654f67). 문서 2개, CSV, PNG, GIF를 확인하고 타점선 직전 20 ms의 Tip 경로 길이를 클리어 0.69 m, 스매시 0.80 m로 재계산했다. 실측 종료 이후 감속·팔로스루·복귀는 직접 제작할 구간임을 확인했다. 자료 숙지 요청 완료. 제작 프롬프트는 실행하지 않았다.

### 2026-11-29 임팩트 면 빨강/파랑 + 멈춤 없는 연결 동작 (Claude, 게임 미적용)
- 자세 실험실(/motion-lab/pose/) 라켓 면: 치는 면은 빨강, 반대 면은 파랑(단면 원판 두 장이라 보는 쪽 면만 보임), 화살표는 치는 쪽만. 임팩트 순간 위치 표시도 같은 두 색(옅게). 모델 실험실은 이미 같은 색.
- 모델 실험실 "멈춤 없이" 개선:
  - 원인 1: 키마다 이징(easeOut→easeIn)이 걸려 키에서 속도가 0이 됐다. 시간 기반 Hermite 곡선(접선 = 이웃 키 차이 / 이웃 시간)으로 바꿔 속도가 키를 지나 이어지게 했다. 반복 동작은 복귀→시작도 이어진다. 라켓 각도도 같은 곡선(부호 맞춘 쿼터니언)을 쓴다.
  - 원인 2: 임팩트에서 줄 면을 셔틀에 고정해 임팩트 순간 헤드가 거의 멈췄다(3 m/s). 임팩트 보정을 고정이 아닌 부드러운 오프셋(±0.12 구간 코사인)으로 바꿔, 줄 면은 임팩트에서 정확히 셔틀에 닿고 속도는 유지된다.
  - 원인 3: 관통 방지가 켜지고 꺼질 때 튀었다(최대 133 m/s). 관통 방지를 깊이에 비례해 0부터 시작하는 부드러운 밀기로 바꿨다. 더 근본적으로는 라켓 경로를 바꿨다:
    - 포핸드 회전·당김: 라켓이 머리 위로 넘어간다.
    - 준비 완성: 라켓이 머리 뒤쪽으로 더 간다.
    - 드롭: 헤드가 바깥으로 돈다.
    - 마무리: 왼쪽으로 돌아 올리는 '돌아 올림' 키를 추가하고 왼팔을 비켜 둔다.
    - 백핸드: 라켓이 가슴 앞(후위 쪽)으로 지나가고, 임의로 넣었던 '짧은 멈춤'을 없애 직선 그대로 앞·아래로 이어진다.
- 결과: 19개 모두 스펙 문제 0, 임팩트 오차 ≤0.3 cm, 관통 0, 관통 방지 작동 프레임 0.
  - 포핸드 스매시 헤드 최저속(키 주변): 당김 2.4 · 준비 완성 1.3 · 들기 5.2 · 드롭 1.2 · ①팔꿈치 7.1 · ②손목 10.4 · ③임팩트 11.4 · 팔로스루 9.3 · 내림 6.8 · 돌아 올림 5.1 m/s. 최고 16.5 m/s, 튐 없음.
  - 남은 저속 1.0~1.3 m/s는 헤드 방향이 바뀌는 지점(드롭 바닥, 준비 완성, 백핸드 팔로스루 끝)이며 팔·몸은 계속 움직인다.
- 상태: 게임 미적용, 커밋·배포 없음. 다른 Orca 세션 요청(docs/racket-head 자료 숙지)에는 읽었다고 회신했고, prompt.md 제작 지시는 실행하지 않았다.

### 2026-11-29 포핸드 준비 구간 궤도: 아래로 꺼지는 고리 제거 (Claude, 게임 미적용)
- 사용자 지적: 회전·당김 → 준비 완성 구간에서 헤드 궤적이 잠깐 아래로 내려갔다 올라오는 고리가 생긴다. 사용자가 그린 빨간 선처럼 내려가지 않고 바로 이어지면 텀이 짧아진다.
- 원인: 준비 완성 키의 라켓이 머리 뒤에서 거의 수평(y 0.2)이라 헤드 끝이 2.25 m → 1.86 m → 2.35 m로 39 cm 내려갔다 올라왔다.
- 수정(tools/overhead-design.mjs):
  - 준비 완성 라켓을 머리 뒤 대각선 위(약 55°, 헤드는 왼쪽 위)로 바꿨다. 사용자 자세 사진 2~5의 머리 뒤 대각선과도 맞다.
  - 준비 완성 0.26 → 0.23, 들기 0.38 → 0.33으로 앞당겨 준비 → 스윙 시작 간격을 줄였다.
- 결과:
  - 헤드 끝 높이가 회전·당김부터 들기까지 2.21 → 2.35 m로 계속 올라간다(내려감 없음).
  - 포핸드 4종 관통 0, 관통 방지 작동 0, 임팩트 오차 ≤0.2 cm. 헤드 최고속 15–16 m/s, 튐 없음.
- 상태: 게임 미적용, 커밋·배포 없음.

### 2026-11-29 포핸드 라켓 드롭 팔꿈치 ≤90° (Claude, 게임 미적용)
- 사용자 지적: 헤드가 내려가는 구간(라켓 드롭)에서 팔꿈치 각을 최대 90°로 하고, 둔각이 되면 안 된다.
- 원인: 드롭 키에서 상완은 뒤로 수평이고 전완은 뒤·아래로 반쯤만 내려가 팔꿈치 내각이 137°(둔각)였다.
- 수정(tools/overhead-design.mjs 드롭 키): 상완은 뒤로 약간 위, 전완은 거의 수직 아래, 라켓은 아래·뒤·바깥.
- 결과:
  - 들기 → 드롭 → ①팔꿈치 구간 내내 팔꿈치 내각 76~86°.
  - 포핸드 4종 임팩트 오차 ≤0.2 cm, 관통 0, 관통 방지 작동 0, 헤드 최고속 15–16 m/s(튐 없음).
- 상태: 게임 미적용, 커밋·배포 없음.

### 2026-11-29 들기→라켓 드롭 반원 회전 + 라켓 헤드 실측 자료 대조 (Claude, 게임 미적용)
- 사용자 지시: 라켓이 내려가는 과정에서 "팔 전체 뒤로 수평 + 라켓 수평" 자세는 없다. 팔꿈치는 바깥쪽으로 반원(6시→12시)을 그리며 위로, 동시에 손목·라켓은 안쪽으로(12시→6시) 돌아야 드롭 자세가 나온다.
- 수정(tools/overhead-design.mjs):
  - 들기: 팔꿈치를 낮게(바깥 아래), 전완은 위·바깥, 팔꿈치 73°.
  - 새 키 '팔꿈치 바깥·손목 안'(0.405): 팔꿈치는 옆 어깨높이, 손은 머리 뒤, 라켓은 머리 뒤 안쪽을 향한다.
  - 드롭: 팔꿈치는 위(12시), 전완·라켓은 등 뒤로 늘어진다.
- 측정(몸 정면 평면 시계 위치):
  - 팔꿈치(어깨 기준) 4.1→2.9→0.9시, 손목(팔꿈치 기준) 0.6→9.6→5.1시.
  - 팔꿈치 각 35~73°(둔각 없음).
  - 전환 구간 헤드 속도 5.5~6.6 m/s, 관통 0, 임팩트 오차 ≤0.2 cm.
- 라켓 헤드 실측 자료(docs/racket-head, GPT 정리) 대조:
  - 연습용 타이밍에서 타점 전 100 ms 끝점 경로는 클리어 0.97/스매시 1.31 m(실측 2.22/2.07), 마지막 20 ms는 0.21/0.26 m(실측 0.69/0.80), 타점 끝점 속도는 11 m/s다. 끝 구간이 약 3배 느리다.
  - 곡선 모양은 최적 회전 정렬 후에도 RMS 0.8 m 차이가 난다(실측 축 방향 미정, 1회 기록).
- 보완: spec-motion.js realTiming(spec, factor 3.2) 추가. 자세는 그대로 두고 라켓 드롭~팔로스루만 빠르게 재생한다.
  - 결과: 마지막 20 ms 0.59/0.89 m, 타점 끝점 속도 37 m/s, 전체 1.48 s.
  - 모델 실험실에 "실측 속도 타이밍" 토글과 "실측 라켓 끝 궤적과 비교" 표를 추가했다(report.json tipCompare).
  - 타점 전 100 ms 경로는 실측보다 길다(2.8~3.2 m). 실제 스윙은 마지막에 더 급가속한다.
- 상태: 게임 미적용, 커밋·배포 없음.

### 2026-11-29 스위칭 재설계 + 급가속 타이밍·MultiSense 몸통 순서·라켓 키포인트 기록 (Claude, 게임 미적용)
- 자세(사용자 지시):
  - 드롭·스위칭 팔꿈치가 너무 안쪽으로 접힘 → 더 벌린다.
  - 들기에서 팔꿈치가 내려가며 헤드가 뒤로 가는 구간을 없애고, 준비 완성 시점에서 바로 스위칭한다.
  - 팔꿈치와 손목·라켓이 함께 반시계로 돈다. 팔꿈치는 아래에서 올라와 귀 옆까지 온다.
- tools/overhead-design.mjs 포핸드:
  - '들기'와 '팔꿈치 바깥·손목 안'을 '스위칭'(0.31)으로 바꿨다.
  - 드롭(0.39)은 팔꿈치 귀 옆(상완 수직 약간 안쪽), 전완 아래·뒤·약간 안, 라켓은 등 뒤로 늘어진다.
  - 이후 키를 당겼다: ①팔꿈치 0.47 · ②손목 0.52 · 임팩트 0.56 · 팔로스루 0.63 · 내림 0.72 · 돌아 올림 0.85.
  - 측정: 팔꿈치 시계 2.7→0.7→11.8시(귀 옆), 손목 11.6→9.8→7.9시(안쪽 아래). 팔꿈치 각 63~87°, 스윙 전체 헤드 최저 2.5 m/s(멈춤 없음). 관통 0, 임팩트 ≤0.2 cm.
- 급가속 타이밍: realTiming을 기본 ×1.5(드롭~팔로스루)와 타점 피크 ×2.5(앞 0.045/뒤 0.01 u)로 바꿨다. 클리어·스매시 실측 3개 지표에 동시 맞춤(.cache/char/t51.mjs).
  - 클리어: 2.06/0.61 m, 39 m/s (실측 2.22/0.69 m, 35 m/s).
  - 스매시: 2.38/0.91 m, 38.7 m/s (실측 2.07/0.80 m, 45 m/s).
  - 전체 1.59 s.
- MultiSenseBadminton(로컬 .cache/court-studio Sub14 두 세션, Perception Neuron 62 Hz, CC0):
  - tools/multisense_timing.py로 라벨 없이 손 속도로 머리 위 타구 160회를 찾았다(motion-lab/model/reference/multisense-sub14-overhead.json).
  - 손 속도 최고점 기준 골반 −79 ms · 팔꿈치 −49 ms · 가슴 −16 ms, 팔꿈치 각 132°, 손 높이 머리 +0.29 m, 손 속도 11.6 m/s. 드롭 시점 지표는 탐색 창 경계에 걸려 제외했다.
  - 모델(실측 속도)은 골반·가슴 −8 ms, 팔꿈치 0 ms, 팔꿈치 각 172°로 근위→원위 시차가 거의 없다. 실험실 비교 표에 표시한다.
- RacketVision: 로컬에 없다. Hugging Face 데이터셋(linfeng302/RacketVision)으로 라켓 5점(top/bottom/handle/left/right)이 있고 2D 영상 기반으로 보인다. 크기 미기재, 타구 라벨·카메라 보정 없음, 코드는 MIT이고 데이터 라이선스는 미확인이라 받지 않았다.
- 라켓 키포인트 기록: tools/model-keypoints.mjs → motion-lab/model/keypoints/<id>.csv (+ 오버헤드 _real.csv), summary.json.
  - 2 ms 간격으로 Grip·Tip·StringCentre·RimL·RimR(코트 축 X 오른쪽, Y 네트, Z 위)와 면 법선, 샤프트 축 면 회전을 기록한다.
  - 출처 표시: 클리어·스매시 실측 구간은 chart_compared, 나머지는 authored.
  - 실험실 표시 창에 "면 회전(샤프트 축)"을 추가했다.
- 상태: 게임 미적용, 커밋·배포 없음.

### 2026-11-29 몸통 시간차 가속 + 어깨 앞으로 + MultiSense 타구 라벨 비교 (Claude, 게임 미적용)
- 몸통 시간차(사용자 지시: 골반 → 팔꿈치 → 가슴 → 손 순서로 시간차를 두고 빨라지게):
  - spec-motion.js에 LEADS {hips .094 s, chest .03 s, elbow 0, arm 0}과 partClock/realClock/bodyLeads를 추가했다. 부위별 시계가 급가속 최고점을 앞당기고, 드롭·임팩트·팔로스루에서 다시 맞춘다.
  - 팔·팔꿈치 리드는 넣지 않았다. 넣으면 임팩트 보정이 30 cm까지 커지고 손이 타점 직전에 느려졌다.
- 어깨 앞으로(사용자 지시): 스펙 키에 R_SHOULDER protraction_m/elevation_m을 두고, 솔버가 쇄골로 어깨 관절을 가슴 앞·위로 옮긴다.
  - 포핸드: 준비 완성 −2 cm → 스위칭 +4/+3 cm → 드롭 +6/+5 → 팔꿈치선 +7/+5 → 손목선·임팩트 +8/+4 → 팔로스루 +7/+2 → 복귀 0.
  - 백핸드: 준비 +5 cm, 팔꿈치선~임팩트 +3~4 cm, 위로 +5 cm.
- MultiSense 타구 라벨: annotations-expert.json(전문가 라벨, sound Good)을 motion-lab/model/reference/multisense-annotations-expert.json에 두고, multisense_timing.py에 ANNOTATIONS= 모드를 추가했다 → reference/multisense-labelled.json (by_type).
  - 데이터셋에 있는 타구 종류: Forehand Clear, Backhand Driving 두 가지뿐이다. 스매시 라벨은 없다.
  - Sub09+Sub14 (369회). 손 속도 최고점 기준 중앙값:
    - 포핸드 클리어 220회: 골반 −94 ms · 가슴 −15 ms · 팔꿈치 −47 ms, 팔꿈치 각 133°, 손 12.2 m/s.
    - 백핸드 드라이브 149회: 골반 −32 · 가슴 −79 · 팔꿈치 −96 ms, 팔꿈치 각 97°, 손 6.0 m/s.
  - 모델(포핸드 클리어, 실측 속도 타이밍): 골반 −79 · 가슴 0 · 팔꿈치 +38 ms, 팔꿈치 각 150°.
  - 팔꿈치 차이는 설계 때문이다: 팔꿈치 → 손목 → 헤드가 차례로 수직선에 도착해 멈춘다.
  - 실험실 비교 표(model-lab.js)가 by_type을 읽는다. backhand_drive_rh 페이지에는 백핸드 드라이브 표가 나온다.
  - Sub11·Sub19·Sub20·Sub24 내려받기가 진행 중이다(배경 작업). 끝나면 같은 명령으로 다시 집계한다.
- 검증: node tools/model-check.mjs 전체 — 19개 동작 스펙 문제 0, 임팩트 ≤0.3 cm, 관통 0.
  - 실측 속도 타이밍: 클리어 2.16/0.65 m · 27 m/s (실측 2.22/0.69 m, 35 m/s); 스매시 2.48/0.96 m · 27.1 m/s (실측 2.07/0.80 m, 45 m/s).
  - 타점 끝 속도가 39 → 27 m/s로 떨어졌다(설계 변경의 영향).
- 다음 한 단계: 6명 데이터로 재집계. 팔 라인을 수직선에서 멈추지 않고 앞으로 쓸어 팔꿈치가 먼저 나가게 할지는 사용자 결정 대기.
- 상태: 게임 미적용, 커밋·배포 없음. writer Claude (player/motion 실험실 파일).

### 2026-11-29 포핸드 오버헤드 스윙 재설계: 어깨 먼저 → 팔꿈치 얼굴 옆, 라켓 오른쪽 고리, 실제 속도, 팔 라인 멈춤 없이 전진 (Claude, 게임 미적용)
- 사용자 지시:
  - 스윙 시작 때 어깨를 쓰면서 몸을 정면으로 되돌린다(어깨 먼저, 그다음 팔꿈치).
  - 팔꿈치는 옆에서 대각선 위·앞으로 올라와 얼굴 옆(이미지 5의 동그라미)까지 온다.
  - 손목·라켓은 머리 가까이 일직선으로 돌지 말고 더 오른쪽에서 돈다.
  - 백스윙~임팩트·팔로스루 속도가 느리다.
  - 제안 채택: 팔 라인이 수직선에서 멈추지 않고 앞으로 쓸고 지나간다.
- tools/overhead-design.mjs forehandOverhead (이전 판: .cache/char/overhead-design.before-elbowlead.mjs):
  - 키 시간(전체 1.5 s): 준비 완성 0.32 → 스위칭 0.385 → 드롭 0.45 → ①팔꿈치 얼굴 옆 0.485 → ②전완 채찍 0.505 → ③임팩트 0.525 → 팔로스루 0.56 → 내림 0.64 → 돌아 올림 0.8 → 복귀 1.
  - 준비 완성 → 임팩트 0.31 s, 드롭 → 임팩트 0.11 s.
  - 몸통 방향(가슴/골반): 95/90 → 82/72 → 60/46 → 40/30 → 28/28 → 18/22 → 10/14. 어깨 앞으로 내밀기: 스위칭 +5 cm부터.
  - 팔은 키별 가슴 기준으로 지정했다. 팔꿈치: 옆 → [.85,.45,.27] → [.6,.7,.38] → 얼굴 옆 [.05,.7,.71].
  - 라켓은 오른쪽 어깨 바깥으로 고리를 그린다: 뒤 → 아래·오른쪽 → 오른쪽 → 위.
  - 팔꿈치 내각: 스위칭 94°, 드롭 76°, 얼굴 옆 68°.
  - 임팩트: 상완 [0,.99,.12], 전완 10° 앞(169°). 완전히 펴서 잠그면 팔꿈치 속도가 튀었다.
  - 팔로스루: 상완은 16°만 더 가서 먼저 느려지고, 전완·라켓이 이어 간다(라켓 +55°).
- spec-motion.js: REAL {base 1, boost 1.6, 0.01/0.01 u}. 키 자체가 실제 속도라서 다시 맞추니 급가속만 남았다(.cache/char/t55.mjs). partClock도 REAL을 쓴다. model-spec-fix.mjs 포핸드 duration 1.8 → 1.5 s.
- 모델 실험실: "실측 속도 타이밍" 기본 켜짐. 백핸드 드라이브 설명 문구를 데이터에서 만들게 했다.
- MultiSense 라벨 6명(Sub09·11·14·19·20·24):
  - 포핸드 클리어 830회: 골반 −127 · 가슴 −16 · 팔꿈치 −62 ms, 팔꿈치 각 141°, 손 8.7 m/s.
  - 백핸드 드라이브 741회: 골반 −111 · 가슴 −109 · 팔꿈치 0 ms(편차 큼), 122°, 손 4.0 m/s.
- 결과(포핸드 클리어, 실측 속도 타이밍):
  - 몸통 순서: 골반 −54 · 팔꿈치 −42 · 가슴 +8 ms → 손. 이전 −79 / +38 / 0. 순서가 골반 → 팔꿈치 → 가슴 → 손이 되었다.
  - 속도 최고점(타점 기준): 팔꿈치 6.6 m/s −79 ms → 손목 11.3 m/s −38 ms → 라켓 끝 38 m/s −4 ms.
  - 라켓 끝: 클리어 2.19/0.74 m · 30.9 m/s (실측 2.22/0.69 m · 35); 스매시 2.52/1.04 m · 37.8 m/s (실측 2.07/0.80 · 45). 이전 27 m/s.
- 검증:
  - node tools/model-check.mjs 전체: 19개 동작 스펙 문제 0, 임팩트 ≤0.3 cm, 관통 0.
  - model-keypoints.mjs 재생성.
  - 실험실 브라우저 오류 0. 정면·옆·뒤 렌더 확인.
- 남은 점:
  - 드롭 바닥에서 라켓 끝이 잠깐 느려진다(−100 ms 약 8 m/s, 라켓 지연 구간).
  - 백핸드 오버헤드는 이전 타이밍(1.6 s) 그대로다.
- 상태: 게임 미적용, 커밋·배포 없음. writer Claude.

### 2026-11-29 백핸드 오버헤드 실제 속도 + 포핸드 오른발 스텝 스루 (Claude, 게임 미적용)
- 사용자 지시:
  - 백핸드 오버헤드도 같은 방식으로 빠르게.
  - 포핸드 스윙 중 오른발이 앞으로 와서, 임팩트 때 왼발과 나란하고, 팔로스루에서 앞으로 나온다.
- 백핸드(tools/overhead-design.mjs backhandOverhead, model-spec-fix.mjs 1.6 → 1.4 s):
  - 키 시간: 회전 0.15 → 준비 0.34 → ①팔꿈치 0.42 → ②손목 0.46 → ③임팩트 0.495 → 팔로스루 0.55 → 되돌기 0.74 → 복귀 1. 준비 → 임팩트 0.21 s.
  - 팔이 수직선에서 멈추지 않는다: 상완 [0,.94,-.34] → [0,.99,-.1] → [0,.995,.1] → [0,.93,.37], 전완 아래 → [-.25,.55,-.8] → 거의 수직 → 앞.
  - 이전에는 손목이 24 m/s로 튀고 임팩트 직전에 멈췄다. 이제 팔꿈치 최고 속도 −138 ms → 손목 −13 ms → 라켓 끝 50 m/s(임팩트 41 m/s).
  - realTiming: 드롭 키가 없는 백핸드는 급가속을 0.4배로 줄였다(×1.24).
- 포핸드 다리 (클리어·스매시·드롭·커트):
  - 드롭에서 오른 무릎을 펴며 민다(12°). ①팔꿈치에서 오른발이 뜨고(뒤 0.06), 임팩트에서 왼발과 나란하다(오른발 z 0.20, 왼발 0.24).
  - 팔로스루에서 앞으로 나와(0.44) 내림에서 앞에 착지한다(0.59, 체중 오른발).
  - 이어서 오른발이 밀어 돌아 딛고(recover_step 0.9, 새 키 '되돌아 딛기'), 복귀 때 왼발이 옆으로 들어온다.
  - 체중을 스윙 전체에 나눠 옮긴다: 왼발 비중 0.35 → 0.5 → 0.65 → 0.7 → 0.75 → 0.8.
- spec-motion.js (설계된 스윙 swing_design만 해당):
  - 발 step(): 두 키에서 모두 디딘 발은 위치가 같으면 고정, 다르면 들었다 놓는다. 어느 발을 들지는 키 구간마다 한 번 정한다(덜 실린 발, 둘 다 15 cm 이상 움직이면 둘 다).
  - 골반: 두 발 슬라이드를 끄고 높이만 맞춘다. 디딘 정도(발 높이·체중)로 가중한다.
  - 이전에는 발이 떨어질 때 골반이 14~22 cm 튀고, 회복에서 두 발이 함께 떠서 골반이 10 cm 솟았다. 둘 다 고쳤다.
- 결과: 루프 전체 프레임 간 최대 속도는 골반 2.6 m/s, 오른발 7.1 m/s(스텝 스루), 머리 3.6 m/s(포핸드)이고 튐 없음.
  - 포핸드 클리어: 골반 −54 · 팔꿈치 −38 · 가슴 +4 ms → 손. 라켓 끝 2.23/0.75 m · 31.6 m/s.
  - 스매시: 2.56/1.05 m · 38.3 m/s.
- 검증:
  - node tools/model-check.mjs 전체: 19개 동작 스펙 문제 0, 임팩트 ≤0.3 cm, 발 미달 ≤0.2 cm(백핸드), 관통 0.
  - model-keypoints.mjs 재생성. 옆면 렌더 확인.
- 실험실 서버가 꺼져 있어 다시 띄웠다(node tools/pose-lab-server.mjs, 새 pid 24796).
- 상태: 게임 미적용, 커밋·배포 없음. writer Claude.

### 2026-11-29 공유 대화 기반 오버헤드 360° 참고 자료 및 제작 프롬프트 (Codex)
- Gemini 공유 본문의 포핸드 ①~⑤·별도 복귀·백핸드 관통 요청을 확인하고 BWF 백핸드 교본, King의 점프 스매시 이벤트, 상지 3종 비교 및 국내 백핸드 연구를 대조했다. 산출물은 docs/racket-head/overhead-prompt.md, overhead-360.html, overhead-3d.json, overhead-views.png, overhead-360-kit.zip이다.
- MultiSenseBadminton CC0 Sub14 포핸드 클리어 96·39·128번 원 HDF5에서 타구당 114프레임, 21관절 XYZ와 로컬 wxyz를 추출했다. 별도 실험에서 추출한 끝점 2개 클립을 독립된 좌표계로 제공한다. 골반 기준 손목 속도 정점과 연구 도표의 Impact선을 분리했다.
- 검증은 원본 quaternion 부모 누적과 local/global position 대조(센서 채널 수치 일관성), 수치 유한성·회전 단위 길이·시간 증가 검사, ego-browser에서 네 시점 렌더 구별 및 좌표 불변·5개 기록 선택·프레임 이동·재생 확인, PNG 육안·ZIP CRC 검사로 수행했다. 공개 자료에서 전 종목별 동기화된 전신·라켓면·콕 6자유도 기록은 확보하지 못했다. 후속 제작 단계는 담당 AI가 원문과 모션 자료를 참조해 별도 리그에서 구현하는 것이다. writer Codex, 이번 요청은 문서·데이터·관찰용 뷰어까지.

### 2026-11-29 라켓 면(그립) 디테일 · 결대로 올리는 복귀 · 백핸드 오른발 스텝 (Claude, 게임 미적용)
- 사용자 지시(이미지 11장):
  - 준비 자세에서 임팩트면은 안쪽이다(이전에는 바깥쪽).
  - 회전·당김에서 라켓이 날로 서 있으니 45°로 연다.
  - 준비 단계에서 지금의 파란 면 쪽이 임팩트면이다. 임팩트로 가는 비틀림 방향을 반대로 한다.
  - 내림 뒤에 왼쪽으로 돌아 올리지 말고, 스윙한 결대로 들어 올리며 복귀한다.
  - 백핸드에도 오른발 스텝을 넣는다.
- tools/overhead-design.mjs:
  - key()에 roll(샤프트 축 면 회전, slice와 같은 방식)을 추가했다. turnLike(벡터를 방향 회전과 같이 돌림) 도우미도 추가했다.
  - READY 면 [1,0,0] → [-1,0,0] (임팩트면 안쪽). 포핸드·백핸드 공통 준비 자세다.
  - 포핸드 roll: 회전·당김 135(반대 면에서 45° 열림), 준비 완성·스위칭·드롭 180, ①팔꿈치 −140, ②채찍 −85, 임팩트 0.
  - 면 비틀림 측정(.cache/char/t62.mjs, 키 구간 누적):
    - 이전: 드롭 → 임팩트 +85° (+30/+40/+15).
    - 이번: 회전·당김부터 임팩트까지 한 방향 −26/−44/−45/−55/−24/−45/−16. 임팩트로 들어가며 −85°(반대 방향), 역회전 없음, 프레임당 최대 9°.
  - 포핸드 복귀: 'sweep'(왼쪽 고리)을 'lift_back' 0.78로 바꿨다. 라켓이 내려간 평면 그대로 몸 앞에서 다시 올라오고, 면도 같은 회전으로 돈다. 이어서 되돌아 딛기 0.9 → 준비.
  - 백핸드 발: 회전·준비에서 오른발 [-.22,-.22] → ①팔꿈치에서 뜨고 → ③임팩트에 [-.3,-.38]에 착지 → 팔로스루 → 되돌기에서 밀어 뜨고 → 되돌아 딛기(0.87, 새 키) → 준비.
  - 체중은 왼발 비중 0.5 → 0.6 → 0.85 → 0.7 → 0.55 → 0.4 → 0.9 → 0.3 순으로 옮긴다.
- 이번 작업 중 고친 내 실수: 백핸드 발 줄 끝에 단 주석이 같은 줄의 armWorld: true를 주석 처리했다. 그 결과 ①팔꿈치 라켓이 가슴 기준 방향으로 바뀌어 몸통을 지나갔다(보정 회전 최대 1.8 rad). 주석을 키 위 줄로 옮겼다.
- spec-motion.js: pose(..., {noClear: true})를 추가했다(보정 전 겹침 확인용, 디버그).
- model-lab.js 키 이름: lift_back '결대로 올림'.
- 결과:
  - 오버헤드 8종 루프 최대 속도: 골반 2.6 m/s, 머리 3.6/2.6 m/s, 오른발 7.1/7.5 m/s(스텝). 튐 없음.
  - 포핸드 클리어: 라켓 끝 2.23/0.76 m · 31.9 m/s, 골반 −54 · 팔꿈치 −38 · 가슴 +4 ms.
- 검증:
  - node tools/model-check.mjs 전체: 19개 동작 스펙 문제 0, 임팩트 ≤0.3 cm, 발 미달 0, 관통 0, 몸 회피 보정 0/121 프레임.
  - model-keypoints.mjs 재생성.
  - 실험실 렌더(3/4·위·옆, 백핸드 옆) 확인, 브라우저 오류 0.
- 확인 필요: 회전·당김에서 45°를 어느 쪽으로 열지(지금 135, 반대는 225), ①팔꿈치 면 각도(−140)가 사용자가 말한 "각도가 많다"를 충분히 줄였는지.
- 상태: 게임 미적용, 커밋·배포 없음. writer Claude.

### 오버헤드 360° 기준 선수 모델 구현 인계 (Codex → Claude)
- 사용자 선택에 따라 현재 360° 뷰어를 모델 모션의 기준으로 채택. docs/racket-head/overhead-prompt.md에 96번 리타기팅, 최근 그립·복귀·오른발 기준, 8종 검증 및 수정 전후 다각도 렌더 요구사항을 반영했다. overhead-360-kit.zip의 다섯 항목 CRC와 내부 프롬프트 일치를 검사했다.
- 모델 writer는 Create badminton player 3d의 기존 Claude 세션 edff7f88-25ea-4d7e-9ef1-787c854520c0. 구현·검증 인계 메시지 msg_0f2f5f82375b 전달 확인. 이번 Codex 작업에서 선수 모델은 편집하지 않았다. 다음 단계는 Claude의 모델 수정과 결과 보고다. 45° 방향·팔꿈치 면각은 기존 미확정 상태를 유지한다.

### 2026-11-29 360° 기준 실측 재현 (Codex 인계 msg_0f2f5f82375b, docs/racket-head/overhead-prompt.md «Claude 작업 인계») (Claude, 게임 미적용)
- 범위: 사용자가 승인한 설계 오버헤드 8종(면 방향·결대로 복귀·백핸드 오른발 스텝)은 그대로 두었다. Sub14 포핸드 클리어 96·39·128번을 별도 실험실 동작으로 재현했다(실측 재현 그룹).
  - 설계 클립을 실측 기반으로 바꿀지는 사용자 결정 사항이다(미결).
- 새 도구:
  - tools/mocap-to-spec.mjs → motion-lab/model/spec/forehand_clear_rh_mocap{96,39,128}.json
    - 114프레임 60 Hz를 키 하나씩, 실제 시각으로 옮긴다.
    - 체격은 다리 길이로 한 번만 보정했다(0.979~0.982). 프레임별 재정렬은 없다.
    - 축: 기록 +X 오른쪽, +Y 위, +Z 뒤 → 스펙 z = −Z. 바닥 = 최저 발목 − 발목 높이.
    - 측정값: 골반 경로·고관절선·어깨선·목·머리·양팔 분절 방향·무릎각·발 접지(높이 2.5 cm, 속도 0.4 m/s 기준).
    - 추정값: 라켓, 콕 접촉.
  - tools/mocap-compare.mjs → motion-lab/model/reference/mocap-compare.json. 원자료 vs 재현 메시 vs 설계 클리어. 각자의 골반 기준 손목 최고속을 0 ms로 둔다.
- 회전 규약 확인: 전완 분절 자신의 프레임에서 본 팔꿈치→손목 방향이 1.9~2.9° 안에서 일정하다(위치와 쿼터니언 일치).
- 라켓 추정:
  - 손 분절 회전 + 고정 그립 오프셋은 기각했다. 타구마다 오프셋이 다르고, 헤드가 뒤로 내려가지 않으며, 접촉 후 33 ms에 72~91° 돈다.
  - 대신 설계 클리어의 "라켓 ↔ 팔(전완축 + 팔꿈치 평면)" 관계를 쓴다. 위상은 팔꿈치각으로 맞췄다: 78°(King 라켓 최저 74±10°) ↔ 설계 드롭, 120°(전환점 121±11°) ↔ 설계 채찍, 접촉 ↔ 임팩트.
  - 그래서 사용자 면 규칙이 팔 기준으로 이어진다.
- 콕 접촉(추정, 시간 원점과 별개): 손목 최고점 기준으로 96번 0 ms, 39번 +17 ms, 128번 +33 ms.
- 비교(−300~+150 ms 최대 차이; 손목 높이 · 팔꿈치 내각 · 골반–어깨 상대회전):

  | 타구 | 재현 | 설계 클리어 |
  |---|---|---|
  | 96 | 3.8 cm @150 · −9.7° @0 · 2.8° @−117 | 38 cm · 62° · 15° |
  | 39 | −4.3 cm · 8.2° · 3.4° | 22 cm · 62° · −11° |
  | 128 | −5.2 cm · 8.3° · 3.0° | 29 cm · 71° · −25° |

  - 손목 최고속: 원자료 10.56/12.89/10.22, 재현 10.66/12.62/10.00, 설계 8.98 m/s.
- 실험실(model-lab.js/index.html): 실측 재현 그룹, 원자료 골격(청록) 겹쳐보기 "실측 골격", "메시 숨김", 손목 최고속 기준 시각 표시.
  - 실측 동작은 이벤트 키만 타임라인에 표시한다. lock()/root()는 비교 렌더용이다.
- spec-motion.js:
  - source_mocap 스펙도 발 step과 골반 높이 맞춤을 쓴다. 루프 보간은 쓰지 않는다(시작 ≠ 끝).
  - label: '포핸드 클리어 · 실측 N번'.
- 검증:
  - node tools/model-check.mjs 전체 22개: 스펙 문제 0, 접촉 오차 ≤0.3 cm, 발 미달 0, 관통 0.
  - 보정 전 원시 겹침(4 ms 간격): 설계 8종 0.
    - 96번: 0, 여유 2 cm 유지로 라켓을 최대 13° 돌림.
    - 128번: 0.1 cm(왼 전완, +412 ms 감속), 21° 돌림.
  - model-keypoints.mjs 재생성.
  - 렌더 확인: 같은 카메라·배율로 원자료/수정 전/수정 후 × 후면·정면·라켓팔 측면·위. 96번은 −100/0/+100 ms, 39·128번은 0 ms. 96번 0 ms 사선 360°(45° 간격). 파일은 %TEMP%/pm/mocap/sheet*.png, rot96.png.
- 남은 차이와 한계:
  - 재현 팔꿈치는 0 ms에서 139° vs 149°다. 리그 팔 길이와 접촉 보정창(±0.12 u)이 손목을 콕 쪽으로 끌기 때문이다.
  - 무릎은 실측과 최대 13° 차이 난다.
  - 실측 클립은 시작·끝 자세가 달라 반복 재생 경계에서 튄다(루프용 아님).
  - 백핸드·스매시·드롭·커트는 전신 실측이 없어 설계(제작 추정)를 유지한다.
  - 회전·당김 45° 방향과 팔꿈치 선행 면각은 아직 사용자 확인 전이다.
- 상태: 게임 미적용, 커밋·배포 없음. writer Claude. 설계 클립의 실측 전환은 제안 단계(사용자 승인 대기).

### 2026-11-29 오버헤드 실측 기반 재제작 + 회전·당김 면 180° (Claude, 게임 미적용, 사용자 승인: "실측 기준으로 설계 8종 다시 만들어줘")
- 면(사용자 지시): 회전·당김에서 파란 면이 빨간 면 자리로, 한 방향 180° 회전.
  - roll: 회전·당김 75, 준비 완성 −55, 스위칭 −72 (이전 135/180/180).
  - 누적 비틀림(t1 기준): 회전·당김 +99 → 준비 완성 +189 → 스위칭 +208 → 드롭 +215 → 임팩트 +122.
  - 이전에는 +40 뒤 −85로 거꾸로 돌았다. 지금은 백스윙 회외(+) 뒤 전방 회내(−93°)다.
  - 회전 방향(시계)은 렌더(A.png)로 사용자 확인 필요.
- 재제작(tools/overhead-mocap-build.mjs, 포핸드 클리어·스매시·드롭·커트):
  - 구성: 설계 준비·회전·당김 → Sub14 96번 실측 −700~+600 ms 매 프레임(실제 시각) → 설계 결대로 올림·되돌아 딛기·준비. 전체 2.32 s 루프, 타점 1.12 s.
  - 기록은 한 번만 +71° 돌리고 한 번만 이동했다(초기 축이 코트와 다름). 이렇게 하면 준비가 측면 88°, 타점 가슴이 9°가 된다.
  - 실측 발: 오른발이 +33 ms에 뜨고 +170 ms쯤 왼발을 지나 +433 ms에 13 cm 앞에 착지한다(스텝 스루). 사용자 지정(임팩트 때 나란히)보다 늦다.
  - 라켓: 기술별 설계 라켓을 "전완축 + 가슴 좌우선" 기준 관계로, 위상(−300 ms, 팔꿈치 78°/120°, 접촉, +50/+170 ms)에 맞춰 실측 팔에 얹었다.
    - 처음에는 팔꿈치 평면 기준이었는데, 펴진 팔에서 면이 ±100° 흔들려 바꿨다. 지금은 프레임당 최대 2.9°.
    - mocap-to-spec.mjs도 같은 기준으로 바꿨다.
  - 몸은 4종 모두 같은 실측 클리어다(스매시·드롭·커트 전신 기록 없음). 면과 타점만 기술별이다.
  - 설계본(수정 전)은 motion-lab/model/spec-designed/forehand_*.json에 보관했다.
  - 파이프라인 순서: model-spec-fix → mocap-to-spec → overhead-mocap-build. model-spec-fix만 돌리면 설계본으로 돌아간다.
- 백핸드 4종: 백핸드 오버헤드 전신 실측 자료가 없어(overhead-3d.json은 포핸드 클리어만) 설계 유지(제작 추정).
- 실험실(model-lab.js):
  - 재제작 스펙은 source_mocap.built로 판별한다. 손목 최고속 기준 시각을 표시한다.
  - 실측 골격 겹쳐보기는 같은 회전·이동으로 측정 구간에서만 보인다. 설계 키 구간은 숨긴다.
  - 이벤트 라벨: 준비 / 회전·당김 / 준비 완성(−300 ms) / 라켓 최저(팔꿈치 78°) / 타점 / 감속 / 결대로 올림 / 되돌아 딛기 / 복귀.
- 결과:
  - 라켓 끝: 클리어 1.88/0.56 m · 33.5 m/s (실측 2.22/0.69 · 35), 스매시 2.28/0.97 · 45.2 m/s (실측 2.07/0.80 · 45).
  - 설계 → 실측 접합부 튐 없음: 골반 최대 2.2 m/s, 왼발 5.6 m/s(실측 디딤), 머리 2.3 m/s.
  - 실측 96 재현 vs 원자료: 손목 높이 3.8 cm · 팔꿈치 6.3° · 골반–어깨 2.8°.
- 검증:
  - node tools/model-check.mjs 전체 22개: 스펙 문제 0, 접촉 ≤0.3 cm, 발 미달 0, 관통 0.
  - 원시 겹침: 포핸드 4종 왼 전완과 0.4~0.8 cm(+400 ms 감속, 라켓이 몸 앞을 가로지를 때). 여유 2 cm 보정으로 17~26° 비킨다.
  - model-keypoints.mjs, mocap-compare.mjs 재생성. 렌더 %TEMP%/pm/rebuild/A.png(면 회전), B_±100/0.png(전·후), C.png(4종).
- 상태: 게임 미적용, 커밋·배포 없음. writer Claude.

### 2026-11-29 재제작 포핸드: 오른발 임팩트 정렬 + 면 회전을 회전·당김 전에 (Claude, 게임 미적용)
- 사용자 지시:
  - 오른발이 임팩트 때 왼발과 나란히 오게 앞당긴다.
  - 준비 → 회전·당김 가는 동안 라켓 면을 돌려, 회전·당김 시작 때 이미 돌아가 있게 한다(회전·당김에서 돌리면 느리다).
  - 그대로 실측 준비 자세(사용자 이미지 3: 머리 뒤 라켓, 해당 면)로 바로 이어진다.
- tools/overhead-design.mjs: 회전·당김 roll 75 → 14. 누적 비틀림은 회전·당김 +160 → 실측 준비 +188 → 라켓 최저 +249 → 타점 +159(회내 −90).
- tools/overhead-mocap-build.mjs:
  - 회전·당김 키 0.2 → 0.15 s, 실측 시작 0.42 → 0.32 s. 전체 2.22 s, 타점 1.02 s.
  - 오른발 스텝만 재타이밍했다.
    - 실측: 뜸 −67, 왼발 통과 +267, 착지 +417 ms.
    - 재제작: 왼발이 디딘 직후 −133 ms에 뜨고, 타점 0 ms에 나란히(앞뒤 0.00 m), +113 ms에 13 cm 앞 착지.
    - 체중은 발 높이를 따라 부드럽게 옮긴다.
  - 착지 뒤 왼발 고정. 기록 끝의 작은 왼발 들림은 설계 복귀로 대체했다.
  - 복귀 키 발은 마지막 재제작 프레임에서 가져와 바닥에 붙였다. 이전에는 원본 프레임을 써서 오른발이 2.5 cm 떠 있었다.
  - 이 과정에서 생긴 문제 두 가지를 고쳤다: 단순 시간 이동이 두 발 동시 체공을 만들었고(−233~−150 ms), 체중 전환 때 골반이 4.4 m/s로 튀었다.
- 결과:
  - 루프 최대 속도: 골반 1.9 m/s, 머리 2.0 m/s, 발 5.3 m/s. 면 비틀림 최대 2.8°/단계.
  - 라켓 끝: 클리어 1.88/0.56 m · 33.5 m/s, 스매시 2.28/0.97 · 45.3 m/s.
- 검증:
  - node tools/model-check.mjs 22개: 스펙 문제 0, 접촉 ≤0.3 cm, 발 미달 0, 관통 0.
  - 원시 겹침: 왼 전완 0.4~0.7 cm(+336 ms 감속), 16~26° 비킴.
  - keypoints, mocap-compare 재생성. 렌더 %TEMP%/pm/rebuild/F.png(발), G.png(면). 브라우저 오류 0.
- 상태: 게임 미적용, 커밋·배포 없음. writer Claude.

### 2026-11-29 백핸드 오버헤드 면 회전 앞당김 + 콤팩트 포핸드 드라이브(노 백스윙) (Claude, 게임 미적용)
- 백핸드 오버헤드(사용자: 포핸드와 같은 방식으로 면 회전 앞당김):
  - 준비 → 돌아 들어감(turn_in, 새 키 0.075, 중간 자세·작은 턴 홉) → 회전에서 면을 돌린다.
  - 회전 키 하나만으로는 +138°를 넘으면 보간이 반대로 뒤집혀 중간 키를 넣었다.
  - roll: turn_in 0, turn −43, t2 −82. 누적 비틀림은 turn_in +97 → turn +191 → 준비 +218 → ①팔꿈치 +233 → 임팩트 +111(회외 −123).
  - 이전에는 스윙 시작(준비→①팔꿈치)에 +92가 몰려 있었다.
  - 루프 튐 없음(골반 2.6 m/s), 원시 겹침 0.
- 콤팩트 포핸드 드라이브(사용자 프롬프트 "No-Backswing Compact Forehand Drive", tools/drive-design.mjs → model-spec-fix가 forehand_drive_rh에 적용, motion_variant forehand_drive_compact_rh):
  - 키: t1 전방 대기(0) → t2 미세 장전(0.30) → t3 펀치 임팩트(0.65) → 브레이크(0.78, 추가) → t4 복귀(1.0). 0.4 s.
    - 브레이크 키를 추가한 이유: 프롬프트 t4의 "타구점 바로 앞 브레이크(팔꿈치 95°)"와 "즉시 t1 복귀"를 한 키로 두면 임팩트에서 라켓이 최고속으로 거꾸로 돈다.
  - 키별 보간(spec.per_key_easing, spec-motion.js에 추가): t1→t2 easeInOutSine, t2→t3 easeInExpo, t3→브레이크 easeOutQuart, 브레이크→t4 easeInOutSine. EASE에 easeInExpo를 추가했다.
  - 오른팔은 손목 목표 + 팔꿈치 내각(85 → 85 → 125 → 95 → 85)으로 두 마디를 푼다. 적용값은 84/84/120/95/84°.
  - 요(yaw) 부호: 프롬프트는 네트 쪽(오른 골반 앞)이 +이고 실험실은 오른쪽으로 돈 것이 +다. 그래서 −5/−8/+6/0 → +5/+8/−6/0으로 옮겼다. 처음엔 그대로 넣어 헤드가 임팩트로 22 cm 뒤로 갔다.
  - 면: 대기에서 날이 앞, 면은 위·선수 쪽(안쪽) → 장전에서 조금 더 열림(+22°) → 임팩트에서 정확히 네트 방향(N = 0, 0, 1) → 브레이크 → 복귀.
  - 왼손: 왼가슴 앞(어깨보다 조금 아래). 처음엔 턱 앞이었다.
  - 타점 높이: 스펙 y 1.15(사용자 1.08~1.12). 이 모델에서 어깨 1.35, 팔꿈치 1.18이다.
- 결과(model-check, t70/t71):
  - 라켓 끝 이동 폭: 좌우 0.08 · 앞뒤 0.25 · 높이 0.13 m. 이전 드라이브는 0.61/0.53/0.37이라 앞뒤·좌우 절반 이하.
  - t2→t3 헤드 전진 0.21 m. 최고 끝 속도 9.1 m/s(임팩트 직전). 이동이 짧아 느리다.
  - 원시 겹침 0.
- 검증:
  - 파이프라인 전체(model-spec-fix → mocap-to-spec → overhead-mocap-build) 재실행. 재제작 포핸드 오버헤드는 유지된다.
  - model-check 22개: 스펙 문제 0, 접촉 ≤0.3 cm, 발 미달 0, 관통 0.
  - keypoints 재생성. 렌더 %TEMP%/pm/drive/drive.png(키 5 × 정면·라켓팔 측면·위·사선).
- 다음: 사용자가 포핸드 드라이브를 동작별로 컨펌한다(승인 대기). 백핸드 드라이브는 그 뒤에 한다.
- 상태: 게임 미적용, 커밋·배포 없음. writer Claude.

### 2026-11-29 포핸드 드라이브 수정 2: 팔꿈치 선행 (사용자 그림·사진, Claude, 게임 미적용)
- 사용자 지시(그림이 글보다 우선):
  - 준비: 팔꿈치를 어깨 높이로 당기고 라켓을 든다.
  - 스윙 시작: 팔꿈치가 수평 직선으로 먼저 앞으로 가고, 전완·손목·라켓이 뒤따른다.
  - 팔꿈치는 항상 손목보다 아래에 있고, 최대 145°다.
  - 그림: 정면(어깨–팔꿈치 수평, 손목·라켓 위로), 오른쪽 측면 준비(팔꿈치 어깨 뒤 같은 높이), 오른쪽 측면 스윙(팔꿈치 앞, 손목·라켓 뒤·위).
- tools/drive-design.mjs 수정 2 (이전 판: .cache/char/drive-design.v1.mjs):
  - t1 준비: 상완 수평 옆·약간 뒤 [.9, 0, −.42], 전완 위 [.35, .78, .52], 라켓 위. 팔꿈치 95°.
  - t2(0.42) 팔꿈치 앞 [.55, −.03, .83], 전완·라켓은 뒤·위로 처진다. 팔꿈치 61°.
  - t3(0.65) 임팩트: 팔이 앞, 팔꿈치 139°(최대 145), 라켓 약 28° 위, 면은 네트 정면, 줄 면 높이 리그 1.75(머리 1.64 · 어깨 1.43).
  - 브레이크(0.78) → t4 = 준비.
  - 보간: t1→t2, t2→t3 easeInQuad(easeInExpo는 라켓이 약 1 m 원호를 돌아 끝 속도 80 m/s가 나왔다), t3→브레이크 easeOutQuart, 브레이크→t4 easeInOutSine. 0.4 s.
- 결과:
  - 팔꿈치는 주기 내내 손목보다 아래(최소 10.7 cm, 임팩트). 팔꿈치 최대 139°.
  - 라켓 끝 최고 34 m/s(임팩트 직후).
  - 면 비틀림: t2 +24 → t3 −75 → 브레이크 −105 → 복귀, 단계당 최대 0.8°.
  - 원시 겹침 0.
  - 콤팩트 프롬프트(라켓 끝 이동 폭 절반 이하)와 달리 라켓이 뒤따르는 원호가 커졌다(그림 우선).
- 검증:
  - 파이프라인 재실행(재제작 오버헤드 유지).
  - model-check 22개 통과, keypoints 재생성. 렌더 %TEMP%/pm/drive/drive2.png.
- 상태: 사용자 컨펌 대기. 게임 미적용, 커밋·배포 없음. writer Claude.

### 2026-11-29 포핸드 드라이브 수정 3: 준비 자세에서 시작, 들 때 임팩트면 정면 (Claude, 게임 미적용)
- 사용자 지시:
  - 항상 준비 자세가 시작이고, 준비에서 드라이브 준비 자세(팔꿈치 어깨 높이로 당김, 라켓 듦)로 가는 움직임이 있어야 한다.
  - 라켓을 들 때 임팩트면이 정면을 보게 하고, 그대로 끌고 와서 친다. 이전에는 파란 면이 정면이다가 칠 때 급히 빨간 면으로 바뀌었다.
- tools/drive-design.mjs 수정 3 (이전 판: .cache/char/drive-design.v2.mjs):
  - 순서: t1 공통 준비(overhead-design READY, export 추가) → 들기 0.36(면 정면) → t2 팔꿈치 선행 0.53(면 정면 유지, 처진 라켓만큼 위로 기욺) → t3 임팩트 0.66 → 브레이크 0.73 → t4 준비. 0.7 s.
  - 키 라벨: 준비 / 들기 (면 정면) / 팔꿈치 선행 / 임팩트 / 브레이크 / 준비.
  - model-lab.js keyName이 키의 event 라벨을 먼저 쓰도록 바꿨다.
- 결과:
  - 면 비틀림: 들기에서 −94°(준비의 안쪽 면 → 정면) → 팔꿈치 선행 +11 → 임팩트 −24 → 브레이크 → 복귀. 임팩트 직전 급회전 없음, 단계당 최대 0.5°.
  - 팔꿈치는 주기 내내 손목보다 아래(최소 10.3 cm, 준비 자세). 팔꿈치 최대 139°.
  - 줄 면 높이 리그 1.75(머리 높이), 라켓 끝 최고 35 m/s, 원시 겹침 0.
- 검증:
  - 파이프라인 재실행. model-check 22개 통과, keypoints 재생성.
  - 렌더 %TEMP%/pm/drive/drive3.png(정면에서 들어 올리는 중부터 빨간 면이 보임).
- 상태: 사용자 컨펌 대기. 게임 미적용, 커밋·배포 없음. writer Claude.

### 2026-11-29 포핸드 드라이브 수정 4: 안으로 굽은 모양, 브레이크에서 라켓 수평 (Claude, 게임 미적용)
- 사용자 지시(그림):
  - 정면에서 어깨–팔꿈치–손목–라켓이 안으로 굽은 모양이어야 하고, 라켓은 손목보다 바깥이 아니라 안쪽에 있어야 한다.
  - 브레이크에서 라켓이 수평(어깨 높이 앞)이 된 뒤 준비 자세로 돌아온다.
- tools/drive-design.mjs 수정 4 (이전 판: .cache/char/drive-design.v3.mjs):
  - 라켓: 들기 [−.3, .9, .3], 팔꿈치 선행 [−.3, .65, −.7] (안쪽 기울기).
  - 임팩트: 손목은 가슴 높이 앞, 라켓은 선 채로 손목 안쪽 [−.15, .9, .41], 면은 네트(약간 아래로 기욺). 팔꿈치 117~120°.
  - 브레이크(0.66 → 0.78): 라켓이 앞·아래로 내려와 어깨 높이 수평으로 네트를 가리키고, 친 면은 아래를 본다. 팔꿈치 140°.
  - 보간: t3 → 브레이크 easeOutCubic. easeOutQuart로는 49 ms 만에 내려와 끝 속도 65 m/s가 나왔다.
- 결과:
  - 라켓 끝은 모든 스윙 키에서 손목보다 안쪽이다. 브레이크에서 끝 y = 손목 y = 리그 1.46(어깨 높이), 네트 방향.
  - 팔꿈치는 늘 손목보다 아래(최소 4.3 cm, 임팩트), 최대 141°.
  - 면 비틀림 단계당 최대 0.2°. 라켓 끝 최고 28 m/s.
  - 줄 면 높이 리그 1.80(정수리 부근). 라켓이 서고 팔꿈치가 손목보다 아래라는 조건 때문에 더 낮추기 어렵다(미결, 사용자 확인).
  - 원시 겹침 0.
- 검증: 파이프라인 재실행. model-check 22개 통과, keypoints 재생성. 렌더 %TEMP%/pm/drive/drive4.png.
- 상태: 사용자 컨펌 대기. 게임 미적용, 커밋·배포 없음. writer Claude.

### 2026-11-29 포핸드 드라이브 승인 · 포핸드 커트 = 드라이브 자세 · 포핸드 헤어핀 (Claude, 게임 미적용)
- 포핸드 드라이브: 사용자 승인("오케이 이 자세로").
  - 규칙(게임 적용 때): 콕이 낮으면 자세(무릎)나 팔꿈치를 낮춰 높이를 맞추고, 스윙 결은 그대로 둔다. 실험실 클립 자체는 바꾸지 않았다.
- 포핸드 커트(사용자: 드라이브 자세와 똑같고 파워 차이일 뿐):
  - drive-design.mjs forehandDriveCompact({power}) 추가. 들기→팔꿈치 선행→임팩트→브레이크 구간이 1/power만큼 길어진다(K.duration_s).
  - forehand_cut_rh = power 0.55 (0.94 s, 라켓 끝 15.4 m/s; 드라이브 0.7 s, 28.3 m/s). 자세는 같다.
  - 이전 오버헤드 커트는 보관했다: motion-lab/model/spec-archive/forehand_cut_rh.overhead-mocap.json, .overhead-designed.json.
  - model-spec-fix 오버헤드 대상에서 포핸드 커트를 빼고, overhead-mocap-build SHOTS = clear, smash, drop. 백핸드 커트는 오버헤드 그대로다.
- 포핸드 헤어핀(사용자 사진, tools/net-design.mjs, per_key_easing, 1.3 s):
  - 키: 준비 → 라켓 듦·스텝(0.18, 머리 옆으로 라켓, 오른발 출발) → 런지 뻗기(0.40) → 헤어핀 터치(0.55) → 살짝 밀기(0.63) → 밀어 복귀(0.82) → 준비.
  - 터치: 오른발 런지(보폭 0.6 m, 앞무릎 73° · 뒷무릎 18°), 팔이 앞·위로 뻗는다(팔꿈치 166°). 라켓은 수평으로 네트를 가리키고, 면은 위(약간 앞).
  - 줄 면 높이 리그 1.50(네트 테이프 1.52 부근), 1.66 m 앞. 왼팔은 뒤로 균형.
  - 고친 점:
    - 런지 키에서 골반이 8.7 m/s로 튀었다. 런지 키까지 골반을 절반 옮기고 easeOutQuad로 바꿔 3.0 m/s.
    - 보폭 0.8 m에 앞무릎 70°는 기하상 불가능해 뒷다리가 펴지고 발이 0.5 cm 모자랐다. 보폭을 0.6 m로 줄였다.
  - spec-motion.js: per_key_easing 스펙도 발 step·골반 높이 맞춤을 쓴다.
- 결과: 면 비틀림 단계당 최대 0.4°, 원시 겹침 0(헤어핀·커트).
- 검증:
  - 파이프라인 재실행. model-check 22개: 스펙 문제 0, 접촉 ≤0.3 cm, 발 미달 0, 관통 0.
  - keypoints 재생성. 렌더 %TEMP%/pm/net/hairpin.png.
- 상태: 커트·헤어핀 사용자 컨펌 대기. 게임 미적용, 커밋·배포 없음. writer Claude.

### 2026-11-29 · 수비·언더·헤어핀·드라이브 포·백 관절 8종 (GPT)
- 기준선은 사용자가 승인한 오버헤드 360° 관절 뷰어. 기존 오버헤드/Claude 선수 리그와 독립된 레퍼런스다. 수비는 짧은 스매시를 받아낸 블록, 언더는 리프트로 선정했다.
- 경기 주석과 BST 17관절 추정을 연결한 별도 실제 타구 7개, MultiSenseBadminton 전문가 Sub14 백핸드 드라이브 140번(전신 센서 21관절) 1개. 자료 식별자, 원영상 시각, 좌표 기준과 접촉/깊이/회전 제한은 eight-strokes.md에 기록했다.
- 생성 파일은 docs/racket-head/eight-strokes-360.html, eight-strokes.json, eight-strokes-bvh.zip, eight-strokes-preview.png, eight-strokes.md, eight-strokes-kit.zip. 같은 디렉터리의 기존 오버헤드 파일에는 변경 없음.
- 검증은 Blender 4.5.9 LTS 실제 BVH 가져오기 8/8, 각 액션 전체 프레임 유한 행렬/오른손목 이동, FK 관절 위치와 JSON 차이 평균 0.66~1.72 cm(클립별), 단일 최대 6.77 cm. ego-browser에서 8개 동작, 4시점, 속도/재생/정지, 한 프레임 이동, 추적점, JSON 저장, 반복 해제 시 마지막 프레임 정지를 확인했다. HTML 내장 데이터 일치, 두 ZIP 무결성, npm test 82/82 확인. 브라우저 검증 화면 .cache/low-strokes-browser.png.
- 완료 범위는 사용자가 직접 비교·재생하고 Blender로 가져올 수 있는 관절 모션이다. 게임 캐릭터 적용 및 라켓 면·콕 접촉 보정은 별도 단계다. 다음 단계는 사용자가 고른 클립을 캐릭터에 리타기팅할 때 원경기의 타점을 대조하는 것이다. writer GPT. 커밋·배포 없음.
### 2026-11-29 커트 짧은 브레이크 · 헤어핀 2가지 버전 · 실험실 서버 재시작 (Claude, 게임 미적용)
- 실험실 서버가 꺼져 있어 다시 띄웠다(node tools/pose-lab-server.mjs, pid 33228). http://127.0.0.1:5180/motion-lab/model/
- 포핸드 커트(사용자: 임팩트 지나 아주 조금 브레이크 → 바로 준비 복귀. 힘을 조절해 드라이브보다 약하게, 공이 빨리 떨어지게):
  - drive-design.mjs에 brake 옵션을 추가했다. 1이면 드라이브 마무리(라켓 수평), 작을수록 임팩트 자세에서 그 비율만큼만 가고 시간도 줄어든다.
  - 커트 = power 0.55, brake 0.25 (0.89 s).
    - 브레이크까지 라켓 끝 이동 0.16 m(드라이브 0.50 m), 임팩트 46 ms 뒤 정지 → 준비 복귀.
    - 라켓 끝 최고 14.7 m/s (드라이브 28.3).
- 포핸드 헤어핀(사용자: 준비 자세에서 라켓을 바로 앞으로 내민다. 내밀면서 스텝 / 내밀고 나서 스텝, 2가지 버전이면 좋고, 우선 먼저 내밀어 헤어핀 자세를 만든다):
  - tools/net-design.mjs forehandHairpin({mode}). 이전 판: .cache/char/net-design.v1.mjs. 머리 옆으로 라켓을 드는 단계는 뺐다.
  - forehand_hairpin_rh(먼저 내밀기, 1.4 s): 준비 → 라켓 먼저 내밀기(0.22, 서 있는 채 헤어핀 자세) → 런지(자세 유지) → 터치 → 살짝 밀기 → 밀어 복귀 → 준비.
    - 면은 내밀기에서 정해진 뒤 터치까지 그대로다(누적 86°).
  - forehand_hairpin_rh_together(내밀며 스텝, 1.2 s): 준비 → 내밀며 런지(0.32) → 터치 → 살짝 밀기 → 밀어 복귀 → 준비.
    - model-spec-fix가 추가 파일로 쓴다. 라벨 '포핸드 헤어핀 · 내밀며 스텝'(spec-motion label).
  - 두 버전 모두 터치 높이 리그 1.50, 골반 최대 2.8~2.9 m/s, 면 비틀림 단계당 최대 0.4°, 원시 겹침 0.
- 검증:
  - 파이프라인 재실행. model-check 23개(헤어핀 추가): 스펙 문제 0, 접촉 ≤0.3 cm, 발 미달 0, 관통 0.
  - keypoints 재생성. 렌더 %TEMP%/pm/net/versions.png.
- 상태: 사용자 컨펌 대기. 게임 미적용, 커밋·배포 없음. writer Claude.

### 2026-11-30 실측 8종(수비·언더·헤어핀·드라이브 포/백) 선수 모델 재현 (Codex 인계 msg_4261d9d355de, Claude, 게임 미적용)
- 원자료(읽기 전용): docs/racket-head/eight-strokes.md · eight-strokes.json · eight-strokes-360.html · eight-strokes-bvh.zip.
  - 경기 영상 BST 17관절 3D 추정 7개(59프레임, 30 fps → 60 Hz).
  - 백핸드 드라이브는 MultiSense Sub14 타구 140, 21관절 센서(74프레임).
  - 모두 오른손, 포·백은 서로 다른 실제 타구.
- 보존한 것: 기존 설계 모션, 헤어핀 두 버전, 커트 브레이크, 오버헤드 실측 재현(96·39·128 및 재제작 포핸드 오버헤드), GPT 원자료. 새 파일만 추가하고 기존 파일은 덮어쓰지 않았다(실험실 표시 코드 제외).
- 새 도구:
  - tools/strokes-to-spec.mjs → motion-lab/model/spec/clip_{block,lift,net,drive}_{fh,bh}.json.
  - tools/strokes-compare.mjs → motion-lab/model/reference/strokes-compare.json.
- 실측값(기록에서): 골반 경로, 고관절·어깨선, 목·머리, 양팔 분절 방향, 무릎각, 발 접지. 체격은 다리 길이로 한 번만 맞췄고 프레임별 재정렬은 없다.
- 발 접지:
  - 영상 추정은 한 발을 바닥에 붙인 채 그 발이 수평으로 약 1 m/s씩 흐른다. 또 한 발의 최저점이 7~15 cm 떠 있는 기록도 있다.
  - 그래서 바닥 4 cm 이내, 또는 자기 최저점 2 cm 이내(최저점이 8 cm 이하로 떠 있을 때)를 디딤으로 본다.
  - 디딘 발은 0.6 m/s 미만이면 고정하고, 그 이상이면 기록대로 미끄러진다. 미끄러짐 거리는 기록했다.
- 추정값(표시함): 손잡이·전완 비틀림·라켓 면은 대응 실험실 동작(forehand/backhand_defense, under_defense, hairpin, drive)의 라켓–팔 관계(전완축 + 가슴 좌우선)로 넣었다. 시작·0 ms·끝을 맞춘 시간 대응이다.
  - 콕 접촉은 클립 0 ms로 두되 '타점 추정 (0 ms · 주석 구간 중앙/손목 최고속, 접촉 미확인)'으로 표시했다.
  - 영상 클립의 코트 방향은 선수의 처음 정면이다(코트 보정 없음).
- 실험실(motion-lab/model/):
  - 새 그룹 '실측 8종 (영상 추정 7 · 센서 1)', 라벨 예: '수비 블록 · 포핸드 (영상)', '드라이브 · 백핸드 (센서)'.
  - '실측 골격' 겹쳐보기(청록)가 각 기록 파일을 읽는다(source_mocap.file/clip).
  - spec-motion.js label, model-lab.js 그룹·겹쳐보기 로더를 일반화했다.
- 동작별 오차(strokes-compare, 시작 골반 한 번 맞춤, 최대 |재현 − 기록|):

  | 클립 | 골반 경로 | 골반 회전 | 어깨 회전 | 손목(어깨 기준) | 손목(골반 기준) | 무릎 최대 | 디딤 미끄러짐 L/R |
  |---|---|---|---|---|---|---|---|
  | 블록 포 | 3.8 cm | 0.2° | 10.0° | 3.1 cm | 18.6 cm | 9.8° | 0.39/1.17 m |
  | 블록 백 | 1.9 | 0.2 | 7.3 | 4.3 | 15.3 | 0.7 | 0.66/0 |
  | 리프트 포 | 8.3 | 0.2 | 2.9 | 3.4 | 21.8 | 14.7 | 1.60/0.09 |
  | 리프트 백 | 9.6 | 0.2 | 11.7 | 5.6 | 17.5 | 25.0 | 1.84/0.11 |
  | 헤어핀 포 | 3.1 | 0.2 | 1.9 | 3.0 | 19.6 | 0.8 | 1.88/0 |
  | 헤어핀 백 | 8.6 | 0.2 | 2.4 | 5.8 | 14.1 | 14.0 | 1.19/0.03 |
  | 드라이브 포 | 3.4 | 0.3 | 1.1 | 5.4 | 20.0 | 8.7 | 2.04/1.03 |
  | 드라이브 백(센서) | 3.0 | 0.2 | 0.4 | 2.7 | 4.5 | 17.3 | 0/0.10 |

  - 영상 클립에서 골반 기준 팔 오차가 14~22 cm로 큰 것은 체형 차이 때문이다. 오른어깨 자체가 골반 기준 12~21 cm 차이 나고(영상 골격의 몸통 비율), 어깨 기준 팔꿈치는 2~8 cm, 손목은 3~6 cm 차이다.
- 검증:
  - node tools/model-check.mjs 전체 31개: 스펙 문제 0, 접촉 ≤0.4 cm(헤어핀 포 0.4), 발 미달 0, 관통 0.
  - npm test 82/82 통과. keypoints 재생성.
  - 브라우저 렌더 %TEMP%/pm/eight/views.png(8종 × 정면·후면·측면·위, 0 ms, 원본 골격 겹침), time.png(측면 −300/−150/0/+150/+300 ms). 브라우저 오류 0.
- 남은 한계:
  - 영상 디딤 발의 미끄러짐은 기록 그대로다(최대 2.0 m/클립).
  - 무릎 최대 25°(리프트 백)는 다리 IK·골반 높이 맞춤 때문이다.
  - 영상 몸통 비율 차이, 라켓·콕·전완 비틀림은 추정이다.
  - 클립은 루프가 아니라 반복 재생 경계에서 튄다. 영상 0 ms는 접촉이 아니다.
- 상태: 게임 미적용, 커밋·배포 없음. writer Claude.

### 2026-11-30 포핸드 드라이브 수정 5(팔꿈치 높이 유지) · 헤어핀 '내밀며 스텝'으로 확정 (Claude, 게임 미적용)
- 사용자 지시:
  - 드라이브 임팩트·팔로스루에서 팔꿈치가 내려가면 안 된다. 팔로스루까지 버티다가 팔꿈치를 내리며 준비로 복귀한다.
  - 그림: 측면에서 어깨–팔꿈치 수평, 팔꿈치를 축으로 전완·라켓이 수직 → 수평으로 돈다.
- tools/drive-design.mjs 수정 5 (이전 판: .cache/char/drive-design.v4.mjs):
  - 임팩트: 상완 수평 [.6, 0, .8](팔꿈치 어깨 높이), 전완·라켓 약 30° 위 [−.1, .5, .86] / [−.12, .55, .83], 라켓은 손목 안쪽. 줄 면 리그 1.88(머리 위), 면은 아래로 기욺.
  - 팔로스루 끝(브레이크): 상완 수평, 전완·라켓 수평 앞, 팔꿈치 134°, 친 면 아래.
  - 그 뒤 준비로 가며 팔꿈치가 내려간다.
  - 커트(같은 함수, brake 0.25)도 같은 자세 기준으로 따라간다.
- 결과:
  - 팔꿈치 − 어깨 높이: 팔꿈치 선행~팔로스루 끝(u 0.53~0.78) −1.9~+0.4 cm, 복귀 중 −5.6 → −17.5 cm.
  - 팔꿈치 최대 139°(≤145), 손목은 늘 팔꿈치보다 위(최소 3.5 cm). 라켓 끝 최고 31.5 m/s. 면 비틀림 단계당 최대 0.2°.
- 헤어핀(사용자: 내밀며 스텝으로 결정):
  - forehand_hairpin_rh = mode 'together'(1.2 s), 라벨 '포핸드 헤어핀'.
  - 먼저 내밀기 판은 motion-lab/model/spec-archive/forehand_hairpin_rh.reach-first.json으로 옮겼다.
  - forehand_hairpin_rh_together 별도 동작은 지웠다. model-spec-fix는 더 이상 쓰지 않는다.
- 검증:
  - 파이프라인 전체(model-spec-fix → mocap-to-spec → overhead-mocap-build → strokes-to-spec) 재실행.
  - model-check 30개 통과(접촉 ≤0.4 cm, 발 미달 0, 관통 0), npm test 82/82, keypoints 재생성.
  - 렌더 %TEMP%/pm/drive/drive5.png.
- 상태: 드라이브 수정 5 사용자 컨펌 대기. 헤어핀 포핸드 확정. 게임 미적용, 커밋·배포 없음. writer Claude.

### 2026-11-30 · 오른발 전진 시 왼 앞꿈치 접지와 풋워크 3종 (GPT)
- 사용자 지시에 따라 실험실 기존 세 풋워크(사이드·포핸드 런지·후방 말레이 홉)를 각각 10/8/10키로 재구성했다. 사이드는 좌우 디딤 교대와 중앙 복귀, 런지는 오른 뒤꿈치 착지→오른 무릎 감속→왼발 체중 회수, 홉은 오른발 단독 이륙→두 발 공중→오른발 재착지 및 무릎 흡수다. 세 가지 모두 시작 자세로 복귀한다. 직접 설계 동작.
- spec-motion.js에서 실물 모델의 신발 메시 밑창 형상을 기준으로 지면 접점에 맞춰 발의 방향과 발목 IK 목표를 함께 계산한다. 포핸드 헤어핀·언더 수비·수비의 오른발 전진에도 왼 앞꿈치 고정과 뒤꿈치 들기를 적용했다. 영상 추정 net/lift는 오른발의 상대 전진량·왼발 높이와 지지 비중에 따라 발 기울기만 보정한다. 영상 기록의 코트상 이동 오차는 남는다.
- motion-lab/model/index.html·model-lab.js에 발 접지 표시, 양발 지지 상태와 왼 뒤꿈치 높이, 풋워크 전용 단계 표, ?clip= 실험실 직행 링크 추가. tools/footwork-design.mjs, tools/model-spec-fix.mjs, tools/footwork-check.mjs, lab spec 6개, report.json, strokes-compare.json, keypoints, docs/images/footwork-lunge.png 갱신.
- 검증: node tools/footwork-check.mjs(6종 각 201시점, 실제 변형된 신발 메시). 런지 전진~밀어내기 구간 왼 앞꿈치 이동 <1 mm, 감속 자세 왼 무릎 25°/오른 무릎 68°. 홉 양발이 뜬 프레임과 오른발 재착지 후 무릎 굽힘 증가, 사이드 다리 비교차, 3종 준비자세 복귀 통과. node tools/model-check.mjs 30종 경고·오류 0, 발 미달/최종 관통 0. node tools/strokes-compare.mjs 및 model-keypoints.mjs 갱신, npm test 82/82. ego-browser 실제 재생, 시점·단계 이동·접지 토글 확인. 측면 확인 화면을 열어 둠.
- 담당 GPT. 사용자 승인 범위는 실험실이며 경기 코드·배포 변경 없음. 후속 검토는 사용자 체감에 따른 보폭·착지 타이밍 조정.
### 2026-11-30 드라이브·커트 연결 동작 · 헤어핀 팔꿈치 · 포핸드 언더 리프트 (Claude, 게임 미적용)
- 인계 확인: GPT 체크포인트(00:30 풋워크)가 끝난 뒤 이어받았다. 그런데 작업 중 tools/footwork-design.mjs(00:46)와 spec/original 풋워크 3종(00:44)이 다시 바뀐 것을 확인했다(내가 쓰지 않음). GPT 풋워크 작업이 진행 중으로 보여 공유 파일(spec-motion.js, model-spec-fix.mjs, model-lab.js) 추가 수정은 멈췄다.
- 드라이브·커트(사용자: 들기 → 팔꿈치 선행 → 임팩트가 중간에 걸린다):
  - 원인: 들기에서 easeInOutSine이 멈추고, 팔꿈치 선행에서 easeInQuad가 0부터 다시 출발했다.
  - spec-motion.js:
    - per_key_easing 스펙에서 시작 키가 'curve'인 구간은 관통 곡선을 쓴다(GPT authored_steps 제외는 유지).
    - spec.time_warp {from, to, c}: 경로는 그대로, 구간 안의 시간만 x + c·x²(x − 1)로 바꾼다.
  - drive-design.mjs: 준비·들기·팔꿈치 선행을 'curve'로, K.time_warp = 들기→임팩트 c 0.7(model-spec-fix가 드라이브·커트에 넣는다).
  - 결과(라켓 끝, 드라이브):
    - 이전에는 들기·팔꿈치 선행에서 완전 정지했다. 지금은 팔꿈치가 계속 움직인다(최저 약 3 m/s).
    - 라켓 끝은 임팩트로 가며 25~36 m/s까지 오르고, 임팩트 직전 감속은 없어졌다. 최고 36.5 m/s, 임팩트 34 ms 전.
    - 남은 최저점은 팔꿈치 선행에서 처진 라켓 헤드가 방향을 바꾸는 순간(2.2 m/s)이다.
- 헤어핀(사용자: 타구 타이밍에 따라 팔꿈치가 낮아도 된다): 터치 자세 상완 [.2, .45, .87] → [.2, .25, .95](조금 낮게). 터치 높이 리그 1.47.
- 포핸드 언더 리프트(사용자 그림 3장, 실측 영상 lift-FH 참고: 깊은 런지, 직선 팔 → 임팩트 후 팔꿈치 굽힘; net-design.mjs forehandUnderLift → forehand_under_defense_rh, 1.3 s):
  - 키: 준비 → 런지·팔 아래 앞(라켓 앞) → 라켓 헤드 젖힘(팔은 그대로) → 임팩트(팔·라켓 일직선, 면 위·앞) → 마무리(팔꿈치 굽힘, 전완 앞, 라켓 위) → 밀어 복귀 → 준비.
  - 준비→임팩트는 관통 곡선, 마무리는 easeOutCubic.
  - 팔꿈치는 런지~임팩트 177°, 마무리 126°. 앞무릎 85°(스펙 100, 보폭·왼발 고정으로 한계). 줄 면 높이 리그 0.38.
  - GPT applyFootwork(왼 앞꿈치 고정·뒤꿈치 들기)가 그대로 적용된다.
- 고친 문제(spec-motion.js, per_key_easing 스펙만): 공중 발이 무릎각 현으로 놓여, 깊은 런지에서 발을 뗄 때 10 cm 튀었다(언더 49 m/s, 헤어핀 21 m/s). 닿을 수 있으면 스펙 발 위치를 따라가게 바꿨다. 지금은 오른발 최대 6.0 / 4.8 m/s.
- 검증:
  - model-check 30개: 스펙 문제 0, 접촉 ≤0.4 cm, 발 미달 0, 관통 0. npm test 82/82.
  - tools/footwork-check.mjs는 '사이드 스텝 발 교차'에서 실패한다. 내 solver 변경 3개를 빼고 돌려도 같은 실패라 GPT의 진행 중 풋워크 변경과 관련된 것으로 보이고, 손대지 않았다.
  - 렌더 %TEMP%/pm/under/under.png.
- 상태: 사용자 컨펌 대기. 게임 미적용, 커밋·배포 없음. writer: drive-design.mjs·net-design.mjs Claude. 공유 파일은 GPT와 조율 필요.

### 2026-11-30 GPT 풋워크 이어받기 · 홉스텝 회전 · 백핸드 헤어핀/리프트 · 3인칭 게임 1차 (Claude, writer 인계)
- 인계: 사용자 지시("지피티가 중단된 작업 너가 이어서")에 따라 GPT 마지막 쓰기(00:46) 이후 쓰기가 없음을 확인했다. footwork-design.mjs, footwork-check.mjs, spec-motion.js, model-spec-fix.mjs, model-lab.js의 writer를 Claude로 넘겨받았다.
- GPT 미완료 부분 마무리:
  - 사이드 스텝 발 교차: 오른발이 돌아 디딜 때 발끝이 1 cm 겹쳤다. follow를 .13 → .08로 바꿨다.
  - footworkVariants(side_step_left_rh, hop_step_left_rear_rh)가 정의만 되고 출력되지 않았다. model-spec-fix가 원본에서 변형 스펙을 쓰도록 했다.
  - 발 heading_deg를 solver가 읽지 않았다(가지런한 발이 항상 정면). spec-motion.js에 headL/headR와 ankleOf 발끝 방향을 추가했다.
  - footwork-check: 홉 검사가 고정 프레임 번호(옛 타임라인)여서 키 이름으로 찾게 바꿨다. 변형 2종도 검사에 넣었다.
- 홉스텝(사용자):
  - 두 번째 왼발 디딤에서 골반·상체가 함께 오른쪽 90°로 돈다(이륙까지 90/88).
  - 오른발 점프 → 왼발 착지에서 왼쪽으로 약 105° 돌아 −15°가 된다(공중 타구 35°).
  - 오른발 착지 −12 → 회수에서 정면.
  - 홉은 가슴 = 골반 yaw(이전 0.85배), 발 heading = yaw × 0.6.
  - 이륙 부근 라켓 회피 보정 ≤8.5°.
- 백핸드 헤어핀·리프트(사용자: 오른발이 왼쪽으로 런지를 밟은 다음 스윙): net-design.mjs backhandNet({mode}).
  - 준비 → 오른발 왼쪽 앞 런지(몸 왼쪽 회전, 라켓은 아직 앞) → 헤어핀: 라켓 수평 내밀기 → 터치 → 밀기 / 리프트: 헤드 젖힘 → 일직선 임팩트 → 라켓 위 마무리 → 밀어 복귀 → 준비.
  - GPT 왼 앞꿈치 고정 대상에 추가했다.
  - 터치 높이 리그 1.47(헤어핀), 0.68(리프트). 앞무릎 59/73°(스펙 75/92).
- 검증(실험실): model-check 32/32 통과(접촉 ≤0.4 cm, 발 미달 0, 관통 0), footwork-check 8/8, npm test 82/82.
- 게임(사용자: 지금 게임은 1인칭 개발 중으로 두고, 3인칭 버전을 같이 낸다. 로비 모달에서 3인칭/1인칭 선택. 사용자 프롬프트 기준):
  - 로비(lobby/home.js·home.css): 싱글 플레이·AI 연습을 누르면 '시점 선택' 모달이 뜬다. 3인칭(/play3/)과 1인칭(/play/, '개발 중' 칩, 미리 보기로 입장 가능).
  - 새 파일:
    - play3/index.html
    - third/config.js: 모든 튜닝값(물리, 스윙 민감도·임계 속도, 착지 마커 높이·시간, 타이밍 창 ms, 타이밍별 구질 계수, 샷 표)
    - third/shuttle.js: 중력 + 깃털 2차 항력(종단 6.8 m/s), 네트 테이프, 단식 라인, 착지 예측, 목표 착지점 발사 속도 풀이
    - third/figure.js: 관절 없는 플로팅 피규어 — 큰 머리·눈·눈썹, 저지 몸통, 떨어진 신발 2개, 구 손 + 관통 라켓
    - third/swing.js: 클릭 없는 마우스 이동 스윙(포인터 잠금 델타, 120 ms 방향, 속도 = 파워), 평소에는 라켓이 콕을 따라간다
    - third/timing.js: 예측 경로가 스윗스팟에 가장 가까운 순간 기준으로 PERFECT 45 / GOOD 115 ms, 이전 EARLY, 이후 LATE
    - third/game.js
    - third/third.css
  - 게임 내용:
    - 3인칭 추적 카메라라 라켓이 화면 앞에 보인다. WASD(카메라 기준), Space 점프(그림자).
    - 타격존 안에서 흔들면 맞고, 타이밍별로 속도·분산·깊이·탄도가 달라진다(EARLY 높이 뜸, LATE 짧음). PERFECT는 히트스톱.
    - 착지 링은 낙하 막바지(2.3 m 이하 또는 0.75 s 이내)에만 보이고 점점 줄어든다. 라켓 궤적선, 판정 텍스트.
    - 기존 tiers(속도·반응·실수·공격·배치)로 AI를 움직인다. recordResult 승급 기록, 기존 타구음을 쓴다. 싱글 21점(2점 차, 30점 상한), 연습은 무점수.
  - dev-server.mjs /play3/ 경로, tools/build-playtest.mjs에 새 파일 추가(배포는 하지 않음).
  - 검증:
    - 브라우저: 오류 0. AI 서브 → 플레이어 타격(판정 GOOD/LATE/PERFECT 표시) → AI 리턴 → 네트·인코트 득실점.
    - 처음엔 상대가 우리 코트에 그려졌다(루트 180° 회전이 위치까지 뒤집음). 고쳤다.
    - 로비 모달 스타일(링크 밑줄·라임 위 라임 글자)을 고쳤다.
- 남은 일·제안(사용자 결정 필요):
  - 계속 흔들면 항상 맞는 문제 → 스윙 시작 감지 + 회복 시간
  - 단식/복식 선택
  - 피규어 3D 에셋 교체
  - 서브 규칙·서비스 코트 판정
  - 모바일 미지원
  - 마우스 감도 설정
- 상태: 게임 코드 변경은 로컬만, 커밋·배포 없음. writer Claude(위 파일).

## 2026-11-30 · 3인칭을 1인칭 게임 안으로 통합 + 단식 (Claude, writer: Claude)

- 요청: 3인칭이 1인칭 게임과 같은 디자인·규칙을 쓸 것(ESC 일시정지, 난이도 선택, 로테이션, 콕, 라켓). 복식과 단식 모두 지원. 콕 ×3, 라켓 확대, 캐릭터 z(앞뒤 두께) 축소, 발과 몸통 사이 간격 소폭 축소, 코트 밝게, 착지 표시 확대, 콕 높이에 따른 줌.
- 구현:
  - doubles/court.js `settings.view==='third'`:
    - 1인칭 머리(eye)는 그대로 마우스로 회전하고 라켓 스윙 경로도 1인칭 것을 사용
    - 추격 카메라: 뒤 3.5 m, 높이 2.65 m; 콕이 높으면 최대 ×1.8 줌아웃, 가까이 낮게 오면 줌인
    - 플로팅 피규어: AI는 스켈레톤(엉덩이·머리·발·라켓)으로 구동, 나는 eye 아래에서 절차적 발걸음
    - 라켓 ×1.45: 스트링 중심은 같은 타점에 유지
    - 콕 ×3, 착지 링(r .5–.66, z<3.4에서 표시), 조명·노출·바닥·관중석 밝게
  - doubles/simulation.js `settings.singles`:
    - 1·3번 선수 제외, 단식 사이드라인(5.18/6.10), 롱 서비스 라인 = 엔드라인
    - 서버 점수의 짝/홀로 오른쪽/왼쪽 서비스 코트, 득점자가 서브
  - doubles/match.js:
    - `?view=third`, `?play=singles` 파라미터; 인트로에 복식/단식, 3인칭/1인칭(개발 중) 토글
    - 중앙 거리 규칙은 court.aim(eye 시선)으로 계산해 1인칭과 같게 유지
    - 단식용 문구(역할, 결과, 난이도 제목)
  - third/figure.js: 몸통 기준점을 골반(PELVIS .6)으로 옮김, depth .6, gap .05
  - 로비 3인칭 → `/play/?view=third`(mode 유지). play3/index.html은 리다이렉트로 바뀌었고 프로토타입 원본은 .cache/char/play3-prototype.index.html에 보관
  - dev-server 허용 목록에 third/figure.js 추가
- 검증:
  - npm test 82/82
  - 브라우저: 3인칭 복식/단식 서브·랠리, 줌아웃/줌인, 착지 링, 단식 토글, ESC 일시정지, 로비 링크, 1인칭 회귀 화면 이상 없음
  - 노드 스모크: 단식/복식 각 60초 시뮬레이션 오류 없음
- 미해결·제안:
  - "z 크기"는 앞뒤 두께로 해석함(키라면 수정 필요)
  - 1인칭 조작(클릭 드래그 스윙)을 그대로 씀. 프로토타입의 무클릭 스윙은 미적용
  - 배포 목록(build-playtest)은 갱신하지 않음. 커밋·배포 없음
- 다음 한 단계: 사용자 플레이 피드백(카메라 거리, 밝기, 피규어 비율)

## 2026-11-30 · 3인칭 2차: 고정 카메라·1인칭 색감·착지 표시 상시·무클릭 스윙 (Claude, writer: Claude)

- 사용자 정정: 3인칭 **게임 내부 조작**은 3인칭 프롬프트(무클릭 마우스 흔들기, 라켓이 콕을 따라감, PERFECT/GOOD/EARLY/LATE)를 따르고, **외적인 부분**(디자인·메뉴·규칙·코트)은 1인칭을 따른다. 1차 통합에서 1인칭 클릭 드래그를 쓴 것은 잘못된 해석이었다.
- 반영:
  - 카메라: 참고 이미지처럼 코트를 정면으로 보는 고정 시점이다.
    - 선수 뒤 4.5 m, 높이 3.7 m, 선수 앞 2.6 m 지점을 바라봄, fov 50, x는 선수의 0.72배를 따라감
    - 콕이 높으면 뒤·위로 물러나고, 가깝고 낮으면 줌인
    - 마우스로 시점이 돌지 않음
  - 색감: 노출, 배경, 안개 일부, 조명, 바닥, 관중석을 1인칭 값으로 되돌림
  - 착지 링: r .4–.53으로 축소, 타구 직후부터 착지까지 계속 표시(떨어지기 직전에는 깜빡임이 빨라짐)
  - 조작(doubles/match.js, view=third):
    - 마우스 버튼 없음; third/swing.js로 손 오프셋을 잡고, 빠르게 흔들면 스윙(시작 900 px/s, 종료는 최고 속도의 30% 또는 260 px/s, 최대 320 ms, 쿨다운 260 ms, 거리 ×0.5)
    - 흔든 경로는 1인칭 readSwing 규칙으로 읽음; 포핸드/백핸드는 콕 위치(몸 왼쪽이면 백핸드)로 정함
    - 1인칭 조준(중앙 거리) 규칙은 끄고(distance 0) 타이밍만 판정
    - 내 타구는 PERFECT/GOOD/EARLY/LATE로 표시(BAD는 오차 부호로 EARLY 또는 LATE)
    - HUD 문구(스윙 파워, 흔들기 안내, 하단 조작키, 조작법 패널 안내)를 3인칭용으로 바꾸고, 조준점과 거리 표시는 숨김
  - 라켓(court.js): 대기 중에는 몸 오른쪽 앞에서 마우스를 따라 움직이고 헤드가 콕을 향함(들어오는 콕 .85, 나가는 콕 .4); 스윙은 1인칭 타격 경로를 그대로 씀
  - 복식: 카메라 2.6 m 안에 들어온 파트너 피규어는 숨김
  - dev-server 허용 목록에 third/swing.js, third/config.js 추가
- 검증:
  - npm test 82/82
  - 브라우저 자동 랠리: 흔들기 롱 서브(파워 .83), 클리어/스매시 PERFECT 판정, 5회 중 3회 타격(나머지는 자동 이동 거리 부족으로 헛스윙)
  - 단식·복식 화면, 1인칭 회귀(조작 문구와 드래그 파워 그대로) 확인
- 미해결: 흔들기 민감도(FLICK 값)와 카메라 거리는 사용자가 직접 플레이한 뒤 조정해야 함. 커밋·배포 없음

## 2026-11-30 · 3인칭 3차: 콕 놓치지 않는 줌, 타격 이펙트, 3인칭 조작법, 업데이트 중 안내, 모바일 페이지 (Claude, writer: Claude)

- 줌(court.js chase):
  - 프레이밍 계산으로 현재 콕 위치와 0.3초 뒤 위치가 화면 안(|x|<.88, y<.8)에 들어오는 가장 작은 줌을 찾음
  - 현재 콕 기준값을 하한으로 두고, 부드럽게 따라가던 카메라가 콕을 놓치면 즉시 맞춤
  - 측정: 롱 서브 비행 33샘플 중 화면 밖 0, 최고 높이 8.2 m, 화면 y 최대 .75
- 타격 이펙트:
  - PERFECT는 히트스톱 90 ms, GOOD은 40 ms(3인칭만; 1인칭은 PERFECT 55 ms 그대로)
  - 타점에 플레어와 링이 퍼지고, PERFECT에서는 카메라 fov가 순간 −2.5°
- 3인칭 조작법(third/guide.js):
  - 1인칭 안내와 같은 애니메이션 SVG 형식으로 기본 조작, 스윙 3단계, 7타법표를 그림
  - 데스크톱(흔들기)과 모바일(드래그) 문구를 따로 둠
- 7타법(simulation.js readFlick, view=third에서만 사용):
  - 헤어핀: 네트 앞에서 작게(아래만 아니면), 옆으로 작게 = 크로스
  - 언더: 낮은 콕에 위로 / 클리어: 높은 콕에 위로
  - 스매시: 2 m 이상에서 아래로 크게(파워 60% 이상) / 드롭: 아래로 짧게
  - 커트: 반원 / 드라이브: 옆으로
  - 흔들기 최대 길이 420 ms(반원용)
  - tests/third.test.mjs 추가
- 업데이트 중 안내: 3인칭 인트로 옆 패널(미완성 설명과 피드백 링크), 조작법 상단 배지, 로비 3인칭 항목에 "업데이트 중" 칩
- 모바일 /m/(m/index.html, 같은 match.js에 mobile 플래그):
  - 3인칭만 있고 1인칭 토글 없음; 휴대폰과 태블릿에서 /play/와 로비 진입은 /m/으로 보냄
  - 왼쪽 아래 조이스틱(왼쪽 45% 어디서 시작해도 됨), 오른쪽 드래그 후 놓으면 스윙(탭 = 헤어핀·쇼트 서브)
  - 코트 폭 기본 6.7, 라켓 ×1.6, 콕 ×4, 피규어 ×1.1
  - 카메라 프리셋은 가로(h4.3/back5/fov54)와 세로(h8.6/back7.4/fov76)로 나눔
  - 설정은 따로 저장(astra-mobile-settings), 시작할 때 전체화면 요청
- 검증:
  - npm test 84/84
  - 브라우저: 데스크톱 3인칭 줌과 PERFECT 이펙트 캡처
  - 모바일 에뮬레이션(844×390, 390×844): 리다이렉트, 드래그 롱 서브(파워 1.0), 조이스틱 이동, 세로 화면에 코트 전체가 보임
  - 1인칭 회귀 이상 없음
- 제한: 실제 기기 터치는 확인하지 못함(에뮬레이션만). 커밋·배포 없음

## 2026-11-30 · 3인칭 4차: 느린 줌, 상대 타구 방향 사선 시점, 커트/드라이브 재정의, 속도 (Claude, writer: Claude)

- 줌 속도:
  - 확대 2.4/s, 축소 0.7/s(이전 9 / 1.8); 카메라 위치 추종 4/s(이전 10)
  - 느린 대신, 타구마다 게임 물리(integrate)로 1.3초 비행을 한 번 예측해 미리 줌을 시작
  - 하한(현재 콕)은 화면 가장자리(|x|<.97, y<.98)에서만 걸림
  - 측정: 랠리 644샘플 중 화면 밖 0; 남은 보정은 빠른 내 클리어 직후 프레임당 약 0.06 정도
- 사선 시점:
  - 상대가 친 순간에만, 내 x와 콕 착지 x의 차이로 최대 0.17 rad(약 10°)까지 콕 쪽으로 돌림(카메라가 선수 주변을 공전)
  - 내가 한쪽에 있고 콕이 바깥쪽으로 오면 정면 유지, 가운데 있으면 양쪽 모두 돌림
  - 우리 편(나·파트너)이 치면 정면으로 복귀; 방향은 상대 타구 순간에 고정
- 타법(readFlick) 변경:
  - 커트 = 옆·대각선으로 작게(수직에서 약 27° 이상, 파워 50% 미만; 예: 왼쪽 위 → 오른쪽 아래, 반대쪽 대칭). 네트 앞 낮은 콕은 크로스 헤어핀
  - 드라이브 = 옆·대각선으로 크게(파워 50% 이상)
  - 반원 규칙 삭제. 가이드와 tests/third.test.mjs 갱신
- 속도: 3인칭 기본 게임 속도 0.75 → 0.66
  - 데스크톱 3인칭은 저장 키를 따로 둠(astra-third-settings)
  - 1인칭 설정은 바뀌지 않음; 모바일은 astra-mobile-settings
- 디버그: shuttleLab.snapshot()에 turn, turnGoal, landing, zoom, zoomSnaps 추가
- 검증: npm test 84/84, 브라우저 자동 랠리(화면 밖 0, 회전값이 공식대로 나오는지 로그로 확인)
- 커밋·배포 없음

## 2026-11-30 · 3인칭 5차: 사선 규칙 정정, 줌 버벅임 제거와 고개 들기, 파워 게이지, 라켓 확대 (Claude, writer: Claude)

- 사선 시점 정정(4차는 반대로 적용됐음):
  - **내가 친 뒤** 콕이 상대 코트로 가는 동안에만, 상대가 칠 위치(plan.target, 없으면 착지점) 쪽으로 최대 0.17 rad 회전
  - 바깥쪽 규칙은 그대로
  - 콕이 우리 코트로 올라오면(상대 타구)이나 파트너가 칠 때는 정면이며, 빠르게(3.5/s) 복귀
- 줌:
  - 프레이밍 계산기(이산 단계와 즉시 맞춤 때문에 버벅임)를 제거하고, 높이 기반 연속 줌(2.2/s)으로 되돌림
  - 높은 콕은 시점을 위로 듦(lookUp): 0.4초 앞 위치까지 보고 올리며, 우리 쪽 수비 상황에서는 조금 더 듦
  - 콕이 화면 위쪽 가장자리 안에 남도록 연속 하한을 둠; 카메라 바로 위에서도 끊김 없게 처리
  - 측정: 823샘플 중 화면 밖 0
- 파워 게이지(3인칭 웹과 모바일):
  - 충전: 스매시·드라이브 타이밍 BAD +5, GOOD +14, PERFECT +26(POWER_GAIN)
  - 가득 차면 다음 스매시·드라이브가 파워 샷: 같은 방향으로 ×1.35(스매시) / ×1.3(드라이브) 빠르게, 코트 안에 떨어지도록 vz와 브레이크를 다시 맞추고 게이지를 비움
  - 측정: 스매시 252 → 340 km/h, 드라이브 151 → 197 km/h, 모두 코트 안 착지
  - HUD: 평행사변형 6칸 네온, 초록·노랑·주황·빨강 그라데이션; 가득 차면 빨간색 펄스와 "준비 완료"; 웹은 오른쪽 가운데, 모바일은 위쪽(세로 화면은 오른쪽 위)
  - 파워 샷 효과: 빨간 큰 버스트, 히트스톱 120 ms, "POWER" 콜아웃
  - 가이드에 파워 게이지 섹션 추가
  - shuttleLab.setGauge(v) 디버그 추가; tests/third.test.mjs에 게이지 테스트 추가
- 라켓: 3인칭 1.45 → 1.75, 모바일 1.6 → 1.9
- 검증: npm test 85/85, 브라우저(웹 게이지 55%·100%, 모바일 게이지 위치, 랠리 화면 밖 0)
- 커밋·배포 없음

## 2026-11-30 · 3인칭 6차: 선수와 콕을 함께 잡는 카메라, 현장감, 세로 투명 게이지, 충전량 하향, 준비 라켓 (Claude, writer: Claude)

- 카메라(court.js chase):
  - 관심점(발, 머리, 콕, 상승 중이면 0.4초 뒤 콕)의 위아래·좌우 각도 폭이 렌즈 안에 들어오는 가장 작은 줌을 이분법으로 구함(연속값; 계단과 즉시 맞춤 없음)
  - 계획 여유 .78, 현재 하한 .93; 시선 높이는 모든 점이 들어오는 구간 안으로 제한
  - 현장감: 시선이 콕 쪽으로 기울어짐(viewLean), 카메라 옆 방향만 선수를 늦게 따라감, 빠른 상대 스매시·드라이브에 살짝 다가감, 옆으로 달릴 때 롤 ±0.03 rad
  - 높이와 거리는 부드럽게 바뀐 줌을 그대로 따름(위치 지연 때문에 화면 밖으로 나가던 문제 수정)
  - 측정: 랠리 802샘플 중 콕·발·머리 화면 밖 모두 0
- 게이지:
  - 충전량 BAD 3, GOOD 8, PERFECT 15(약 7회 PERFECT에 가득)
  - 웹은 오른쪽 세로로 아래→위(아래 초록, 위 빨강), 모바일은 위쪽 가로 유지
  - 뒤 배경 제거(칸만 보임); 채움은 --f 변수와 .full 클래스로 처리
- 준비 라켓(3인칭): 카메라에서 볼 때 헤드는 왼쪽 위, 손잡이는 오른쪽 아래, 날을 세운 자세(면 법선이 화면을 가로지름); 휘두를 때만 면이 보임
  - 라켓 모델은 면이 local XY, 헤드가 +Y
  - 마우스로 손 위치는 계속 움직일 수 있음
- 동시 작업 기록:
  - 18:08~18:11 사이 다른 writer가 court.js와 player-motion.js(createRacketReady, 1인칭 라켓 준비 자세)와 테스트를 수정함
  - Claude 변경은 보존됨, 1인칭 쪽은 !third로 분리
  - 저장 도중 페이지 로드가 한 번 실패했으나 이후 정상
  - Claude는 마지막 court.js 수정 전에 수정 시각이 바뀌지 않았는지 확인한 뒤 고쳤음
  - 이후 1인칭 준비 자세 파일은 손대지 않음
- 검증: npm test 86/86, 브라우저 측정(위 수치), 게이지와 준비 라켓 스크린샷 확인
- 커밋·배포 없음

### 2026-11-30 · GPT 복귀, 후방 홉·좌우 사이드 검증 및 1인칭 콕 추적
- Claude가 완성한 풋워크·3인칭 조작 기준선을 읽고 변경분을 유지했다. 실험실의 사이드 좌/우 및 중앙 뒤/왼쪽 뒤 홉은 오른발 긴 보폭과 착지 스윙, 왼발 두 번 디디는 동안 오른발 공중, 오른발 점프 뒤 왼발→오른발 시간차 착지를 모두 재생 확인. 왼쪽 사이드 착지의 렌더 리그 어깨선은 시작 정면 기준 왼쪽 144.9°. tools/footwork-check.mjs에 중간 공중 구간과 실제 신발의 디딤 순서 검사를 추가했다.
- 1인칭(/play/)은 들어오는 콕의 좌우와 점프 기준 높이로 라켓 준비를 연속 보간한다. 높은 콕은 오버헤드, 중간은 드라이브·커트, 낮으면 언더. 사용자가 누른 마우스 버튼이 타법 쪽을 정한다. 손 위치·샤프트 각도를 부드럽게 바꾸고 화면 가장자리에서 스트링이 잘리지 않게 조정했다. 실제 스윙은 준비 중의 손 위치에서 시작한다. 백핸드는 이번 체감 확인용 공통 높이 전환. 타격 판정과 3인칭 마우스 조작은 기존 방식이다.
- 변경: doubles/player-motion.js, doubles/court.js, doubles/match.js(준비 자세 진단), play/index.html(조작 안내), tests/player-motion.test.mjs, tools/footwork-check.mjs, docs/images/first-person-racket-ready.jpg, 이 기록. 게임 5173 재시작 없이 기존 서빙 모듈을 사용했다. 모델 실험실 5180 서버 기동.
- 검증: npm test 86/86, footwork-check 8종×201시점 통과. ego-browser로 실험실 4종 재생·접지 전환 확인. 실제 경기 렌더러에 높이 2.40/1.45/0.68 m, 좌우 타점 6개를 주고 준비 모양과 무입력 스윙 0회 확인(비교 JPG). 일반 AI 연습 진입→상대 서브 중 무입력 0회→마우스 클릭·놓기 뒤 1회도 확인했다. 후속 기준은 사용자의 백핸드 체감 피드백. GPT 구현·검증, 로컬 반영.
## 2026-11-30 · 3인칭 7차: 수평 카메라, 속도, 10칸 게이지, 구역별 라켓 준비와 타법 (Claude, writer: Claude)

- 카메라:
  - 보는 방향을 고정(기울기·롤·공전 없음); 좌우 평행 이동, 위아래·뒤로 물러나기, 화각 줌만 사용
  - 내 타구 뒤의 사선 시점은 같은 쪽으로의 평행 이동(최대 약 0.7 m)으로 바꿈
  - 콕 쪽 기울임도 평행 이동으로 처리
  - 발·머리·콕이 고정 방향 화면 안에 들어오는 최소 줌을 이분법으로 계산
  - 측정: 899샘플 중 화면 밖 0
- 속도: 3인칭 기본 0.66 → 0.72(저장값이 0.66이면 새 기본값을 따름)
- 게이지: 10칸; 웹은 폭 30 px, 세로로 길게 아래→위; 칸 색은 그라데이션에서 칸마다 계산
- 구역(사용자 그림):
  - 캐릭터 기준 왼쪽은 백핸드, 오른쪽은 포핸드; 콕 높이로 위(1.55 m 이상)·중간(0.8 m 이상)·아래
  - readFlick을 줄별로 다시 정의:
    - 위: 스매시·드롭·클리어·드라이브·푸시(신규, 네트 앞에서 아래로; 2.5~4.5 m)·커트
    - 중간: 커트·드라이브·언더·헤어핀
    - 아래: 언더 리프트·수비 커트
  - 늦게 치면 타점이 낮아져 아래 줄 샷이 나감
- 라켓 준비(court.js readyZone):
  - 멀 때는 기본 자세(헤드 왼쪽 위) + 콕 쪽으로 18%
  - 내 예상 타점까지 1.0초 → 0.4초 사이에 그 구역 자세로 섞음(위: 헤드 대각선 위, 중간: 수평, 아래: 헤드 대각선 아래, 좌우는 백·포핸드)
  - 날을 세운 자세 유지; 마우스는 헤드 0.8, 손잡이 0.15 비율로 움직여 헤드 위주로 흔듦
- 가이드: 구역 그림(6개 준비 자세), 줄별 타법 목록, 푸시 항목 추가; 스윙 파워 안내 문구도 줄 기준으로 바꿈
- 테스트: tests/third.test.mjs에 줄·푸시 검사 추가; npm test 86/86
- 동시 작업: 다른 writer의 마지막 수정은 18:15 court.js·player-motion.js(1인칭 준비 자세)
  - Claude는 수정 시각을 확인한 뒤 수정했고, 1인칭 부분은 건드리지 않음
- 커밋·배포 없음

## 2026-11-30 · 3인칭 8차: 모바일 반영 확인, 플레이어 중심 카메라, 넓은 라켓 헤드 이동 (Claude, writer: Claude)

- 플레이어 중심 카메라:
  - 모든 프리셋에서 xf를 1로(선수 x를 완전히 따라감), 조금 더 가깝게(데스크톱 h3.4/back4/ahead2, 모바일 가로 3.9/4.4/2.2, 세로 7.6/6.6/3.2)
  - 달리는 방향으로 최대 0.5 m 앞서 감
  - 방향은 고정 그대로(기울기 없음)이고, 선수와 콕을 함께 잡는 줌은 유지
- 라켓 헤드:
  - swing.js 손 오프셋 범위 ±0.6 → ±1.0(y −0.9~1.0)
  - config 감도 .0026 → .004, 스프링 14/8 → 10/7
  - 헤드 비율 0.8 → 1.1(최대 약 1.1 m), 손잡이 0.15 → 0.3
- 모바일 확인(에뮬레이션 844×390, 390×844):
  - 속도 0.72, view third, 게이지 10칸(위쪽 가로), 구역 가이드(드래그 문구), 푸시 항목, 터치 드래그 스윙, 조이스틱 이동
  - 랠리 중 선수와 콕이 화면 밖으로 나간 경우 0/575(가로), 0/439(세로)
  - 세로 화면에서 콜아웃이 게이지·점수와 겹치던 CSS 우선순위 문제를 고침(콜아웃 196 px, 게이지 58 px, 점수 93~178 px)
- 데스크톱: 랠리 897샘플 중 화면 밖 0; 느린 드래그로 헤드가 크게 움직이는 것을 스크린샷으로 확인
- npm test 86/86. 커밋·배포 없음

## 2026-11-30 · 3인칭 9차: 수비 시점(낮추고 올려보기), 줌 축소 (Claude, writer: Claude)

- 사용자 그림 1: 우리가 상대에게 높게 띄우면(clear·lift·long serve) 수비 상황 → 카메라가 내려가고 위로 올려봄
  - 우리 편이 띄우지 않는 샷을 다시 칠 때 해제
  - court.js의 defending 상태와 low 값(0~1, 내려갈 때 2.4/s, 복귀 1.6/s)
  - 프리셋에 수비 높이 hd와 기본 피치 pd 추가: 데스크톱 2.0 m / 0°, 모바일 가로 2.2 / −2°, 세로 4.6 / −14°
- 사용자 그림 2: 화면은 최대 "콕이 위, 사용자가 아래"까지만
  - 시선(피치)을 선수(아래)와 콕(위) 사이로 맞추고, 둘이 한 화면에 안 들어올 때만 줌을 씀(여유 .9, 하한 .96), ZOOM_MAX 1.4
  - 측정: 최대 줌 2.6 → 0.65, 평균 0.29
  - 롤과 좌우 회전은 여전히 없음; 위아래 피치는 수비 시점과 콕을 함께 잡을 때만 움직임
- 콕 위치 화살표: 3인칭에서는 정말 화면 밖일 때만 표시(가장자리 |ndc|>1)
- 측정:
  - 데스크톱 단식 579샘플 중 2, 복식 714샘플 중 1 프레임이 콕 ndcY 1.01(샘플 시점과 렌더 시점 차이); 그 밖에는 0
  - 모바일 가로 496샘플, 세로 387샘플 화면 밖 0
- npm test 86/86. 커밋·배포 없음

## 2026-11-30 · 모바일 수비 시점 확인과 배포 (Claude, writer: Claude)

- 모바일 수비 시점 확인(에뮬레이션):
  - 가로: 우리 리프트 뒤 low 평균 0.93, 496샘플 중 화면 밖 0
  - 세로: low 평균 0.97, 666샘플 중 화면 밖 0
  - 두 방향 모두 카메라가 내려가 올려보는 것을 스크린샷으로 확인
  - 가로 화면에서 스윙 파워 박스가 아래에 있는 선수를 가려 오른쪽 아래로 옮김(court.css)
- 배포 전 확인:
  - npm test 86/86
  - node tools/build-playtest.mjs 빌드 결과를 정적 서버에서 확인: 3인칭 웹·1인칭 웹·모바일 /m/·로비 모두 로드되고 경기 시작
- 배포(사용자 지시): 작업 트리 전체를 main에 커밋하고 푸시(Vercel이 vercel.json의 buildCommand로 빌드)
  - 포함: 다른 writer(GPT/Codex)가 커밋하지 않은 작업. 1인칭 라켓 준비 자세, player-motion.js, motion-rules.js, clip-contacts.json, 에셋 glb, 테스트, 문서·증거 이미지이며 모두 .gitignore 화이트리스트에 들어 있었음
  - court.js가 player-motion.js를 불러오기 때문에 이 파일들이 없으면 게임이 동작하지 않음
- 배포 결과:
  - 커밋 3f22311을 main에 푸시
  - 커밋 직전 .gitignore 화이트리스트에 m/, third/, play3/, tests/third.test.mjs가 빠져 있어 추가함(없으면 Vercel 빌드가 실패했을 것)
  - 스테이징된 파일만 내보내 빌드를 다시 해 보고 성공 확인
  - Vercel 3개 프로젝트(badminton-web-game, -cica, -blt6) 모두 success
  - 공개 주소 https://badminton-web-game.vercel.app 확인:
    - /play/?view=third&play=singles: 3인칭 단식, 게이지 10칸, 업데이트 중 안내
    - /play/: 1인칭 복식
    - 휴대폰 에뮬레이션에서 /play/ → /m/ 리다이렉트, 모바일 경기 시작
    - 로비 시점 선택(3인칭 /play/?view=third, 1인칭 /play/)

## 2026-11-30 · 로비 시점 선택 창 정리와 재배포 (Claude, writer: Claude)

- 사용자 요청: "업데이트 중·개발 중" 표시가 커서 게임에 들어가기 꺼려짐 → 작게
  - 창을 넓혀 설명을 한 줄로, 버튼 높이 줄이기
  - 아이콘은 3인칭 라켓, 1인칭 사람
- 변경:
  - lobby/home.js 설명 문구를 짧게("선수 뒤에서 보는 시점 · 단식·복식" / "선수 눈높이 시점 · 미리 보기")
  - 아이콘 racket / person-standing(Lucide, vendor/lucide/lobby.svg에 심볼 추가)
  - lobby/home.css: 시점 창 폭 560 px, 버튼 81 px, 상태 칩 10 px의 흐린 작은 칩
  - 칩이 span이라 .mode>span{flex:1}에 걸려 늘어나던 문제 수정; 폭 520 px 이하에서는 설명 줄바꿈(가로 넘침 없음)
- 검증: 데스크톱과 390 px 창 스크린샷 확인, npm test 86/86, 빌드 결과에 새 아이콘 포함
- 배포(사용자 지시): main 커밋 후 푸시

## 2026-11-30 · 3인칭 미완성 안내를 한 줄로 줄이고 재배포 (Claude, writer: Claude)

- 사용자 요청: 인트로 옆 큰 "업데이트 중" 패널이 거부감을 줌 → 오른쪽에 간단한 코멘트만
- 변경:
  - match.js 안내를 "BETA · 3인칭은 계속 다듬는 중이에요 · 의견 보내기" 한 줄로 바꾸고 #arena에 붙임
  - court.css: 데스크톱·모바일 가로는 화면 오른쪽 가운데, 세로는 오른쪽 아래; 경기 중에는 숨김(#arena:not(.lobby))
  - 예전 모바일 position:static 규칙이 이기던 문제도 덮어씀
- 검증: 데스크톱·모바일 가로·세로 스크린샷, 시작 버튼·조작부와 겹침 없음, 경기 시작 시 숨겨짐, npm test 86/86
- 배포(사용자 지시): main 커밋 후 푸시

## 2026-11-30 · 모바일 확인과 모바일 카메라를 콕 바라보기로 변경 (Claude, writer: Claude)

- 배포본 모바일 확인(에뮬레이션 844×390, 390×844):
  - /play/ 접속 시 /m/로 이동
  - 한 줄 BETA 안내가 가로는 오른쪽 가운데, 세로는 오른쪽 아래에 보이고 경기 시작 시 숨겨짐
- 사용자 피드백(모바일): 카메라가 정면만 보고 고정됨 → 선수가 콕을 바라보는 시점으로
- 변경(court.js, 모바일만):
  - 카메라가 선수를 중심으로 좌우로 돌아(face, 최대 ±0.6 rad) 선수→콕 방향을 봄
  - 콕이 선수 뒤에 있으면 앞 거리를 최소 1.5 m로 보아 각도가 뒤집히지 않게 함
  - 콕이 아주 가까우면 회전을 약하게; 부드럽게 전환(2.6/s)
  - 모바일에서는 좌우 기울임 대신 이 회전을 쓰고, 달리는 방향으로 앞서 가는 이동은 유지
  - 수비 시점(내려가서 올려보기), 줌, 선수·콕 함께 잡기는 그대로
- 측정:
  - 가로 578샘플, 세로 558샘플 화면 밖 0
  - 콕이 옆으로 1.5 m 이상 떨어져 있을 때 화면에서 선수와 콕의 가로 차이 평균: 가로 0.03, 세로 0.08(같은 세로줄에 놓임)
- npm test 86/86. 이번 변경은 아직 배포하지 않음(사용자 확인 대기)
- 웹 데스크톱 카메라는 바꾸지 않음(이전 요청: 기울지 않는 안정된 시점)

## 2026-12-01 · 스텝 근거와 게임 아이콘 시안 (GPT)
사용자 지정 좌우 스텝·홉·런지를 기준으로 docs/racket-head/footwork-evidence/guide.md, 국내 6개 시도 25장 비교판 6개, sources.json, 스플릿 논문 S1 XLSX를 정리했다. 신발 접지 순서가 가려진 후방 홉은 후면·측면 동기 촬영이 다음 검증 항목이다. docs/icon-concepts/에 내장 이미지 생성으로 게임 아이콘 PNG 5종, 32·16 px 미리보기를 담은 comparison.png, prompts.md를 제작했다. Pillow로 각 PNG·JPG를 열어 검증하고 자료집 상대 링크를 확인했다. 아이콘 채택은 사용자 선택 대기다.

## 2026-12-01 · 피드백 15항목 반영 (Claude, writer: Claude)

1. 1인칭 숨김:
   - match.js는 3인칭만(thirdView=true)이고 시점 토글과 로비 1인칭 항목을 없앰
   - 1인칭 코드와 데이터(court.js의 !third 분기, player-motion, 모션 랩)는 삭제하지 않고 그대로 둠
2. 대시: WASD 같은 키를 0.26초 안에 두 번, 모바일은 조이스틱을 같은 방향으로 두 번
   - 0.2초 동안 2.2배 속도, 쿨다운 0.5초(simulation tick input.boost)
3. 상대 서브 대기 시간 슬라이더(serveWait, 1~6초, 기본 3.5초)
4. 캐릭터 폭 0.86, 착지 링 반지름 .4/.53 → .3/.4
5. 앱 아이콘: 사용자가 준 시안으로 lobby/icons/mwg-{32,64,180,192,512}.png를 만들고 둥근 모서리 마스크를 적용
   - favicon, apple-touch-icon, manifest.webmanifest(홈 화면 앱), 헤더 로고에 사용
   - 시안 오른쪽 아래의 작은 ✦ 표시는 그대로 둠
6. AI 연습도 실전 점수(서비스 코트·연속 서브), 11/15/21 선택(cap 15/21/30); 일반 경기는 항상 21점
   - 연습 결과는 등급에 반영하지 않음
   - 연습에서 점수가 나지 않던 기존 테스트 2개는 새 규칙으로 다시 씀
7. 스윙 파워 패널을 없애고, 라켓 헤드 옆(포핸드는 오른쪽 위, 백핸드는 왼쪽 위)에 영어 샷 이름을 작게 표시
   - 색: PERFECT 금색, GOOD 라임, EARLY 파랑, LATE 주황
   - 타격 이펙트는 레퍼런스 3종:
     - PERFECT: 이중 링 + 가는 광선
     - GOOD: 빈 중심 + 불꽃 가시 링
     - BAD: 210° 초승달(빈 쪽이 빗맞은 쪽, 이르면 오른쪽, 늦으면 왼쪽)
   - 크기는 라켓 헤드 크기(0.32 m × 라켓 배율), 파워 샷은 빨간색으로 크게
8. 캐릭터·라켓 그림자 끔(figure shadow 옵션)
9. AI 연습에서 파트너와 상대 난이도를 따로 선택(simulation tierFor, start(rank, mateRank)); 복식에서만 파트너 선택이 보임
10. 위로 대각선 스윙(수직에서 약 50°까지)은 클리어·언더로 유지하고 좌우로 보냄(직선 = 직선, 왼쪽 위 = 왼쪽, 오른쪽 위 = 오른쪽)
11. 튜토리얼(감도 설정, ?mode=tutorial):
    - 7개 샷(스매시, 클리어, 드롭, 커트, 드라이브, 헤어핀, 언더)마다 설명 카드, 코치 공급 10회, 결과 카드
    - 드라이브와 언더는 점점 빨라짐
    - 평균 타이밍(극단값 제외), 스윙 크기, 최고 속도를 astra-calibration에 저장
    - 경기에 자동 적용:
      - 타이밍 기준을 계열별(overhead, drive, net, under) 개인 평균으로 0.8배 보정
      - 평소 큰 스윙이 파워 약 90%가 되도록 배율 조정
      - 흔들기 시작 속도 조정
    - 로비 "게임 시작" 창은 "3인칭 경기"와 "감도 설정" 두 항목이고 업데이트 중 칩은 뺌
12. 공중에서 미리 잡기: 계획된 위치 근처면 계획 타이밍, 아니면 콕 궤적이 내 도달 범위 안에 있는 구간의 앞쪽 중간을 이상적 타이밍으로 봄(idealContact)
13. 난이도 번호 배지를 기울지 않은 사각형으로
14. 관중(third/crowd.js): 4면 스탠드에 인스턴스 메쉬 약 1000명(모바일 약 700명)
    - 셔츠 12색, 들썩임·점프·깃발·막대풍선 응원, 득점 직후 더 크게 응원
    - 설정에서 "관중" 켜기/끄기
    - 데스크톱과 모바일 에뮬레이션 모두 120 fps
15. 모바일 음향: 설정 패널에 타구 음량 슬라이더가 있고, 터치 시 오디오가 활성화되는 것을 확인함(이미 들어가 있었음)
- 고친 문제:
  - 줄 끝 주석이 scene.add를 지워 캐릭터가 사라지던 문제
  - 튜토리얼에 단식/복식 선택이 남아 파트너가 나오던 문제
- 검증:
  - npm test 87/87(연습 점수, 파트너 등급, 클리어 방향, 대시, 서브 대기 테스트 추가)
  - 빌드 성공, 새 파일 커밋 대상 확인
  - 브라우저: 연습 11점, 파트너 B조 선택, LIFT/CLEAR/CUT 라벨, PERFECT 이펙트, 관중, 튜토리얼 스매시 10/10과 프로필 저장, 모바일 로비·음량·대시
- 배포하지 않음(사용자 지시 대기). 직전 모바일 콕 바라보기 카메라 변경도 함께 미배포 상태

## 2026-12-01 (2) · 아이콘 교체, 3D 타격 이펙트, 오버헤드 스윙 모션 (Claude, writer: Claude)

- 사용자 질문 "적용된 거 맞아?": 직전 15항목은 로컬에만 있고 배포 전이라 사이트에서 보이지 않았음(배포 확인 대기)
- 아이콘: 새 이미지(라켓·셔틀 일러스트)로 lobby/icons/mwg-{512,192,180,64,32}.png를 다시 만듦 → 헤더 로고, 브라우저 탭, 홈 화면 아이콘
- 3D 타격 이펙트(court.js burst3d):
  - 평면 플레어 위에 얇은 토러스 링과 원뿔 가시 12개
  - 링은 타구 방향에 수직, 0.34초(파워 샷 0.45초) 동안 퍼지며 사라짐
  - BAD는 빗맞은 쪽 반만 표시, 파워 샷은 빨간색
- 오버헤드 스윙(court.js, 클리어·스매시·드롭·커트·푸시 공통, 사용자 그림):
  - 준비 자세에서 어깨 위로 들어 올린 뒤 타점에서 만나고, 0.46초 동안 몸 앞으로 아래까지 휘둘러 내림
  - 마무리 위치: 직선은 오른쪽 옆 아래, 왼쪽 조준은 몸을 가로질러 왼쪽 아래, 오른쪽 조준은 오른쪽 아래(p.aim×1.8)
  - 세 샷이 같은 모션이라 받는 쪽이 미리 구분하기 어려움
- 대각 스매시·드롭: 아래로 수직에서 약 40°까지는 스매시·드롭으로 유지하고 그쪽으로 조준(readFlick); 테스트 추가
- 검증:
  - npm test 87/87, 빌드 성공
  - 튜토리얼 공급으로 좌우 스윙 프레임을 캡처: 타점의 3D 링, 마무리가 각 방향 아래로 내려가는 것 확인
- 배포하지 않음(사용자 확인 대기)
- 배포(사용자 지시, 2026-12-01): 위 두 묶음(15항목 + 아이콘·3D 이펙트·오버헤드 스윙)과 모바일 콕 바라보기 카메라를 main에 커밋하고 푸시. 빌드 원본 51개 모두 커밋에 포함, 깨끗한 내보내기 빌드 성공

## 2026-12-01 · 미리보기 사이트 운영 (Claude)

- 사용자 요청: 고친 내용을 새로고침으로 먼저 보고 배포 여부를 정하도록 별도 사이트를 열 것
- 운영 방식:
  - 로컬 dev-server(작업 폴더를 그대로 제공, 캐시 없음)를 독립 프로세스로 띄움(PowerShell Start-Process, 숨김 창)
  - PC: http://localhost:5173
  - 휴대폰(같은 Wi-Fi): http://192.168.219.107:5173 (공유기가 주소를 바꾸면 달라질 수 있음)
  - Windows 방화벽에 node.exe 인바운드 허용 규칙이 이미 있음(공용 프로필), 두 주소 모두 200 응답 확인
- 배포는 사용자가 말할 때만 main에 푸시
- PC를 재시작하면 서버가 꺼지므로 다시 띄워야 함

## 2026-12-01 · 높은 공에 라켓 면 정면 (Claude, writer: Claude)

- 요청: 나에게 오는 공이 어깨 위(약 1.45 m) 이상일 때는 라켓 면을 정면으로, 어깨 아래로 떨어지면 자연스럽게 날을 세우기
- court.js 준비 자세:
  - faceOpen(0~1)을 콕 높이로 정함(어깨 −0.12 m에서 +0.18 m 사이 smoothstep, 7/s로 부드럽게 전환)
  - 면 법선을 날 세움(시선을 가로지름)과 정면(앞쪽) 사이에서 보간
  - 상대가 친 공이 우리 쪽으로 올 때만 적용
- 확인(미리보기 사이트, 튜토리얼 언더 공급): 2.29 m에서 면 정면, 0.94 m에서 날 세움
- npm test 87/87
- 브라우저 도구 Ego Lite 업데이트(사용자 승인)
- 다른 writer의 새 파일(lobby/mascot.js, lobby/photos/jump-mascot.webp)은 건드리지 않음
- 배포하지 않음

## 2026-12-01 · 로비 문구, 난이도별 공 배분, 타구 범위(앞/뒤), 가까울수록 위협 (Claude, writer: Claude)

- 로비 "게임 시작" 창(lobby/home.js):
  - 감도 설정 항목 제거(튜토리얼 페이지 ?mode=tutorial은 남김)
  - 단일 버튼 "코트 입장"(단식·복식 · 상대 난이도 선택)과 아래에 조작 설명(웹은 WASD와 마우스 흔들기, 모바일은 조이스틱과 드래그), 3인칭 게임 기준 문구
  - 다른 writer의 lobby/mascot.js와 jump-mascot.webp는 건드리지 않았고, home.js는 수정 시각을 확인한 뒤 고침
- 난이도별 공 배분(simulation AI 목표):
  - 상대 타구의 62%(단식은 전부)가 사람 쪽으로 옴
  - 실력이 높을수록 사람 주변 도달 거리 안(0.35+0.95×placement m)에 잘 놓고, 빈 곳으로 피하지 않음
  - 측정(복식, 사람은 서 있기만): 5단계 30% → 88%, 8단계 18% → 50%
- 타구 범위(사용자 그림):
  - 오른쪽은 포핸드, 왼쪽은 백핸드
  - 타점이 몸 앞이면 세게 치고 각도가 잘 들어감(조준 최대 ×1.2, 스매시·드라이브·푸시 파워 최대 ×1.08)
  - 타점이 몸 뒤(밀림)면 클리어·리프트·스매시·드라이브·푸시가 최대 30% 짧아짐
  - lastShot.pushed, 콜아웃에 "· 밀림"
  - 기록되는 파워는 스윙 파워 그대로
- 가까울수록 위협: 우리 편의 스매시(1)·푸시(.9)·드라이브(.7)가 네트에 가까울수록(×파워) AI 놓침 확률 최대 +45%, 반응 최대 +0.06 s
- 테스트: tests/third.test.mjs에 공 배분·밀림·근거리 놓침 추가, npm test 88/88
- 미리보기에서 로비 창 확인. 배포하지 않음
- 정정(사용자): 싱글 플레이 창만 바꾸라는 요청이었는데, 싱글 플레이와 AI 연습이 같은 창을 써서 AI 연습 창도 바뀌었음 → mode=practice일 때만 이전 구성을 유지하도록 분리
  - AI 연습 창 이름: "훈련 모드"(실전처럼 점수 내며 연습 · 11·15·21점 · 파트너·상대 난이도), "감도 설정 실험"(튜토리얼)
  - 싱글 플레이 창은 "코트 입장" 한 개와 설명
  - 미리보기에서 두 창 확인, npm test 88/88. 배포하지 않음

## 2026-12-01 · 로비 캐릭터 시안 (Claude, 게임·로비 미적용)

- 요청: 로비의 실사 선수 이미지를 3인칭 게임 모델 스타일의 귀엽고 간단한 캐릭터로 바꿀 시안만 보여 주기(적용은 사용자 결정 후)
- 시안 페이지: .cache/mascot-preview/index.html(git 제외). 로컬 전용 서버 http://127.0.0.1:5181/.cache/mascot-preview/ 로 띄움
  - 이 서버는 127.0.0.1에만 열리고 .git과 .local 경로는 막음
- 시안:
  - A: 다른 writer(GPT)가 먼저 만든 초안(lobby/mascot.js의 createLobbyMascot). 읽기 전용으로 불러와 표시하고, 파일은 수정하지 않음
  - B: 2등신 + 빨간 머리띠, 점프 스매시
  - C: 준비 자세, 파란 챙 모자, 윙크
  - D: 득점 세리머니(두 손 들기, 웃는 눈, 벌린 입, 꽃가루)
  - B~D는 third/figure.js 기반이고, 노란 유니폼에 남색 하의(레퍼런스 색)
- 다음: 사용자가 시안을 고르면 로비 적용 방식(실시간 3D 또는 렌더 이미지)을 정하고, GPT 초안 담당자와 조율

## 2026-12-01 · 캐릭터 디자인 시안 5종 (Blender, Claude, 게임 미적용)

- 요청: 로비 마스코트 건은 보류하고, 얼굴·몸통·손·발이 있는 더 높은 품질의 캐릭터 디자인을 Blender(와 Tripo)로 5가지 만들기(결정은 사용자)
- 도구:
  - Blender 4.2.23 LTS 포터블(공식 zip, SHA-256 일치)을 C:\Users\Owner\Tools\blender-4.2.23-windows-x64에 설치(사용자 승인; winget이 없어서 zip 사용)
  - Tripo는 사용자 선택으로 보류
- 결과물(.cache/characters, git 제외):
  - build.py(Blender 스크립트), out/d1~d5.glb, 앞·뒤 렌더 PNG, designs-sheet.png(비교 시트), index.html(3D 미리보기)
  - 미리보기 주소: http://127.0.0.1:5181/.cache/characters/
- 시안: 1 스포티 비닐, 2 모찌, 3 포니테일 에이스, 4 곰돌이 마스코트, 5 로봇 스매셔
  - 모든 부품이 별도 오브젝트라 커스텀 가능: Head, Face_*, Hair_*, Body_*, Hand_L/R, Shoe_L/R, Acc_*
- 제작 중 고친 것:
  - metaball 크기 문제 → 타원체를 겹쳐 합치는 방식으로 변경
  - 크기를 먼저 확정한 뒤 베벨 적용, 몸통은 캡슐, 반투명 줄, 조명 낮춤
  - 모찌 얼굴 위치, 포니테일 치마, 곰 몸통 수정
- 다음: 사용자가 고른 시안을 다듬은 뒤 게임 피규어 교체 방식(GLB 부품을 스켈레톤·자세에 연결)을 정함
- 배포(사용자 지시, 12-01): AI 연습 창 분리 작업까지 main에 반영
  - 포함: 라켓 면 정면, 공 배분·타구 범위·근거리 위협, 로비 창
  - 제외: 캐릭터 시안(.cache)과 다른 writer의 lobby/mascot.js, lobby/photos/jump-mascot.webp(커밋하지 않음)

## 2026-12-01 · 단순형 캐릭터 시안 5종 (Blender, Claude, 게임 미적용)

- 요청: 귀여운 것 말고 정말 단순한 캐릭터, 게임에 쓰이는 사람 형태(third/figure.js)와 비슷하게 5종
- 결과(.cache/characters/simple, git 제외):
  - build_simple.py, out/s1~s5.glb·PNG, simple-sheet.png, index.html
  - 미리보기 주소: http://127.0.0.1:5181/.cache/characters/simple/
- 형태: 게임 피규어 비율(머리 r .3, 캡슐 몸통, 반바지, 떠 있는 둥근 손, 운동화), 무광 단색, 장식 최소
  - 1 기본형(짧은 머리, 점 눈), 2 민머리 미니멀(점 눈만), 3 머리띠 선수(점 눈 + 한 줄 입), 4 모자 선수(챙 모자), 5 바이저형(가로 바이저, 머리·몸 같은 색)
- 고친 것: 바깥 껍데기 방식 외곽선이 노이즈와 얼룩을 만들어 Freestyle 선 렌더링으로 바꿈, 모자 챙 크기
- 다음: 사용자 선택 대기

## 2026-12-02 · 표준 캐릭터 릭 MWG-STD-1 시안 (Claude, 게임 미적용)

- 요청: 사용자가 준 설계도(소켓 좌표·계층·스킨 규격)대로 가이드 마네킹과 릭을 만들어 보여 주기. 게임 적용 금지, 결정은 사용자
- 결과(.cache/rig, git 제외):
  - build_rig.py(Blender 4.2), rig-loader.js(Three.js 로더: loadCharacter·attachRacket·animate, 필수 노드와 빈 공간 검사), index.html(확인 페이지), SPEC.md, rig-sheet.png
  - out/: mannequin.glb, mannequin_guide.glb(녹색 와이어 포함), robot.glb(같은 소켓 위의 샘플 스킨), racket.glb, 4면 렌더
  - 확인 페이지: http://127.0.0.1:5181/.cache/rig/
- 검증:
  - GLB 노드 좌표가 설계도와 일치(Hand_R (-0.36, 0.82, 0.12), Head 피벗 1.15, 발 피벗 (±0.13, 0, 0))
  - 두 스킨 모두 필수 노드 12개, 라켓 부착, 플로팅 빈 공간(Y 0.16~0.58) 침범 없음
  - 같은 애니메이션 코드(대기·스텝·스윙)가 두 스킨에서 그대로 동작
- 설계도 불일치: 머리 bbox 하단 1.14와 몸통 bbox 상단 1.16이 겹침(간격 0.03 표기와 다름) → 마네킹은 맞닿게 만들었고, 띄울지는 사용자 결정 대기
- 서버: PC 재시작으로 꺼져 있던 개발 서버(5173)와 시안 서버(5181)를 다시 켬. 휴대폰 주소가 192.168.0.4로 바뀜

## 2026-12-02 · 백스윙 동작(게임, 미리보기만) · 릭 간격 축소 (Claude)

- 게임(doubles/court.js, doubles/match.js, 미배포):
  - 스윙 입력(마우스 흔들기 또는 모바일 드래그)이 진행되는 동안 라켓을 빠르게 뒤로 젖힘(windW, 28/s)
    - 위에서 볼 때 최대 120°, 라켓이 콕을 따라가던 쪽(포·백핸드)으로
    - 어깨 위 공은 어깨 위로 들어 젖힘
  - 손을 떼면 그 자세에서 타점까지 휘두르고(relG/relQ에서 0.07초 혼합), 오버헤드는 기존처럼 젖힌 자세에서 시작
  - 디버그: shuttleLab.forceWind(on)
  - 고친 문제: 줄 끝 주석이 requestAnimationFrame(frame)까지 주석 처리해 게임이 첫 프레임 뒤 멈추던 실수 → 주석을 별도 줄로 옮기고 재발 여부 점검, 게임 시간 진행 확인
  - 확인: 튜토리얼 공급으로 높은 공·중간 공의 젖히기 전후 캡처, npm test 88/88
- 릭 시안(.cache/rig): 발과 몸통 사이가 길다는 피드백
  - 상체 소켓 전체를 6 cm 내림(Head 1.09 피벗, Torso 0.82, Hands 0.76), 엉덩이 아래로 1.5 cm, 신발 1 cm 높임
  - 빈 공간 0.467 m → 0.379 m(0.146~0.525), 규격 빈 공간 0.16~0.52로 갱신(SPEC.md, rig-loader GAP, extras 'gap')
  - 두 스킨 규격 검사 통과

## 2026-12-02 · 중간·아래 스윙, 튜토리얼 5회·랜덤 코스, 로비 버튼 재구성 (Claude, 미배포)

- 스윙(court.js swingKind):
  - over: 기존 오버헤드
  - mid: 드라이브와 어깨~허리 높이 커트. 백스윙 자세에서 타점까지 휘두르고, 몸을 가로질러 반대편 가슴 높이에서 마무리
  - low: 수비·리프트·헤어핀. 낮은 뒤쪽 백스윙(헤드 아래)에서 앞·위로 휘두르고, 높게 마무리(헤어핀은 짧게)
  - 확인: 드라이브 드릴 캡처에서 백스윙 → 타점 → 왼쪽 마무리. low 경로는 자동 스윙이 공에 닿지 않아 맞힌 장면은 미확인
- 튜토리얼:
  - 공급 5회, 이름 "감도 설정" → "튜토리얼"
  - 소개 문구를 세 줄로 나눠 칸에 맞춤
  - 공급마다 왼쪽·가운데·오른쪽 코스와 거리(×0.82~1.18), 코치 위치를 랜덤으로
  - 노드 점검: 5종 × 6회 모두 코트 안 착지
- 로비(index.html, lobby/home.js):
  - 1) 게임 시작 → 창에서 싱글 플레이(게임 입장) / 멀티 플레이(업데이트 예정 안내)
  - 2) AI 연습 → 바로 훈련 모드(/play/?mode=practice)
  - 3) 튜토리얼 → 바로 튜토리얼(/play/?mode=tutorial)
  - 휴대폰은 /m/로 연결
- npm test 88/88. 캐릭터 릭은 사용자 지시로 보류

## 2026-12-02 · 키보드 조작·멀티 플레이 설계안 (Claude, 제안만)

- 요청: 멀티 플레이 개발 시작, 키보드 조작 버전 설명을 .md로
- 작성:
  - docs/keyboard-controls.md: 방향키 이동·대시, Space 점프, 의도 키 A(높게)·S(세게)·D(짧게)·F(깎아서) × 칸 → 샷 자동 결정, 샷 순간 방향키로 코스, 누르고 떼기로 파워·타이밍, 서브 키, 대안 배치 3가지
  - docs/multiplayer-plan.md: 현재 정적 배포라 실시간 서버 없음, 방식 비교(A 서버 판정 / B Cloudflare / C P2P), 넷코드, 시뮬레이션 다인 입력 변경, 단계(1:1 방 코드 → 2:2 → 매칭·랭크)
- 상태: 사용자 결정 대기(키 배치, 서버 방식과 비용·계정, 우선순위). 코드 변경 없음

## 2026-12-02 · 튜토리얼 커서, 키보드 조작 구현, 계정 저장, 온라인 1:1 (Claude, 미배포)

- 요청(사용자 2026-12-02): 튜토리얼은 Esc 없이 바로 커서 / 이동은 방향키만, 샷은 왼손 QWER·ASDF·ZXCV / 계정 로그인으로 사용자 정보 저장 / 서버는 B안(Cloudflare) / 우선순위 없이 동시에
- 튜토리얼: 시작해도 마우스를 잡지 않고 설명 카드의 시작 버튼에서 잡음(match.js begin)
- 키보드(설정 → 조작 방식): 방향키 이동·대시, Space 점프, Q 클리어 W 스매시 E 드롭 R 커트 / A 드라이브 S 푸시 D 언더 F 수비 / Z 헤어핀 X 크로스 헤어핀 C 쇼트 서브 V 롱 서브. 누르고 떼기 파워, 떼는 순간 방향키로 코스. 높이에 안 맞는 키는 keyShot으로 가까운 샷. docs/keyboard-controls.md를 구현 기준으로 갱신
- 시뮬레이션: settings.humans(사람 좌석 여러 개), swing의 id·force·at, 좌석별 게이지·리치 판정, 사람 서버는 AI가 서브하지 않음
- 서버(server/, Cloudflare Worker + D1 + Durable Object): 계정·저장 데이터 API, 방 만들기/입장(5자리 코드, HMAC 티켓), 방마다 서버가 경기 진행(120 Hz, 상태 30 Hz), 나가면 기권, 온라인 전적 저장. server/README.md에 로컬 실행·배포 절차
- 클라이언트:
  - doubles/online.js: 연결, 게스트 화면 좌우·좌석 반전
  - match.js `?online=create|코드`: 방 코드·링크 표시 → 준비 → 서버 상태 적용, 내 이동은 예측 후 서버로 보정, 콕은 스냅샷 사이 물리 보간, 스윙·점프는 서버 시각과 함께 전송. 결과 화면(승리/패배, 기권)
  - lobby: 게임 시작 → 멀티 플레이 창(점수 11/15/21 방 만들기, 코드 입장). 잠금 표시 제거
  - lobby/sync.js: 로그인하면 설정·튜토리얼 감도·도전과제를 계정에 저장/불러오기(최근 변경 우선, 도전과제는 합침)
- 검증:
  - npm test 91/91, tests/multiplayer.test.mjs 통과
  - 서버 e2e(Node): 가입·로그인·잘못된 비번 401·데이터 저장·다른 출처 403·방 생성/입장·서버 랠리·기권·전적
  - 브라우저(게스트) vs Node 봇(호스트): 10타 랠리(브라우저 5타, 키보드 샷), 브라우저 서브 3회 득점 3:0, 상대 퇴장 시 기권 승리 화면, 오류 없음
  - 브라우저 계정 동기화: 가입 → 데이터 업로드, 로컬 삭제 후 새로고침 → 계정에서 복원
- 실행 중: wrangler dev 127.0.0.1:8787, dev-server 5173 (MWG_WORKER=http://127.0.0.1:8787)
- 남은 일: Cloudflare 배포(사용자 로그인 필요: wrangler login, d1 create, secret, deploy) 후 vercel.json rewrite. 실제 두 사람 브라우저로 대전 체감 확인(지연·보정)
- writer: Claude. 배포·커밋 안 함

## 2026-12-02 · 로비 그림 교체, 키보드 6키 추천, 멀티(친구 초대·빠른 대전, 단식·복식) (Claude, 미배포)

- 요청(사용자): ① 로비 오른쪽 선수 그림을 보낸 만화 그림으로, 3D 느낌·배경 제거·콕과 라켓 든 사람만·어두운 배경 대비 옷 색 ② 키보드는 12개 다 쓰지 말고 상황별로 몇 개만 추천 ③ 단식·복식 선택, 멀티는 친구 초대(코드) / 빠른 대전(실시간 랜덤, 21점) ④ Cloudflare 연결(직접 해도 됨)
- 그림: lobby/photos/jump-cartoon.webp(1069×1325). 하늘색 배경 제거, 라켓 줄은 밝은 선으로, 셔츠 빨강→라임(#e2ff4a), 반바지 흰색, 신발 파랑, 피부 따뜻하게, 부분마다 둥근 입체 음영·하이라이트·림 라이트. credits.json players를 이 그림으로(기존 jump-smash.webp 파일은 남김). 만든 스크립트: scratchpad mascot/make_mascot.py (저장소 밖)
- 키보드: Q 클리어 W 스매시 E 드롭 / A 드라이브 S 언더·롱 서브 D 헤어핀·쇼트 서브(←→ 크로스, 네트 앞 높은 공 푸시). 경기 중 왼쪽 아래 "추천 키"(keyHint). keyShot: D 네트 앞 1.25 m 이상 → 푸시, A 0.8 m 아래 → 막기. 조작법 그림·문서 갱신
- 멀티:
  - 로비 멀티 플레이 → 친구 초대("친구들을 초대하여 서로 대결하세요") / 빠른 대전("배드민턴 실력을 뽐낼 기회!…")
  - 친구 초대: 경기 방식 단식/복식 + 점수 11/15/21 + 방 만들기, 코드로 입장
  - 빠른 대전: 단식/복식 + 대전 찾기(21점)
  - 서버: Room이 단식(좌석 0·2)/복식(0·2·1·3, 빈 자리 AI), 친구 방은 2명 이상 모두 준비 시 시작, 빠른 대전 방은 자동 시작. Queue Durable Object(단식 2명, 복식 4명 또는 20초 뒤 2명 이상). 티켓 모듈 tickets.js(한글 이름 UTF-8). 팀 단위 승패·기권·전적
  - 클라이언트 online.js: 좌석 v → 로컬 0 (id ^ v), 좌석 2·3은 코트 반전. findMatch(대기열)
- 검증: npm test 94/94(복식 사람 [0,2]·[0,2,1,3]·[0,2,1] 포함). Node e2e: 빠른 단식 매칭·자동 시작·시작 후 입장 409, 친구 복식 2명 준비 후 시작·AI 4명 중 2명, 빠른 복식 2명 20.1초 뒤 시작. 브라우저: 로비 그림·멀티 창 3개 화면, 빠른 대전 브라우저 vs 봇 매칭 → 자동 시작 → 추천 키 표시
- Cloudflare: wrangler login이 승인 대기 시간 초과로 실패(사용자가 브라우저에서 허용 필요). 배포 안 함
- writer: Claude. 커밋·배포 안 함
- (추가) Cloudflare 연결 완료(사용자 허용 후 Claude가 진행): wrangler login 성공, D1 `mwg` 생성(APAC, id는 wrangler.toml), 원격 마이그레이션, Worker 배포 `https://mwg-server.mwg-server.workers.dev`, TICKET_SECRET 설정. 실서버 e2e(가입·로그인·데이터·다른 출처 403·친구 방·랠리·기권·전적·빠른 단식/복식·친구 복식) 통과 후 테스트 계정(zzprobe…) 삭제, 계정 0개 확인. vercel.json에 `/api/*` → Worker rewrite 추가(게임 사이트 재배포 전이라 실제 사이트에는 아직 미적용)

## 2026-12-02 · 로비 그림을 사용자 제작 3D 피규어로, 키보드 커스텀 키 (Claude, 미배포)

- 로비 그림: 사용자가 만든 흰색 3D 피규어 그림을 그대로 사용(색 변경 없음). 흰 배경만 GrabCut으로 제거, 발 아래 바닥 그림자는 피규어(약간 파란 기)와 바닥(무채색) 색 차이로 분리해 반투명 어두운 그림자로. lobby/photos/jump-figure.webp, credits.json 교체, 직전 jump-cartoon.webp 삭제. 스크립트: scratchpad mascot/cut_white.py
- 커스텀 키: 설정 → 키 설정(키보드 조작일 때). 샷 6·점프·이동 4를 칸 클릭 후 새 키 누르기로 변경, 중복 키는 서로 교환, Esc 취소, 기본 키로 되돌리기. settings.keys로 저장(계정 동기화 포함). 아래 줄·추천 키·조작법 그림이 바뀐 키로 표시
- 검증: npm test 94/94. 브라우저: 스매시 W→Z, 클리어에 Z 지정 시 스매시와 교환, 듣는 중 Esc 취소(메뉴 유지), 헤어핀·쇼트 서브를 X로 바꾼 뒤 경기에서 X로 쇼트 서브 실행 확인
- writer: Claude. 커밋·배포 안 함

## 2026-12-02 · 스윙 4단계(백스윙·임팩트·팔로스루·리커버리) (Claude, 미배포)

- 요청(사용자 그림 + 4단계 명세): 치고 나서 라켓이 대각선 아래(뒤에서 보면 1시 → 7~8시, 왼쪽 골반)까지 내려가는 팔로스루와 백스윙이 없음. 백스윙 25% · 가속 임팩트 20% · 감속 팔로스루 35% · 복귀 20%, 몸통 회전, 손목 스냅
- 원인: 백스윙은 마우스 제스처/키 누르는 동안에만 보여 짧은 플릭에선 거의 안 보임, 팔로스루는 오른쪽 허리에서 끝남, 몸통 회전·손목 스냅 없음, 헛스윙은 높이 기본값 1.2 m로 오버헤드가 중간 스윙으로 보임, 팔로스루 뒤 0.37~0.42초에 1인칭 경로로 잠깐 튐
- 변경(doubles/court.js, 내 선수만):
  - 자동 백스윙: 내가 받을 공이 계획 타점 0.34초 전부터 0.10초 전까지 라켓을 뒤로(높은 공은 머리 뒤로, 팔꿈치 위), 몸통 오른쪽 코일. 키 누름/제스처 중에도 그대로
  - 포워드 스윙 0.07초 가속(ease-in), 손목 스냅(열림 → 정면 → 엎음)
  - 팔로스루 0.30초 감속(ease-out): 오버헤드는 앞을 지나 왼쪽 골반·무릎 앞까지(오른쪽 겨냥은 앞-오른쪽 아래), 드라이브·커트는 몸을 가로질러 반대쪽 가슴, 언더는 앞-위, 헤어핀·블록은 짧게. 몸통은 왼쪽으로 회전
  - 짧은 유지 후 0.3초 천천히 준비 자세로 복귀, 몸통도 함께 복귀. 백핸드는 좌우 반대
  - 헛스윙도 선택된 샷 종류로 스윙 모양 결정. 테스트용 shuttleLab.ownHead/pose 추가
- 검증: npm test 94/94. 브라우저 연습 경기에서 라켓 헤드 위치(선수 기준) 기록 - 클리어: -0.12초 머리 뒤 0.6 m·코일 -0.13 → 타점 앞 1.8 m → +0.2~0.3초 왼쪽 0.6 m·높이 0.2~0.3 m·몸통 +0.54 → +0.7초 준비 자세. 드라이브: 옆 뒤 → 앞 → 반대쪽 0.96 m. 블록: 짧게 끝(0.86 m)
- 남은 것: 상대·파트너 캐릭터 스윙(player-motion.js 클립)은 그대로. 실제 화면 느낌은 사용자 확인 필요
- writer: Claude. 커밋·배포 안 함

## 2026-12-03 · 마우스는 샷 선택만, 라켓은 콕 쪽으로 부채꼴 추적, 포핸드/백핸드 구분 없음 (Claude, 미배포)

- 요청(사용자 그림 + 참고 영상 "Professional Wii Sports Tennis Players"): 마우스/드래그 결대로 라켓이 움직이지 말고, 흔든 방향으로 샷만 정해 게임의 정해진 스윙(백스윙·타격·마무리)을 하게. 라켓은 착지 지점·콕 위치를 따라감. 포핸드/백핸드 구분 없이 양쪽 같은 모양(위 최대 ~ 아래 최대 부채꼴, 손은 몸 옆 곡선)
- 변경:
  - doubles/court.js 대기 자세: 콕(내가 받을 공이면 계획 타점) 쪽으로 라켓을 내밀고 높이에 따라 위로 세움 ~ 옆으로 눕힘 ~ 아래로 내림(각도 -55°~+81°), 손은 몸 옆 곡선(가슴 높이에서 가장 바깥). 좌우 전환은 몸 앞을 지나 부드럽게. 랠리 밖에서는 오른쪽 기본 자세. 마우스/드래그 오프셋 제거(라켓 직접 조작 없음). 3단 구역(readyZone) 대신 연속 각도
  - 백스윙 판단도 부채꼴 상태(높이·쪽)로
  - HUD 직전 타구에서 "포핸드/백핸드" 표기 제거, 조작법 구역 그림 "왼쪽/오른쪽", 설명 문구(마우스는 샷만 고름, 정해진 동작으로 콕 쪽에서 휘두름)
- 검증: npm test 94/94. 브라우저(마우스 모드): 천천히 마우스 이동 전후 라켓 위치 동일, 콕 왼쪽 0.87 m·높이 1.8 m일 때 라켓 헤드 왼쪽 약 1.0 m, 서브 때 오른쪽, 랠리 중 마우스 플릭 3회 모두 스윙 발생(제스처로 샷 선택)
- 참고: 로컬 D1이 실제 database_id로 바뀌어 비어 있어 로컬 마이그레이션 다시 적용. 개발 서버 5173(+MWG_WORKER), wrangler dev 8787 재시작
- writer: Claude. 커밋·배포 안 함

## 2026-12-03 · Wii Sports식 라켓 메커니즘 (Claude, 미배포)

- 요청: 사용자가 가져온 분석·프롬프트(GPT 작성, Wii Sports 테니스 영상 기준) 중 라켓 메커니즘 부분 적용
- 변경:
  - 대기·추적(doubles/court.js): 내 코트로 오는 콕만 추적(도착 1.25초 전부터 점점, 0.55초 전 완전), 멀리 있거나 상대 쪽이면 기본 자세(오른쪽, 라켓 세움)로 천천히 복귀, 각도 -46°~+74°로 과한 꺾임 제한
  - 스윙 방향: 마우스/드래그 제스처의 마지막 구간 방향(좌/우/상/하)으로 타격 뒤 라켓이 이어서 휘둘러짐(길이 1.1 m 고정, 몸 앞을 지남), 몸통·손목도 그 방향으로. 키보드는 샷별 기본 마무리
  - 구질(doubles/simulation.js strike): 화면에 EARLY가 뜨는 타격은 코스가 흔들리고(좌우 ±0.4×반폭) 클리어·리프트·드라이브·푸시가 7% 길게, LATE는 파워 82%·거리 80%로 짧고 수비적
- 그대로 둔 것: 착지 마커(프롬프트는 낙하 막바지에만 표시였으나 사용자가 예전에 끝까지 보이게 요청), 설정 객체 분리(5항)
- 검증: npm test 94/94. 브라우저(마우스): 콕이 상대 쪽일 때 라켓 오른쪽 0.88 m·높이 1.96 m(기본 자세), 오는 콕 왼쪽이면 -0.39 m·오른쪽이면 1.04 m, 오른쪽 플릭 → 타격 뒤 라켓 오른쪽으로, 왼쪽 플릭 → 왼쪽으로(5회 모두). 시뮬레이션: 같은 늦은 타격(BAD-LATE) 착지 3.58 m → 2.68 m, PERFECT·GOOD 결과는 변경 전과 동일. EARLY(BAD)는 시뮬레이션에서 만들 수 없어(그 전에 헛스윙) 수치 확인 못 함
- 참고: 실서버(Cloudflare)는 simulation.js를 함께 쓰므로 EARLY/LATE 변경은 서버 재배포 때 온라인에도 적용됨
- writer: Claude. 커밋·배포 안 함

## 2026-12-03 · Wii 영상 기반 라켓 구현 프롬프트 (GPT)
현재 3인칭 경기와 Claude의 12-03 콕 추적 기준선을 확인했다. 두 사용자 영상은 실제 브라우저 플레이어에서 쇼츠 6.00–7.54초(0.14초 간격), 긴 영상 34.50–36.70초(0.20초 간격)를 판독하고 닌텐도 Wii Sports 설명서와 대조했다. docs/racket-head/wii-racket-gameplay-prompt.md에 샷별 입출력, 접촉과 복귀, 테스트 장면을 담았다. 현재 요청은 AI 전달용 문서이며 새 게임 구현이나 배포는 수행하지 않았다. 다음 단계는 구현 담당자가 현재 보이는 접촉과 실제 판정 시각을 동일 피드에서 계측하는 것이다.

## 2026-12-03 · GPT · 3인칭 연속 라켓 스윙과 손 도달 제한
사용자 승인 범위는 3인칭 경기의 새 라켓 표현과 손 이격 제한이다. doubles/court.js의 기존 3인칭 준비·스윙별 위치 덮어쓰기를 third/swing.js의 상체 기준 단일 경로로 교체했다. 준비 추적은 감쇠를 사용하며 스윙은 타점 양쪽에서 같은 속도 접선을 공유하고 재입력은 현재 자세·속도로 시작한다. 같은 타구의 pending→확정 재시작을 막았다. 정타·파워샷의 강제 정지를 3인칭에서 없앴고(doubles/match.js), 손과 라켓을 함께 상체 기준 48 cm 이내로 제한했다. 마지막 4 cm에서 완만한 제한, 파트너·상대 라켓 잔상도 보이는 라켓 기준. tests/third.test.mjs 회귀 검사 2건 추가.
검증: npm test 96/96, git diff --check 통과. Orca 브라우저에서 실제 /play/?view=third&mode=practice 시작, 같은 경기 렌더러에 스매시·드라이브·언더·먼 오버헤드 각 31프레임씩 입력. 내 손 최대 거리 데스크톱 46.14 cm, 모바일 설정 46.15 cm. 모바일은 데스크톱의 게임 렌더러 설정으로 확인. 판정 보조 범위 바깥쪽의 콕은 손을 늘리지 않고 가까운 방향으로 가리킨다. 숫자는 상체 기준점~손 중심이다. 다음은 사용자 직접 조작감 확인. 로컬 미리보기, 미배포. writer GPT.

## 2026-12-03 · Claude(GPT 인계) · 3인칭 임팩트 타이밍과 임팩트 전후 정면 라켓 면

- 인계: Codex 'Astra human motion lab' 대화가 토큰 한도로 07:37 이후 종료(orca agent list 상태 done). 마지막 요청: 라켓 면에 콕이 맞는 순간 공 출발, 임팩트 전후 약 0.3초 라켓 면이 콕 정면을 보고 정면으로 치고 팔로스루까지 정면 유지, 평소엔 자유롭게. Codex는 원인(스윙 애니메이션이 가속 시간을 이동량으로 늘려 물리 출발보다 라켓이 늦게 도착)만 찾은 상태였고 코드 반영은 없었다(third/swing.js 변경분은 직전 완료 작업인 48 cm 제한·연속 스윙). writer: Claude(claude-da). 다른 Claude 세션 없음.
- third/swing.js
  - 가속 시간 advance=clamp(p.strikeAt-now, .012, .24): 라켓이 타격 자세에 도착하는 시각 = 시뮬레이션 공 출발 시각. 이동량에 따른 연장(travel/23)을 제거했다.
  - 타격 자세의 축: 스트링 중앙은 콕 위치에 두고, 축을 샷이 나가는 방향에 수직으로 눕힌다. 손이 닿지 않으면(48 cm 제한) 손 도달 원뿔 경계 72방향 중 면이 가장 정면이 되고 원래 축에 가까운 것을 고른다.
  - 나가는 방향: court.js가 상대 코트(+y), 조준 좌우(p.aim×0.45), 샷별 출발 각도 LEAVE로 경기 좌표에서 계산해 라켓 좌표로 넘긴다. 없으면 shotDirection()을 쓴다. LEAVE는 실측 출발 각도에 맞췄다(스매시 −2°, 드라이브 7°, 클리어 47°, 언더 50°, 수비 커트·헤어핀 39~53°).
  - 면 창 faceWindow: 임팩트 −0.15~+0.15초(끝 0.05초는 블렌드) 동안 roll을 squareRoll()로 바꿔 면 법선이 콕 속도 방향과 평행하게 한다(임팩트 전엔 날아오는 콕, 후엔 나가는 공). 양면 중 현재 roll에 가까운 쪽을 고르고, 창 밖에서는 기존 스윙 roll 그대로다. 축과 진행 방향이 거의 평행하면(수직 성분 20% 미만) 바꾸지 않는다.
  - 공개 함수 racketAxes, squareRoll, faceWindow, shotDirection, LEAVE, motion.impactAt.
- doubles/court.js: 콕 속도와 나가는 방향을 라켓 좌표로 넘긴다. 확인용 getter ownNormal()과 ownShaft()를 추가했다.
- tests/racket-face.test.mjs(신규, .gitignore 허용 추가) 5건: 도착=출발 시각(먼 쪽에서 오는 스윙 포함), 임팩트 때 스트링 중앙-콕 2 cm 이내, 창 안 면 정렬과 창 밖 원래 roll, 축 평행 시 null, 손이 닿는 타점에서 축 수직·면 0.97 이상.
- 검증: npm test 101/101, build, git diff --check 통과. 실제 렌더러 측정(.cache/third-impact-check.js, 연습 공 8종, 모두 PERFECT)에서 공 출발 프레임의 스트링 중앙-콕 거리는 1.5~2.2 cm. 나가는 공 기준 면 정면도는 변경 전 0.41~0.91, 변경 후 스매시 1.00, 푸시 0.99, 공격·수비 커트 0.96, 언더 0.86, 블록 0.82, 드라이브 0.76, 헤어핀 0.69, 클리어 0.64였다. 회전(roll)은 모든 경우 주어진 축에서 가능한 최대치(측정값=이론 최대)였다.
- 한계·제안: 클리어·드라이브·헤어핀은 타점이 몸에서 멀어 48 cm 손 제한 안에서 축이 콕 쪽으로 곧게 뻗을 수밖에 없다(기하학적 한계). 시험 측정(되돌림 완료): 손 제한 55 cm이면 클리어 0.71·드라이브 0.85·헤어핀 0.77, 60 cm이면 0.75·0.90·0.82. 손 제한 완화는 사용자 결정 대기(현재 48 cm 유지).
- 화면: 후방 카메라에서는 임팩트 순간 라켓이 캐릭터 머리와 타격 링에 가려 면 방향의 육안 판단이 어려워 수치로 검증했다. 증거 .cache/guide/shots/impact-sheet.jpg.
- 상태: 로컬 미리보기, 커밋·배포하지 않음. 다음 단계는 사용자가 http://localhost:5173/play/?view=third&mode=practice 에서 직접 조작감을 확인하고 손 제한 완화 여부를 결정하는 것.

## 2026-12-03 · Claude · 준비 자세·카메라·AI 연습 난이도, 시스템별 폴더 정리와 1인칭 삭제

- 사용자 요청: (1) 라켓 준비 자세는 정면에서 볼 때 그림처럼(오른쪽 허리 옆 손, 라켓이 몸 앞을 사선으로 지나 얼굴 쪽, 날이 보이는 각도)로 하고, 콕이 네트를 넘어올 때부터 빠르게 콕을 따라감. (2) AI 연습 상대 난이도 전부 상향. (3) 시스템·파트별 폴더 정리로 토큰 효율을 높이고, 앞으로 해당 시스템만 꺼내 작업. 1인칭 게임은 삭제하되 관련 지식·데이터는 보관. (4) 카메라를 조금 뒤로.
- 인계 상태: Codex 07:37 이후 쓰기 없음(done), 다른 Claude 세션 없음. writer: Claude(claude-da).
- (1) game/racket/swing.js: READY 자세 {x .30, y −.18, z −.18, heading −1.341, elevation 1.069, roll .203}. 정면 법선 성분 0이라 정면에서 날이 보인다. 추적은 follow(콕이 우리 코트로 넘어오고 내가 받을 공일 때 0.12초에 1, 아니면 0.4초에 0)로 준비 자세와 추적 자세를 섞고, 감쇠 강도 17→최대 28. court.js가 crossed(콕 y<0 && 상대가 친 공)를 넘긴다.
- (2) game/rules/ranks.js practiceSkill: 이동 ×1.12, 반응 ×0.75, 실수 ×0.6, 공격 +0.08, 코스 +0.10. simulation start()가 연습 모드 상대(aiTier)에만 적용한다(파트너·랭크 경기 제외). s.aiSkill로 노출.
- (4) court.js preset: PC h 3.4→3.65·back 4→4.8, 모바일 가로 h 3.9→4.15·back 4.4→5.2, 모바일 세로 back 6.6→7.0.
- (3) 폴더 정리(백업 .cache/backup/before-reorg-20261203.tar, 245개 파일): doubles/ + third/ + 루트 physics.js → game/{rules,screen,render,racket,guide,audio,online,assets}. 초기 3인칭 시제품(third/game·shuttle·timing·third.css, play3/)은 archive/third-prototype/, 최초 SHUTTLE LAB(루트 game.js·style.css·renderer3d.js·motion.js·footwork-clips.js, data/, 전용 테스트 3개)은 archive/shuttle-lab/, doubles/evidence는 docs/evidence/, doubles/pose-keys.js는 motion-lab/pose/로 옮겼다. 경로는 import·HTML·tests·tools·server/src·README·docs에 일괄 반영했고, 이 작업 기록의 과거 경로는 그대로 두었다. dev-server.mjs와 tools/build-playtest.mjs는 game/ 아래 런타임 파일(js·css·glb·wav·json·webp·png, 제작 원본 폴더 제외)을 자동 허용·배포한다. /play3는 /play/로 넘긴다. .gitignore는 game/·archive/ 전체와 docs/evidence의 기존 추적 7장, docs/SYSTEMS.md를 허용한다. 옮긴 추적 파일 51개 모두 새 위치에서 허용되며, 새로 올라가는 것은 overhead-keys.json(4 KB) 정도다.
- 1인칭 삭제: archive/first-person/에 court·match 원본과 README(지식 요약)를 남겼다. game/render/court.js에서 1인칭 라켓 경로, createRacketReady 준비 자세, third 분기, preparation getter를 제거했다(585→542줄). game/screen/match.js에서는 누르고 끄는 스윙(held 입력·addDelta·finishSwing·버튼 겹침 처리·onpointerup), 중앙 거리 표시(#aim-dist·centreDistance·aimReadout), F키 콕 보기, 1인칭 정타 멈춤(hitStop), third 분기를 제거했다(857→799줄). held 변수는 공용 코드 참조 때문에 항상 null로 남겼다. simulation.js의 readSwing·focusFactor는 테스트·서버가 써서 유지했다. 제거 중 lastRelease 선언이 같이 지워져 createCourt가 실패한 것을 브라우저에서 발견해 복구했다.
- 문서: docs/SYSTEMS.md(시스템 지도·작업별로 열 파일), archive/README.md, README 프로젝트 구조, AGENTS.md에 '시스템 단위 작업' 규칙(사용자 지시) 추가.
- 검증: npm test 92/92(보관한 SHUTTLE LAB 테스트 11건 제외, 새 테스트 2건 포함), node tools/build-playtest.mjs(54개 파일, 13 MB), git diff --check, server wrangler deploy --dry-run 번들 성공. 개발 서버 5173을 MWG_WORKER=http://127.0.0.1:8787로 재시작했고, 새 경로 200, 제작 원본·옛 파일 404, /play3→/play/ 308, /api 프록시 200을 확인했다. ego-browser: 로비, /play/ 3인칭 연습(선수 3, 서브 대기→마우스 플릭 롱 서브로 랠리 시작, 오류 0, 60 fps), /m/ 로드. 임팩트 측정 스매시 결과는 정리 전과 동일(면 1.00, 1.5 cm). 브라우저 15초 실행 제한 때문에 측정 스크립트는 종목을 나눠 돌린다.
- 미결: README의 게임 설명(조작법·타구 시스템 등)은 1인칭 기준이 남아 있어 3인칭 기준 갱신이 필요하다(사용자 확인 대기). 손 거리 제한 완화(48 / 55 / 60 cm) 결정 대기. 커밋·배포하지 않음(로컬 미리보기).

## 2026-12-03 · Claude · 영상 기준 라켓 메커니즘(팔로스루), README·명칭 통일

- 사용자 요청: 48 cm 유지. 팔로스루가 안 보이니 영상(youtu.be/uLHEfbE7hds, Wii Sports Tennis)을 직접 보고 라켓 스윙·팔로스루·치기 전 스윙·공 따라가는 시스템·임팩트 등 전체 메커니즘을 영상처럼. README는 '3인칭' 대신 '배드민턴 간단 웹 온라인 게임'으로 통일.
- 영상 분석: ego-browser로 34.45~36.00초를 0.05초 간격으로 앞쪽 선수 주변 확대 캡처(.cache/swing-ref/near-34.jpg). 추적(공 쪽 몸 옆에 라켓을 세워 듦) → 짧은 백스윙 → 몸 앞 임팩트 → 반대쪽으로 수평으로 뻗은 팔로스루를 약 0.5초 유지 → 라켓을 세우며 다음 공 쪽으로 복귀. 라켓은 늘 몸 실루엣 밖에 있다.
- 수정 전 진단(게임 카메라 타임라인 −0.2~+0.7초, .cache/swing-ref/before-*-sheet.jpg): 팔로스루 0.29초 뒤 곧바로 복귀했고, 마무리·준비 자세가 큰 머리 뒤에 가려 거의 보이지 않았다.
- game/racket/swing.js: FINISH(정방향 기준, 팔로스루 쪽으로 대칭). high는 반대쪽 골반 아래 {x .36,y −.22,z −.20,heading 1.9,elevation −.75}, mid는 반대쪽 어깨 높이 수평 {x .40,y .05,z −.18,heading 1.65,elevation .05}, low는 반대쪽 어깨 위 {x .25,y .25,z −.25,heading .9,elevation .9}. roll 0으로 면이 위를 향해 뒤 카메라에서 보인다. 플릭 좌우(|x|>.2)로 마무리 쪽을 고른다. FOLLOW_TIME .34(네트 앞 .16), HOLD_TIME .30(.12) 동안 마무리를 유지하고, 다음 공이 넘어오면(crossed) 유지를 끊는다. 유지 직후 0.3초는 복귀 감쇠 10(이후 17)으로 천천히 돌아간다. 추적 자세는 몸 옆 x ±.36, 바깥 기울기 heading ±1.25, 높이 각 −.6~1.2. 손 48 cm 제한은 그대로다.
- 수정 후(.cache/swing-ref/after-*-sheet.jpg): 스매시는 반대쪽 골반 아래, 드라이브는 반대쪽 어깨 수평 마무리를 +0.35~+0.7초 유지해 몸 밖에서 보였다.
- 명칭 통일: README 전체를 현재 게임 기준으로 다시 썼다(마우스 흔들기·키보드 QWE/ASD·모바일 조작, 타구표·구역, 타이밍·파워, 모드 4종, 온라인 서버 실행·배포). 스크린샷 8장을 현재 화면으로 교체했다(docs/images: lobby, match-intro, match, follow-through(신규), controls(신규), tier-select, shop, profile). 화면 문구 '3인칭 · 업데이트 중'→'업데이트 중'(game/guide/guide.js), '3인칭은 계속 다듬는 중이에요'→'계속 다듬는 중이에요'(game/screen/match.js), m/index.html 제목·aria. docs/SYSTEMS.md의 명칭 규칙도 고쳤다.
- 테스트: tests/racket-face.test.mjs에 팔로스루 반대쪽 마무리와 유지, 다음 공이 오면 유지 해제 1건 추가.
- 검증: npm test 93/93, build, git diff --check 통과. 개발 서버 5173을 MWG_WORKER로 재시작(세션 교체로 꺼져 있었음).
- 상태: 커밋·배포하지 않음. 다음 단계는 사용자 직접 플레이 체감 확인(마무리 유지 0.3초, 복귀 속도). writer: claude-f1.

## 2026-12-03 · Claude · AI 전 등급 난이도 상향, Wii 영상 궤적을 그대로 옮긴 라켓 스윙

- 사용자 요청: AI 난이도 전부 상향. 샷·타격 기준은 정한 그대로 두고, 스윙을 휘두르는 메커니즘만 영상(youtu.be/uLHEfbE7hds)과 99% 일치하도록 통째로 바꿀 것.
- AI: game/rules/ranks.js 모든 등급 프로필에 SHARPER(이동 ×1.08, 반응 ×0.8, 실수 ×0.7, 공격 +0.05, 코스 +0.06, 상한 공격 .9·코스 .99) 적용. 파트너·상대, 랭크·연습 모두 해당되고, 연습 상대 practiceSkill 추가 강화는 그대로다. 국가대표 공격 .85에 맞춰 tests/rotation.test.mjs 구질 경계 롤을 .88/.92로 바꿨다.
- 측정 방법(.cache/swing-ref/): 영상 30.60초(드라이브, 접촉 31.17)와 34.30초(스매시, 접촉 34.53)부터 60프레임씩 캡처. 색 마스크로 Mii 머리 중심 대비 라켓 머리 위치(머리 반지름 단위)와 라켓 축 각도를 뽑았다(extract.py → video-track.json). 게임은 같은 시점(접촉 −0.3~+1.37초, 1/30초 간격)을 기록하고(round-46.mjs, timeline.js) compare.py가 비교한다. 위치 일치 = 1 − RMS 오차/영상 궤적 퍼짐(크기 한 배율 맞춤), 각도 일치 = 1 − 평균 각도 오차/90°.
- 스윙 데이터: 게임 카메라 행렬을 뽑아(court.js toyCamera·toyProject, 측정용 getter) 영상 프레임마다 그 화면 위치·각도가 나오는 라켓 자세를 역산했다(solve.py, build.py → wii-table.json). 두 장면을 평균한 표를 game/racket/swing.js WII에 넣었다.
- game/racket/swing.js 구조(바깥 함수·면 정렬·48 cm·임팩트 시각 그대로): 스트로크 하나를 키프레임 열로 재생한다(모양 보존 3차 접선, 시작 속도 이어받기). 추적 자세 유지 → 접촉 0.05~0.06초 전 백스윙(드라이브·로브는 아래·뒤 backMid, 오버헤드는 어깨 뒤 backHigh) → 접촉 자세(p.strikeAt에 정확히) → +0.08초 몸 앞 수평 통과(cross) → +0.13~0.23초 반대쪽 높이 → +0.27~0.40초 머리 옆으로 감김 → +0.60초 반대쪽 낮게 수평 → 1.10초까지 유지(서서히 4 cm 처짐) → 0.13초 동안 위로 넘어오며 복귀. 백핸드는 좌우 대칭. 다음 공이 넘어오면 +0.30초 이후 유지를 끊고 복귀한다. 네트 앞 짧은 샷은 기존 짧은 마무리. FOLLOW_TIME .60, HOLD_TIME .50, RECOVER_TIME .133, CUT_AFTER .30. 추적 자세는 영상의 '몸 옆에 세운 라켓'(trackHigh)과 낮은 공용(trackLow)을 공 높이로 섞는다. 자동 백스윙(wind 자동)은 영상에 없어서 뺐고 버튼을 누를 때만 감는다.
- 유지한 기준: 사용자 그림의 준비 자세(READY, 콕이 네트를 넘기 전까지)와 '넘어오면 따라감', 접촉 위치·면 정렬(샷·타격 기준).
- 측정 결과(위치 / 각도):
  - 수정 전 전체 구간: 11.2% / 59.3%.
  - 수정 후 실제 랠리(after2): 29.7% / 66.9%. 드라이브는 강해진 AI가 0.46초 만에 받아쳐 팔로스루가 끊긴 것이라 영상과 상황이 다르다.
  - 수정 후, 받아치기 없이 스윙만(after2-iso): 51.1% / 85.8%. 팔로스루 구간(+0.1~+1.2초)만 보면 78.9% / 94.7%(수정 전 −36.4% / 61.6%).
  - 참고: 영상 속 Wii 스윙 두 번끼리도 같은 지표로 48.5% / 85.6%(접촉 뒤 63.3% / 89.3%)다. 접촉 위치가 공마다 달라 99%는 영상끼리도 나오지 않는다.
  - 남은 차이: 접촉 전 준비 자세(그림 기준 사선 vs 영상의 몸 옆 세움)와 접촉 순간 위치(공 위치=타격 기준). 실험으로 준비 자세만 영상식으로 바꾸면 61.1% / 89.5%였다(코드에는 넣지 않음, 사용자 결정 대기).
- 화면 확인: .cache/swing-ref/cmp-smash.jpg(게임 위·영상 아래, 같은 시점 7장).
- 검증: npm test 93/93(tests/racket-face 팔로스루 테스트를 새 의미로 수정: 높이 먼저, 낮은 수평 유지, 유지 뒤 준비 자세 복귀), node tools/build-playtest.mjs, server wrangler deploy --dry-run, git diff --check 통과.
- 상태: 커밋·배포하지 않음(로컬 미리보기). 제안 대기: 준비 자세를 영상식(몸 옆 세움)으로 바꿀지. writer: Claude.

## 2026-12-03 · Claude · 준비 자세를 영상식으로 (사용자 승인)

- 사용자 결정: "영상식으로 해줘". 앞 기록의 제안(준비 자세를 영상처럼 몸 옆에 세워 듦)을 채택. 그림 기준 사선 준비 자세는 폐기.
- game/racket/swing.js: READY = 영상 추적 자세(trackHigh) {x .403, y −.02, z −.119, heading .125, elevation .177, roll −2.882}. 콕이 네트를 넘을 때까지 기다리지 않고, 내가 받을 공이 생기면(target) 바로 따라간다. 오른손잡이 기준으로 가운데·머리 위 공은 포핸드 쪽에 두고, 왼쪽으로 확실히 온 공(x < −.3)만 백핸드 쪽으로 옮긴다. 접촉도 x < −.12일 때만 백핸드 마무리.
- tests/racket-face.test.mjs: 준비 자세 테스트를 새 의미로 수정(몸 옆 오른쪽 준비 → 공 쪽으로 이동).
- 측정(위치/각도): 스윙만 60.9% / 90.0%(팔로스루 구간 78.9% / 94.7%). 실제 랠리: 스매시 61.4% / 88.4%, 드라이브는 AI가 0.46초 만에 받아쳐 팔로스루가 끊겨 10.8% / 52.5%(정상 동작).
- 검증: npm test 93/93, build 통과. 개발 서버 5173(LAN 192.168.0.4:5173)과 로컬 멀티 서버 8787(wrangler dev --local)을 켜 둠. 커밋·배포하지 않음. writer: Claude.

## 2026-12-03 · Claude · 카메라 조금 뒤로, 화각 조금 넓게

- 사용자 요청: 카메라 거리 조금 더 뒤로, 화각 조금만 더 넓게.
- game/render/court.js preset(): 같은 내려다보는 각도를 유지하도록 높이를 거리 비율로 함께 올리고 0.6 m 뒤로, 화각 +4°. PC h 3.65→4.11·back 4.8→5.4·fov 50→54, 모바일 가로 h 4.15→4.63·back 5.2→5.8·fov 54→58, 모바일 세로 h 7.6→8.25·back 7.0→7.6·fov 74→78.
- 확인: npm test 93/93, 1280×720 연습 화면 캡처(.cache/swing-ref/cam-after.png). 커밋·배포하지 않음. writer: Claude.

## 2026-12-03 · Claude · 배포 (사용자 요청)

- 사용자 요청: "배포해줘".
- 커밋 94c9f1c(main, 109개 파일: Wii식 스윙·영상식 준비 자세, AI 전 등급 상향, 시스템별 폴더 정리·1인칭 보관, 카메라 뒤로·화각 +4°, README, 멀티 서버 소스) → origin/main 푸시. Vercel 자동 배포 확인: https://badminton-web-game.vercel.app 의 game/racket/swing.js(WII.cross)·court.js(h 4.11·back 5.4) 새 버전, /play/ 200, /api 프록시 200.
- 게임 서버: game/rules(ranks.js) 변경을 반영하려고 server에서 npx wrangler deploy. mwg-server 버전 1332a066-45b0-4747-8534-f41669d9c74d.
- 커밋 전 npm test 93/93. writer: Claude.

## 2026-12-03 · Claude · 개발자 마스터 계정 2개

- 사용자 요청: 개발자 전용 마스터 계정 2개(kimjaemin, kimjaemin1). 로그인하면 상점 등 모든 기능을 쓸 수 있게.
- game/rules/masters.js(신규): MASTER_ACCOUNTS 이름 목록, isMaster, minPassword(마스터 이름만 4자 이상 허용, 일반 계정은 그대로 8자). 비밀번호는 코드·문서에 두지 않고 계정 DB에 솔트+해시로만 저장된다.
- server/src/accounts.js, lobby/accounts.mjs: 프로필에 master 표시, 비밀번호 길이 검사에 minPassword 적용.
- lobby/home.js·home.css: 마스터 배지, 상점 코인 ∞·모든 장비 열림·카테고리별 장착(astra-equipment, lobby/sync.js로 계정 동기화), 등급 보상 전부 '사용 가능'. game/screen/match.js: 랭크 경기 모든 등급 선택 가능(승급 집계는 내 등급 경기만, 서버 규칙 그대로).
- 장비 능력치 효과는 원래 구현되어 있지 않아(미리 보기) 장착만 저장된다.
- 로컬(wrangler dev D1)에 두 계정 생성, 로그인 master:true 확인. 브라우저: 로비 'kimjaemin 초심 마스터', 상점 장착 동작(.cache/master-shop.png), 난이도 8개 모두 열림.
- 검증: npm test 94/94(tests/lobby 마스터 테스트 추가), wrangler deploy --dry-run.
- 배포(사용자 요청): 커밋 a61aa08 main 푸시(Vercel 자동 배포, masters.js 반영 확인), mwg-server 버전 debf6de2-eec5-47d6-a6fb-a1f1fe5a4262. 운영 서버에 두 계정 생성(201), 로그인 master:true 확인. writer: Claude.

## 2026-12-03 · GPT · 경기 카메라 비교 조사
현재 기준선은 game/render/court.js의 preset·pose·chase이다. PC 기본 높이 4.11 m·후방 5.4 m·수직 화각 54도, 공격 수신 근접 보정과 수비 하강, 모바일 수평 회전, 화면 보호 대상에 파트너가 없는 점을 확인했다. 닌텐도 공식 Switch Sports 배드민턴·복식 테니스 영상의 1~8초를 1초 간격으로 추출해 확인했고, 세가의 도쿄 2020 배드민턴 보도자료 이미지와 Mario Tennis N64 공식 설명서를 대조했다. 검토용 프레임은 .cache/camera-comparison-source.jpg와 .cache/sega-badminton-camera.jpg에 있다. 복식은 후방에서 네트와 팀 간격을 유지하고 높은 클리어에만 여백을 주며 빠른 수비 때 줌을 유지하는 방향을 제안했다. 이번 요청은 조사·설명이며 게임 파일 변경은 없고 실제 조작감 A/B 비교는 미실시다. 다음 단계는 사용자 선택 후 같은 랠리에서 비교하는 것이다. writer GPT.

## 2026-12-03 · GPT · 복식 후방 카메라 적용
사용자가 승인한 수비 줌 유지·파트너 포함·수비 올려보기 삭제를 game/render/court.js에 적용했다. 화면별 기본 화각을 고정하고 후방에서 아래를 보는 각도로 두 선수의 발과 머리를 구도에 포함한다. 높은 콕은 시점을 들어 올리고 필요하면 뒤로 이동해 담는다. 수비 중 거리 복귀를 보류하고 타구 직후의 화각 효과를 제거했다. 단식은 내 선수만 구도 계산에 포함한다.
Orca 브라우저에서 AI 연습 복식을 시작하고, 같은 경기 렌더러에 클리어→스매시→파트너 블록 궤적을 입력해 960×540, 360×740, 740×360 각각 96프레임을 검사했다. 스매시 구간 후퇴 거리 변동은 세 화면 모두 0 m였다. 두 선수 머리·발의 최대 화면 좌표 절댓값은 0.784 이하, 콕은 0.750 이하(화면 끝 1)였다. 데스크톱 4장 .cache/defence-camera-check.jpg. npm test 94/94, git diff --check 통과. 로컬 검증, 미배포. 다음 단계는 실제 사용자 수비 조작감 확인. writer GPT.

## 2026-12-04 · Claude · 캐릭터 비율, 이펙트 제거, 3키 조작·대시 키, 경기 UI 정리, 멀티 지연 보정

- 사용자 요청(12-03 밤): 머리와 캐릭터를 작게(콕이 가려짐), 이펙트 제거, 대시 키 설정·모든 키 커스텀, 경기 UI 단순화(유입자가 쉽게, AI 티 안 나게), 멀티 최적화(렉·입력 불일치·키보드/마우스 혼합·각자 설정), 키보드 칠 수 있는 범위 확대, 샷 키를 공격·올리기·놓기 3개로.
- 인계: GPT의 카메라 작업(court.js, 23:25 마지막 쓰기, 기록 완료)을 기준선으로 유지. 터미널 유휴 확인 후 writer Claude.
- 캐릭터(game/render/figure.js, court.js): 머리 77%(HEAD_SCALE)로 조금 낮게, 몸 88%(모바일 97%), 신발·손 축소. 카메라와 콕 사이에 선수가 있으면(콕보다 0.8 m 이상 가까울 때) 반투명(30%)으로 바뀐다.
- 이펙트 제거(court.js): 라켓 스윙 궤적(내 것·AI), 판정 색 콕 궤적, 타격 링·가시(PERFECT/GOOD/BAD). 날아가는 콕 뒤의 흐린 선 하나만 남김.
- 키(game/screen/match.js, game/guide/guide.js): 키보드 샷 키 3개(기본 W 공격, Q 올리기, E 놓기), 대시 키(기본 L-Shift, 누른 방향으로·없으면 앞으로; 두 번 누르기 대시도 유지). 키 설정을 마우스 방식(이동·대시·점프)에도 열고 방식별로 저장(settings.keys / settings.mouseKeys). 예전 6키 바인딩은 무시. 경기 중 아래 안내가 세 키가 지금 무슨 샷이 되는지 보여 준다.
- 샷 결정(game/rules/simulation.js keyShot): 공격 = 네트 앞 1.25 m 이상 푸시 / 머리 위 2.0 m 이상 스매시 / 그 외 드라이브(수비 포함). 올리기 = 머리 위 클리어, 아래 언더. 놓기 = 네트 앞 1.25 m 아래 헤어핀(←/→ 크로스), 머리 위 드롭(←/→ 공격 커트), 1.25 m 이상 공격 커트, 아래 수비 커트. 서브: 놓기 = 쇼트, 나머지 = 롱. 예전 샷 이름도 그대로 받는다.
- 칠 수 있는 범위(simulation.js): 랠리 중 콕 위치를 0.32초 기록. 손에 안 닿는 스윙은 뒤로 키보드 0.12초·마우스 0.06초(온라인은 + 지연 최대 0.25초) 안에 닿았던 위치에서 친다(콕을 그 자리로 되돌려 지금 타구). 키보드는 앞쪽 대기도 0.17→0.27초.
- 멀티(match.js onlineStep, server/src/room.js): 내 이동은 내 화면이 먼저 움직이고 위치를 서버에 보낸다(서버는 대시 속도+여유 안이면 채택, 자기 코트 안으로 제한) → 서버 쪽으로 끌려가는 현상 제거. 서브 배치·1.6 m 넘는 차이만 서버 위치로 맞춤. 표시 시계를 스냅샷에 부드럽게 맞추고, 콕은 최신 스냅샷에서 같은 물리로 표시 시각까지 진행, 다른 선수는 속도로 이어 그리며 보간. 내 스윙 기록(시작·타점)은 로컬 값을 유지해 라켓이 두 번 휘두르지 않음. 스윙은 화면에 콕이 보인 시각(at)을 보내고 서버가 그만큼 되돌려 판정(지연 보정). 스냅샷 30→40 Hz, 입력 30→40 Hz. 키보드·마우스 혼합은 원래 서버가 둘 다 받음(각자 자기 설정으로 판정되어 전달).
- UI(game/screen/court.css 끝 블록, match.js): 경기 중 로고 숨김, 점수를 가운데 위 한 줄 알약 모양으로, 직전 타구 패널 제거, 안내 문구 가운데 아래, 'RALLY 00' → '랠리 n', 파워 게이지는 기울기·빛 없는 작은 칸, 아래 키 안내 흐리게(마우스 올리면 진하게), 둥근 버튼·대화상자, COURT 01 라벨 제거, 제목 자간 완화. 스크린샷: .cache/ui-before-*.png / ui-after-*.png, settings-keys.png, help-keyboard.png.
- 문서: README 조작 표, docs/keyboard-controls.md 전면 개정.
- 검증: npm test 97/97(tests/three-keys.test.mjs 신규: 3키 매핑, 0.05초 늦은 키보드 스윙 성공, 0.5초 늦으면 실패; 되돌리기 없이는 같은 스윙이 헛스윙임을 확인), build, wrangler --dry-run, git diff --check. ego-browser: 연습 키보드 이동·대시, 온라인 친구 방 2인(키보드 A·마우스 B) 동시 접속 → A 이동이 즉시 반영되고 B 화면에도 같은 위치, A 롱 서브 후 두 화면 시각·콕 높이 일치, 콘솔 오류 0. /m/ 로드 정상.
- 미확인: 실제 원격 지연(핑 100 ms 이상) 환경 체감, 마우스 스윙의 온라인 랠리 타구(자동화로 흔들기 입력 불가). 커밋·배포하지 않음. writer: Claude.

## 2026-12-04 · Claude · 키보드 누르면 바로 스윙, 타이밍·거리 파워, 상대 위치 기준 코스

- 사용자 요청: '누르고 있기 = 백스윙, 떼는 순간 = 스윙'이 아니라 누르는 순간 빠른 백스윙 후 바로 스윙. 파워는 누른 타이밍과 콕 임팩트 타이밍·거리로. 누를 때 방향키로 코스(↑ 가운데, ← 왼쪽, → 오른쪽). 코스는 상대 위치 기준(사용자 그림: 왼쪽 상대의 왼쪽 / 두 사람 사이 / 오른쪽 상대의 오른쪽, 한 줄 포지션이면 방향 그대로). 조작법 설명도 그에 맞게.
- game/screen/match.js: 충전(charge)·떼기 처리 제거, keyboardShot(type) - keydown에서 바로 스윙. force {type, power:1, aim:lane(-1/0/1), lane:true, auto:true}. 서브는 놓기 = 쇼트, 나머지 = 롱(파워 .75).
- game/rules/simulation.js: force.auto면 파워 = (.45 + .55 × 타이밍) × 거리 보정. 타이밍 = 이상 시점에서 0.04초 이내 1, 0.26초에서 0. 거리 보정 = 콕과 몸 거리 0.75 m에서 벗어날수록 최대 −30%. laneX(id, lane): 상대 두 명의 x(타자 시점) 정렬 → 왼쪽 (L−반폭)/2, 가운데 (L+R)/2, 오른쪽 (R+반폭)/2. 간격 0.9 m 미만이거나 한 명이면 ±반폭×0.62 / 0. 사이드라인 안쪽 0.3 m까지.
- server/src/room.js: force.lane·auto 전달.
- 조작법(game/guide/guide.js): '치는 법' 3단계 문구 교체, 코스 그림(위에서 본 상대 코트, 빨간 원 상대 둘, 초록 타원 세 코스) 추가. README·docs/keyboard-controls.md 4절 개정.
- 검증: npm test 99/99(tests/three-keys: 상대 위치 기준 코스 착지 순서·한 줄 포지션, 제때 친 파워 > 늦게 친 파워 추가), build. ego-browser: 키보드 E 한 번 누르기로 쇼트 서브, 조작법 화면 캡처(.cache/help-keyboard.png).
- 커밋·배포하지 않음. writer: Claude.

## 2026-12-04 · Claude · 타이밍 5단계·삑샷, 샷 키 중 이동 정지, 커트/드롭 위치 구분

- 사용자 요청: 판정을 EARLY · GOOD · PERFECT · BAD · LATE 5단계로(EARLY·LATE 약하고 삑샷 확률, GOOD·BAD 파워 준수·삑샷 조금, PERFECT 세고 삑샷 없음; 삑샷 = 코스·구질 정확도). 샷 키와 방향키를 같이 누를 때 캐릭터가 움직여 못 치는 문제 → 그때는 움직이지 않게. 머리 위 놓기: 코트 중간~앞은 커트, 뒤는 드롭, 커트가 드롭보다 빠름. 네트 앞 헤어핀, ←/→ 크로스 헤어핀, 방향키는 코스.
- game/rules/simulation.js: gradeFive(error) - ±0.07초 PERFECT, 0.07~0.18초 이르면 GOOD·늦으면 BAD, 그 밖 EARLY/LATE. GRADE_EFFECT 파워 1/.85/.62, 삑샷 0/.15/.45, 게이지 15/8/3. 키보드 파워 = 판정 파워 × 거리 보정(최대 −15%). 마우스는 흔든 파워 × (.6 + .4 × 판정 파워). 삑샷: 코스 ±반폭 55% 흔들림, 파워 ×.85, 거리 ×.74~.88. lastShot.grade·mishit 기록. 이전 EARLY 흔들림·LATE 약화 규칙은 이것으로 대체. keyShot 'place' 머리 위: 네트에서 4.1 m 넘게 뒤(rearLine)면 드롭, 아니면 커트 - 방향키는 샷을 바꾸지 않고 코스만(네트 앞 크로스 헤어핀만 예외).
- game/rules/physics.js: 네트 위에서 치는 공격 커트를 같은 타점 드롭 속도 ×1.2(최대 75)로 출발, 착지 거리에서 brake로 떨어짐. 측정: 같은 자리에서 커트 43.7/67.0/117.8 vs 드롭 36.5/55.9/98.2 (−2.5/−3.5/−5.2 m, 2.1 m 타점).
- game/screen/match.js: 샷 키를 누르고 있는 동안·누른 뒤 0.3초는 이동·대시 입력 0(방향키는 코스 조준만). HUD·라켓 옆 판정을 5단계로, 삑샷이면 '· 삑샷' 표시, BAD 색. 시작 안내 '샷 키를 누르면 시작'.
- 조작법·문서: 키보드 가이드에 5단계 표·삑샷 설명·커트/드롭 위치 구분·샷 키 중 이동 정지, 마우스 가이드 판정 문구, README, docs/keyboard-controls.md.
- 테스트: tests/doubles.test.mjs의 strikeAt을 고정 난수(.99, 삑샷 없음)로 바꾸고, 예전 판정 기준 두 곳을 새 기준으로 수정(늦은 커트 0.08~0.18초는 네트를 넘김; 0.18초 GOOD/BAD 드라이브는 코스 유지·속도 80% 이상·PERFECT보다 느림, EARLY/LATE는 그보다 느림). tests/three-keys에 5단계 경계·PERFECT 삑샷 없음·EARLY 삑샷과 파워 감소·놓기 뒤쪽 드롭/중간 커트 추가. npm test 101/101, build, wrangler --dry-run.
- ego-browser: 키보드 연습에서 Q 누른 채 ← → 위치 그대로(1.79), Q를 뗀 뒤 ← 유지 → 이동(0.16).
- 커밋·배포하지 않음. writer: Claude.

## 2026-12-04 · GPT · 스포츠 게임 UI 시안 비교
로비와 경기 HUD 디자인 탐색 요청에 맞춰 Nintendo Switch Sports 배드민턴·테니스 공식 경기 프레임, TopSpin 2K25 공식 설명서 6쪽의 점수·타이밍 표시, EA SPORTS FC 25 FC IQ 공식 Team Tactics 화면을 확인했다. 현재 로비 선수와 복식 후방 카메라 화면을 참고해 각 안에 로비와 경기 HUD가 함께 있는 독립 이미지 3장을 생성하고 표시 순서대로 1 클럽하우스, 2 대회 중계, 3 복식 전술 노트로 기록한다. 결과는 Codex generated_images/01a1efdd-2c6f-7731-ae1d-ee5555178704에 보관. 정적 시안 단계이며 게임 파일 변경 및 배포는 없다. 다음 단계는 사용자 선택에 따른 요소 조합이다. writer GPT.

## 2026-12-04 · Claude · 서버 재시작, 모바일 고정 조이스틱과 3버튼

- 사용자 요청: 서버 다시 켜기, 모바일 조이스틱 고정, 버튼식으로 키보드처럼 3개(공격·올리기·놓기) 똑같이.
- 서버: wrangler dev(8787)와 dev-server(5173, MWG_WORKER) 재시작, 둘 다 200.
- game/screen/match.js: 조이스틱은 stickHome에 고정, 중심 150 px 안 터치만 잡음. #shot-pad(놓기·올리기·공격·대시) 버튼 - pointerdown에 keyboardShot, 코스는 조이스틱 x(±0.35), 누르는 동안·0.3초 정지(aimingStill을 모바일에도), 대시는 조이스틱 방향(없으면 앞). 버튼 아래에 지금 나갈 샷 이름. 서브 안내·시작 문구 수정. 드래그 스윙은 유지, '드래그 → 스윙' 표시는 숨김.
- game/screen/court.css: 오른쪽 아래 엄지 버튼 배치(공격 96 px, 올리기·놓기 78 px, 대시 58 px 점선).
- game/guide/guide.js: 모바일 조작법을 키보드 안내와 같은 구성(touch 모드)으로 - 고정 조이스틱, 버튼 3개, 5단계, 코스 그림. README·docs/keyboard-controls.md 5절.
- 확인: ego-browser 모바일 에뮬레이션 844×390, 390×844에서 버튼 표시, 놓기 버튼으로 쇼트 서브(.cache/mobile-land.png, mobile-port.png). npm test 101/101.
- 커밋·배포하지 않음. writer: Claude.

## 2026-12-04 · Claude · 모바일 점수판·파워 게이지 PC와 같은 정리

- 사용자 요청: 모바일 점수판과 파워 게이지도 PC처럼 단순하게.
- game/screen/court.css 끝 블록(body.mobile #arena …, 예전 모바일 규칙보다 우선): 경기 중 로고 숨김(자리 유지해 메뉴 버튼은 오른쪽 그대로), 점수 알약(가로: 위 가운데, 세로: 왼쪽 위), 파워는 기울기·빛 없는 작은 칸 + '파워 n%'(가로: 왼쪽 위, 세로: 점수 아래), 안내 문구는 그 아래 가운데·작은 글씨.
- 확인: ego-browser 모바일 844×390, 390×844 (.cache/mobile-land.png, mobile-port.png) - 메뉴 버튼과 겹침 없음. npm test·build.
- 커밋·배포하지 않음. writer: Claude.

## 2026-12-04 · Claude · 통통한 마스코트 캐릭터 시안 (게임 미반영)

- 사용자 요청: 폼폼푸린 캐릭터 제작, 이미지처럼 체형 반영한 시안.
- 폼폼푸린은 산리오 저작권 캐릭터라 그대로 만들지 않고, 체형(머리·몸 일체형 통통한 몸, 짧은 팔, 작은 발)만 반영한 오리지널 시안으로 제안: 살구색 몸·크림색 얼굴과 배, 짧은 세모 귀, 머리 위 셔틀콕 깃털 장식, 떠 있는 손 + 라켓.
- 파일: .cache/mascot/preview.js(three.js 시안), .cache/mascot/draft.png(정면 / 뒤쪽 비스듬히 = 경기 카메라 시점). 게임 파일 변경 없음. 사용자 선택 대기. writer: Claude.
- (추가) 사용자가 기존 캐릭터를 그대로(이후 색만 하얗게) 만들어 달라고 요청 → 기존 저작권 캐릭터 재현은 하지 않기로 하고, 하얀 오리지널 시안으로 대체: 아래가 넓은 통통한 일체형 몸, 짧고 둥근 세운 귀(분홍 속), 파란 머리띠와 셔틀콕 깃털 장식, 점 눈 + 볼터치, 짧은 팔·작은 발·꼬리, 갈색 외곽선. .cache/mascot/white.js, white-draft.png(앞·옆·뒤·경기 시점). 게임 파일 변경 없음.

## 2026-12-04 · Claude · 상점 장비(능력치), 강등, 라켓 디자인, 키보드 기본·레슨, 콕 미끄러짐·바닥에 남기기

- 사용자 요청 6가지(캐릭터 시안은 보류): 1) 상점 라켓(파워·컨트롤·수비·스피드)·신발(안정감·전진·좌우) 능력치, 유니폼은 디자인만, 그립 색 커스텀, 코스튬(모자·안경). 2) 3연패마다 1승 감소, 1/10에서 3연패면 한 단계 강등. 3) 참고 이미지와 같은 라켓 디자인으로 상점 출시. 4) 키보드 기본, 조작법 갱신, 튜토리얼을 샷별 레슨으로(레슨 시작, 샷 고르기, 코치 무실수·드라이브/커트/헤어핀은 5개 띄워준 뒤 랠리). 5) 콕이 바닥에서 속도에 비례해 미끄러짐. 6) 레슨 중 친 콕이 바닥에 계속 남고, 왼쪽 위 샷 선택, 레슨을 바꾸면 사라짐.
- 2) game/rules/ranks.js applyResult/replay(LOSS_STREAK 3, DEMOTE_TO 5): 결과를 순서대로 재생. 내 등급 경기 승 +1(10승 승급), 어떤 승이든 연패 끊김, 내 등급 3연패마다 2승 이상이면 −1승, 0~1승이면 한 단계 아래 5/10, 초심은 0으로. 서버·로컬 계정에 ranked_log 테이블(server/migrations/0002_ranked_log.sql) - 예전 ranked_wins는 그대로 먼저 재생. 브라우저 게스트는 localStorage 'minton-ranked-log'. 경기 화면 등급 줄에 'n연패 · m번 더 지면 1승 감소/강등', 결과에 강등·1승 감소 문구. 로컬 D1 마이그레이션 적용 완료, 운영 D1은 배포 때 --remote 적용 필요.
- 5) game/render/court.js groundShuttles: 바닥에 닿은 콕이 수평 속도×0.32(최대 5 m/s)로 미끄러지다 감속 7 m/s²로 멈춤, 네트에 걸리면 네트 밑에 놓임. 경기에서는 다음 서브 때 정리(최대 8개).
- 4)·6) game/screen/match.js: 조작 기본값 키보드(v<5 저장값의 'mouse'는 예전 기본값이라 1회 키보드로), 튜토리얼 = 레슨: 소개 문구 키보드 기준, '레슨 시작', 시작 버튼 옆과 레슨 중 왼쪽 위에 샷 칩 8개(스매시·클리어·드롭·커트·드라이브·헤어핀·언더·수비), 친 공·PERFECT 수 표시, 레슨 중 keepShuttles(최대 400) - 다른 레슨을 고르면 콕 정리 후 새로 시작. 감도 저장(calibration) 단계는 없앰(예전 저장값은 그대로 사용). game/rules/simulation.js lesson()/coachReturn: 코치는 내 공이 코치 코트 깊숙이(드라이브는 코트 45% 지점) 내려오거나 네트 앞에서 낮아지면 그 자리에서 반드시 받아 침 - 오버헤드 레슨은 리프트, 수비는 스매시(낮으면 드라이브), 드라이브는 드라이브, 헤어핀은 헤어핀, 언더는 드롭. 드라이브·커트·헤어핀은 첫 5개 손으로 띄워준 뒤 랠리. FEEDS에 수비(스매시) 추가, 커트 피드는 코트 중간(커트는 중간~앞에서 나오므로). 자동 검증: 8개 레슨 40초씩, 코치 실수 0.
- 1)·3) game/rules/gear.js(신규, 규칙·서버 공용): 라켓 12종(공격형 4·수비형 3·컨트롤·스피드·올라운드 3 + 스타터), 신발 7종, 유니폼 8종, 그립 12색 + 직접 고르기, 코스튬 9종(머리 6·얼굴 3). simulation.js gearEffect: 파워(샷 파워를 100% 쪽으로/약하게), 스피드(판정 창 ±18%, 늦은 스윙 허용 ±30%), 컨트롤·안정감(삑샷 확률), 수비(스매시·빠른 드라이브 받을 때 손 닿는 범위 ±8%), 신발 전진·좌우(이동 속도 ±7%). 온라인은 접속 때 장비 id만 보내고 서버가 gear.js에서 능력치를 찾음. game/render/racket-model.js(신규): 참고 이미지 디자인(가는 어두운 프레임, 헤드 안쪽 네온 띠, 스트링 격자, T자 이음, 샤프트 줄, 감은 그립과 링) - 내 라켓을 장착 라켓 색·그립 색으로 그림. figure.js paintFigure·dressHead: 내 유니폼·신발 색, 코스튬. lobby/home.js 상점 다시 작성(5탭, 능력치 막대, 장착/잠금, 그림 미리보기), 장비는 'astra-equipment'(계정 동기화). 코인·구매는 아직 없음 → 마스터는 전부, 일반은 기본 장비.
- 검증: npm test 105/105(ranks 강등, gear 3건 신규), build, wrangler --dry-run, ego-browser: 레슨 화면·드라이브 레슨 자동 타격·바닥 콕 3개 남음/레슨 바꾸면 0개, 마스터 상점 5탭 장착 후 경기에서 빨강 라켓·화이트레드 유니폼·모자·선글라스 확인(.cache/lesson-*.png, shop-*.png, gear-game.png).
- 커밋·배포하지 않음. writer: Claude.

## 2026-12-04 · Claude · 레슨 선택을 목록 창으로, 하얀 입문 라켓을 기본 장비로

- 사용자 요청: 서버 다시 켜기. 튜토리얼 설명을 칸에 맞게 요약. 샷 선택을 버튼 줄 대신 급수 선택처럼 누르면 샷별 설명 목록이 뜨는 창으로, 레슨 중 왼쪽에 '레슨 방식 변경' 버튼으로 같은 목록. 기존 기본 라켓 디자인 대신 새 라켓 디자인의 전체 하얀색·낮은 능력치 입문 라켓을 기본 장비로.
- 서버: dev-server(5173) 재시작, wrangler dev(8787) 켜져 있음 확인.
- game/screen/match.js: LESSONS에 샷별 설명(how) 추가. 소개 문구 3줄로 요약. 시작 버튼 위에 난이도 버튼과 같은 모양의 '연습할 샷' 선택 버튼(#lesson-pick) → 메뉴 창 '레슨 방식' 패널(#lesson-view, 난이도 목록과 같은 tier-row: 번호·이름·설명·키) - 누르면 선택하고 닫힘. 레슨 중 왼쪽 위 바: '레슨 [현재 샷]', '레슨 방식 변경' 버튼(같은 창), 친 공·PERFECT. 레슨 중 바꾸면 콕 정리 후 새 레슨. 예전 칩 줄과 스타일 삭제.
- game/rules/gear.js: 스타터 라켓 → '스타터 화이트'(입문용, 능력치 40/42/40/40, 프레임·띠·스트링 모두 흰색, 기본 보유). 그립 기본색을 흰색으로(목록 첫 번째). tests/gear.test.mjs 수정(입문 라켓이 가장 약함, 중립 50은 효과 없음).
- 검증: npm test 105/105, build. ego-browser: 소개 화면, 목록 창(8개 샷 설명), 드라이브 선택 → 레슨 시작 → 하얀 라켓 확인, 레슨 중 '레슨 방식 변경' → 스매시로 바뀌고 창 닫힘·진행(.cache/lesson2-*.png).
- 커밋·배포하지 않음. writer: Claude.

## 2026-12-04 · Claude · 레슨에서 코스 보내기

- 사용자 요청: 튜토리얼(레슨)에서도 코스별로 보낼 수 있게.
- 확인: 시뮬레이션에서는 레슨 중 키보드 코스가 이미 동작(클리어·스매시·드라이브·드롭 모두 ←/↑/→ 착지 x −2.0/0/+2.0, 상대가 코치 한 명이라 코트 왼쪽·가운데·오른쪽 기준). 화면에서 안 되는 것처럼 보인 원인 두 가지를 고침.
- game/screen/match.js: 코치가 다음 공을 준비하는 'feed' 단계에도 방향키 입력을 받음(그동안 누른 방향키가 무시되어 다음 샷 코스에 안 들어가던 문제).
- game/rules/simulation.js coachChase: 랠리 레슨에서 내 공이 날아가는 동안 코치가 착지 지점 쪽으로 6 m/s로 뛰어감(예전엔 공 위치로 순간이동해 고른 코스가 안 보였음). coachReturn은 네트 바로 뒤(0.05 m부터) 떨어지는 공도 받게 해 코치 실수 0 유지 - 헤어핀·드롭·커트·스매시 60초 자동 랠리에서 코치 실패 0.
- 검증: npm test 105/105. 커밋·배포하지 않음. writer: Claude.

## 2026-12-04 · Claude · 코스 키 타이밍, 단식은 코트 기준, 기본 캐릭터 무지

- 사용자 요청: 방향키를 샷 키와 동시에 누르거나 샷 키 먼저 누르고 방향을 눌러도 코스가 되게. 레슨(단식)에서 원하는 방향으로 안 감 → 단식은 코트 기준. 캐릭터도 라켓처럼 기본은 아무것도 안 입힌 상태로.
- game/screen/match.js: 샷 키를 누를 때 잡고 있는 방향키, 없으면 0.16초 안에 눌렀던(이미 뗀) 방향키를 코스로. 샷 키 뒤 0.16초 안에 누른 방향키는 game.aimShot(온라인은 {t:'aim'})으로 아직 맞지 않은 스트로크의 코스를 바꿈.
- game/rules/simulation.js aimShot(id, lane): 대기 중인 키보드 타구의 aim 변경(네트 앞은 헤어핀/크로스 헤어핀도 전환). laneX: 단식이면 항상 코트 왼쪽·가운데·오른쪽(반폭 ±62%). server/src/room.js 'aim' 메시지.
- game/rules/gear.js: 기본 유니폼 '기본 흰 티'(흰 상의·흰 띠·밝은 회색 하의), 기본 신발 줄무늬도 흰 계열. 예전 파란 경기복은 상점 '블루 경기복'. 코스튬은 기본 없음.
- 검증: npm test 106/106(늦게 누른 ← 로 왼쪽 착지, 단식 왼쪽 착지 테스트 추가), build, ego-browser 기본 캐릭터 흰 옷·흰 라켓(.cache/plain-character.png). 커밋·배포하지 않음. writer: Claude.

## 2026-12-04 · Claude · 랠리 압박(득점) 시스템

- 사용자 요청: 같은 쪽(또는 가운데)에서 연속 공격하면 수비 공이 점점 짧아지고 수비 삑샷이 조금씩 늘게. 좌우로 번갈아 때리게 만들면 해당 없음 - 오히려 공격 속도·임팩트가 약해져 수비가 공격으로 전환할 수 있게. 네트 가까이서 공격할수록 득점 확률 ↑(네트 앞 ~95%, 중간 스매시/푸시 ~65%, 수비 타이밍이 맞으면 넘어올 수 있음). 스매시와 드롭을 섞으면 수비가 흔들려 삑샷↑(한 가지만 반복하면 해당 없음).
- game/rules/simulation.js: 랠리마다 팀별 s.press {lane, streak, swing, mix, last, defend}. 공격(스매시·푸시·드라이브·드롭·커트) 때 치는 위치를 타자 시점 왼쪽/가운데/오른쪽 3구역으로 보고 - 같은 구역이나 가운데면 streak+1, 반대쪽이면 swing+1·streak−1. 스매시↔드롭/커트 전환이면 mix+1(같은 샷 반복은 −1). 한 팀이 공격하면 상대 팀의 압박은 초기화. 효과: 공격 파워 ×(1−0.07·swing, 최대 4), 킬 확률 killChance(네트 거리, 샷) ×(1+0.06·streak)×(1−0.12·swing) 최대 0.97. 수비·중립 샷(리프트·클리어·블록·헤어핀)은 깊이 ×(1−0.06·상대 streak−0.04·상대 mix, 최소 0.62), 삑샷 확률 +0.025·연속 수비 수(최대 6)+0.05·mix(PERFECT 제외). killChance: 1.2 m 이내 0.95, 3.3 m 0.65, 그 뒤 줄어 최저 0.2; 드라이브 ×0.8, 드롭·커트 ×0.35.
  - 수비가 사람: 킬 확률 × 판정 계수(PERFECT 0.35, GOOD·BAD 0.6, EARLY·LATE 0.9)로 받아친 공이 힘없이 네트·내 코트에 떨어짐(beaten). 수비가 AI: 놓칠 확률 = max(기존, 킬×(1.1−0.2×등급 코스 정확도)).
  - 레슨(튜토리얼)에서는 압박 없음(코치 무실수 유지).
- 측정(.cache/kill-rate.mjs, 200회씩): 네트 1 m 득점률 0.88~0.91(AI B조~국가대표, 초심은 1.0), 2 m 0.80~0.83, 3.3 m 0.62~0.65, 5 m 0.36~0.42.
- 테스트: tests/pressure.test.mjs(킬 확률, 같은 쪽 연속 공격 streak·킬 증가, 좌우 번갈아 → 속도·킬 감소, 스매시·드롭 섞기 mix). tests/third.test.mjs의 '상위 AI가 사람 쪽으로 공을 보냄' 통계는 경기가 짧아져(한 경기 16타) 시드 3개 합산으로 바꿈(32/54). npm test 109/109, build, wrangler --dry-run.
- 커밋·배포하지 않음. writer: Claude.

## 2026-12-04 · Claude · 배포 (사용자 요청)

- 운영 D1에 0002_ranked_log.sql 적용(--remote). 게임 서버 mwg-server 배포(버전 49093838-3abf-4996-bfe3-64f449922090).
- 커밋 c6be6ac main 푸시 → Vercel 자동 배포 확인: gear.js(스타터 화이트)·simulation.js(pressure) 새 버전, /play/·/m/·/api 200, 마스터 로그인 standing {rank, wins, streak}.
- .gitignore에 tests/three-keys·gear·pressure 허용 추가. 배포 전 npm test 109/109. writer: Claude.

## 2026-12-04 · Claude · 모바일·조작법 안내 갱신, GitHub 정리, 배포

- 사용자 요청: 모바일도 업데이트, 모바일과 웹 조작법 업데이트, 파일 정리한 대로 GitHub 내용 다시 정리, 배포.
- 안내 문구: 로비 게임 시작 설명(PC: 방향키·W/Q/E·Shift·Space·코스·5단계 / 모바일: 고정 조이스틱·버튼·조이스틱 방향 코스), 로비 튜토리얼 카드 '샷을 골라 코치와 레슨 · 내 타이밍 익히기', play/index.html 예전 마우스 안내 문장 삭제, m/index.html '드래그 → 스윙' 표시 삭제. 모바일 가로 화면 안내 문구를 점수판 아래로 조금 내림.
- README 다시 정리: 소개(키보드 3키·코스·5단계·랠리 압박·레슨·장비·강등), 스크린샷 7장 새로 찍음(match, lesson, controls, shop, match-intro, mobile, lobby; follow-through 유지, tier-select·profile 삭제), 게임 모드(튜토리얼=레슨), 조작법(키보드 기본·마우스·모바일), 타구표는 마우스용으로 표시, 타이밍 5단계 표, 랠리 압박, 등급·승급·강등, 상점과 장비, 프로젝트 구조(gear.js·racket-model.js 등), 에셋(라켓 모델), 로드맵, 테스트 배지 109.
- docs/SYSTEMS.md: 새 파일·함수(gear.js, masters.js, racket-model.js, pressure·killChance·gradeFive·laneX·aimShot·레슨·강등)와 '자주 하는 작업' 줄 추가.
- GitHub 저장소 설명을 '1인칭 …'에서 '배드민턴 간단 웹 온라인 게임 · Three.js · 키보드 3키 조작 · 레슨 · 온라인 대전 · 8단계 등급'으로, 토픽 first-person 제거·multiplayer·cloudflare-workers 추가.
- 검증: npm test 109/109, build. 서버 코드 변경 없음(웹만 배포). writer: Claude.

## 2026-12-04 · GPT · 로비와 경기 HUD 추가 시안 4~8
사용자 요청에 따라 기존 1~3에 추가로 독립 이미지 5장을 제작했다. Codex generated_images/01a1efdd-2c6f-7731-ae1d-ee5555178704 기준 표시 순서와 파일 앞부분은 4 미니어처 체육공원 29629ac3, 5 스트리트 라커 f9e1b013, 6 코칭 스튜디오 ba197d48, 7 픽셀 야간 체육관 d908cfa3, 8 경기 기록석 204ae630이다. 출처는 GT7 World Map 설명서, Activision THPS 1+2 Advancement and Customization, NBA 2K25 Game Mode Breakdown, Sidebar Games Golf Story, FarSight PBA Pro Bowling 제품 페이지다. 각 안은 프로젝트 코트·선수 자료를 사용한 선택용 로비/HUD 그림이며, 도장·맵·득점 기록 등의 배드민턴 응용은 제안이다. 생성 결과 5장 확인. 다음 단계는 사용자 선택 후 조합. writer GPT.

## 2026-12 · GPT · UI 선택 시안 09–18
최근 로비·장비·레슨 기준선과 이전 1~8번을 확인하고, 요청대로 새 로비 및 경기 HUD 방향 10종을 탐색했다. 09 복식 페이스오프, 10 승급 능선, 11 레슨 믹스테이프, 12 라켓 아틀리에, 13 랠리 펄스, 14 복식 페스티벌, 15 코스 게이트, 16 대회 상황실, 17 착지 타깃, 18 선수 패스. docs/ui-concepts-09-18.html에 확대 가능한 독립형 이미지 모음과 공식 참고 자료를 담았다. HTML에서 내장 WebP 10개를 다시 읽어 유효성을 검증했다. 선택용 정적 시안이며 실제 게임 동작과 모바일 UI 구현은 범위 밖이다. 다음 단계는 사용자가 선택한 요소의 조합이며 적용 결정 전이다. writer GPT.

## 2026-12-04 · GPT · 대회장 로비 19–28
기존 로비의 게임 시작·AI 연습·튜토리얼을 기준으로 터널, 정문, 호출실, 관람석, 중계석, 웜업홀, 스트링 작업대, 주심석, 인터뷰존, 시상대 시안 10장을 제작했다. docs/ui-concepts-19-28.html에 확대 및 두 장 비교 기능과 그림을 내장했다. Python HTMLParser와 Pillow로 완성 HTML의 WebP 10개를 디코딩하고 크기와 파일 무결성을 확인했다. 이번 산출물은 로비 선택용 정적 이미지이며 다음 단계는 사용자가 고른 배경과 메뉴 구성의 조합이다. 적용 결정 전. writer GPT.

## 2026-12-04 · GPT · 배드민턴 공원 목적지 이미지
사용자가 고른 해질녘 미니어처 공원과 기존 로비 시안을 기준으로 체육관 입장, AI 셔틀 연습, 튜토리얼 첫 레슨, 향후 상점용 라켓 숍을 제작했다. docs/park-destinations/ 아래 gym-entry.png, ai-practice.png, tutorial.png, shop.png에 저장했다. 각 PNG를 Pillow로 열어 규격과 파일 무결성을 확인했다. 메뉴 연결은 별도 선택 사항이며 이번 요청은 이미지 시안까지 완료했다. writer GPT.

## GPT · 공원 목적지 3종 구성
사용자가 선택한 게임 시작 원화와 gym-entry.png의 RGB 픽셀 일치를 확인했다. docs/park-destinations/lesson-academy.png는 튜토리얼·AI 연습을 함께 표현한 사설 아카데미 입구, shop-front.png는 라켓 전문점 쇼윈도다. 두 PNG의 무결성을 Pillow로 확인했다. 요청 범위는 목적지 이미지 제작이며 실제 메뉴 통합은 별도 구현 사항이다. writer GPT.

## GPT · 세 목적지 입장 전환 미리보기
기준선은 docs/park-destinations의 gym-entry, lesson-academy, shop-front 원화다. docs/park-destinations/entry-preview/에 독립형 index.html, arena·lesson·shop 각 MP4와 대기용 JPG를 만들었다. 사람 없는 외관·내부 원화에 문짝의 3D 원근 투영과 전진하는 카메라를 합성했다. ffprobe 기준 각 1280×720, 30 fps, 155프레임. Ego 브라우저에서 B조 경기 시작, AI 연습 실행, 상점 즉시 입장과 대회장 복귀를 확인했다. 이 결과는 입장 연출 선택용이며 실제 게임 메뉴 연결은 별도다. writer GPT.

## 2026-12-04 · Claude · 코어 시스템 개선 지시서 0~8 (사용자가 Claude 직접 진행 지시)

- 사용자 지시서(0 공통 점검 ~ 8 타구음) 진행. 5번은 판정 기준이 아니라 "세 키가 어떤 샷이 되는지" 표시 오류라고 사용자가 정정 → 판정은 그대로, 표시만 수정. GPT는 같은 시간 docs/ 아래 UI 시안 작업 중(게임 코드 파일 겹침 없음), 이 기록은 끝에 덧붙임.
- 0) server/src/room.js SHOT_KEYS에 grade·mishit·kill·pressure·beaten·seq 추가. 점검: practiceSkill은 AI 연습 전용(의도), 압박은 레슨 제외 전 모드, 장비·코스(aim)·대시 곡선은 오프라인·온라인 공통.
- 8 버그) 타구음이 객체 비교라 온라인 스냅샷마다 반복 재생 → simulation.js lastShot.seq(타구 번호) 추가, match.js 타구음·도전과제 기록을 seq 기준 1회로, onlineStep은 같은 seq면 기존 lastShot 객체를 유지(샷 이름표·꼬리선·카메라 회전도 한 번만 반응).
- 5) match.js keyContext: 높은 콕은 내 손이 닿는(2.6 m 이하) 하강 구간의 가장 높은 지점으로, 앞/뒤는 지금 위치가 아닌 칠 자리(plan.standY)로 계산 → 높게 뜬 공은 Q 클리어 · W 스매시 · E 드롭(코트 중간~앞이면 커트) 표시. keyShot 판정 기준은 변경 없음.
- 1) ranks.js 포인트제: PROMOTE_POINTS 100, 승 +(10+1.5×점수차) 12~40, 패 −(5+1.2×점수차) 6~30, 100 이상 승급(남는 점수 최대 30 이월), 0 미만 강등(60P에서 시작), 초심은 0 하한, 다른 등급 경기는 미반영, 승급전 = 최소 승리(12P)로 승급 가능(88P 이상). 예전 기록: 승 +10(10승=승급 유지), 마진 없는 패 −3. 연패 규칙 삭제. ranked_log.margin(server/migrations/0003_ranked_margin.sql, 로컬 DB는 자동 ALTER). match.js 결과에 점수차 전송·'+23P (63/100P)' 표시, 로비 등급 카드 P 표시. 로컬 D1 마이그레이션 적용, 운영은 배포 때 --remote 필요.
- 2) 대시: match.js dashInput - 0.3초 동안 사인 곡선으로 최대 2.1배까지 올랐다 내려오고 방향도 섞임(키보드·마우스·모바일, 오프라인·온라인 예측 공통). room.js는 연속 boost(1~2.2) 수용. court.js poseOwn: 대시 속도에 따라 몸 앞 기울기·보폭·발 높이 보간.
- 3) 카메라: court.js chase에 임계 감쇠 스프링(위치·속도 유지)으로 anchorX/Z·lift·zoom 이동, 'needed' 강제 스냅 제거(필요하면 빠른 스프링). 단식은 데드존 0.5 m·추종 0.78로 더 따라감. GPT의 복식 후방 카메라 기준(수비 줌 유지·파트너 포함)은 유지.
- 4) 파트너 AI: 수비 자리 목표를 0.3초마다 다시 읽고 0.35 m 넘게 바뀔 때만 따라감(레슨 제외).
- 6) 발 위치: 사람 타구는 발(선수 위치)과 타점 바닥 거리 0.55 m 이내면 그대로, 1.45 m면 파워·속도 −22%(입력 방식·온라인 공통). 키보드의 예전 거리 보정은 이것으로 대체.
- 7) 투명벽: launch 목표 x의 코트 안쪽 고정 제거(±반폭+1.2 m까지 계산), 고른 코스는 라인 0.08 m 안쪽까지. EARLY/LATE로 끝까지(|aim|>0.85) 겨누면 0.4 m 밖까지, 삑샷은 거기서 더 흔들려 실제 아웃 가능. PERFECT·GOOD·BAD 정상 타구는 안쪽 유지(기존 테스트 통과).
- 8) game/audio/impact-audio.js: 샷별 프로필(샘플·피치·음량·밝기) + 합성 레이어(낮은 thump, crack, PERFECT ping, 커트 swish, 삑샷 clack). 판정별 음색: PERFECT 밝고 큼, GOOD/BAD 보통, EARLY/LATE 둔하고 작음, 삑샷은 둔탁한 프레임 소리. 파워 샷은 더 크고 낮은 울림. 새 녹음 파일 없음(라이선스 변화 없음). soundProfile() 순수 함수.
- 테스트: tests/core.test.mjs 신규(타구 번호, 발 위치 파워, 아웃 가능/PERFECT 안쪽, 파트너 지연, 타구음 프로필), tests/ranks.test.mjs 포인트제로 교체. npm test 113/113, build, wrangler --dry-run.
- 브라우저: 온라인 2인(키보드 A·마우스 B) 이동·롱 서브 동기화·콘솔 오류 0, 레슨 목록 창 동작, 연습 키보드 이동·대시·쇼트 서브. 미확인: 실제 소리 청취(자동 브라우저는 오디오 출력 확인 불가), 높은 공에서의 키 안내 실화면, 카메라·대시 체감.
- 커밋·배포하지 않음(운영 반영 시 D1 0003 --remote 먼저). writer: Claude.

## GPT · 프로필용 홀로그램 선수증
사용자의 두 번째 참고 이미지에서 원본 선수증을 투명하게 분리했다. docs/profile-pass/의 original-cutout.png와 reference-cutout.svg가 원본 외곽판, player-pass.png와 player-pass-base.png가 리본을 정리한 재제작 예시 및 개인화 바탕이다. blueprint.html에 기준 좌표, 텍스트 맞춤, 8단계 등급 선택과 320px 표시 예시를 구현했다. PNG 알파 채널 및 원본 외곽을 확인했고, 브라우저에서 긴 이름과 실업 선수 등급이 지정 폭 안으로 들어가는 것을 검증했다. 프로필 적용을 위한 설계 단계로 실제 계정 연결은 이후 적용 범위다. writer GPT.

## GPT · 홀로그램 선수증 정면
사용자 요청에 따라 선수 자세와 홀로그램 소재를 기준으로 정면 바탕을 생성했다. docs/profile-pass/player-pass-front-base.png와 같은 바탕에 이름·등급을 합성한 player-pass-front.png는 1586×992 투명 PNG다. blueprint.html을 정면 기준 좌표로 변경했다. 브라우저에서 설계도 표시와 이름·등급을 확인하고 완성 PNG를 시각 확인했다. 실제 프로필 연결은 별도다. writer GPT.

## 2026-12-05 GPT · 실제 게임 공원 로비와 입장 영상

- 기준선은 albacore의 lab/ui 최신 공원 강변 v2, 원화 간판 호버, 축소 프로필, 대회장·레슨장·상점 영상이다. 사용자 요청에 따라 실제 게임의 루트 페이지에 이식했다. 실험실의 가상 이용자·장비와 시뮬레이션 경기 대신 기존 계정·승급·실제 경기와 장비 저장을 사용한다.
- 변경 파일은 index.html, lobby/home.js, lobby/park.js, lobby/park.css, lobby/park-avatar.js, lobby/park/의 런타임 이미지·영상 15개, game/screen/match.js의 공원 입장 경로, dev-server.mjs, tools/build-playtest.mjs, .gitignore 및 이 기록이다. 실서버에서 집계하지 않는 세 가지 현황은 대시로 표시한다. 싱글 정규전은 게임의 21점 기준을 유지한다.
- 검증: localhost:5173/ Chromium에서 프로필 접힘/펼침, 단식 정규전 실제 서브 진입, 복식 AI 연습 B조 상대·C조 파트너 15점, 헤어핀 레슨 시작, 상점 영상 종료·WebGL 모델과 라켓 12종·신발 탭, 입장 취소 뒤 레슨 접수, 멀티 친구·빠른 대전 메뉴를 확인했다. 390×844 터치 에뮬레이션에서 루트→신청→영상→/m/ 실제 서브 진입 확인. 영상 바이트 범위 206 확인. 화면 기록 .cache/park-game-lobby.png, .cache/park-game-academy.png.
- node --check, npm test 113/113, node tools/build-playtest.mjs 성공. 배포 산출물에 공원 자산 15개 포함. 실제 휴대폰·다중 사용자 온라인 랠리는 이번 확인 범위 밖이다. 로컬 게임 적용 완료, 운영 배포 전. writer GPT.

## 2026-12-05 GPT · 승인된 공원 UI/UX 전체를 실제 게임에 연결

- 기준선과 결정. 사용자가 albacore 작업공간의 `lab/ui` 최종 공원 화면·입장·경기 표시를 선택했다. 그 화면 안에서 기존 PC·모바일 실제 코트를 실행한다. 위의 부분 이식 기록을 대체한다.
- 화면과 진입. `index.html`, `lobby/park.js`, `park.css`, `park-avatar.js`, `park/` 자산, `home.js`·`home.css`, `play/index.html`, `m/index.html`, `game/screen/entry.js`·`match.js`·`court.css`. 종목 신청서·도장, 건물 영상, 대결 선수증, 경기 설정·점수·타구 판정·결과, 공원 복귀를 연결했다. 상점에서 미보유 장비도 미리 착용할 수 있고 보유 장비만 저장한다. 코트는 신청 단계에서 미리 준비하고 같은 인스턴스로 경기한다.
- 실제 데이터. `lobby/accounts.mjs`, `game/rules/ranks.js`, `game/online/online.js`, `server/src/{accounts,index,room,queue}.js`와 계정 테스트. 실제 전적·등급 및 대기/코트 수를 사용하며, 친구 접속은 준비 중으로 안내한다. 공원 대회는 15점 기준이며 이전 등급 점수 계산을 사용한다. 레슨은 연속 랠리에서도 샷마다 세 번째 리턴을 치면 선택한 다음 샷으로 넘어간다. 완료 카드에 리턴 횟수와 PERFECT 횟수를 각각 표시한다.
- 검증. 싱글 서브부터 실제 0 대 15 결과·프로필 반영, 두 브라우저의 친구 방 입장·서브 동기화, 빠른 매칭 대기·경기·종료 집계, 복식 AI 연습, 선택한 드롭→클리어 순서로 키 입력 6리턴 후 완료, 상점 피팅, 390×844 모바일 에뮬레이션에서 터치 코트 입장과 설정 복귀를 확인했다. `npm test` 113/113, `node tools/build-playtest.mjs` 및 Worker `wrangler deploy --dry-run` 성공. 검증 화면은 `.cache/park-final-*.png`.
- 실행 환경. 공원·멀티·계정 통합 서버 http://localhost:5174/ (로컬 Worker 8787). 로컬 SQLite 개발 서버는 5173. 운영 배포는 사용자 결정으로 보류했다. 실물 모바일과 운영 환경은 미검증. 정적 제공 파일은 `dev-server.mjs`, `tools/build-playtest.mjs`, `.gitignore` 기준. 다음 단계는 로컬 체감 확인. 담당 writer GPT/Codex.

## 2026-12-06 GPT · 공원 신청 횟수, 경기 HUD와 이동, 네트 놓기와 파워 스매시

- 사용자 기준. 로비와 경기 표시의 디자인은 공원 최종본, 경기 표시의 위치·내용은 공원 이식 전 실제 코트 기준. 신청서 번호는 모든 모드에서 실제 경기가 시작된 횟수다. 입장 영상·취소·재접속 준비만으로는 증가하지 않는다. 계정은 경기 ID로 중복을 제거하며 기존 등급·온라인 기록을 가져왔다. 게스트는 이 브라우저의 기록을 사용한다. 과거에 저장하지 않던 연습·레슨·중도 종료 이력은 소급할 수 없다.
- 이미지와 화면. 세 간판 원화 안쪽 치수와 기울기에 맞게 글자와 셔틀을 한 면으로 조정했다. 보내 준 8번 배너에서 선수와 테두리를 그대로 쓰고 이름·등급을 실시간 표시한다. 코트 좌우 바깥에 배치하고 옆 공간이 모자라면 머리 위로 올린다. 원래 점수·코스 키·미니맵·게이지·라켓 옆 타구명·레슨 안내를 공원 스타일로 복원하고 중복 로그·중앙 대형 타구 글자·대시 이펙트를 제거했다.
- 렌더·입력. 물리 상태 앞뒤를 보간하여 오프라인 선수·콕을 그린다. 발밑 원을 같은 3D 시점의 코트 바닥에 그린다. 온라인 서브 위치·사이드라인 경계를 서버와 맞추고 샷 뒤 방향키는 160 ms 조준 후 이동을 재개한다. 키 안내의 궤적 계산 반복과 관중 애니메이션 비용을 줄이고 렌더링이 지속적으로 밀릴 때만 3D 해상도를 조절한다. 화면 글자는 원래 해상도로 렌더링한다.
- 샷. 네트 앞 E는 높이에 관계없이 헤어핀 또는 좌우 크로스 헤어핀. 드라이브와 스매시는 계속 충전하며 100%를 소비하는 타구는 스매시뿐이다. 콕이 맞는 위치에서 비행 방향으로 민트·금색 빛과 짧은 원을 표시한다. 웹 브라우저에서 검사 도구로 100%로 설정한 뒤 실제 스매시 입력으로 boost와 임팩트 애니메이션을 확인했다.
- 변경 파일. index.html, lobby/{park.js,park.css,park/player-banner.png,accounts.mjs}, game/{screen/match.js,screen/court.css,render/court.js,render/crowd.js,rules/simulation.js,rules/ranks.js,guide/guide.js}, server/{src/accounts.js,src/room.js,migrations/0004_play_entries.sql}, tests/{lobby,third,three-keys}.test.mjs, docs/keyboard-controls.md, 이 기록.
- 검증. 정규·AI 연습 단식/복식, 헌볼 레슨, 두 창으로 친구·빠른 대전 단식/복식 이동과 코트 상태, 모바일 390×844 실제 터치 이벤트 이동, 신청서 번호 증가 및 계정 API 중복 방지 테스트. npm test 113/113, 정적 빌드와 Worker dry-run 성공. 로컬 D1 0004 적용. 화면 기록 .cache/detail-{signs,game,power,touch}.png. 통합 서버 http://localhost:5174/. 실물 모바일·원격 네트워크·4대 실기기 복식은 미검증. 운영 배포는 유보. 담당 writer GPT/Codex.
- 마지막 온라인 복식 확인은 같은 PC 브라우저 2개에서 각각 2초간 진행했다. 친구 방은 2.37 m 이동·프레임 간격 95백분위 25.0 ms, 빠른 방은 1.96 m 이동·16.7 ms였고 양쪽에서 서브 뒤 랠리를 확인했다. 실제 네트워크 지연을 분리해서 측정한 값은 아니다. 점수 전환 중 누른 방향키도 다음 서브까지 기억한다.

## 2026-12-06 · Claude · 코덱스 인계(사용량 한도) — 12-05 두 메시지 마무리

- 인계: 코덱스가 2026-12-06 09:59 사용량 한도로 중단(세션 로그 task_complete error). 이후 파일 쓰기 없음 확인 후 writer Claude. 남은 범위는 사용자의 12-05 메시지 두 개(① 버벅거림·간판 정렬·3-2-1 삭제·배너 화살표·점수판 왼쪽 위·설명글 제거·기술명 한글/색/박스 제거, ② 인게임 컨셉·선수/파트너/상대 배너·단식/복식 시작 대형과 서브 전 자유 이동·모바일 대시 위치와 버튼 위치 설정·기술명 타점 고정·파트너 방향 수비·모바일 공원 배경).
- 코덱스가 이미 반영한 것(코드·화면으로 확인): 간판 가운데 정렬, 왼쪽 위 점수판(우리/상대), 경기 중 큰 안내 문구 제거(키 안내 줄만 유지), 기술명 한글(커트·언더·드라이브·드롭·스매쉬·클리어·푸쉬·크로스 헤어핀)·판정 색(EARLY/LATE 빨강, GOOD/BAD 주황, PERFECT 초록)·박스 제거·타점 위치에 고정 후 사라짐, 선수 배너, 시작 대형(복식: 서브/리시버 앞쪽·나머지 뒤 가운데, 단식: 각자 서비스 코트)·서브 전 서버·리시버 제외 자유 이동(서버와 동일 규칙), 파트너가 자기 쪽 공을 맡고 그쪽으로 수비, 모바일 대시 버튼을 다른 버튼 가까이·버튼 위치 편집(game/screen/touch-layout.js, park 설정), 모바일 세로 공원 배경(lobby/park/park-mobile.webp, 레슨장 오른쪽 위·대회장 왼쪽 가운데·상점 오른쪽 아래).
- Claude 마무리: lobby/park.js 멀티 대결 카드의 3·2·1·시작! 카운트다운 삭제(카드만 0.5초 뒤 시작). server/wrangler.toml ALLOWED_ORIGINS에 localhost/127.0.0.1:5174 추가 - 공원 통합 서버(5174)에서 친구 방 만들기가 403('이 주소에서 요청할 수 없습니다')으로 막히던 문제. 운영 주소 목록은 그대로.
- 검증: npm test 115/115, build, wrangler --dry-run. ego-browser 5174: 친구 방 생성(코드 발급) → 두 번째 창 입장, 양쪽에서 상대 표시 확인. 코덱스 화면 기록 .cache/dec6-*.png(간판·점수판·모바일 로비·모바일 코트). 미확인: 두 창 실제 랠리(코덱스가 같은 날 앞서 확인), 실기기 모바일, 원격 네트워크.
- 마이그레이션: 운영 반영 시 D1 0003(margin)·0004(play_entries) --remote 필요. 커밋·배포하지 않음. writer: Claude.

## 2026-12-06 · Claude · 키보드 전용, 배너, 모바일 배치, 크로스플레이, 라이브 공원

- 사용자 지시(12-06): 키보드가 기본이며 마우스 조작 삭제. 배너는 닉네임 길이에 맞추고 입장할 때만 표시하며 가슴 높이 옆(모든 게임). 모바일 세로 공원 간판 위치, 모바일 배너를 더 옆으로. 대시 버튼은 점프 버튼으로 바꿔 놓기 오른쪽·올리기 왼쪽 아래에 두고, 대시는 조이스틱 같은 방향 두 번. 버튼 아래 상황별 기술 이름. 웹·모바일 서버 호환. 라이브 공원(메타버스): 접속자 자동 배회, 호버 프로필, 클릭으로 대화·대결 신청·프로필, 참고 이미지(구 머리+돔 몸통) 3D 아바타.
- 마우스 삭제: lobby/park.js(조작 방식 설정·마우스 키 설정 제거, 항상 keyboard), game/screen/match.js(keyboardMode = !mobile, 마우스 키 상수 제거), play/index.html(조작 방식 select 제거), game/guide/guide.js(PC는 항상 키보드 안내), README·docs/keyboard-controls.md 문구. 시뮬레이션의 마우스 경로 코드(rules)는 남아 있으나 화면에서 쓰지 않는다.
- 배너: park.js prepareBadges가 글자 폭을 재어 배너 폭 결정(이름 110~300 px, 터치 230 px 상한), 경기 시작 후 4초 표시·0.6초 페이드. match.js 앵커를 가슴 높이(.95 m + 점프)로.
- 모바일: park.css 세로 간판 위치, touch-layout.js 점프 버튼 프리셋, court.css 선택자, match.js 점프 버튼(온라인은 {t:'jump'}), 버튼 아래 기술 이름(대기 중에는 기본 이름). 조이스틱 두 번 대시는 이미 있었고, 손을 뗐다가 다시 밀 때도 인식되게 touchUp에서 armed 초기화.
- 크로스플레이: 서버 대기열·방은 기기 구분이 없다(queue.js 모드만 구분). 확인: 웹 1440×860과 모바일 에뮬레이션 844×390(터치, iPhone UA)이 공원 대결 신청→수락→같은 친구 방→경기 시작(모바일은 터치 조작 화면).
- 라이브 공원(새 파일): server/src/park.js(Durable Object Park, 하이버네이션 소켓, 접속자 목록·입장/퇴장 방송, 대화·대결 신청·응답 중계, 초당 메시지 제한, 'ping'/'pong' 자동 응답), server/src/index.js(POST /api/park/enter → 티켓, GET /ws/park; 계정이면 등급·전적을 서버 기록으로), server/wrangler.toml(PARK 바인딩, migration v3). lobby/park-live.js(three.js 오버레이: 유광 파란 구 머리+돔 몸통, 내 아바타 민트 링, 공원 길 그래프 위 시드 기반 결정적 배회 - 위치를 주고받지 않고 모든 화면이 같은 경로를 재생; 호버 프로필 툴팁, 클릭 메뉴 대화하기/대결 신청/프로필 보기, 말풍선, 대화창, 대결 수락 시 수락자가 친구 방을 만들고 코드를 신청자에게 보냄). park.js 연결(friendMatch, room 이벤트의 코드 전달), index.html 배지 '공원 N명 접속'. dev-server.mjs·tools/build-playtest.mjs 허용 목록에 park-live.js 추가.
- 검증: npm test 115/115, node tools/build-playtest.mjs(park-live.js 포함), wrangler deploy --dry-run(PARK 바인딩). Node 소켓 테스트로 입장·퇴장·대화(태그 제거)·대결·응답·ping 확인. ego-browser: 두 창이 같은 위치에서 걷는 것, 호버 툴팁, 메뉴, 대화(상대 말풍선·알림), 프로필 카드, 대결 수락→같은 방(TT75A 등)→양쪽 경기 시작, 온라인 경기 배너 4초 후 숨김. 화면 .cache/live-*.png.
- 한계·미확인: 실기기 휴대폰, 원격 네트워크, 다수 동시 접속. 웹과 모바일 세로 공원은 그림이 달라 같은 사람이 각 그림의 다른 길을 걷는다(경로는 같은 시드). 게스트는 공원 이름이 '게스트1234' 형식으로 서버가 정한다. 대결 신청은 단식 15점만.
- 운영 반영 시: D1 0003·0004 --remote, Worker 배포로 Durable Object migration v3(Park) 적용. 커밋·배포하지 않음. 로컬 서버 5173·5174를 재시작(허용 목록 반영). writer: Claude.

## 2026-12-06 · Claude · 아바타 교체·가짜 유저 시뮬레이션, 배너 재설계, 대회 출전 승급, 개발자 가이드

- 사용자 지시(12-06 2차): 아바타 색 무작위, 가짜 유저로 공원 시뮬레이션, 기준 이미지(둥근 머리+어깨·팔 있는 상반신) 디자인, 아주 미세한 둥실 모션, 라이브 렉·버벅임 재검토. 툴팁 등급을 이름 옆에. 배너는 화살표 삭제·검은 칸(선수 옆 머리 높이, 좌우) 배치·이름과 등급 길이에 맞는 여백 있는 길이(모든 게임). 멀티 대회 출전에 싱글과 같은 포인트 승급·강등(친구 대전 제외, 신규는 초심). 기능·서버 경로·로직·기획·설계도 .md 문서(이후 계속 갱신).
- lobby/park-live.js 재작성: 합친 지오메트리 1개를 InstancedMesh로(몸 1 draw call, 그림자 1), 사람별 seed 색(colourOf), 떠 있기 4%·±1.5% 2.6초 주기, 걸을 때 살짝 기울기, 쉬는 지점 흩뿌리기, 프레임 건너뛰기 제거(매 프레임 렌더), 라벨은 transform만·크기 측정은 리사이즈 때만, 휴대폰 세로는 내 이름표만. 가짜 유저: ?bots=N(로컬 주소 기본 14, ?bots=0 끔) - 이 화면에만, 프로필·대화 자동 답·말풍선, 대결 불가.
- 배너: index.html의 SVG 배너를 HTML(얼굴·이름·등급 알약)로 교체, park.css 새 스타일(글자 길이+여백, 화살표 없음), park.js 배치(머리 높이 1.6 m 앵커, 몸 반폭×3 바깥, 바깥쪽 우선·공간 없으면 반대쪽), 온라인 상대는 이름 표시. match.js 앵커 높이 1.6 m.
- 대회 출전 승급: server/src/room.js finish - quick 방이면 계정마다 현재 등급으로 ranked_log('tour:<room id>', margin; 기권은 나간 사람만 목표점수 차 패배, 남은 같은 팀은 미기록). match.js onlineOver - 같은 applyResult로 결과 카드 before/after, 게스트는 localStorage 기록. park.js 신청서 문구. tests/tour-rank.test.mjs 3개.
- 문서: docs/DEVELOPER_GUIDE.md 신규(기획·mermaid 설계도·화면 흐름·엔진·조작·등급·온라인·라이브 공원·저장 데이터·API/소켓/DO/D1 레퍼런스·변경 이력), README·SYSTEMS 링크와 오래된 문구(3연패 강등·마우스) 수정, AGENTS.md에 가이드 갱신 규칙 추가, .gitignore 허용 목록.
- 검증: npm test 118/118, build, wrangler --dry-run. ego-browser: 데스크톱 공원 16명(가짜 14+실제 2) 색·모양·툴팁, 휴대폰 세로 공원, 단식·복식·모바일 경기 배너 위치, 대회 출전 2창 매칭 → 상대 이탈 기권승 → 결과 카드 +32.5P(32.5/100P)·게스트 기록. 화면 .cache/live2-*.png, banner-*.png, tour-result.png.
- 미확인: 실기기, 계정으로 끝까지 친 대회 출전(서버 기록은 단위 테스트로 확인), 다수 실접속. 커밋·배포하지 않음. writer: Claude.

## 2026-12-06 · Claude · 배너 원본 디자인·위치, 라켓 크기, 레슨 방식, 아바타 팔 제거

- 사용자 지시(12-06 3차): 배너는 빨간 칸 위치(선수 옆 머리 높이, 좌우)로, 디자인은 원본 그림(이미지 3) 그대로, 화살표는 선수 방향만 가리키고 크기 고정, 닉네임·등급 길이에 따라 길이만 변화. 라켓 크기를 모두 같게(큰 쪽). 레슨장 게임 배너 확인과 헌볼 레슨 코치 '코치님'. 아바타 팔 제거. 헌볼 레슨: 다음 레슨 안내 후 시작, 코치 공 사이 텀, 스매시·클리어·드롭만 코치가 받아치고 나머지(수비·헤어핀·언더·커트·드라이브)는 새 콕만 줌, 헤어핀은 네트 앞 무작위.
- 배너: lobby/park/player-banner-frame.png 생성(원본 player-banner.png에서 패널+꼬리 모양으로 투명 처리, 박힌 글자는 기존 SVG와 같은 잉크 패널로 덮음, 260×61). park.css border-image 3분할(82|가운데|40), 오른쪽 배치 시 프레임만 좌우 반전(.flip). index.html 배너 마크업(이름 / 등급). park.js 배치: 꼬리 끝이 선수 쪽, 몸 반폭×1.1+4px, 같은 팀 상대 위치로 좌우 결정, 레슨은 나·코치만, 코치는 '코치님'(등급 숨김). match.js 앵커 1.35 m. 사용자 그림 빨간 칸과 PC 복식 화면 비교해 위치 맞춤. 휴대폰 배너 높이 25px.
- 라켓: game/render/court.js RS 1.9 공통(PC 1.75→1.9), 다른 선수 GLB 라켓은 손잡이~줄 중심 길이를 내 라켓(0.455×RS)과 같게 배율 조정(이전 0.49×RS).
- 레슨: match.js LESSONS rally 플래그(스매시·클리어·드롭만 true), 레슨 시작/전환 안내(.lesson-call, 2.8초, 'n / 전체'), 콕마다 1.5초 준비(FEED_GAP), 설명 문구. court.css 안내 스타일.
- 아바타: lobby/park-live.js 팔 캡슐 제거.
- 문서: docs/DEVELOPER_GUIDE.md 배너·헌볼 레슨·라켓 크기·아바타 절과 변경 이력 갱신.
- 검증: npm test 118/118, build(프레임 이미지 포함), wrangler --dry-run. ego-browser: 단식·복식 PC, 모바일 가로 배너, 레슨(스매시→수비 순서 안내, 코치님 배너, 4초 뒤 숨김), 수비·헤어핀 레슨 안내 2.8초 후 첫 스매시·이후 약 3.5초 간격. 화면 .cache/banner3-*.png, lesson-*.png, live3-zoom.png.
- 미확인: 사람이 직접 친 레슨 전환(3회 타격) 전 과정, 실기기. 커밋·배포하지 않음. writer: Claude.

## 2026-12-06 · Claude · 급수 색, 레슨 배너 왼쪽·코치님, 공원 메뉴 간격

- 사용자 지시(12-06 4차): 공원 아바타 메뉴에서 닉네임과 급수 간격 벌리기. 레슨에서 코치 배너가 '초심'으로 뜸 → '코치님', 배너는 왼쪽. 급수별 색(초심 브론즈, D 실버, C 골드, B 하늘 플래티넘, A 파랑 다이아, 자강 보라 자수정, 실업 검정+빨강 일렁임, 국가대표 무지개 반짝임).
- 원인: 헌볼 레슨은 이미 '코치님'이 나왔고, 사진 속 경기는 AI 연습(상대 이름 없이 등급만)으로 판단. AI 연습 상대도 '코치님 / 조'로 표시.
- 변경: lobby/park.js(prepareBadges 이름·tier-fx, 같은 팀 없으면 왼쪽, bind data-tier, 카드 뒷면 등급), lobby/park-live.js(who() tier-fx, 메뉴·신청 창 .who 간격 11px), lobby/park.css(급수 색 블록, 배너 등급 칩), lobby/home.js·home.css(계정 패널 등급 칩, data-rank 색 제거), index.html(로비 배지·카드 등급 클래스), docs/DEVELOPER_GUIDE.md(배너 위치·코치님·급수 색 절, 변경 이력).
- 검증: npm test 118/118, build ok. ego-browser: 8색 칩 캡처(.../scratchpad/tiers-a/b-crop.png), 공원 메뉴 간격, 헌볼 레슨(코치님·왼쪽), AI 연습 단식(코치님/실업 선수·왼쪽), AI 연습 복식(팀별 좌우).
- 미확인: 실기기. 커밋·배포하지 않음. writer: Claude.

## 2026-12-06 · Claude · 닉네임 중복 확인, 상점 기타 탭, 마스터 아우라

- 사용자 지시(12-06 5차): 가입 때 닉네임을 정하고 중복 확인 → 겹치지 않을 때만 계정 생성. 상점에 '기타' 추가(배너 꾸미기·닉네임 변경권·프로필 꾸미기). 내가 들어갈 때만 마스터로 자동 로그인, 마스터는 국가대표·모든 아이템·돈 9999·닉네임 아우라.
- 결정: 닉네임을 아이디와 분리(아이디=로그인·저장 키, 닉네임=보이는 이름). 마스터 자동 로그인은 한 번 로그인한 기기에서 세션 1년 유지로 구현(비밀번호 없는 마스터 진입은 보안상 만들지 않음). 닉네임 변경권은 결제가 없어 지금은 마스터만 사용. 배너 꾸미기는 내 화면의 내 배너에만 적용(다른 선수에게 전송 안 함).
- 변경: game/rules/nickname.js(신규), server/migrations/0005_nickname.sql(신규), server/src/accounts.js·index.js, lobby/accounts.mjs, lobby/home.js·home.css(가입 닉네임·중복 확인, 프로필 아이디 표시), lobby/park.js·park.css(닉네임 표시, 기타 탭, 꾸미기, 변경권 폼, 코인), game/rules/gear.js(BANNER_LOOKS·PROFILE_LOOKS·RENAME_TICKET), tests/lobby.test.mjs(닉네임·마스터 테스트), docs/DEVELOPER_GUIDE.md.
- 로컬 D1: `wrangler d1 migrations apply mwg --local`로 0005 적용. 브라우저 확인용 계정(claude_test1)과 임시 세션은 지움.
- 검증: npm test 119/119, build ok, wrangler --dry-run ok. ego-browser: 가입(아우라 거절→다른 닉네임 확인→가입), 기타 탭 3칸, 일반 계정 변경권 안내, 마스터(아우라·국가대표 무지개·코인 9999·변경권 폼·되돌리기 확인).
- 미확인: 실기기, 배포 서버. 배포 시 0005 `--remote` 필요. 커밋·배포하지 않음. writer: Claude.

## 2026-12-06 · Claude · 창 디자인 통일, 급수 색 교체, 복식 이탈 AI 대체

- 사용자 지시(12-06 6차): 로그인·일시정지 등 설정 창 디자인을 지금 UI 콘셉트에 맞게(내용 변경 없음). 멀티 복식에서 파트너가 나가면 AI를 각 급수 평균 실력으로 배치. 실업 선수와 국가대표 색 서로 바꾸기. 마스터 아이디·비번 안내(이전 대화 기록에서 확인해 답함, 문서에는 적지 않음).
- 디자인: game/screen/court.css(경기 메뉴 dialog 남색 유리·금빛 테두리·금빛 주 버튼·둥근 메뉴 줄, 창 안에서만 --lime을 금빛으로), lobby/home.css(#account-panel 같은 스타일, 둥근 입력칸·금빛 버튼), lobby/park.css(설정 패널 금빛 테두리, 신청서 등급 메달에 급수 색). 내용·동작 변경 없음.
- 급수 색: park.css data-tier 6=무지개(tier-rainbow), 7=검정+빨강(tier-blaze).
- 복식 이탈: simulation.js release(id, rank)(HUMANS에서 빼고 자리별 AI 급수, AI 루프가 0번 자리도 처리), room.js averageRank·recordLeaver·leave(파트너가 남으면 AI 대체, 나간 사람만 기권패 기록), 시작 AI도 평균 급수(예전 B조 고정). match.js callout으로 "AI ○○조가 대신합니다" 안내.
- 검증: npm test 121/121(tour-rank 2개 추가), build ok, wrangler --dry-run ok. node 시뮬레이션: 네 자리 모두 release 후 AI 랠리 정상(7:15 종료, 자리별 30~43타). ego-browser: 계정 창, 일시정지 메뉴, 설정 패널 캡처.
- 미확인: 실제 4인 온라인 경기에서 이탈 상황, 실기기. 커밋·배포하지 않음. writer: Claude.

## 2026-12-06 · Codex · 경기 선수 디자인

- 기준선은 사용자가 선택한 후면 사진과 기존 스윙·풋워크다. Blender 4.2에서 둥근 짙은 머리, 흰 두 줄 파란 반팔, 검은 반바지, 둥근 코트화를 만들었다. 앞머리와 눈은 사진에 보이지 않아 디자인한 부분이다.
- 파일은 game/assets/club-player.glb, game/assets/source/build_club_player.py 및 같은 폴더의 club-player-rear.png·club-player-front.png, game/render/figure.js·court.js, game/rules/gear.js, lobby/park-avatar.js, tests/club-player.test.mjs, docs/DEVELOPER_GUIDE.md와 이 기록이다.
- 검증은 npm test 123/123, playtest 빌드, 실제 Chromium에서 복식 AI 연습(본인 롱 서브 후 랠리, AI 3명)과 상점 피팅 렌더다. 경기 캡처는 .cache/club-player-match.png에 있다. 데스크톱·모바일 모델 스케일에서 양팔과 양다리의 접합점 일치를 수치로 검사했다.
- 완성 범위는 경기 선수와 상점 피팅이다. 모바일 실기기와 외부 배포는 검증하지 않았다. writer는 Codex다.

## 2026-12-06 · Claude · 매치 로딩 화면, 이름·메달 글자 맞춤

- 사용자 지시(12-06 7차): 로그인 후 선수 카드 이름이 잘림 → 긴 이름은 글자 크기를 줄여 맞추기. 신청서 등급 메달 글자(국가대표) 맞추기. 멀티·친구 대전 매칭 후 체육관 입장 전에 스케치대로 화면 추가(왼쪽 상대 팀 메달 2, 오른쪽 우리 팀 메달 2, 가운데 VS 꾸미기, 아래 로딩 게이지) → 서버·로딩·안정화되면 입장 애니메이션. 배경은 참고 그림 4장(터널·콜룸·체육관 입구·레드 vs 블루) 콘셉트로 무작위.
- 변경: lobby/park-vs.js(신규: showMatchLoading, 배경 4종 - 터널·콜룸은 인라인 SVG, 입구는 arena-0.jpg, 대결은 arena-in.jpg+빨강/파랑 빛), lobby/park.js(matchLoading, submitArena 순서 변경 - 로딩 → 입장 영상 → 경기, 기존 showVS 제거, fitScale/--fit), index.html(#vs 구조), lobby/park.css(로딩 화면, 이름·등급·메달 --fit), dev-server.mjs·tools/build-playtest.mjs(park-vs.js 허용), docs/DEVELOPER_GUIDE.md.
- 한계: 참고 그림처럼 손으로 그린 일러스트를 새로 만드는 이미지 생성 도구가 없어, 배경은 SVG 그림과 기존 원화로 구성. 그림 파일이 생기면 backdrop()에서 교체.
- 검증: npm test 123/123, build ok. ego-browser: 배경 4종 캡처(.../scratchpad/vs-all.png), 친구 대전 두 창 실제 흐름(제출 후 1.4초 로딩 화면 → 약 3초 게이지 100% → 입장 영상 → 경기 화면), 카드 이름 아우라/긴 이름 축소, 신청서 메달 국가대표 한 줄. 테스트로 생긴 로컬 online_results 2행 삭제.
- 개발 서버 2개(5173·5174, MWG_WORKER) 재시작(새 파일 허용 목록 반영). 커밋·배포하지 않음. writer: Claude.

## 2026-12-06 · Claude · 로딩 배경 원본 그림, 레슨 배너·키 안내, 점수판 닉네임, 채팅·LAB 위치, Codex 작업 인계

- 사용자 지시(12-06 8차): 헌볼 레슨은 코치 배너 왼쪽·내 배너 오른쪽. 레슨 설명을 "키보드 무엇을 눌러 보세요" 식으로. 공원 채팅은 오른쪽 아래, 변경 노트는 왼쪽 아래. 로딩 배경은 참고 그림 4장을 버튼만 빼고 그대로. 점수판 크게, 온라인이면 닉네임(복식 "나/파트너"·"상대1/상대2", 단식 "나"·"상대"). 모바일에도 모두 반영. 코덱스가 하던 작업 이어받기.
- Codex 인계: 기록되지 않은 Codex 작업(game/render/park-miniatures.js 신규, lobby/park-live.js 미니어처 사용, 16:04~16:06 수정)을 확인. 공원에 클럽 선수 미니어처가 콘솔 오류 없이 그려지고 npm test 통과. 내용은 DEVELOPER_GUIDE 9절 "아바타와 성능"에 문서화. 이 파일들의 writer는 이번 작업부터 Claude(park-live.js는 채팅 위치 CSS만 수정).
- 변경: lobby/park-vs.js(배경을 그림 파일로, SVG 배경 삭제), lobby/park/vs-tunnel·vs-callroom·vs-entrance·vs-versus.webp(신규, 참고 그림 55~58.png에서 버튼·사용자 표시 제거, 1600px), lobby/park.css(배경 CSS 정리, versus 배경에서 화면 VS 숨김, LAB 왼쪽 아래), lobby/park-live.js(.live-chat 오른쪽 아래), lobby/park.js(레슨 배너 방향, 온라인 빈 자리 AI 배너 급수=방 평균), game/screen/match.js(LESSONS how() 키/버튼 안내, roster·scoreNames 점수판 닉네임), game/screen/court.css(점수판 확대·닉네임 말줄임, 모바일 파워 게이지·HUD를 점수판 아래로), docs/DEVELOPER_GUIDE.md.
- 이미지 처리: 스크래치패드 vsbg/clean.py(OpenCV). 터널은 벽 패널을 세로로 이어 채움, 콜룸 안내판은 빈 LED 화면으로, 대결 그림은 인페인팅. 입구 그림은 버튼이 없어 그대로. 그림 속 로고·"D조"·"우리 12/상대 10"은 버튼이 아니라 남김.
- 검증: npm test 123/123, node --check 통과. ego-browser: 배경 4종(PC)·2종(모바일 844×390) 캡처, 친구 대전 두 창 실제 경기(복식 "아우라 / AI"·"아우라 / AI", 모바일 단식 "아우라"·"아우라"), 헌볼 레슨 PC(W(공격) 키 안내)·모바일(공격/놓기 버튼·이동 스틱 안내) 코치 왼쪽·나 오른쪽, 채팅 오른쪽 아래·LAB 왼쪽 아래(PC·모바일). 모바일 점수판과 파워 게이지 겹침을 찾아 수정 후 재확인.
- 미확인: 실기기, 4인 실제 온라인, 세로 모바일 점수판. 커밋·배포하지 않음. writer: Claude.

## 2026-12-06 · Claude · 급수 색 재교체(루비), 로딩 배경 3종, 배너·안내 문구 모바일 정리

- 사용자 지시(12-06 9차): 국가대표·실업 선수 색을 다시 바꾸고 실업 선수는 빛나는 빨강(루비). 레드 vs 블루 배경 삭제(3종), VS의 S 잘림 확인. "21점" 표시 수정. 모바일 배너 위치를 웹 기준으로(멀티·싱글·레슨), 안내 문구를 아래로. 모바일 가로·세로 모두 확인.
- 확인: "복식 · 21점"은 지난 확인 때 테스트 스크립트에 넣은 임시 문구였다. 실제 화면은 park.js에서 "복식 · 15점 · 친구 대전"이며 실제 친구 대전 두 창으로 다시 확인(경기 안 점수 설정도 15점).
- 배너: 측정해 보니 웹과 모바일은 이미 같은 규칙이었고, 사진(AI 연습 단식)은 "같은 팀이 없으면 둘 다 왼쪽" 규칙 때문이었다. 레슨과 같게 같은 팀이 없으면 상대 왼쪽·나 오른쪽으로 바꿈(park.js park-player-anchors). 복식은 그대로(짝의 왼쪽 선수 왼쪽, 오른쪽 선수 오른쪽).
- 변경: lobby/park.css(급수 6 루비 tier-ruby, 7 무지개, VS 여백, versus 규칙 삭제), lobby/park-vs.js(BACKDROPS 3종), lobby/park/vs-versus.webp 삭제, lobby/park.js(배너 방향), game/screen/court.css(모바일 #match-hud 아래 가운데, 세로는 조작 버튼 위), docs/DEVELOPER_GUIDE.md.
- 검증: npm test 123/123, build ok. ego-browser: 레슨·단식·복식 × 844×390·667×375·390×844 배너 방향 측정(모두 상대 왼쪽·나 오른쪽, 복식 짝 좌우), 웹 1440×810 동일, 모바일 가로·세로 로딩 화면, 안내 문구 위치, 급수 8색 견본, 실제 친구 대전 로딩(VS 전체 보임, 15점).
- 미확인: 실기기(사용자가 조작 버튼 위치를 옮긴 경우 세로 안내 문구 위치). 커밋·배포하지 않음. writer: Claude.

## 2026-12-06 · Claude · 공원 길 전체·건물 출입, 서버 최적화·부하 시험, 배포

- 사용자 지시(12-06 10차): NPC가 건물에 들어갔다 나오는 모션. 체육관 왼쪽 길·강변 길 등 그림의 길은 모두 걸어 다니게. 100명이 접속해도 렉·버퍼링 없게 서버 안정화·최적화(경기 포함). 그다음 배포.
- 공원: lobby/park-live.js 길 그래프를 그림 위 격자로 다시 찍음(웹 31개·모바일 20개 노드, 기존 노드 중 잔디 위에 있던 것 수정). 문 노드(웹 AD·D·SD, 모바일 AD·LD·SD)에서 작아지며 들어가 5~15초 뒤 나옴(walker shown, 안에 있는 동안 그림·이름표·클릭 숨김). 씨앗 기반이라 모든 화면이 같음.
- 서버: room.js 스냅샷 숫자 소수 4자리(1.5KB→1.1KB), park.js 접속자 목록 캐시, accounts.js·index.js D1 읽기 병렬. tools/load-test.mjs(신규) 부하 시험.
- 검증: npm test 123/123, build ok, wrangler --dry-run ok. 부하 시험(로컬): 공원 100명 전원 입장 p95 0.5초, 복식 방 25개·100명 전원 시작·스냅샷 41.6/s·간격 p99 49ms·최대 78ms·100ms 초과 0회. 2배 부하도 전원 시작(로컬 단일 프로세스라 31/s). ego-browser: 웹 공원 bots=60 - 새 길(왼쪽 산책로·강변 길·레슨 코트)에서 걷고 문으로 드나듦(30초 동안 안에 있는 사람 1~9명), 모바일 세로 공원 확인.
- 배포: 운영 D1에 0003·0004·0005 적용(--remote). mwg-server 배포(버전 1249099b-0d03-415e-ad35-4a7d94ae621d). main 커밋·푸시 → Vercel 자동 배포. .gitignore에 tools/load-test.mjs, tests/club-player.test.mjs 허용 추가. 이번 커밋에는 아직 커밋되지 않았던 12-05~06 공원 로비·닉네임·Codex 경기 선수 작업이 모두 포함됨.
- 미확인: 실기기, 운영 환경에서 실제 100명 동시 접속(로컬 부하 시험만). 경기 중 연결이 끊긴 사람의 재접속 기능은 없음(끊기면 기존 규칙대로 기권/AI 대체). writer: Claude.

## 2026-12-06 · Claude · 경기 중 재접속, 로그인 유지, 공원 연결 안정화, 배포

- 사용자 지시(12-06 11차): 그림에 빨간 선으로 표시한 길 노드 추가. 경기 중 재접속 기능. 각 유저 로그인 저장. 안정화·최적화·플레이 안정감이 확인되면 배포.
- 길: 보내 준 그림(68.png)은 지난번 확인용으로 만든 web2.png와 픽셀 단위로 같았다. 빨간 선 31개 구간은 모두 park-live.js GRAPHS.web에 이미 있고 운영에도 배포되어 있음을 확인(운영 park-live.js edges 동일). 코드 변경 없음.
- 재접속: server/src/room.js(hello에 resume 키, drop/resume/listen, 무응답 6초 감지, 30초 유예 뒤 leave, 아무도 없으면 시계 멈춤, bye, overMsg 재전송), server/src/index.js(/ws/room/:code?resume=), game/rules/simulation.js(claim), game/online/online.js(connectOnline 재접속·감시·백오프·연결 시도 4초 제한·30초 마감·pagehide bye), game/screen/match.js(reconnecting·reconnected·away·back 안내, 30초 초과 시 종료 화면), game/screen/court.css(.lesson-call.hold).
- 로그인 유지: server/src/accounts.js(일반 30일·마스터 1년, /me 호출 시 하루 한 번 기한 연장+쿠키 재발급), lobby/accounts.mjs(로컬 개발 서버 30일), server/migrations/0006_session_expiry.sql(sessions(expires) 색인).
- 공원: lobby/park-live.js(60초 무응답이면 다시 연결, online·visibilitychange 때 바로 재연결).
- 검증: npm test 124/124(재접속 claim 테스트 추가), wrangler --dry-run ok. 로컬 서버 시나리오(scratchpad rc/reconnect.mjs): 끊김→재접속 같은 자리·상태 이어짐, 무응답 5.4초 감지, bye 즉시 기권, 잘못된 키 4002, 30.07초 뒤 기권. ego-browser + 노드 상대: 오프라인 9초 → "다시 연결하는 중" 유지 → 복귀 후 점수 계속, 상대는 away 6초·back 수신. 오프라인 36초 → "패배 · 연결이 30초 넘게 끊겨" 화면, 상대 over(기권승) 정확히 30초 뒤. 로그인: 가입 Max-Age 2592000, 20일 지난 세션에 /me가 새 쿠키 발급(로컬 시험 계정 삭제). 부하 시험 재측정: 공원 100명 p95 0.59초, 복식 25방 100명 스냅샷 41.9/s·최대 간격 83ms·100ms 초과 0회.
- 한계: 배포 순간 진행 중인 경기는 이어지지 않음. 탭을 새로 고치거나 브라우저를 다시 연 경우는 재접속하지 않음(같은 페이지 안의 끊김만). 실기기·운영 100명 동시 접속은 미확인. writer: Claude.

## 2026-12-06 · Claude · 새로고침해도 경기 재접속, 배포

- 사용자 지시(12-06 12차): 새로고침해도 경기 재접속. 그리고 배포.
- 변경: game/screen/match.js(sessionStorage minton-resume 저장·삭제, ?online=resume, handlers.resumed, window.mintonLeave, 재접속 경기는 일시정지 문구 안내, park-start 중복 begin 방지), game/online/online.js(connectOnline resume 옵션, pagehide bye 제거), server/src/room.js(닫기 코드 4000 = 바로 나감, 재접속 hello에 방 정보), lobby/park.js(resumeOnline, stopMatch에서 mintonLeave, 재접속 실패 토스트, 재접속은 플레이 횟수 미집계), docs/DEVELOPER_GUIDE.md.
- 검증: npm test 124/124. 로컬 서버 시나리오 재실행(복귀·무응답 5.4초·bye 즉시 기권·잘못된 키·30.2초 기권) 통과. ego-browser + 노드 상대: PC 1280×760 경기 중 새로고침 → 1.2초 뒤 같은 경기(상대 쪽 away 0.6초 뒤 back), 점수 계속 올라감. 모바일 390×844 터치 → 1.3초 뒤 복귀, 일시정지 창에 "경기로 돌아왔습니다…" 안내. 로비로 돌아가기 → 상대 즉시 기권승, 저장 기록 삭제.
- 한계: 같은 탭 새로고침만(탭 저장소). 다른 탭·기기, 30초 초과는 이어지지 않음. 실기기 미확인. writer: Claude.

## 2026-12-06 · Claude · 탭을 닫았다 열어도 경기 재접속, 배포

- 사용자 지시(12-06 13차): 탭을 닫았다 다시 열어도 재접속. 그리고 배포.
- 변경: game/screen/match.js(재접속 기록을 localStorage로, Web Lock minton-match 유지·해제, closed 4003 = 다른 창이 이어 받음), game/online/online.js(4003이면 다시 붙지 않음), lobby/park.js(readResume·matchLockFree·resumeOnline·startEntry, 다른 탭이 경기 중이면 토스트만), docs/DEVELOPER_GUIDE.md.
- 검증: npm test 124/124. ego-browser + 노드 상대: 경기 중 두 번째 탭을 열어도 재접속하지 않음(상대에게 away 없음, 첫 탭 경기 계속). 경기 탭을 닫고 2초 뒤 새 탭으로 사이트 열기 → 1.4초 만에 같은 경기(away→back 2.9초), 점수 계속. 로비로 돌아가기 → 상대 즉시 기권승, 기록 삭제.
- 한계: 같은 브라우저에서만(다른 기기·브라우저 불가), 닫은 뒤 27초 안. 실기기 미확인. writer: Claude.

## 2026-12-06 · Claude · 다른 기기에서도 경기 재접속, 배포

- 사용자 지시(12-06 14차): 다른 기기에서도 재접속. 그리고 배포.
- 범위: 로그인한 계정만(손님은 기기를 구별할 방법이 없어 같은 브라우저에서만).
- 변경: server/migrations/0007_active_games.sql(신규), server/src/room.js(cfg.code, /seat, listActive·unlistActive), server/src/index.js(GET /api/match/active, 방 init에 code), server/src/queue.js(방 init에 code), lobby/park.js(checkActive·askTakeOver), lobby/park.css(.resume-ask), game/screen/match.js(4003 문구), docs/DEVELOPER_GUIDE.md.
- 검증: npm test 124/124, 재접속 시나리오 5종 재통과. ego-browser(기기 A = localhost:5173, 기기 B = localhost:5174 - 같은 로그인, 저장소·잠금은 따로) + 노드 상대: B에서 사이트 열기 → "다른 기기에서 경기 중입니다" 창 → 가져오기 0.8초 만에 경기, A는 공원으로 "다른 창이나 기기에서…" 토스트. B를 닫고 재접속 기록 없는 A에서 열기 → 확인 없이 1.2초 만에 자동 복귀. 나가기 → 상대 즉시 기권승, 로컬 active_games 0행.
- 한계: 끊긴 뒤 30초 안이어야 함. 실기기 미확인. writer: Claude.

## 2026-12-06 · Claude · 재접속 유예 시간 60초, 배포

- 사용자 지시(12-06 15차): 유예 시간 60초로 늘리고 배포.
- 변경: server/src/room.js GRACE_MS 60000, game/online/online.js RESUME_MS 60000, lobby/park.js 재접속 기록 유효 57초, game/screen/match.js 안내 문구(60초, 상대 쪽은 서버 grace 값으로 표시), docs/DEVELOPER_GUIDE.md.
- 검증: npm test 124/124. 로컬 시나리오: 끊김 45초 뒤 재접속 성공(예전 30초 기준이면 실패하던 시점), 돌아오지 않으면 60.15초 뒤 기권, 나머지(복귀·무응답 5.4초·bye·잘못된 키) 통과. writer: Claude.

## 2026-12-06 · Claude · 손님용 이어하기 코드 제거, 배포

- 사용자 지시(12-06 17차): 손님용 이어하기 코드(방 코드 + 비밀 6자리, 코드·링크로 다른 기기 입장)는 필요 없으니 없애고 배포.
- 변경: 커밋 0667fc6을 되돌림(server/src/room.js pin·/pin, server/src/index.js /api/match/rejoin, game/online/online.js net.pin, game/screen/match.js showRejoinCode, game/screen/court.css .rejoin, lobby/park.js rejoinWithCode·코드 칸·?rejoin=). 같은 커밋의 버그 수정 2개는 유지: lobby/park.js checkActive에서 열린 경기 창을 먼저 닫고 기록 저장, game/screen/match.js 기록 없는 ?online=resume는 공원에 실패 알림. docs/DEVELOPER_GUIDE.md 갱신.
- 손님은 다시 같은 브라우저(새로고침·탭 다시 열기)에서만 이어짐. 로그인 계정의 다른 기기 재접속은 그대로. writer: Claude.

## 2026-12-06 · Claude · 전체 점검·오류 수정·파일 정리·문서 최신화, 배포

- 사용자 지시(12-06 18차): 지금까지 버그 전체 검토, 오류 해결, 파일 정리·최신화, 필요 없는 파일은 깃허브에 올리지 않기, 깃허브 업데이트, 배포.
- 점검: ego-browser로 공원(웹 bots=40·모바일), AI 연습(웹 복식·모바일 가로 단식), 헌볼 레슨, 상점의 콘솔 오류·실패 요청 수집 → 오류 0, 경고 1(three.js PCFSoftShadowMap 폐지). 최근 재접속·계정·공원 코드 다시 읽기.
- 수정: game/render/court.js(그림자 PCFShadowMap), server/src/room.js(경기 시작 전 resume 거부 - 시작 전 끊긴 자리는 비워지므로), dev-server.mjs(깃허브에 없는 로컬 전용 motion-lab/review를 있으면만 불러옴 - 새로 받은 저장소에서 npm run dev가 실패하던 문제).
- 정리: .gitignore 허용 목록에 빌드·Vercel·테스트에 필요한 파일(package.json·package-lock.json·vercel.json·dev-server.mjs·index.html·vendor three·jsm·tools/build-playtest.mjs·tests/*.test.mjs)을 이름으로 추가. 로컬 자료(.local, .cache, *.sqlite, motion-lab/review, AGENTS.md·CLAUDE.md, 스크래치 이미지)는 계속 깃허브 밖. 지금 올라가 있는 연구 보관 자료(motion-lab 1,154개, court-studio, tools/archive)는 사용자 지시(12-03 보관)에 따라 건드리지 않음 - 내리려면 사용자 결정 필요.
- 최신화: README(공원 로비 기준 게임 모드, 재접속·로그인 유지, 부하 시험 명령, 개발자 가이드 링크, 로드맵), docs/SYSTEMS.md(온라인 행), docs/DEVELOPER_GUIDE.md.
- 검증: npm test 124/124, 재접속 시나리오 5종(60.08초 기권), 레슨 시작 콘솔 오류 0·경고 0, 부하 시험(로컬) 공원 100명 p95 0.56초·복식 25방 100명 스냅샷 42.7/s·p99 49ms(100ms 초과 20회/약 8.5만 회, 최대 164ms - 같은 컴퓨터의 브라우저 종료 시점과 겹침), 깨끗한 복제본(git clone): npm install 없이 테스트하면 three 패키지가 없어 3개 실패 → README 실행 순서에 npm install 추가, npm ci 뒤 124/124, 배포 빌드 91개 파일, 개발 서버(motion-lab/review 없이) /·/play/·/m/ 200, server npm ci + wrangler --dry-run 126.65 KiB. writer: Claude.

## 2026-12-06 · Codex · 클럽 선수 모션과 퍼펙트 스매쉬 검토

- 요청 범위는 기존 모션을 새 클럽 피규어로 확인하고 강한 임팩트의 정지감을 비교하는 로컬 시안이다. 경기 적용은 사용자 검토 뒤로 보류했다. 기존 경기·공원 모델은 현재 체크아웃을 기준으로 읽기만 했다.
- 산출물은 motion-lab/club/index.html, club.js, club.css, smash-review.gif 및 개발자 가이드 실험실 절이다. 기존 pose-lab-server를 5180에서 실행했다.
- 소스는 player.glb 타구 7종·풋워크 2종, clip-contacts.json 타점, club-player.glb 및 1.9배 경기 라켓이다. 새 피규어의 머리 밖으로 손 궤적을 보정했다. 콕 비행은 이 실험실 전용 시연이다.
- 브라우저에서 9개 클립 스크럽·일시정지, 모바일 390px 레이아웃과 카메라, 일반·퍼펙트 비교, 직접 타격 성공 및 이른 입력을 점검했다. 일반 점프 스매쉬의 정지 관측 0프레임, 퍼펙트 정지 구간의 첫~마지막 화면 표본 간격 약 292ms(설정 300ms). npm test 124/124. GIF는 실제 WebGL 재생 녹화다.
- 다음 단계는 사용자 검토다. 실제 경기·온라인 타이밍으로 이식하지 않았으며 배포하지 않았다. writer는 Codex다.

## 2026-12-06 · Codex · 실험실 스매쉬 스윙 연결 수정

- 대상은 로컬 motion-lab/club이다. 경기 이식은 사용자 검토 뒤에 결정한다. index.html의 기본 정지를 150ms로 바꾸고 club.js 및 smash-path.js에 일반·점프 스매쉬 전용 손 경로와 라켓 회전 보간을 연결했다. 몸과 발은 기존 클립을 재생한다.
- 120Hz로 타격 전 550ms의 줄 중심을 샘플링했다. 앞뒤 축에서 프레임 간 1mm 이하 변화는 무시한 방향 반전 수가 일반 스매쉬 5→1회, 점프 스매쉬 6→1회였다. 두 동작 모두 기존 타점과의 거리 차이는 1µm 미만이다.
- 같은 측면 카메라로 수정 전후를 실제 WebGL에서 녹화해 smash-review.gif에 나란히 담았다. 퍼펙트 첫~마지막 정지 프레임 사이 292ms→142ms(설정 300ms→150ms). npm test 124/124. 개발자 가이드를 갱신했다. 다음 단계는 사용자 체감 검토다. writer는 Codex다.

## 2026-12-06 · Claude · (Codex 사용량 한도 중단분 인계) 퍼펙트 정지 0.05초, 스매쉬 타점 앞으로

- 인계: Codex가 사용자 요청("0.05초로, 클리어·드롭은 바로 위, 스매쉬는 그 앞에서 때리게", 옆모습 그림 첨부)을 받고 파일을 읽던 중 사용량 한도로 멈췄다(수정 없음, 한도 해제 12-07 03:39). motion-lab/club 파일 writer를 Claude가 이어받았다.
- 측정(수정 전, 옆에서 본 줄 중심의 가슴 기준 앞 기울기): 스매쉬 -2°(머리보다 6cm 뒤), 점프 스매쉬 3.7°, 클리어 4.5°(머리 위 5cm 앞), 드롭 -16°(머리보다 33cm 뒤 - 실험실 목록에는 없음). 스매쉬가 클리어와 같은 머리 위에서 맞고 있었다.
- 변경: index.html 퍼펙트 정지 기본 150→50ms. club.js는 스매쉬 두 동작만 원래 타점에서 같은 스윙을 따라 1/960초씩 진행해 줄 중심이 25°(SMASH_LEAN) 앞으로 기운 순간을 타점으로 삼고, 그 뒤 기존 스윙 경로 키를 만든다(스매쉬 +30ms → 25.8°, 머리보다 0.46m 앞·0.79m 위, 점프 스매쉬 +21ms → 25.7°, 0.47m 앞). 클리어는 그대로. 라켓 자루 각도는 클리어 -20°, 스매쉬 +2°로 그림의 두 선 차이(약 22°)와 비슷하다. 타점 전후 각도는 계속 증가해 되튐 없음.
- 확인: ego-browser 측면 카메라로 타점 화면 캡처(motion-lab/club/contact-side.png: 클리어·스매쉬·점프 스매쉬), 기본값 0.05초 표시, 콘솔 오류 0, node --check 통과. 경기 엔진·clip-contacts.json은 손대지 않았고 배포하지 않았다.
- 다음 단계: 사용자 체감 검토. 라켓을 그림처럼 더 앞으로 눕힐지, 드롭도 실험실에 넣어 머리 위 타점으로 맞출지는 사용자 결정. writer: Claude(Codex 복귀 시 이 기록부터 검토).

## 2026-12-06 · Claude · 머리 위 타구 타점을 오른쪽 어깨 위로, 임팩트 때 몸 정면

- 사용자 요청(후면·정면 캡처에 검은 선으로 표시): 라켓이 머리 가운데로 들어오고 몸을 틀어 가운데를 맞추던 것을, 라켓 쪽 어깨 위 머리 바깥에서 맞게 한다. 임팩트 때 몸은 정면, 친 뒤 팔로스루와 함께 왼쪽으로 살짝 돈다. 스매쉬 라켓은 앞으로 기울이고 드롭도 머리 바로 위 타점.
- 원래 동작 측정: 임팩트 때 몸이 이미 왼쪽으로 35~41°(드롭 16°) 돌아가 있고, 라켓 자루가 뒤(+z 0.36)와 머리 가운데 쪽(x -0.11~-0.15)으로 기울어 있었다.
- 변경(motion-lab/club/club.js만): 드롭을 실험실 목록에 추가. 머리 위 4종이 스윙 경로를 쓰며 타점 키를 직접 만든다. 손 CONTACT_HAND(가슴 기준 0.40, 0.06, -0.12m, 머리 중심과 0.46m로 머리 피함 기준 0.435m 밖), 라켓 바깥 10°, 스매쉬만 앞 25°, 줄 면은 네트 쪽(원래 라켓 면과 같은 쪽). 몸 방향은 원래 회전에서 타점 순간의 회전만큼 빼되 타점 -0.3초부터 들어오고 +0.25초에 원래대로 풀려, 임팩트 0° 뒤 왼쪽 약 30°까지 돌고 준비 자세로 돌아온다. 직전에 넣었던 스매쉬 타점 시각 늦추기(+30ms/+21ms)는 이 방식으로 대체해 지웠다. 타점 시각은 clip-contacts.json 그대로.
- 확인(ego-browser, 임시 측정 훅으로 재고 지움): 타점에서 스매쉬·점프 스매쉬 자루 (0.17, 0.89, -0.42), 줄 중심이 머리보다 0.45m 앞·0.62m 위·0.58m 오른쪽. 클리어·드롭 자루 (0.17, 0.98, 0), 줄 중심 머리 위 0.7m·9cm 앞. 몸 회전 임팩트 0°. 타격 전 0.55초 앞뒤 방향 반전 4종 모두 1회. 1/120초당 최대 변화는 임팩트 직후 팔로스루(라켓 10~15°, 손 5~10cm)로 원래 동작 수준. 후면·정면·측면 캡처 motion-lab/club/contact-side.png(위 스매쉬, 아래 드롭). node --check 통과. 경기 엔진 손대지 않음, 배포 안 함.
- 다음 단계: 사용자 체감 검토. writer: Claude.

## 2026-12-06 · Claude · 헤어핀 라켓 눕히기, 언더 팔로스루 위로

- 사용자 요청(후면 캡처): 헤어핀 때 라켓 면이 세워져 있는데 검은 선처럼 눕혀야 한다. 언더는 공을 따라 급하게 가운데로 가고, 팔로스루가 바닥부터 과하게 움직이며 라켓이 땅에 닿는다. 맞춘 자리에서 그대로 위로 스윙.
- 원래 동작 측정: 헤어핀 임팩트 라켓 면 방향 (-0.91, -0.42, 0.02)로 옆을 향함(세워짐). 언더는 -0.1초부터 라켓이 아래로 꺾여 임팩트 줄 중심 높이 -0.14m(바닥 아래), +0.4초에 라켓 끝 -0.38m.
- 변경(motion-lab/club/club.js만): LOW_PATHS로 헤어핀·언더도 스윙 경로 키를 쓴다. 헤어핀 -0.1/0/+0.25초 키는 원래 손 위치에 자루 (0.82, 0, -0.57) 수평, 면 위아래. 언더 0초 손 (0.36, -0.28, -0.12)·자루 (0.6, -0.15, -0.78), +0.15초 손 (0.30, -0.05, -0.33)·자루 (0.35, 0.55, -0.76), +0.3초 손 (0.22, 0.10, -0.40)·자루 (0.25, 0.85, -0.46), +0.65초에 원래 준비 자세. 경로 끝 시각을 동작별로(pathEnd). 직접 정한 키의 면 앞뒤는 키 사이 회전 합이 최소가 되게 고른다(머리 위 4종 결과 동일 확인).
- 확인(ego-browser, 임시 측정 훅으로 재고 지움): 헤어핀 -0.1~+0.25초 자루 높이 성분 0·면 (0, -1, 0). 언더 임팩트 줄 중심 높이 0.54m, 전 구간 라켓 끝 최저 0.42m, 이후 머리 높이까지 상승. 1/120초당 자루 회전 최대 헤어핀 4.3°·언더 6.6°. 스매쉬·클리어 접촉 자루·면 이전과 같음. 후면 캡처 motion-lab/club/net-under-rear.png(위 헤어핀 -0.15/0/+0.3초, 아래 언더 -0.15/0/+0.15/+0.3초). node --check 통과. 경기 엔진 손대지 않음, 배포 안 함.
- 참고: 스매쉬 팔로스루(+0.16초)에서 라켓 끝 최저 높이 0.00m, 클리어 0.06m(원래 동작 그대로) - 사용자 결정 대기.
- 다음 단계: 사용자 체감 검토. writer: Claude.

## 2026-12-06 · Claude · 라켓 바닥 닿음 방지, 대쉬 스텝(런지·사이드 스텝)

- 사용자 요청: 전체적으로 라켓이 땅에 안 닿게. 대쉬를 누르면 상황에 맞게 2가지 스텝 - 원을 X자로 나눠 앞 = 런지 스텝, 좌우 = 사이드 스텝, 뒤 = 원래 게임의 대쉬 그대로. 대쉬니까 빠르게.
- 변경(motion-lab/club 만): club.js keepOffFloor(라켓 머리 테두리 16점 중 최저가 FLOOR_CLEAR 0.05m 미만이면 손잡이 축으로 들어 올림, 3회 반복). DASH_STEPS·startDash·방향 버튼/키(방향키·WASD + L-Shift, 게임 기본 대쉬 키와 같음). 구역은 |각| ≤45° 런지, ≥135° 뒤(기존 대쉬 안내만), 그 사이 사이드 스텝. 런지 lunge 0.40→0.96초를 0.22초, 사이드 스텝 shuffle 0.15→0.95초를 0.26초에 재생, 잠깐 버틴 뒤 복귀(0.82/0.72초), 끝나면 멈춤(재생 버튼으로 다시). 런지는 figure+racket을 담은 stage를 대쉬 방향으로 회전(처음 0.12초에 들어오고 복귀 때 풀림). 왼쪽 사이드 스텝은 x 대칭(wp/wq, 다리 교체, 라켓 손은 원래 빈손 경로). 직전까지 chest가 한 자세 늦은 matrixWorld로 계산되던 것을 f.body.updateWorldMatrix로 바로잡음. index.html 대쉬 스텝 패널, club.css #pad.
- 확인(ego-browser, 임시 측정 훅으로 재고 지움): 10개 동작 전 구간 라켓 머리 최저 높이 ≥0.050m(스매쉬 0.00→0.050, 클리어 0.06→0.051). 기존 타점 값(스매쉬·클리어·드롭·헤어핀·언더) 변화 없음. 대쉬 ↑ 몸 (0, -0.61m) 정면 이동, ↗ (0.43, -0.44), ↖ (-0.44, -0.43), → x +0.61, ← x -0.61(왼발이 먼저), 최대 도달 0.22~0.3초, 몸 회전 프레임당 최대 4.4°. 캡처 motion-lab/club/dash-steps.png(앞 런지·왼쪽 앞 런지·오른쪽·왼쪽 사이드 스텝, 0.3초). 콘솔 오류 0, node --check 통과. 게임 경기 연결·배포 안 함.
- 다음 단계: 사용자 체감 검토 후 게임(game/render 선수 다리·game/screen 대쉬 입력) 이식 여부 결정. writer: Claude.

## 2026-12-07 · Claude · 실험실 동작을 실제 경기 화면으로 이식

- 사용자 요청: "이제 실제 경기 화면에 옮겨봐 퍼펙트 정지 시간 0.05초로 고정하고 보자". 적용 범위 질문에 "내 선수 라켓도 실험실 규칙으로" 선택 → 기준선 변경: 12-03 "타점 줄 면을 타구 방향 정면" 기준은 드라이브에만 남기고 나머지 샷은 실험실 모양(사용자 결정 12-07).
- 변경 파일: game/racket/config.js(timing.hitStopMs 50), game/screen/match.js(hitStop: 내 PERFECT 스매쉬 때 50ms 프레임 정지, startDash → court.dash), game/racket/swing.js(LAB 표·RISE·FOLLOW_TURN 25°·헤어핀 수평 팔로스루), game/render/court.js(keepOffFloor 내 라켓·AI 라켓, AI_LAB 포핸드 타점 모양·몸 정면→왼쪽, 대쉬 스텝 stepFeet·dash()), tests/racket-face.test.mjs(드라이브만 정면 기준, 실험실 모양·회전·언더 상승 테스트 추가), docs/DEVELOPER_GUIDE.md.
- 확인: npm test 126/126 통과. ego-browser로 localhost:5173 AI 연습 복식(국가대표) 경기 시작·롱 서브·앞/왼쪽 대쉬·랠리 진행, 콘솔 오류 0. 원거리 화면이라 AI 타점 모양·런지 자세는 캡처로 세밀하게 확인하지 못함(사용자 미리보기 확인 필요). 퍼펙트 스매쉬 정지는 자동 입력으로 재현하지 못함.
- 제한: AI 백핸드 클립·AI 대쉬는 그대로. 대쉬 스텝은 발·골반 표시만 바꾸며 이동 속도·판정은 기존 대쉬 그대로.
- 다음 단계: 사용자가 로컬 미리보기에서 체감 확인. 커밋·배포는 요청 시. writer: Claude(Codex 복귀 시 이 기록부터 검토).

## 2026-12-07 · Claude · 점수 뒤 라켓 멈춤, 판정 글자, 퍼펙트 정지 체감

- 사용자 요청: 콕이 떨어질 때 라켓이 마지막 자세로 멈춰 점수 딴 게 티가 남 → 따든 말든 치고 빨리 준비 자세로. 얼리·레이트·굿·배드·퍼펙트를 영어(첫 글자 대문자)로 기술명 위에 작게. 퍼펙트 정지가 안 느껴짐.
- 원인: swing.js 팔로스루가 끝 자세를 약 1.1초(FOLLOW_TIME .6 + HOLD_TIME .5) 유지하고 다음 콕이 넘어올 때만 끊었다. 정지는 임팩트 다음 프레임에 걸려 콕이 이미 1m 넘게 떠난 화면이 멈췄다. 또 lastShot을 객체 동일성으로 비교해, 온라인에서는 스냅숏마다 정지가 다시 걸릴 수 있었다.
- 변경: game/racket/swing.js(CUT_AFTER 0.3초 뒤 항상 복귀, crossed 조건 제거), game/screen/match.js(holdImpact: 틱 루프를 임팩트 틱에서 끊고 seq로 구분, 판정은 화면 판정 qualityLabel; shot-tag에 <small> 판정), game/screen/court.css(#shot-tag small), tests/racket-face.test.mjs(끝 자세 유지 테스트 → 바로 복귀 테스트, 몸 회전 확인 0.27초), docs/DEVELOPER_GUIDE.md.
- 확인: npm test 126/126. ego-browser AI 연습 단식에서 자동 입력으로 퍼펙트 스매쉬 → 이름표 "Perfect / 스매쉬" 표시, 프레임 기록상 경기 시간이 임팩트 틱(42.408초)에서 약 47ms 멈춤. 내가 점수를 딴 뒤 1.15초 화면에서 라켓이 준비 자세. 콘솔 오류 0.
- 다음 단계: 사용자 체감 확인(0.05초가 여전히 약하면 길이·타점 링 표시 여부는 사용자 결정). writer: Claude.

## 2026-12-07 · Claude · 타이밍 원과 판정 재계산

- 사용자 요청: 원에 딱 맞춰 쳤는데 EARLY나 GOOD이 뜬다 - 다시 계산.
- 원인: (1) 안쪽 원이 초당 약 14px(timingRadius(e/1.6))로 움직여 GOOD(0.07~0.18초 이르게)이 목표 원과 1~2.5px 차이, EARLY도 2.5px 남짓으로 원 선 굵기(2.5px) 안에 들어 맞아 보였다. (2) 원은 계획 타점 시각(plan.human.at)만 보고, 판정은 선수 위치에 따라 다른 타점(idealContact)과 예전 튜토리얼 보정(이 브라우저 timing.all -0.02)을 썼다.
- 변경: game/rules/simulation.js(timingError 하나로 판정과 game.timing() 통일, contactRing 초당 40px RING_SPEED, 안 쓰는 timingRadius import 제거), tests/core.test.mjs(원-판정 일치·경계 px 테스트), docs/DEVELOPER_GUIDE.md. 판정 폭(GRADE_WINDOW)·파워 효과는 바꾸지 않음. 판정 글자는 이미 sim의 lastShot.grade(장비 폭 포함)를 쓰고 있었음.
- 확인: npm test 127/127. ego-browser AI 연습 단식 자동 입력(원 맞는 순간 W) 9타 모두 PERFECT, 원 표시 정상, 콘솔 오류 0.
- 영향: 원이 타점 약 0.45초 전부터 커지기 시작한다(전에는 0.85초 전부터 천천히). 다음 단계: 사용자 체감 확인. writer: Claude.

## 2026-12-07 · Claude · 배포와 배포 뒤 최적화·안정화

- 사용자 결정: A(라켓 복귀·판정 글자·퍼펙트 정지·타이밍 재계산)와 B(실험실 동작 이식) 모두 배포, 단 판정 글자는 타이밍별 색(Perfect 초록·Good 노랑·Bad 주황·Early 파랑·Late 빨강)·기술명 흰색. 실험실의 방향키+Shift 대쉬 시연은 로컬 전용(motion-lab, git 제외)이라 배포와 무관.
- 배포: npm test 127/127 → Worker 배포(f30d1272-b833-4c06-a864-255ca4f99cc2, 마이그레이션 없음) → main 98eb51e push. 운영 사이트에서 새 파일 확인, AI 연습 자동 입력 3타 PERFECT, 콘솔 오류 0.
- 배포 뒤 안정화(로컬, 미배포): swing.js squareFace(12-03 임팩트 정면 규칙을 드라이브만 적용 - 실제 경기의 들어오는 콕 방향이 실험실 줄 면을 덮어쓰던 문제), court.js keepOffFloor 조기 종료·updateWorldMatrix(false,false), stepFeet 벡터 재사용, 안 쓰는 crossed 인자 제거, match.js 타구 이름표 seq 비교(온라인에서 안 사라지던 문제). 테스트: 드라이브 정면 테스트, 실험실 모양 테스트에 상대 쪽에서 오는 콕 방향 추가.
- 확인: npm test 127/127, ego-browser 로컬 40초 자동 플레이 프레임 중간값 8.1ms·p95 11.8ms, 4타 PERFECT, 콘솔 오류 0.
- 다음 단계: 사용자 확인 후 요청 시 배포. writer: Claude.

## 2026-12-07 · Claude · 롱 서브 모션, 안정화분 배포

- 사용자 결정: 롱 서브는 예전대로 - 숏 서브와 같은 모션이고 길게/짧게 보내는 차이만. 안정화분(실험실 샷의 임팩트 정면 규칙 제외 포함)과 함께 배포.
- 참고: 배포 전(ec365b1)에도 숏 서브는 짧은 팔로스루, 롱 서브는 큰 팔로스루로 달랐다. 사용자 설명에 맞춰 swing.js begin()이 long을 short 모션으로 처리하고(LAB에서 long 제거), court.js의 떠나는 방향(LEAVE)도 short 값을 쓴다.
- 확인: npm test 128/128(롱·숏 서브 라켓 포즈 매 프레임 동일 테스트 추가), 로컬 25초 자동 플레이 콘솔 오류 0. 서버가 쓰는 파일(simulation.js) 변경 없음 → Worker 재배포 불필요, main push만.
- writer: Claude.

## 2026-12-07 · Claude · 공원 계절 시안 (봄·여름·가을·겨울, 지금 달로 자동)

- 사용자 요청: 공원 배경을 현재 시각 기준 계절로 - 3~5월 봄(지금 원화), 6~8월 여름(화창·더운 느낌), 9~11월 가을(단풍), 12~2월 겨울(눈 덮인 요소 + 눈 내림). 여름·가을·겨울 시안을 하나씩.
- 원화: 봄 원화(lobby/park/park-riverside-v2.webp, 세로 park-mobile.webp)를 SegFormer(ADE20K, 로컬 실행)로 하늘·나무·잔디·물·길·건물·바위·산으로 나눈 뒤 계절별로 다시 칠함(간판 영역은 원본 그대로 보호). 스크립트: scratchpad season/season.py.
  - 여름: 낮 조명(보라 노을빛 제거, 지붕 청록 유지), 진한 초록 나무·잔디, 벚나무 → 초록 잎, 파란 하늘 + 뭉게구름, 청록 강물 + 햇빛 반짝임.
  - 가을: 나무 붉은색~주황~노랑 단풍(노이즈로 섞음), 벚나무 → 진홍 단풍, 잔디 볏짚색 + 떨어진 잎, 노을 더 따뜻하게.
  - 겨울: 지붕·잔디 눈 덮임, 나무 윗면 눈 + 어두운 상록, 벚나무 → 눈꽃, 길 가장자리 눈, 바위·산 위 눈, 차가운 푸른 색감(가로등·창 불빛은 유지).
  - 새 파일: lobby/park/park-{summer,autumn,winter}.webp, park-mobile-{summer,autumn,winter}.webp.
- 코드: lobby/park-season.js(신규) - seasonOf(월), 원화 교체(PC·세로), 공원 위 캔버스 한 장으로 겨울 눈(먼/가까운 두 겹)·가을 단풍잎(뒤집히며 낙하)·여름 반짝이는 빛 알갱이, 봄은 기존 꽃잎. 공원을 떠나면 멈춤, 동작 줄이기 설정이면 입자 없음. ?season=spring|summer|autumn|winter 로 미리보기 + 아래 가운데 계절 고르기 칩(주소에 season이 있을 때만).
  - lobby/park.js: initSeason 호출 1줄. lobby/park.css: .weather, 봄 외 꽃잎 숨김, 여름 햇살·가로등 약하게, 가을 따뜻한 빛, 겨울 아래쪽 냉기, 세로 화면 배경을 --park-mobile 변수로, .season-pick. dev-server.mjs·tools/build-playtest.mjs 허용 목록에 park-season.js.
- 검증: 5173(재시작, MWG_WORKER 연결)에서 4계절 PC·390×844 세로 스크린샷, 주소 없이 열면 겨울 자동, 겨울 눈 120fps. npm test 128/128, build 통과.
- 범위 밖: 목적지(체육관·아카데미·상점) 외관·문 열림 영상은 아직 봄 원화 그대로.
- 커밋·배포하지 않음. writer: Claude.

## 2026-12-07 · Claude · 목적지 외관·문 열림 영상도 계절별

- 사용자 요청: 대회 신청·레슨장·상점에 들어갈 때 나오는 건물 외관과 문 열림 영상도 계절별로.
- 원화: 문 열림 영상의 원본(외관 3장: 체육관은 벚꽃 지운 버전, 아카데미 6ff85a1d, 상점 07adb276 / 아카데미 실내 1231070e)을 공원과 같은 SegFormer + 계절 칠하기로 여름·가을·겨울 변환. 문 안쪽·상점 진열창 안·간판은 보호, 위쪽 벚꽃은 결(테두리 밀도)로 추가 인식(등불·창유리·노을 구름은 제외), 겨울 지붕 눈은 윗변 띠만(아카데미 초록 벽·미닫이문 제외). 아카데미 실내는 창밖 벚꽃만 계절 변경, 체육관·상점 실내는 그대로.
- 영상: GPT door-render 스크립트 사본(SEASON 환경변수, crf 20)으로 9개 렌더(1280×720, 155프레임). 새 파일 lobby/park/{arena,lesson,shop}-{summer,autumn,winter}.mp4, -0.jpg(포스터), lesson-{summer,autumn,winter}-in.jpg. 합계 약 33MB.
- 코드: lobby/park-season.js destArt(곳, 계절) 추가, lobby/park.js prepareDoor가 destArt로 포스터·영상·실내를 고름(봄은 기존 파일).
- 검증: 5173에서 겨울 체육관·가을 아카데미(신청서 보드 뒤 외관), 여름·겨울 상점(문 열림 5.17초 끝까지 재생, 실내 도착), npm test 128/128, build 통과. 커밋·배포하지 않음. writer: Claude.

## 2026-12-07 · Claude · 아카데미 남은 분홍 정리, 계절 자동 재확인

- 사용자 요청: 아카데미 오른쪽 끝 벚꽃 분홍 수정. 질문: 겨울에 접속하던 사람이 봄에 들어오면 바뀌는지.
- 아카데미 외관(여름·가을·겨울): 오른쪽 끝 벚나무를 계절 색으로(문 쪽 보호 영역을 줄이고 벽 모서리 바깥만), 계절 칠하기 뒤 남은 꽃 분홍(자홍 색상·밝음 조건, 벽돌·노을 바닥 제외)을 겨울 흰 꽃/여름 초록/가을 단풍으로 한 번 더(스크립트 dest/depink.py). 가을은 바닥 제외. lesson-{summer,autumn,winter}.mp4·-0.jpg 다시 렌더·교체.
- 계절은 저장하지 않고 페이지를 열 때 그 날짜로 정함 → 다시 접속하면 바뀐 계절. 추가: 탭을 켜 둔 채 달이 바뀌는 경우를 위해 탭으로 돌아올 때·1시간마다 날짜 재확인(park-season.js recheck, ?season 미리보기 중엔 안 함). 날짜를 흉내 내 2/27 겨울, 3/2 봄, 7/15 여름, 10/10 가을, 12/25 겨울 확인. 파일 이름이 계절마다 달라 예전 캐시가 남을 일 없음.
- npm test·build 통과. 커밋·배포하지 않음. writer: Claude.

## 2026-12-07 · Claude · 실사용 피드백: 레슨 키, 멀티 코스 방향키·지연, 결과 표, 끊김, 공원 고정

- 사용자 요청: (1) 레슨 시작하면 키가 안 눌리다가 가끔 눌림(다른 유저 후기) - 다른 컴퓨터처럼 운영 사이트에서 전 모드 시험해 버그·버벅임·렉 수정, (2) 멀티(단식·복식·친구·대회)에서 코스용 방향키가 캐릭터를 움직임, (3) 결과 화면 포인트를 표 + 애니메이션으로, (4) 멀티 서버 지연(Cloudflare 확인, 구조·지연 개선), (5) 경기 시작 때 콘솔 `Cannot read properties of undefined (reading 'useCache')`, (6) 공원 배경 마우스 시차 제거.
- 시험 방법: 새 프로필 Chrome(실제 GPU, CDP 자동 조작, scratchpad live/)으로 운영 사이트와 로컬(5173+wrangler dev)을 같은 봇으로 비교. 봇은 공을 따라 이동·타이밍 타격, 일부 타구는 W 직후 ← 로 코스. 멀티는 두 프로필이 공원 친구 대전으로 실제 경기(로컬은 WebSocket 한 방향 40ms 지연을 넣어 운영 RTT와 맞춤). 긴 프레임은 Chrome trace로 원인 추적.
- 측정(운영, 수정 전): 서버 RTT p50 77ms·p95 93ms(Worker NRT), 상태 패킷 p50 29ms(17/33ms 번갈아)·최대 243ms, 237kbps. 레슨 대기(키 무반응) 첫 공 3.2s, 공 사이 2.8s(드라이브 레슨은 1.3s만 칠 수 있음). 코스 시험 16번 중 절반만 코스 적용, 그때마다 0.2~1.1m 이동. 모든 모드에서 경기당 1~3번 0.15~0.34s 멈춤.
- 원인과 수정:
  - 레슨: 대기(feed/point) 중 샷 키가 아무 반응 없음. match.js practiceSwing(헛스윙 + 레슨이면 코치가 즉시 띄움), FIRST_FEED 1500·FEED_GAP 900, simulation.js 레슨 point 0.55(0.9). → 첫 공 1.5s, 공 사이 1.65s, 대기 중 W → 라켓 스윙 + 0.31s 뒤 공.
  - 코스 방향키: 온라인은 'aim'이 서버에 닿기 전에 타구가 처리됨. 샷 메시지를 최대 110ms(NET_AIM_HOLD) 붙잡았다가 방향키가 오면 즉시 코스를 실어 보냄(판정은 누른 시각 at 기준이라 등급 불변). 모든 모드: 샷 앞뒤 160ms에 누른 방향키는 aimKeys(뗄 때까지 이동 안 함), 내 타점 0.3s 전 새 방향키는 100ms 대기(AIM_WAIT). → 로컬 80ms RTT 단식·복식 코스 22/22 적용, 이동 0~6cm.
  - 내 타구 지연감: 라켓에 셔틀을 최대 120ms 붙잡고(보이던 위치에서) 서버 타구가 오면 110ms에 걸쳐 실제 경로로(ownHit). 셔틀 순간이동 0회.
  - 멈춤: (a) 파워 게이지 칸이 처음 찰 때 6색 그라디언트를 Chrome GPU 래스터가 처음 그리며 셰이더 컴파일(0.25~0.3s) → 칸마다 단색(--c) + 로딩 중 게이지 가득 상태를 한 번 그림. (b) 공이 선수 뒤로 갈 때 반투명 셰이더를 처음 만들어 WebGL 링크(86ms+) → court.js 로딩 중 캔버스에 모든 물체·반투명 변형을 한 번 그림(렌더 타깃이 아니라 캔버스: 프로그램 키가 다름). (c) 첫 키 입력 때 AudioContext 생성 0.1s+ → impact-audio prepare()로 로딩 중 생성(콘솔 경고 없음 확인). 로딩 중 한글 글자 미리 그리기(warmGlyphs)도 넣었으나 효과는 확인 못 함(무해). → 로컬 단식·AI 연습·레슨 45s 측정에서 긴 프레임 0~1회(운영 구버전 같은 조건 3회·최대 317ms).
  - 서버: room.js 루프를 25ms 고정 격자 자기 예약(setTimeout)으로, 매 라운드 스냅샷 1개 → 로컬 초당 40개(이전 34개, 17/33ms 번갈아).
  - 공원: 마우스 시차 제거. 신청서 제출 줄을 종이 아래 고정(720px 화면에서 제출 버튼이 안 보이던 문제), 항목 고를 때 종이가 맨 아래로 스크롤되어 다음 체크칸이 커서 밑에서 빠지던 문제 수정.
  - 결과: 표(승리/패배 포인트, 점수 차 포인트 ×1.5/×1.2, 최소·최대 보정, 합계)가 한 줄씩 들어오며 숫자가 굴러 올라가고, 합계 뒤 게이지. 공식은 그대로(pointsFor).
  - useCache: 사이트가 내려보내는 모든 JS(git 기록 포함)에 `.useCache` 접근 없음(three.js 지역 변수뿐), 새 프로필로 약 20경기 동안 콘솔 오류 0 → 해당 사용자 브라우저 확장 등 외부 코드로 추정, 오류 펼친 스택(파일 이름) 요청 필요.
- 파일: game/screen/match.js, game/screen/court.css, game/render/court.js, game/audio/impact-audio.js, game/rules/simulation.js(레슨 point 시간), server/src/room.js, lobby/park.js, lobby/park.css, index.html.
- 검증: npm test 128/128, build, wrangler --dry-run. 커밋·배포하지 않음. 서버(room.js) 바뀜 → 배포 시 Worker도 배포. writer: Claude.

## 2026-12-07 · Claude · 배포 전 최적화 (계절 포함), 접속 환경 시험, 서버 전송률, DO 수용량

- 사용자 요청: 계절까지 커밋했을 때 서버·인게임·애니메이션에 렉·지연·오류가 없게 최적화, 다른 접속 경로·회선 상황 전부 시험, 120 Hz 시뮬레이션과 40 Hz 전송의 지연 원인·해결, DO 수용량(먼저 답변), 신청서 높이.
- DO 수용량(답변 완료): 계정은 Workers 무료(구독 없음, API 확인). DO 하루 10만 요청(들어오는 WS 메시지 20개=1요청)·13,000 GB-s, 초과 시 09:00 KST까지 오류. 수정 전 선수당 41 msg/s → 1:1 판당 ~1,000 요청 → 하루 ~100판. 수정 후 10~14 msg/s → 판당 ~300 → 하루 ~300판. 유료($5/월)는 월 100만 요청 포함. 실제 최대 사용 12/6 DO 247 요청.
- 서버·네트워크: room.js 루프·스냅샷 60 Hz(SNAP_MS 1000/60, 고정 격자 자기 예약; 나가는 메시지는 과금 없음). 클라이언트 입력은 바뀔 때(최소 33 ms 간격) + 100 ms마다(이전 25 ms마다), ping 2 s(이전 1 s). 화면 보간 버퍼 0.045 → 0.032 s. 셔틀 예측 0.25 → 0.45 s, 상대 선수 예측 0.07 → 0.15 s. 화면 시계를 '최근 1 s 중 가장 빨리 온 패킷' 기준으로(지터에 흔들리던 문제).
- 로딩: index.html이 이번 달 계절 원화만 미리 받음(겨울에 봄 원화를 먼저 받던 낭비 제거, 세로 화면은 세로 원화만), 공원 원화 fetchPriority high, park-live(three.js·공원 사람 모델)는 공원 그림 뒤에 불러옴(공원 스크립트가 three.js를 기다리던 문제), 프로필 카드 pass.png 2.1 MB → pass.webp 340 KB + lazy, 문 열림 영상 12개 crf 26 재압축(45 → 16.5 MB, SSIM 0.967), 영상 끊기면 1.5 s 만에 실내 그림(이전 12 s), 간판 hover 시 문 포스터 미리 받기(영상 prefetch는 중복 다운로드라 제외), vercel.json에 미디어·모델·vendor 캐시 헤더(1일/7일).
- 렌더: 자동 화질(GPU가 병목일 때만 해상도 1.5→1.25→1→0.8, CPU 병목이면 유지, ?quality=low|high 고정), compileAsync 최대 3 s, warmGlyphs는 프레임을 최대 0.2 s만 기다림 - Edge에서 숨겨진 경기 iframe은 rAF가 오지 않아 경기 로딩이 끝나지 않던 문제(이번 변경에서 생긴 것) 수정.
- 신청서: 종이 높이 100svh-84px(이전 -120px), 모바일 74svh.
- 시험(scratchpad live/): 운영과 같은 빌드+brotli 서버(5190)로 Wi-Fi·4G·3G 로딩(4G 공원 2.5 → 1.3 s, 3G 7.9 → 7.3 s, 3G 상점 영상 못 따라오면 2.9 s에 실내), CPU 4배 느림(53 fps 유지, 운영 구버전 최대 0.78 s 멈춤 → 수정본 0.16 s), 휴대폰 세로(/m/ 경기, 세로 원화만, 콘솔 오류 0), Edge(레슨 시작·키 입력), 멀티 1:1·복식을 왕복 80 ms / 지터 0~80 ms + 끊김 / 왕복 200 ms / 5 s 오프라인 후 복귀로 - 셔틀 튐 0~2회, 코스 성공 95% 이상, 재접속 후 경기 계속. 마지막 두 측정은 화면보호기(OLED Care)가 GPU를 써서 느렸음(코드 무관).
- 로컬 wrangler dev(8787)가 응답 없음 → 재시작함.
- 검증: npm test 128/128, build, wrangler --dry-run. 커밋·배포하지 않음. 배포 시 Worker(room.js)도 함께. writer: Claude.

## 2026-12-07 · Claude · 선수 모델 애니메이션 압축, 경기 모델 미리 받기, 바닥 셔틀 인스턴싱, 화면 있는 크롬 시험

- 사용자 요청: 3G에서 레슨 시작 20초 이상 → 모델 애니메이션 압축. 크롬으로도 접속해서 환경 시험.
- game/assets/player.meshopt.glb(신규): player.glb의 애니메이션만 EXT_meshopt_compression(FILTER) - 몸 메시·스킨·라켓 바이트 동일, 동작 67개·키 시간 동일, 회전 오차 평균 0.16°/최대 0.82°, 위치 최대 1.6 mm. 8.0 → 1.9 MB(brotli 1.84 → 0.69 MB). 원본 player.glb는 테스트·모션 도구용으로 유지. 'high'(전체 양자화)는 0.50 MB지만 몸 표면이 평균 3.3 mm·최대 7 cm 어긋나서 제외.
  - court.js: MeshoptDecoder(vendor/jsm/libs/meshopt_decoder.module.js, three r187 동봉본)로 압축본을 읽음. dev-server·build-playtest 목록에 디코더 추가. tools/compress-player.mjs(재생성 스크립트, glTF Transform은 npx로), tools/glb-node.mjs가 meshopt도 읽음, tests/player-compressed.test.mjs(원본과 일치 검사).
- lobby/park.js prefetchCourt: 체육관·아카데미 신청서가 열릴 때 경기 모델·소리를 낮은 우선순위로 미리 받음(/game/assets 1일 캐시). 효과 없던 warmGlyphs 삭제(스크립트 재다운로드).
- 바닥 셔틀: shuttle-lite.glb(간단화 3.8k 삼각형, 원본 16.7k) 인스턴싱 - 재질 7개 = 그리기 7번으로 고정(이전 셔틀마다 7번, 레슨 최대 400개면 2,800번).
- 측정(운영 같은 빌드+brotli, 3G): 레슨 간판 클릭 → 경기 시작 26.2 → 17.6 s(신청서·문 열림 약 9 s 포함). 4G 11 s(대부분 연출).
- 화면 있는 크롬(새 프로필, 창은 화면 밖): 싱글·AI 연습 99% 프레임 17 ms 이하·긴 프레임 0~1, 레슨 0~2회 0.1~0.2 s(그래픽 카드를 ego 브라우저가 28% 쓰는 상황), 멀티는 한 PC에서 두 창을 동시에 그리면 먼저 띄운 창이 밀림(시험 환경) - 다른 쪽 창은 긴 프레임 0, 코스 100%.
- npm test 129/129, build, wrangler --dry-run. 커밋·배포하지 않음. writer: Claude.

## 2026-12-07 · Claude · 레슨 바닥 셔틀 쌓기 삭제

- 사용자 요청: 레슨에서 바닥에 셔틀이 계속 쌓이는 기능 삭제(필요 없음).
- court.js: keepShuttles·keepGrounded·400개 한도 삭제 - 바닥 셔틀은 최대 8개, 경기는 다음 서브, 레슨은 코치의 다음 공(feed)에서 정리. match.js startLesson의 keepShuttles(true) 삭제, park.js 레슨 요약 문구('친 콕은 바닥에 그대로 남습니다') 삭제, README 체크리스트 수정. 착지 후 미끄러지는 연출과 가벼운 셔틀 인스턴싱은 유지.
- 확인: 레슨 30초 동안 바닥 셔틀 point 때 1개 → 다음 feed에서 0개 반복, 콘솔 오류 0. npm test 129/129, build. 커밋·배포하지 않음. writer: Claude.

## 2026-12-07 · Claude · 배포와 운영 사이트 재시험

- 사용자 요청: 배포 후 운영 사이트에서 같은 시험 다시.
- 배포: npm test 129/129 → Worker mwg-server 배포(버전 6837523d-cfc3-45b1-97e3-7452393e0552, D1 변경 없음) → main 9276d38 push → Vercel 약 30 s 뒤 반영(park-season.js, player.meshopt.glb 755 KB 전송, 미디어 캐시 헤더 확인).
- 운영 재시험(새 프로필 Chrome):
  - 서버: 스냅샷 60 Hz(간격 p50 16.6 ms, 60 ms 넘는 공백 0~5/15 s), 방 RTT p50 67~81 ms(한 번 84~106 ms), 선수당 354 kbps.
  - 로딩: 4G 공원 1.3 s(배포 전 2.5), 3G 공원 7.4 s(7.9), 3G 레슨 시작 18.3 s(26.2), 3G 상점은 3.2 s에 실내 그림. 콘솔 오류 0. 경기 모델은 신청서 단계에서 미리 받아 경기 화면 전송 0 KB.
  - 혼자 하는 모드: 싱글·복식·AI 연습 116~118 fps, 50 ms 넘는 프레임 0(배포 전 운영 0.23~0.32 s 멈춤). CPU 4배: 43~50 fps, 최대 0.2 s(배포 전 0.78 s). 레슨: 40 s에 1회 0.15~0.2 s - 코치가 랠리 중 처음 높은 언더 클리어를 친 뒤 GPU Present 지연(DXGI Present 154~195 ms). 레슨 안내 그림자 아님(A/B). 원인 미확정, 다음 과제.
  - 멀티(실제 회선, 두 프로필): 단식·복식·A 5 s 오프라인 후 복귀 - 긴 프레임 0, 셔틀 튐 0, 코스 20/20, 방향키 이동 최대 7 cm.
  - 휴대폰 세로(/m/), Edge(레슨 시작·키), 레슨 대기 중 W(헛스윙, 0.33 s 뒤 코치 공) 정상.
- writer: Claude.

## 2026-12-07 · Claude · 레슨 0.15~0.2 s 멈춤 원인 추적, 키보드 입력 즉시 전송

- 사용자 요청: 레슨 멈춤 원인 계속 찾기 + 입력 메시지를 줄이면 품질이 떨어지지 않는지.
- 결론: 멈춤은 경기 중이 아니라 **레슨이 끝나 공원의 결과 화면(#result '레슨 완료')이 열리는 순간**(열린 뒤 0.1~0.27 s). 근거: 화면 변화 기록상 매번 직전에 #result hidden 해제, 결과 화면이 시험 시간 안에 안 열린 판은 멈춤 0. 이전 기록의 '코치 언더 클리어 뒤'는 레슨 마지막 공이었음.
  - 게임 GPU 작업 아님: 멈춤 근처 프레임의 WebGL GPU 시간 1.6~3 ms, 새 셰이더·텍스처·지오메트리 0. 공원 페이지 긴 프레임도 스크립트·스타일 0~2 ms - 메인 스레드가 아니라 합성/Present 쪽 대기.
  - 결과 화면 backdrop-filter를 끈 A/B: 열린 판에서 여전히 0.16 s(1/1) - 단독 원인 아님. 레슨은 결과 때 이미 코트 그리기를 멈춤(matchId=null). 경기 플레이 중 영향 없음이라 코드 변경하지 않음.
  - 같은 시간대 ego 브라우저가 CPU 34,000 s 누적·전체 CPU 41%로 일부 판은 경기 내내 0.1 s 멈춤이 나 측정 잡음 큼.
- match.js onlineStep: 키보드는 입력이 바뀌면 바로 전송(이전 최소 33 ms 간격), 휴대폰 스틱만 33 ms 간격 유지. 같은 입력은 100 ms마다.
- 진단용(기본 꺼짐): court.js glStats()·?gputime(EXT_disjoint_timer_query_webgl2로 프레임 GPU 시간, 6 ms 넘는 프레임 기록), shuttleLab.glStats, park.js가 ?gputime·?quality를 코트 iframe에 넘김.
- npm test 129/129. 커밋·배포하지 않음. writer: Claude.
- 배포(사용자 요청): main 82b54e9 push → Vercel 약 20 s 뒤 반영(match.js·court.js 새 코드 확인). Worker 변경 없음.
- 운영 확인: 싱글 15 s 긴 프레임 0·콘솔 오류 0. 멀티 단식(두 프로필, 실제 회선) 40 s - 양쪽 멈춤 0, 셔틀 튐 0, 방향 코스 4/4·4/4. writer: Claude.

## 2026-12-07 · Codex · 홍보와 수익화 초기 검토

- 사용자 요청은 국내외 커뮤니티에 게임 주소를 공유하고 구글 광고로 수익화하는 방향에 대한 의견이다. 기준선은 `README.md`의 Minton Web Game 플레이테스트와 위 운영 기록이다.
- `Invoke-WebRequest`로 공개 주소 `https://badminton-web-game.vercel.app/`의 HTTP 200, 페이지 제목, 한국어 HTML을 확인했다. 이번 확인 범위는 첫 페이지 응답이다. 현재 Vercel 플랜, 유입 규모와 재방문율은 미확인이다.
- [Vercel 공정 이용 지침](https://vercel.com/docs/limits/fair-use-guidelines)은 AdSense를 상업적 이용으로 명시한다. [Google H5 게임 광고 안내](https://support.google.com/adsense/answer/1705831?hl=ko)는 승인된 AdSense 계정과 별도 이용 신청을 안내한다.
- 제안은 국내의 홍보 허용 커뮤니티에서 짧은 경기 영상과 플레이 링크로 소규모 테스트를 시작하고, 방문 대비 경기 시작·완주·재방문을 확인한 뒤 영어권 테스트와 광고 도입을 검토하는 것이다. 첫 실행 후보는 공개 테스트용 짧은 경기 영상과 소개 문구 준비다. 실행과 광고 도입은 미승인 상태다.
- 이번 변경 파일과 writer는 `docs/motion-lab-task.md`와 Codex다. 게임 코드, 배포, 외부 게시, 광고 신청은 수행하지 않았다.

## 2026-12-07 · Codex · 국내 홍보 게시처와 플레이 영상

- 사용자 요청은 국내 게시처 조사, 게시글 작성, 실제 플레이를 활용한 광고 영상 제작이다. 기준선은 `README.md`, 공개 플레이테스트 주소, 현재 `game/rules/simulation.js`와 `game/render/court.js`다.
- 루리웹 홍보 전용 게시판의 최근 무료 웹게임 사례와 인벤 AI 팟벤 공모 요건을 확인했다. 네이버 카페 배드민턴매니아의 외부 링크 허용 여부는 미확인이다. `docs/marketing/국내-홍보-게시처와-게시글.md`에 게시처, 근거 링크, 루리웹·인벤·동호회 문안을 작성했다.
- `docs/marketing/minton-gameplay-trailer-kr.mp4`는 현재 게임 엔진에서 AI로 돌린 경기 장면을 16.6초 가로형 영상으로 편집한 결과다. 원본 게임 타구음과 영상용 배경음을 넣었다. `ffprobe`에서 H.264 1280×720 30 fps 498프레임과 AAC 스테레오 확인, `ffmpeg -xerror` 전체 디코드 통과, 장면별 출력 프레임 5장 육안 검사, 플레이 13.2초 구간에서 0.4초 이상 멈춤 미검출.
- 실제 변경은 이 기록과 위 산출물 두 개다. 게시용 파일은 현재 저장소의 추적 제외 규칙에 따라 작업 폴더에 있다. Writer는 Codex다. 게시·출품은 수행하지 않았다. 외부 게시를 별도로 요청받으면 루리웹 `[게임]` 게시가 첫 후보다.

## 2026-12-07 · Claude · 최신 빌드 기능 소개 영상 (Codex 작업 인계)

- 인계 상태: Codex가 주간 한도로 멈춤. 공원·대회 신청서·경기 장면 일부만 촬영(`%TEMP%/minton-feature-20261207`), 레슨장·상점 미촬영, 편집 전. 요청은 "최근 업데이트 기준으로 공원·대회 신청·레슨·상점을 어필하는 기능 소개 영상".
- 결과: `docs/marketing/minton-feature-trailer-kr.mp4` 30.1초, 1280×720 30 fps H.264 904프레임 + AAC 스테레오, 약 17 MB. 순서: 레슨 스매시 훅 → 01 겨울 공원 → 02 대회 신청서(복식·멀티 플레이·친구 대전/대회 출전) → 03 AI 파트너와 복식(네트 앞 공방 → 내 스매시 득점, W/Q/E 3버튼 자막) → 04 레슨장 접수·헌볼 레슨(레슨 완료 PERFECT 3) → 05 상점(라켓·유니폼·비니 착용 미리보기) → 엔딩(공원·대회·레슨·상점·친구 대전, 플레이 주소). 이전 16.6초 영상은 그대로 둠.
- 촬영 방식: 로컬 dev 서버(5189)를 ego 브라우저 1280×720으로 녹화. UI 장면은 페이지 시계(rAF·performance.now·타이머·CSS 애니메이션)를 1/3로 늦춰 초당 ~11장 캡처를 ~33 fps로 환원. 경기·레슨은 경기 iframe의 rAF·타이머를 잠그고 캡처 1장마다 1/30 s씩 진행(락스텝)해 정상 속도 30 fps. 경기 시작 시 뷰포트 설정이 풀려 1920×914가 되므로 시작 뒤 다시 1280×720 적용 필요. 선수 0은 시뮬레이션 계획을 읽는 자동 입력(Codex pilot 로직 재사용). 게임 코드는 변경하지 않음.
- 검증: `ffprobe`(H.264 1280×720 30/1 904프레임, AAC 2ch, 30.13 s), `ffmpeg -xerror` 전체 디코드 통과, `freezedetect` 0.4 s 이상 정지는 신청서·레슨 결과·엔딩의 읽기용 정지(0.4~0.7 s)뿐, 음량 max −1.6 dB / mean −22.9 dB. 장면별 프레임 육안 검사.
- 변경 파일: `docs/marketing/minton-feature-trailer-kr.mp4`(신규), `docs/marketing/국내-홍보-게시처와-게시글.md`(영상 설명 3곳을 새 영상 기준으로 수정; 두 파일 모두 추적 제외), 이 기록. 촬영·편집 스크립트는 `%TEMP%/minton-feature-20261207/claude-tools/`. 커밋·배포·외부 게시 안 함. writer: Claude.
- 다음 한 단계(제안, 미승인): 쇼츠·릴스용 세로 9:16 버전, 또는 루리웹 `[게임]` 게시.

## 2026-12-07 · Claude · 공개 주소를 셔틀파크로 (사용자 요청)

- 사용자 결정: 상호 후보를 민턴파크 → 콕파크 → **셔틀파크**로 바꿈(영문 cock의 해외 속어 문제 안내 후 사용자 선택). 범위는 **주소만**(게임 안 이름 'Minton Web Game'과 로고는 그대로).
- 상표 확인(KIPRIS 상표명칭 검색, 12-07): 셔틀파크·셔틀*파크·SHUTTLEPARK·SHUTTLE*PARK 0건. 제9·41류 '셔틀' 29건·'SHUTTLE' 35건은 모두 다른 이름(게임셔틀·셔틀나우 등). 참고: 민턴파크는 세진스포츠 제35류 등록(40-1632239), 콕파크·COCKPARK·KOKPARK 0건.
- 변경: Vercel 프로젝트(badminton-web-game)에 `shuttlepark.vercel.app` 프로덕션 도메인 추가(예전 `badminton-web-game.vercel.app` 유지, 둘 다 200). Worker `ALLOWED_ORIGINS`에 새 주소 추가 후 배포(mwg-server 버전 43dc0a7c-ae76-4898-89d1-d8c0aecf4a8d, 서버 코드는 9276d38 배포본과 동일). README·DEVELOPER_GUIDE 주소, GitHub 저장소 이름 `shuttlepark`. 추적 제외 파일: 홍보글 주소, 기능 소개 영상 엔딩 주소 재렌더(30.15 s, 디코드 통과).
- 검증: npm test 129/129(이 작업 폴더에 `npm ci` 후), build-playtest 통과, wrangler --dry-run. `/ws/park` Origin 검사: shuttlepark·badminton-web-game → 401(티켓 없음, Origin 통과), 임의 주소 → 403. `/api/account/me` 새 주소 경유 200.
- writer: Claude. 다음: 게임 안 이름·로고를 셔틀파크로 바꿀지는 미결(사용자가 이번엔 주소만 지정).

## 2026-12-07 · Claude · 실험실(motion-lab/)을 GitHub에서 제외 (사용자 요청)

- 사용자 결정: 실험 자료는 GitHub에 올릴 필요가 없음 → "앞으로는 안 올리기" 선택(과거 기록 삭제·force push는 하지 않음).
- 변경: `git rm -r --cached motion-lab`(1,154개 파일, 약 200MB, 그중 `catalog/` 197MB), `.gitignore`에 `/motion-lab/` 추가. 이 PC의 파일은 그대로 남음. README 폴더 구조·`docs/SYSTEMS.md`에 로컬 전용이라고 표시.
- 영향 없음: Vercel 배포(`tools/build-playtest.mjs`는 motion-lab을 쓰지 않음), 테스트(주석에서만 언급). `court-studio/build/*.mjs`(bake·strokes·photo-sequences)는 로컬 motion-lab을 읽는 제작 도구라 이 PC에서만 실행 가능.
- 주의: 이 커밋을 받는(pull/merge) 다른 작업 폴더에서는 git이 수정하지 않은 motion-lab 파일을 지움. 필요하면 `git restore --source=1ce6c49 --worktree -- motion-lab`으로 되살림(.gitignore가 다시 올라가지 않게 막음). 수정한 파일이 있으면 git이 병합을 멈추므로 자료가 사라지지는 않음.
- 검증: npm test 129/129, build-playtest 통과. motion-lab 폴더를 잠시 치운 상태(새로 받는 사람과 같은 상태)에서도 129/129·빌드 통과.
- writer: Claude.

## 2026-12-07 · Claude · 홍보 영상 다시 만들기 (사용자 요청: 접속 → 공원 → 시설 → 프로필 → 공원 → 주소)

- 사용자 요청: 기존 영상에 예전 UI/디자인이 남아 보임 → 컨셉에 맞게 다시. 순서는 접속 화면 → 공원 → 시설별 기능 → 프로필 → 다시 공원 → 접속 주소.
- 촬영: 현재 커밋(1444d16, 배포본과 같은 게임 코드)을 로컬 `dev-server.mjs`(포트 5191)로 띄우고, 시연용 계정(`shuttlefan`/닉네임 `셔틀러버`)은 별도 임시 DB(scratchpad `demo-accounts.sqlite`)에 만듦. 운영 서버·실제 회원 데이터는 건드리지 않음. UI 장면은 1/3 슬로모션 캡처, 경기·헌볼 레슨은 lockstep 캡처(1/30초 단위).
- 결과: `docs/marketing/shuttlepark-trailer-kr.mp4` 44.9초, 1280×720 30 fps H.264 + AAC, 약 19 MB. 순서: 로그인 입력 → 겨울 공원(셔틀러버 접속) → 대회 신청서(복식·멀티) → AI 파트너와 복식 랠리 → 레슨 접수(헌볼·샷 체크) → 헌볼 스매시 → 상점 착용 미리보기 → 프로필 선수 카드(앞면 → 기록 면) → 다시 공원 → 엔드 카드(게임 로고, `shuttlepark.vercel.app`).
- 디자인: 자막을 공원 간판·신청서 색(lobby/park.css: 간판 초록, `--cream` #fff3dc, `--gold` #ffcf73, `--ink` #0d1a1b)으로 바꾼 간판형 패널로 교체. 예전 라임/남색 자막과 "MINTON WEB GAME" 글자 엔드 카드는 쓰지 않고, 엔드 카드에 게임의 실제 로고(`lobby/park/logo.png`)를 씀.
- 변경 파일: `docs/marketing/shuttlepark-trailer-kr.mp4`(신규), `docs/marketing/국내-홍보-게시처와-게시글.md`(영상 링크·설명·게시글 문구를 새 영상 기준으로). 두 파일은 .gitignore 대상이라 GitHub에는 올라가지 않음. 예전 `minton-feature-trailer-kr.mp4`는 비교용으로 남김.
- 제작 도구 사본: `%TEMP%/shuttlepark-trailer-20261207/claude-tools/`(edit2.py, 캡처 스크립트). 캡처 원본 프레임도 같은 폴더.
- 검증: 장면별 스틸·연결부(로그인→공원, 공원→엔드 카드) 확인, ffprobe 44.9초·1280×720·h264/aac.
- 미결: 엔드 카드와 화면의 게임 이름은 'Minton Web Game'(게임 안 이름을 바꾸지 않았기 때문). 셔틀파크로 바꿀지는 사용자 결정.
- writer: Claude.

## 2026-12-08 · Claude · 게임 이름을 Shuttle Park로 (사용자 요청) + 홍보 영상 순서 변경

- 사용자 지시: 게임 안 'Minton Web Game'을 영어 'Shuttle Park'(셔틀파크)로 전체 변경. 영상은 공원으로 시작한 뒤 로그인 화면으로.
- 바꾼 화면 글자: 탭 제목(`index.html`·`m/`·`play/`·경기 중 `game/screen/match.js` 5곳), 공원 로고 이미지(`lobby/park/logo.png`, 셔틀콕 마크는 그대로 두고 글자만 Century Gothic Bold Italic로 새로 씀), 모바일·복식 페이지 상단 브랜드, 앱 이름(`manifest.webmanifest` name·short_name), 경기장 광고판(`game/render/court.js`: 'Shuttle Park'·'SHUTTLE PARK'), 대회 체육관·신청서 머리글('SHUTTLE PARK ARENA'·'SHUTTLE PARK OPEN'), 선수 카드 뒷면('Shuttle Park · 선수 카드'), README·개발 문서·시스템 지도 제목.
- 일부러 안 바꾼 것: 저장 키(`minton-*` localStorage·Web Lock·postMessage 타입)와 서버 이름(`mwg-server`, `MWG_WORKER`), 아이콘 파일명(`mwg-*.png`, 글자 없음) — 바꾸면 기존 기록이 끊기거나 서버 주소가 바뀜. 레슨장 이름 'MINTON ACADEMY / 민턴 아카데미'는 배경 그림·영상(`lobby/park/lesson-*.jpg/mp4`)에 간판으로 그려져 있어 글자만 바꾸면 어긋남 → 사용자 결정 대기.
- 검증: npm test 129/129, build-playtest 통과(빌드 결과 index.html·manifest에 Shuttle Park). 로컬(포트 5191) 화면 캡처로 로고·광고판·신청서·카드 뒷면 확인.
- 영상: `docs/marketing/shuttlepark-trailer-kr.mp4` 다시 렌더(49.7초, 약 21 MB). 순서: 겨울 공원(게스트, 시작) → 프로필 카드 → 로그인 입력 → 셔틀러버 카드 → 대회 신청서 → AI 파트너 복식 → 레슨 접수 → 헌볼 스매시 → 상점 → 프로필 카드(앞·뒤) → 공원 → 엔드 카드(새 로고 + shuttlepark.vercel.app). 시연 계정은 로컬 임시 DB.
- 배포: 아직 안 함(사용자가 로컬 미리보기 확인 후 배포 요청하는 방식). 미리보기: `http://localhost:5191/`(시연용 계정 DB로 실행 중).
- writer: Claude.

## 2026-12-08 · Claude · 영상 끊김 수정·순서 합치기, Shuttle Park 배포 (사용자 요청)

- 사용자 지시: 로그인(2) 뒤에 프로필 카드(6)를 바로 보여 주고 대회(3)로, 설명 상자 크기 축소, 랠리 끊김·버퍼링 재검토, '민턴 아카데미'는 그대로, 배포.
- 랠리 끊김 원인: 촬영 프레임은 1/30초 간격으로 고르게 찍혔으나 편집기(edit2.py `Clip.at`)가 '직전 프레임'을 골라, 부동소수 오차로 같은 프레임 2번 + 다음 프레임 건너뛰기가 경기 구간에서 86번 반복됨 → '가장 가까운 프레임'으로 수정, 경기 197걸음 모두 1프레임씩.
- 버퍼링처럼 보인 곳: 대회 간판 클릭 직후 체육관 배경을 불러오는 동안 캡처가 약 1초(1.04~1.99 s) 비어 화면이 멈춤 → 그 구간을 잘라 이음. (캡처 중 생긴 정지이며 실제 플레이 영향은 따로 확인 안 함.)
- 이음새: 로그인 끝 카드와 프로필 카드 위치가 같은 프레임(login 6.0 s ↔ profile 2.52 s, 차이 1.22)으로 연결해 카드가 튀지 않게 함. 자막 상자 0.74배.
- 최종 영상: `docs/marketing/shuttlepark-trailer-kr.mp4` 46.0초. 검사: 경기 구간 반복 프레임 0, 레슨 구간 2(PERFECT 스매시 히트스톱 50 ms, 게임 의도). 홍보 문서 설명 갱신.
- 배포: 사용자 지시로 main에 push(Vercel). 서버(Worker) 코드는 바뀌지 않아 Worker 재배포 없음.
- writer: Claude.

## 2026-12-08 · Claude · 로고 파일 이름 변경 배포, 영상 계절 공원 (사용자 요청)

- 로고: 브라우저가 `/lobby/park/*`를 하루 동안 캐시해 예전 로고가 보일 수 있어 `lobby/park/logo.png` → `lobby/park/shuttlepark-logo.png`로 이름을 바꾸고 `index.html` 참조 수정, main 배포(c22654d). 라이브 index.html이 새 파일을 가리키는 것 확인. npm test 129/129, build 통과.
- 영상: 첫 장면을 봄·여름·가을·겨울 공원(`?season=` 미리보기, 계절 고르기 칩은 녹화 때 숨김)을 화면 4등분으로 합성(크림색 구분선, 계절 이름표). 마지막 공원은 로그인 상태 공원을 봄→여름→가을→겨울 1초씩 0.25초 디졸브로 이어 보여 준 뒤 엔드 카드. 엔드 카드 로고도 새 파일.
- 검사: 움직이는 장면(4등분·경기·계절·상점) 반복 프레임 0~1, 레슨 2(PERFECT 히트스톱). 가을 공원은 낙엽이 적어 변화가 작을 뿐 실제 반복 프레임 0(픽셀 단위 확인), 1/5 속도로 다시 찍은 장면 사용.
- 결과: `docs/marketing/shuttlepark-trailer-kr.mp4` 47.5초, 약 22 MB. 제작 도구 사본 `%TEMP%/shuttlepark-trailer-20261207/claude-tools/`.
- writer: Claude.

## 2026-12-08 · Claude · 셔틀파크 기준 전체 정리 (GitHub·배포·문서, 사용자 요청)

- 사용자 요청: 셔틀파크에 맞춰 GitHub·배포·글 정리를 최근 업데이트 기준으로 고치고 업데이트.
- GitHub: 저장소 홈페이지 `https://shuttlepark.vercel.app`(예전 badminton-web-game), 소개 문구에 Shuttle Park(셔틀파크)·사계절 공원, 토픽 `shuttlepark` 추가.
- Vercel: 프로젝트 이름 `badminton-web-game` → `shuttlepark`(대시보드). 도메인 shuttlepark.vercel.app·badminton-web-game.vercel.app 둘 다 그대로 연결 확인, 두 주소·`/m/`·`/api/account/me` 정상. 같은 팀에 따로 있는 `badminton-web-game-cica` 프로젝트는 손대지 않음.
- README: 테스트 배지 109→129, 맨 위 이미지를 사계절 공원 4등분으로, 소개표에 사계절 공원·선수 카드, 스크린샷 전부 최신 화면으로 교체(대회 신청서·경기·헌볼 레슨·상점·선수 카드 앞/뒤·경기 시작 이름표·조작법·모바일 세로 공원; 새 파일 arena.jpg·profile.jpg·profile-back.jpg), 게임 모드 표의 중복 머리글 제거, 등급 예시 이름, 에셋 출처에 공원 계절 원화(SegFormer 다시 칠하기), 로드맵.
- 문서: DEVELOPER_GUIDE 공원 행에 사계절(`park-season.js`, `?season=`, `destArt`)·로고 파일, 정적 사이트 행에 Vercel 프로젝트 이름, 변경 이력 12-07·12-08. SYSTEMS 로비 행에 `park-season.js`. legacy-prototype 이름 표기. server 주석(index.js·wrangler.toml) 이름 — 동작 변화 없음이라 Worker 재배포 안 함.
- 게임 안 글: 개인정보 처리방침의 로그인 유지 기간 '7일' → 실제 서버 값 '30일, 접속할 때마다 연장'(server/src/accounts.js `month`).
- 홍보 문서(.gitignore 대상): 제목·게시글 3개의 게임 이름을 셔틀파크(Shuttle Park)로, 기준일 12-08, 영상 설명(47초·사계절), 인벤 글에 계절 원화 제작 방식(SegFormer) 공개.
- 검증: npm test 129/129, build-playtest 통과.
- writer: Claude.

## 2026-12-08 · Claude · 영상 경기 장면을 공격적인 랠리로 교체 (사용자 요청)

- 사용자: 영상 0:19 경기 랠리가 시시해 보임 → 스매시·공격이 오가는 박진감 있는 랠리로 바꿔 달라.
- 원인: 대회 경기의 AI 상대 등급은 내 등급을 따라가는데, 데모 계정이 '초심'이라 AI 공격 확률이 낮아 클리어만 오감.
- 촬영: 게임 코드는 바꾸지 않음. 로컬 테스트 브라우저(127.0.0.1:5191)에서 로그아웃 후 게스트 기록(`minton-ranked-log`)을 임시로 넣어 국가대표 등급으로 대회 복식을 열고, 내 선수 조종기는 W(공격)만 누르게 함(`lockstep.mjs` kind `attack`). 90초 촬영(`match-attack2`), 끝나고 임시 기록 삭제.
- 사용한 랠리: 54.7~64.5 s. 게이지를 채운 강화 스매시(속도 336) → 두 번째 스매시 → 네트 앞 드라이브 공방 → 우리 득점(4:1 → 5:1). 클리어가 높이 떠 가는 구간(55.7~57.7, 59.1~61.4 s)만 3배속, 앞뒤 0.3 s 부드럽게 변속하고 겹친 프레임을 섞어 모션 블러. 스매시·드라이브는 실제 속도. 강화 스매시 효과음 조금 크게.
- 결과: `docs/marketing/shuttlepark-trailer-kr.mp4` 47.9초(경기 6.9초). 랠리 구간 반복 프레임 3: PERFECT 스매시 히트스톱 2, 장면 이음새 1. 이전 영상 백업은 scratchpad `shuttlepark-trailer-kr-before-rally.mp4`. 홍보 문서 영상 설명 갱신.
- 배포: 영상·홍보 문서는 .gitignore 대상이라 사이트 배포 대상 아님.
- writer: Claude.

## 2026-12-08 · Claude · 경기 장면 배속 제거, 실제 속도 공격 랠리로 다시 교체 (사용자 요청)

- 사용자: 배속(스피드 램프)을 넣으라는 게 아니라, 원래 속도의 랠리에서 스매시·드라이브가 오가는 장면을 원함.
- 바로 앞 기록의 3배속 구간을 모두 빼고, 편집 스크립트를 배속 없는 이전 방식으로 되돌림(타구음: 강화 스매시만 조금 크게 유지).
- 같은 조건(국가대표 등급 게스트, W만 누르는 조종기)으로 150초 두 번 더 촬영(`match-attack3`, `match-attack4`). `bestwin.py`로 한 랠리 안에서 공격 샷이 많고 높이 뜬 공을 기다리는 시간이 짧은 구간을 찾음.
- 사용: `match-attack3` 1.8~6.5 s(4.7초, 실제 속도·무편집). 상대 스매시 → 우리 드라이브 → 드라이브 공방 → 상대 스매시 → 우리 드라이브 → 상대가 걷어 올림.
- 결과: `docs/marketing/shuttlepark-trailer-kr.mp4` 45.6초. 경기 구간 반복 프레임 1(앞 장면과의 이음새). 테스트 브라우저의 임시 등급 기록 삭제, 로컬 서버 종료. 홍보 문서 영상 설명 갱신.
- writer: Claude.

## 2026-12-08 · Claude · 경기 장면 선수 겹침 제거 (사용자 요청)

- 사용자: 랠리 중간에 로테이션이 겹치는 장면(같은 팀 두 선수가 화면에서 겹침)이 있으니 안 겹치게 다시.
- 촬영 조종기(`lockstep.mjs`)가 네 선수 위치를 매 스텝 `stats.json`의 `track`에 남기도록 하고, 같은 조건으로 150초 두 번 더 촬영(`match-attack5`, `match-attack6`).
- `bestwin.py`에 화면 겹침 조건 추가: 같은 팀 두 선수의 좌우 간격/앞뒤 간격(우리 0.75 m/2.2 m, 상대 0.55 m/1.6 m 기준) 중 큰 비율이 1 미만인 순간이 있으면 제외.
- 사용: `match-attack6` 5.0~9.4 s(4.4초, 실제 속도·무편집). 클리어를 따라 뒤로 간 내 선수의 스매시 → 드라이브 4번 공방 → 상대가 걷어 올림. 구간 내 최소 간격 비율: 우리 1.59, 상대 4.4 이상. 정지 화면으로도 겹침 없음 확인.
- 결과: `docs/marketing/shuttlepark-trailer-kr.mp4` 45.3초. 경기 구간 반복 프레임 2(이음새 1, 내 PERFECT 스매시 히트스톱 1). 테스트 브라우저 임시 등급 기록 삭제, 로컬 서버 종료, 홍보 문서 영상 설명 갱신.
- 참고(미제안·미변경): 게임 AI 파트너가 내 선수 바로 옆으로 붙는 순간이 실제 플레이에서도 생김. 게임 수정은 사용자 결정 사항.
- writer: Claude.

## 2026-12-08 · Claude · Android 앱 만들기 (사용자 요청)

- 사용자 요청: 모바일 웹을 바탕으로 앱을 만들어 운영하고, 테스트 앱을 따로 쓰면서 고친 뒤 출시. 앱과 웹 서버 통일. 결정(사용자): 방식 1번(Capacitor가 웹 주소를 염), 테스트 앱은 staging 주소 + PC 개발 서버 전환, 작업은 Claude. 앱 기능: 전체 화면·뒤로가기·진동·오프라인 안내, 가로 고정 대신 **세로·가로 둘 다**.
- 시작 전 `git pull`(origin 8개 커밋: 셔틀파크 이름·주소·트레일러 정리)로 최신화.
- 만든 것: `app/`(Capacitor 8.6.3 - 9는 Node 24 필요, PC는 Node 22), flavor `prod`(com.shuttlepark.app, Shuttle Park) / `staging`(com.shuttlepark.app.test, 셔틀파크 테스트, TEST 띠 아이콘). `MainActivity`(전체 화면·화면 켜둠·글자 100%·서버 주소를 설정 복사본에 넣기·테스트 앱 서버 메뉴), `ShuttleAppPlugin`(info/setServer/reload), `www/offline.html`(오프라인 안내 겸 테스트 앱 서버 선택), 바로가기 "서버 바꾸기", `scripts/icons.py`, 어두운 시작 화면. `screenOrientation="fullUser"`.
- 웹: `lobby/park.js` `nativeApp`(뒤로가기 단계, 공원에서 두 번 눌러 종료, 연결 끊김 안내), `game/screen/match.js` `buzz`(내 타구 진동, PERFECT 강하게)·`park-back`(경기 중 일시정지 메뉴). 모두 `window.Capacitor`가 있을 때만.
- 서버: `server/wrangler.toml` `ALLOWED_ORIGINS`에 `https://shuttlepark-staging.vercel.app` 추가(**배포 안 함**).
- 문서: `docs/APP.md` 새로, DEVELOPER_GUIDE 3절 "Android 앱"·변경 이력, SYSTEMS 표에 Android 앱 행. `.gitignore`에 `app/` 허용(빌드 결과·SDK 경로·서명 키 제외).
- 검증: `npm test` 129/129, `node --check` park.js·match.js, `gradlew assembleStagingDebug assembleProdDebug` 성공(APK 각 약 4.7 MB). Capacitor 소스로 HTML만 프록시되는 것(나머지는 WebView 캐시)과 `nativePromise`/`addListener` 사용 가능 확인.
- 확인 못 한 것: PC에 에뮬레이터·연결된 폰이 없어 **실제 기기 실행은 아직 안 함**(뒤로가기·진동·회전·노치 여백은 폰에서 확인 필요). staging 브랜치·Vercel 도메인·보호 해제·Worker 배포는 소유자 결정 대기.
- 다음 한 단계: 사용자가 테스트 앱 APK를 폰에 설치해 PC 개발 서버로 확인 → staging 준비 → Play Console 계정.
- writer: Claude. 커밋·푸시 안 함.
- 추가(같은 날, 사용자 지시): `staging` 브랜치 생성·푸시(`f572cb7`, main은 그대로). Worker 배포(Version `3ddc87d2`, 바뀐 것은 `ALLOWED_ORIGINS`에 staging 주소뿐) - staging Origin 200, 모르는 Origin 403 확인. Vercel이 staging 미리보기를 빌드했지만 Vercel Authentication(SSO)으로 막혀 있음(302 → vercel.com/sso-api). `shuttlepark-staging.vercel.app`은 아직 404(도메인 미연결). 소유자 작업: 프로젝트 Settings → Domains에 이 주소를 Preview·`staging` 브랜치로 추가, Deployment Protection에서 Vercel Authentication 끄기.
- 에뮬레이터는 설치하지 않음: C 드라이브 여유 6.7 GB(사용 99%), 다른 드라이브 없음. 실기 확인은 사용자 폰으로.
- 에뮬레이터 확인(사용자 지시, 디스크 여유 14.5 GB 확인 뒤): emulator + `system-images;android-36;default;x86_64`(0.84 GB), AVD `shuttle`(Pixel 7, 데이터 2 GB), WHPX 가속. 테스트 앱으로 확인한 것 - 실행(staging 공원, 전체 화면), 서버 메뉴·PC 서버(`10.0.2.2:5173`) 전환·staging 복귀, 공원 뒤로가기 안내, 상점 → 뒤로 → 공원, 가로 회전(가로 공원 그림), 경기 중 뒤로 → 일시정지 → 뒤로 → 계속, 내 서브에 진동 호출(LIGHT), 오프라인 시작 → 안내 화면 → 재연결 시 자동 복귀.
- 확인 중 고친 것: ① `offline.html`에 Capacitor 연결이 없음(Capacitor가 오류 페이지에 주입 안 함) → `ShuttleAppPlugin` 삭제, `MainActivity`에 `window.ShuttleNative` WebMessageListener(`https://localhost`만). ② 서버 전환(recreate) 뒤 시스템 바가 보임 → `onResume`에서 다시 숨김. ③ 공원 안내 문구가 안 보임: `#toast`가 `#dest`(투명) 안에 있었음 → `index.html` 맨 아래로, `position:fixed; z-index:90`(웹 공원에서도 보이게 됨). ④ 경기 iframe의 Capacitor 호출은 앱에 닿지 않음 → `window.top`의 Capacitor 사용. ⑤ 서브가 PERFECT로 읽혀 강한 진동 → 서브는 LIGHT. ⑥ 재연결 시 'online' 직후 실패 → 4초마다 서버 응답 확인 후 열기.
- 발견, 고치지 않음: 앱에서 AI 연습을 시작하면 경기가 일시정지 메뉴가 열린 채로 시작됨(경기 iframe의 blur → `blurPause`로 추정, 모바일 웹에서도 같은지 미확인).

## 2026-12-08 · Claude · 휴대폰 화면 12가지 수정 (앱·모바일 웹 공통, 사용자 요청)

- 사용자 결정: 앱과 모바일 웹은 같은 화면, PC 웹은 그대로. 요청 12가지(배경·영상 잘림, 선수증 버튼, 메달 줄 2줄, 설정 설명, 신청서·레슨 접수 위로, 키 안내, 상점 그림, 레슨·대회 배경, 도장 잘림, 경기 상단 아이콘, 경기 설정의 키 설정).
- 구분: `index.html` 머리 스크립트가 `html[data-device=touch]`(park.js `touchCourt`와 같은 규칙). 휴대폰 CSS는 `park.css` 맨 끝 블록. `m/`은 원래 휴대폰 전용.
- 그림·영상: `tools/make-tall-media.py`(ffmpeg)로 `lobby/park/`에 세로판 30개 - 대회장·레슨장·상점 × 사계절 영상(720×1600, 각 0.76~0.84 MB, 원본 1.3~1.5 MB보다 작음)·외관 그림, 실내 그림 6장. 16:9 그림 전체를 높이 30% 자리에, 위아래는 흐리게 채움. `park-season.js` `tallArt`/`destArt`가 휴대폰 세로에서 고르고, 시설 안에서 폰을 돌리면 `park.js`가 바꿈.
- 화면: 신청서·레슨 접수를 제목 아래 150px부터(아래 LAB 자리 비움), 도장은 종이 안쪽(종이 밖 짙은 판에서 곱하기 색이 사라져 잘려 보였음), `kbd` 숨김, 선수증 버튼 한 줄, 메달 줄 V자(`::before/::after`, ribbon.png), 설정은 터치 조작 안내 + 버튼 위치 설정(키 설정·되돌리기 없음, 저장 안내 쉬운 말), LAB 노트·상점 문구 터치 말로, 경기 상단 `circle-help`·`settings`(Lucide, ISC) 46px 둥근 버튼. 경기 중 설정은 공원 설정 창을 쓰므로 함께 해결(경기 화면 자체 키 패널은 원래 모바일에서 숨김).
- 검증: `npm test` 129/129. 에뮬레이터(테스트 앱 → PC 개발 서버)에서 대회 신청서·레슨 접수·도장·문 열림 영상·상점 외관·상점 실내·선수증·설정·경기 상단 확인, 가로 회전 시 넓은 판, 세로 복귀 시 `-tall` 판으로 바뀜 확인. `data-device`는 PC 브라우저에서 `pointer`라 PC 화면 변화 없음.
- 그대로 남은 것: 앱에서 AI 연습이 일시정지 메뉴가 열린 채 시작됨(이전에 발견, 이번 범위 밖). 가로 폰에서 레슨 제목이 신청서와 조금 겹침(이전부터).
- writer: Claude.

## 2026-12-08 · Claude · 휴대폰 화면 2차 (사용자 요청 7가지 중 4가지 완료)

- 사용자 요청: ① 신청서·레슨 접수 뒤 배경 블러 없애기 ② 앱에서 AI 연습이 일시정지 메뉴로 시작 ③ 가로 폰에서 레슨장 제목과 신청서 겹침 ④ 설정 터치 조작 설명을 그림/GIF로 ⑤⑥ 레슨·대회·상점 세로 그림과 영상 재구성 ⑦ 공원 세로 화면에서 상점(건물) 잘림 - 전체적으로 잘린 것 없게.
- ② 원인: 경기 시작 때 공원이 포커스를 약 10 ms 가져갔다가 경기 iframe에 돌려줌 → iframe `blur` → `blurPause`. 수정: `game/screen/match.js` 창 blur는 300 ms 뒤에도 `document.hasFocus()`가 false일 때만 일시정지(화면 꺼짐 `visibilitychange`는 그대로 즉시). 에뮬레이터에서 두 번 시작해 메뉴 닫힘 확인.
- ③ `park.css`: 터치 가로 화면에서 `.board-wrap`을 오른쪽에 붙이고 폭을 `100vw - 270px`까지. 레슨장·대회장 가로 캡처로 확인.
- ④ `park.js` `TOUCH_HELP`·`touchArt`: 칸마다 SVG 그림 두 개(누르는 곳: 조이스틱/버튼 배치에서 해당 버튼이 눌림, 하는 일: 선수 이동·대시·점프, 콕 궤적 스매시·클리어·드롭) + CSS 반복 애니메이션, 동작 줄이기 설정이면 멈춤. 처음에 `.scene` 클래스가 공원 장면 클래스와 겹쳐 숨겨짐 → `tc-pad`/`tc-scene`.
- ⑦ 공원 세로 원화(1024×1536)가 화면에 cover로 깔려 좌우 약 28%가 잘림(상점 문·레슨장). `tools/extend-park-sky.py`로 위에 하늘 768px을 이어 그린 `park-mobile-full[-계절].webp` 4장(각 0.38~0.45 MB)을 만들고 화면 폭에 맞춰 아래에 붙임(`park.css`, 위 빈 곳은 계절별 하늘색 `--sky-top`). 간판은 원화 좌표(`--fx/--fy`), 공원 사람은 `park-live.js` `measure`(s = 폭/1024, 아래 붙임). 봄·여름·가을·겨울 캡처로 확인.
- ①⑤⑥ 보류: 시설 외관 원본(Codex 생성 1672×941)은 건물이 화면 좌우 끝까지 꽉 찬 가로 그림이라 자르거나 늘려서는 세로 그림이 안 됨. 문 열림 영상도 이 정지 그림 두 장(외관·실내)에서 `.cache/door-render/render.py`로 렌더한 것. 진짜 세로 그림은 새 원화가 필요 → 방식 사용자 결정 대기.
- 검증: `npm test` 129/129, `node --check` park.js·park-live.js·match.js.
- writer: Claude.
- 추가(같은 날): 사용자 선택 "새 세로 원화" → Codex 작업자(task_8aaec7cf5df9, 요청서: 외관·실내 세로 원화 6장, 중요한 것은 가운데 66% 폭)를 시작했으나 **Codex 사용량 한도**(재설정 2026-12-12 16:25 KST)로 그림 0장에서 멈춤 → 작업자 중지. ①⑤⑥은 한도 재설정 후 같은 요청서로 다시 시작하거나 사용자 결정 대기. 추가 결제는 하지 않음.

## 2026-12-08 · Claude · 시설 세로 원화로 교체 (①⑤⑥, 사용자 선택 "새 세로 원화")

- Codex 작업자(task_8aaec7cf5df9, 사용자가 사용량을 초기화한 뒤 다시 시작)가 세로 원화 6장 생성: `.cache/portrait-art/{arena,lesson,shop}-{ext,in}.png`(1024×1536, 기존 건물·화풍, 문 닫힘, 건물은 가운데 66% 폭). 문 좌표 대회장 (360,763,662,952)·레슨장 (286,746,694,990)·상점 (458,709,610,1007) - 그림 위에 그려 확인.
- 계절: 12-07 계절 스크립트(이전 세션 scratchpad에서 찾아 `.cache/portrait-art/season-scripts/`에 보관)로 외관 3장 여름·가을·겨울. 고친 점 - 나무 경계의 하늘이 네모로 칠해지는 문제는 결이 매끈한 위쪽 화소를 하늘로 옮김(`REFINE_VEG`), 노을 구름을 꽃으로 잡던 결 기반 벚꽃 인식은 끔, 보호 영역은 문(레슨장은 간판도)만, 바닥 꽃잎은 작은 분홍 점만 골라 여름 지움·가을 단풍·겨울 눈(`petals.py`, 바닥에 비친 분홍 불빛은 그대로). 레슨장 실내는 왼쪽 창밖 벚나무 분홍만 계절 색. 대회장·상점 실내는 계절 공통.
- 영상: `.cache/door-render/render.py`를 아무 크기 원화에 쓰게 고친 `tools/render-door-portrait.py`(가로 원본으로 기존 레슨장 영상과 비교해 평균 차 4.5/255로 같은 동작 확인). 720×1080, crf 27, 12개 각 1.0~1.2 MB, 포스터 0.2~0.27 MB, 실내 0.16~0.2 MB.
- 교체: 블러 판 `*-tall*` 30개 삭제, 새 `*-portrait*` 30개(캐시 하루라 새 이름). `park-season.js` `destArt`가 `-portrait`를 고름. `tools/make-tall-media.py` 삭제.
- 검증: 에뮬레이터(겨울) 대회장·레슨장 신청서 뒤 배경(블러 없음), 레슨 접수 뒤 문 열림 영상, 상점 외관·실내. `npm test` 129/129.
- writer: Claude(원화 생성은 Codex 작업자).

## 2026-12-08 · Claude · PC 그대로 정리 + 서버 접속 최적화·안정화 검토 (사용자 요청)

- 사용자 결정: 경기 창 blur 유예(2)와 공원 세로 원화(3)는 휴대폰만, 토스트 버그 수정(1)은 PC에도.
  - `match.js`: `mobile`(/m/)일 때만 300 ms 유예, PC(/play/)는 예전처럼 즉시 일시정지.
  - 공원: `index.html` 머리 스크립트·`park-season.js` `MOBILE`이 터치일 때만 `park-mobile-full*`, `park.css`는 기본 규칙을 예전(cover, `--map-x/y`)으로 되돌리고 전체 폭은 `html[data-device=touch]`, `park-live.js` `measure`도 터치만 아래 붙임. 헤드리스 Chrome 600×1000 PC 창에서 `park-mobile-winter.webp`(예전), 에뮬레이터에서 `park-mobile-full-winter.webp` 확인.
- 점검 방법: 헤드리스 Chrome(임시 프로필, 사용자 브라우저와 분리) CDP 측정 스크립트 + 에뮬레이터 앱. staging 기준.
  - 공원 첫 화면: PC 1.5 MB·DCL 0.65 s(캐시 없는 첫 측정은 3 s), 모바일 1.35 MB·DCL 0.6 s, 모바일 4G 흉내 DCL 0.7 s·load 2.3 s. 오류·실패 요청 없음.
  - 경기(연습): PC 5.1 MB, 모바일 4.3 MB, 오류 없음. 글꼴 18~19개는 Pretendard·나눔펜 동적 부분 글꼴(보이는 글자 조각만, 이후 캐시)이라 그대로.
- 찾은 문제와 수정:
  1. 계정 확인(`/api/account/me`)이 응답 없이 멈추면 공원 스크립트의 `await ready` 뒤(라이브 공원, 재접속 확인, ?entry 바로가기, 프로필 복원)가 영원히 대기 - 헤드리스로 요청을 멈춰 재현(접속자 0, '—명'). `home.js` `ready`를 최대 6초로(요청은 계속, 늦게 오면 기존 'minton-account'로 갱신·공원 재입장). 수정 뒤 같은 조건에서 라이브 공원 연결 확인.
  2. 서버 요청 시간 제한 없음 → `online.js` post 12 s, 공원 입장 10 s, 계정 데이터 받기 10 s, 진행 중 경기 확인 8 s(`AbortSignal.timeout`).
  3. 라이브 공원: 앱을 내려도 소켓 유지(유령·배터리), 돌아와도 죽은 연결을 최대 60 s 기다림 → 30 s 숨김이면 나가고 복귀 즉시 재입장, 복귀 때 30 s 무소식 소켓은 교체. 에뮬레이터 앱 + 헤드리스 관찰자: 2명 → 앱 내림 → 1명 → 앱 열기 → 2명.
  4. 서버 `Park`: 망을 잃은 폰이 close 없이 남음 → 입장 때 `sweep`(90 s 무응답 정리, 알람 없음), `tests/park-sweep.test.mjs`. **Worker 배포 안 함**(정식 서버 공용, 사용자 승인 대기).
- 점검했지만 그대로: 경기 소켓(`online.js`)은 이미 무응답 3.5 s 감지·키로 60 s 재접속·online/visibility 재시도가 있음. 대기열 소켓은 끊기면 안내 후 다시 누르는 방식 유지.
- 검증: `npm test` 130/130, build-playtest 통과, staging 배포 후 위 측정.
- writer: Claude.

## 2026-12-08 운영 배포 (Claude, 사용자 지시 "진행해")

- 확인: `npm test` 130/130, build-playtest 통과, `wrangler deploy --dry-run` 통과.
- Worker `mwg-server` 배포: Version `cc368937-f69e-4848-9b0e-cb81fcdef689`. 바뀐 것은 `Park.sweep`(90초 무응답 소켓 정리)뿐, D1 마이그레이션 없음.
- main: `staging`을 fast-forward로 push(`8d27207..d8896b4`). Vercel 약 10초 뒤 반영(`lobby/home.js` 새 코드 확인).
- 운영 확인(헤드리스 Chrome, 임시 프로필): PC 1280×800, 휴대폰 390×844 모두 실패 요청·HTTP 오류·콘솔 오류 0. 휴대폰은 `park-mobile-full-winter.webp`를 받음.
- 다음: 사용자가 앱으로 직접 쓰면서 버그를 찾고 피드백 → 수정(staging에서 확인 후 배포).
- writer: Claude.

## 2026-12-08 휴대폰 레슨 접수 AI 연습 정리 (Claude, 사용자 요청)

- 요청: 휴대폰 웹·앱에서 AI 연습의 단식/복식/15점과 조 선택 칸이 보기 어렵고 글자와 칸이 안 맞음 → 더 간편하게. PC는 그대로.
- 재현(헤드리스 Chrome 360×748 터치): 종이 안 내용 743px / 보이는 칸 500px(국가대표 줄 잘림, 스크롤), '15점 고정' 칸 글자가 세로로 꺾임, 단식·복식 글자 왼쪽 위 쏠림.
- 수정(`html[data-device=touch]`만): `park.js` `lessonBoard`에 `.lesson-board`, 종목 줄에 `.fmt-row` 클래스만 추가. `park.css` 끝에 규칙: 종이 머리 작게, 고른 뒤 레슨 방식 카드 설명 숨김, 단식·복식 가운데 정렬 + '15점/고정' 작은 표시, 조 4칸 × 2줄(이름 한 줄 고정, '내 조' 표시 한 줄), 조·종목 체크 동그라미 숨김(색으로 구분), 조 설명은 아래 요약 한 곳(`.tier-blurb` 숨김), 요약 글자 12.5px.
- 결과: 360×748에서 498 / 498(스크롤 없음). 복식·실업 선수 선택도 확인.
- 함께 고친 버그: 가로 폰(너비 ≤ 820px)에서 신청서·레슨 판이 107px 위로 밀려 위가 잘림 - 12-08 가로 규칙이 `translateY(-50%)`만 주고 좁은 화면의 `top:auto;bottom:8px`이 남아 있었음. `top:50%;bottom:auto` 추가. 800×360 위 26 / 아래 333, 915×412, 1180×820 모두 화면 안.
- PC 1280×800 레슨 접수 화면 예전과 같음 확인(`data-device=pointer`).
- 검증: `npm test` 130/130.
- writer: Claude.
- 배포(사용자가 staging에서 확인 후 "배포해"): main `c5baca0` push → Vercel 약 10초 뒤 반영(`shuttlepark.vercel.app`, 예전 주소 `badminton-web-game.vercel.app` 모두 새 park.css). 서버 코드 변경 없어 Worker 재배포 없음. 운영 360×748 터치: 498 / 498, 실패 요청·콘솔 오류 0.

## 2026-12-08 휴대폰 세로 경기 화면 파워 게이지 위치 (Claude, 사용자 요청)

- 요청: 점수판 아래 가로 파워 게이지를 화면 오른쪽(사용자가 빨간 상자로 표시: 오른쪽 가장자리, 화면 높이 약 31~62%)으로.
- 수정: `game/screen/court.css` 끝, `@media(orientation:portrait)` + `body.mobile #arena:not(.lobby)`만. 세로 10칸(18×14px, 아래 → 위로 참), 오른쪽 8px, top 31%, '파워 / 41%'(또는 '스매시 준비' 두 줄)는 게이지 아래. 가로 화면·PC(`/play/`) 그대로.
- 확인(헤드리스 360×748 터치, 공원 → 레슨장 → AI 연습 시작 후 iframe 안 측정): 게이지 x 310 / y 231 / 42×206px(화면 31~58%, 글자까지 약 62%), 올리기 버튼(y 571) · 점프(y 599)와 겹치지 않음. `npm test` 130/130.
- writer: Claude.
- 2차(사용자 "시작할 때 옆 배너와 겹침"): 시작 때 내 선수 이름 배너(화면 약 59~62%)와 게이지 글자(58~62%)가 겹침 → top을 `max(17%, 안전 영역 + 118px)`로 올림. 360×748: y 127~333(17~45%), 412×915: y 155~361, 360×640: y 118~324. 배너·조작 버튼과 겹치지 않음. `npm test` 130/130.
- 배포(사용자 "배포해"): main `1616b1b` push → Vercel 약 20초 뒤 반영. Worker 변경 없음. 운영 360×748 터치 AI 연습: 게이지 x 310 / y 127 / 42×206, 실패 요청 0. 콘솔 경고 1건은 헤드리스 소프트웨어 GPU의 `KHR_parallel_shader_compile` 미지원(three.js 경고, 실제 폰과 무관).

## 2026-12-08 Play 스토어 스크린샷 시안 5장 (Claude, 사용자 요청 "앱에 넣을 이미지 5개 시안")

- 해석: Play 스토어 등록용 휴대폰 스크린샷(1080×1920, 9:16, 알파 없는 PNG). 실제 게임 화면 + 위 문구 + 폰 틀.
- 결과(시안, 미확정): `.cache/store-art/01-park.png`(사계절 공원), `02-match.png`(복식 경기), `03-lesson.png`(8단계 AI 연습), `04-arena.png`(친구 대전·대회 출전), `05-shop.png`(라켓 상점). 만드는 법 `.cache/store-art/source/`(`make.py` → html → 헤드리스 Chrome 1080×1920 캡처).
- 화면 캡처: 로컬 5173(운영과 같은 코드), 360×720 터치 × DPR 3, `?season=spring`, 개발용 LAB 버튼은 캡처할 때만 숨김. 글꼴 Pretendard(CDN), 로고 `lobby/park/shuttlepark-logo.png`.
- 게임 코드·문서 변경 없음. 다음: 사용자 피드백(문구·순서·화면 선택) 반영 후 확정.
- writer: Claude.
- 2차(12-09, 사용자): "앱에 넣을 이미지"는 앱 아이콘이었음 → 아이콘 시안 5개 추가. 스크린샷 5번 상점 → 선수증, 2번 랠리 장면 다시, 그래픽 이미지 추가.
  - 아이콘(512×512, 알파 없음, SVG로 그림): `.cache/store-art/icons/icon-1-brand`(로고처럼 셔틀 + 민트 곡선, 청록), `icon-2-park`(벚꽃 공원 노을 위 셔틀), `icon-3-smash`(남색, 속도선 + 충격), `icon-4-court`(빨강 바닥 + 초록 코트, 셔틀 궤적), `icon-5-medal`(선수증 메달 + 리본). `preview.png`에 사각·원·둥근 사각 잘림 미리보기. 핵심 그림은 가운데 안전 영역.
  - 2번 경기: 서브 뒤 0.15초 간격 22장 연속 캡처 중 상대 공이 날아오고 타이밍 원이 뜬 장면, 파워 게이지 74%는 캡처 때 칸만 채움(게임 값 아님).
  - 5번 `05-profile.png` 선수증(메달 카드). 문구는 실제 기능만: 승급 보상(엠블럼·테두리)은 아직 잠긴 미리보기라 쓰지 않음.
  - 그래픽 이미지 `feature-1024x500.png`: 데스크톱 공원 원화 + 로고 + "공원에서 시작하는 모바일 배드민턴" + AI 연습·친구 대전·온라인 대회.
  - 로컬 dev 서버가 꺼져 있어 다시 켬(MWG_WORKER = 운영 Worker). 게임 코드 변경 없음.

## 2026-12-09 Shuttle Park 로고 B안 통합 (Claude, 다른 세션 핸드오프)
- 받은 것: bonefish 워크트리(`kimjm11034-boop/improve-shuttlecock-graphic`, 미커밋)의 새 로고 - 실제 셔틀콕 비율·비행 궤적 리본 2가닥·크림 골드 글자, 737×244 투명 PNG(79 KB, 이전 464×148 39 KB). 사용자 확정 B안(핸드오프 기록 기준).
- 반영(staging 작업 사본, 커밋 안 함): `lobby/park/shuttlepark-logo.png` 교체, `index.html` 55행 `?v=2`(1일 캐시 무효화). CSS(`.logo` 너비 고정, 높이 auto)는 그대로 - 비율 3.13 → 3.02라 높이만 약간 늘어남.
- 확인: npm test 130/130, build-playtest 통과, 로컬 PC 1280×720 공원에서 좌상단 188×62로 선명하게 표시·콘솔 오류 0. 휴대폰 화면은 아직 안 봄.
- 다음: 사용자가 localhost:5173에서 확인 → 커밋·staging/운영 배포는 사용자 지시 대기. writer: Claude.
- 확인·배포(사용자: 에뮬레이터 테스트 앱(PC 서버 10.0.2.2:5173로 전환)에서 새 로고 확인 후 "배포해"): `b0714ff`를 staging과 main에 push(main은 문서 3커밋 포함 fast-forward). Vercel 반영 - shuttlepark-staging 약 20 s, shuttlepark 약 30 s, 예전 주소 badminton-web-game도 새 로고(737×244). 앱은 웹 주소를 여는 방식이라(prod `shuttlepark.vercel.app`, 테스트 `shuttlepark-staging.vercel.app`) 앱 업데이트 없이 반영. 에뮬레이터 테스트 앱 서버는 PC 서버로 바꿔 둔 상태. writer: Claude.

## 2026-12-09 금화 설계 논의 (Claude 제안 → 사용자 의견, 구현 전)

- 사용자 결정: 금화 버는 곳은 싱글 정규전 단식·복식 + 대회 출전 단식·복식만(친구 대전·AI 연습·헌볼 레슨 없음). 한 판 = 기본금 + 점수 차 보너스, 대회 출전은 따로 더 높게.
- 사용자 추가(12-09): 대회 출전에서 급수 차이 보정 - 높은 급수가 낮은 급수에게 지면 금화 적게, 낮은 급수가 높은 급수를 이기면 더 많이(= 제안 ⑥ 현상금과 합침).
- 혜택 채택: ① 금화 급수 배율, ② 승급 축하금(급수별 첫 승급 한 번), ③ 주급 → **월급**으로, ⑥ 급수 차이 보너스, ⑦ 자강조 이상 전용 시그니처 배너·카드. 보류: ④ 입장 연출·⑧ 공원 존재감(나중에 함께 제작). ⑤ 급수 보상 7개는 이미 있음(잠김).
- 아직 미정: 금액 숫자 확정, 싱글 복식 80%, 손님 금화 없음, 이름 '금화'/'코인', 하루 한도 방식, 아래 정리본의 새 제안(높은 급수가 이길 때 감액, 시그니처 가격·강등 후 유지).
- 구현하지 않음. writer: Claude.
- 사용자 확정(12-09): 금액 표 그대로, 급수 차이 보정 4줄 모두 채택, 싱글 하루 한도 (나) 3,000 초과분 절반, 싱글 복식 80%·손님 금화 없음·가입 축하금 500, 시그니처 배너·카드는 강등돼도 계속 사용(가격 자강 2,000·실업 3,000·국가대표 4,000), 이름 '금화'. 설계 전체는 DEVELOPER_GUIDE 10절 '금화'.
- 사용자 지시: 시그니처 배너·카드 디자인은 UI/UX 작업공간(albacore, 브랜치 `kimjm11034-boop/ui-ux-3d-redesign`) Claude에게 맡김 → SendMessage로 전달(아래 담당 구분). 금화 로직(서버·DB·구매·지급)은 이 작업공간 Claude.

## 2026-12-09 금화 구현 (Claude, 사용자 지시 "금화 기능 구현 진행해")

- 기준선: DEVELOPER_GUIDE 10절 '금화'(사용자 확정 설계). 구현 내용은 같은 절 '구현 (12-09)'.
- 새 파일: `game/rules/gold.js`(금액·가격표), `server/src/gold.js`(장부·구매), `server/migrations/0008_gold.sql`(`gold_log`, `owned_items`), `tests/gold.test.mjs`.
- 수정: `server/src/accounts.js`(me에 coins·owned, result 금화, buy, 닉네임 1,000금화), `server/src/room.js`(대회 `payGold`, 산 장비만 반영), `lobby/accounts.mjs`(로컬 서버 같은 장부), `game/screen/match.js`(점수·복식 전송, gold 전달, 손님 미리 계산), `lobby/park.js`·`index.html`·`lobby/park.css`(결과 카드 금화 줄, 상점 보유·가격·잠금·구매 바, 닉네임 결제), `tests/lobby.test.mjs`(닉네임 변경 403 → 402), 문서 DEVELOPER_GUIDE·SYSTEMS.
- 검증:
  - `npm test` 136/136, `wrangler deploy --dry-run` 번들 통과, `tools/build-playtest.mjs` 통과(gold.js 포함).
  - 로컬 Worker(8787, 로컬 D1에 0008 적용) + dev 서버 5174: 가입 500 → 싱글 복식 15:9 승 +104 → 유니폼 구매 → 썬더 1,800 402 → 닉네임 402 확인.
  - 대회 출전 두 계정 자동 매칭 → 한 명 나감: 남은 쪽 `gold` 메시지 `기권승 기본 150`, 나간 쪽 0.
  - 헤드리스(임시 프로필) 화면: 상점 구매 바(PC·360×748), 실제 구매 1,800 차감 후 '보유', 결과 카드 금화 줄(로그인 +156 항목, 손님 "로그인하면 46금화").
- 안 한 것: 급수 보상 7개(`lobby/catalog.js`) 열기, 시그니처 배너·카드(UI/UX Claude 작업 중), 끝까지 친 대회 경기 지급(점수 계산은 단위 시험으로만 확인).
- 운영 반영 순서(사용자 승인 필요): 원격 D1 `npm run db:remote`(0008) → Worker 배포 → main. 순서가 바뀌면 운영 Worker가 없는 테이블을 읽어 계정 화면이 실패한다.
- 로컬 5173 dev 서버는 2시간 제한으로 꺼짐(운영 Worker 연결). 5174(로컬 Worker 연결)는 실행 중. writer: Claude.

## 2026-12-11 금화 운영 배포 · 작업 원칙 통일 (Claude, 사용자 지시)

- 사용자 결정: 급수 혜택(승급 축하금·월급)은 미확정이라 끄고 배포, 버는 곳·가입 축하금·상점만 켬. 확정된 시스템은 그때 켠다.
- `game/rules/gold.js` `TIER_BENEFITS = false`, `server/src/gold.js` `settle`이 꺼져 있으면 가입 축하금만 지급. 테스트 137/137.
- 배포: staging `ea7c30d` → 원격 D1 0008 적용 → Worker Version `40936e51` → main `ea7c30d`. 운영 Worker `/api/account/buy` 손님 401 응답, 운영 사이트 PC 1280×800·휴대폰 360×748 상점 금화 표시·가격, 실패 요청 0.
- 사용자 지시: 앞으로 기능은 PC 웹·모바일 웹·앱 셋 다 통일(AGENTS.md 새 절). 12-08 'PC 웹은 따로' 대체.
- 다음(사용자 승인됨, 설계 먼저): 일일·주간 미션, 데이터 집계(개발자 전용 화면), 클럽(팀 소속·초대·클럽 배너), 간편 로그인(구글·카카오), 신고·채팅 관리·고객 문의. 랭킹전·혜택 설계와 함께 정한다. writer: Claude.

## 2026-12-11 랭킹 급수 (Claude, 사용자 지시) · 작업 방식 정정

- 작업 방식(사용자 정정): 기능은 PC 웹과 모바일 웹/앱 양쪽에 넣되, 화면 디자인은 환경별로 따로(AGENTS.md 절 교체, APP.md, 메모리). 이미 다르게 만든 화면(휴대폰 레슨 접수)은 그대로.
- 간편 로그인: 사용자 보류.
- 사용자 결정(질문 답): 멀티(대회 출전)에 랭킹 급수 도입, 모두 초심 0P 시작. 곡선 '기본'(승리 배율 1.5→0.6, 패배 배율 0.5→1.5), 강등 + 승급 보호 3판, 손님은 출전 가능·랭킹 없음, 예전 대회 기록 삭제(싱글은 AI 대전만). 싱글 급수는 프로필 배너에 안 보이고 본인만.
- 구현: `game/rules/ladder.js`, `server/migrations/0009_ranking.sql`(ranking_log, `DELETE FROM ranked_log WHERE match LIKE 'tour:%'`), `server/src/accounts.js`(`ladder`, profile `ranking`, 상점 잠금·혜택 기준), `server/src/index.js`(공원·방 헤더 = 랭킹), `server/src/room.js`(ranking_log 기록, 손님 브라우저 급수 안 받음, 명단 `guest`), `lobby/accounts.mjs`, `game/screen/match.js`(대회 결과 = applyLadder, guestRank 제거), `lobby/home.js`(계정 창 랭킹 카드 + 싱글 카드), `lobby/park.js`(me.tier = 랭킹, me.single = 싱글, 결과 카드 rankingRows, 손님 표시), `lobby/park-live.js`(손님 표시), 테스트 `tests/ladder.test.mjs`, `tests/tour-rank.test.mjs`.
- 검증: npm test 141/141, build-playtest·wrangler dry-run 통과. 로컬 Worker 8797 + dev 5174(5173·8787·8788은 다른 작업공간 server-stabilization의 서버가 사용 중이라 건드리지 않음. 처음 시험 요청 1회가 그쪽 8787 로컬 DB로 들어가 시험 계정 2개가 남음): 대회 기권승 → 이긴 쪽 랭킹 초심 48.8P·싱글 0P 그대로, 진 쪽 0P. 화면 PC 1280×800·휴대폰 360×748: 계정 창 두 카드, 선수 카드 랭킹 포인트, 결과 카드 '승리 포인트 +19 / 급수 보정 C조 ×1.15 +2.8'.
- 운영 반영 전 필요(사용자 승인): 원격 D1 0009(예전 대회 기록 삭제 포함) → Worker 배포 → main. writer: Claude.
- 12-11 추가(사용자): 계정 창의 싱글 카드 삭제, 랭킹 카드 문구 '랭킹 급수 · 대회 출전'. 싱글 급수는 게임 안에서만 확인.
- 운영 배포(사용자 "배포해"): 원격 D1 0009(예전 대회 행 0건이라 지운 것 없음) → Worker Version `a6579dc4` → main `977b9c5`. 운영 PC·휴대폰 공원 실패 요청 0, 손님 배지 '손님'.
- 다음: 설계 묶음 제안(급수 혜택 확정 + 일일·주간 미션 + 금화 소모처 + 랭킹 시즌) → 사용자 결정 후 구현. 그다음 데이터 집계(개발자 화면), 신고·채팅·문의, 클럽.

## 2026-12-11 경제 조정 · 급수 혜택 켬 · 랭킹 시즌 (Claude, 사용자 지시)

- 사용자 결정: 싱글은 적게(실력 챌린지), 멀티(대회)에서 많이. 1 급수 혜택 '가'(켬) + 급수 보상은 시즌 기준(N시즌 도달 급수는 N·N+1시즌 사용, N+2에는 N+1 기록). 2 일일·주간 미션 '가'(다음 단계, PC·모바일 따로 디자인). 3 금화 소모처 '가'(강화는 꾸미기만). 4 시즌 2개월, 끝나면 한 급수 강등·0P, 시즌 보상(최고 급수, 대회 4판 이상), 2027-01-01 시즌 1·그 전 프리시즌. 5 월급과 시즌 보상은 따로.
- 구현: `game/rules/gold.js`(싱글 40+2×차/10+0.5×점수·하루 1,000, 대회 200+8×차/60+3×점수, `TIER_BENEFITS = true`), `game/rules/ladder.js`(`seasonOf`·`seasonStart`·`seasonName`·`SEASON_REWARD`, `replayLadder(events, now)` → season·seasonBest·lastSeasonBest·rewardTier·peak·history), `server/src/gold.js` `settle`(승급 축하금은 peak 기준 계정당 한 번, 월급, `season:<n>` 시즌 보상), `server/src/accounts.js`·`lobby/accounts.mjs`(at·now 전달, ranking 객체로 정산), `lobby/home.js`(랭킹 카드에 시즌 이름, 시즌 기록 줄, 급수 보상 = rewardTier 기준 문구). 마이그레이션 없음.
- 검증: npm test 143/143(시즌 경계·강등·rewardTier 이월·시즌 보상 지급 포함). 로컬 Worker 8797 + dev 5174, 새 계정 season11로 계정 창 PC 1280×800·휴대폰 360×748 헤드리스 확인('랭킹 급수 · 대회 출전 · 프리시즌', 시즌 기록 안내, 급수 보상 문구), 실패 요청 0.
- 위험: 운영에서 혜택을 켜면 랭킹 역대 최고 급수까지의 승급 축하금이 나간다(지금 모두 초심이라 지급 0).
- 운영 반영(사용자 승인 필요): Worker 배포 → main. writer: Claude.
- 다음: 일일·주간 미션(서버 기록·화면 PC/모바일 따로).

## 2026-12-11 서버 최적화·안정화 1~4단계 (Claude, 사용자 지시)

- 기준선: `origin/staging` `f5fa77b`(금화 포함). 워크트리 브랜치 `kimjm11034-boop/server-stabilization`은 커밋이 없어서 `405f161`에서 `f5fa77b`로 옮긴 뒤 작업(금화가 `accounts.js`·`room.js`를 이미 바꿔 충돌 방지). 문서 기준: DEVELOPER_GUIDE·SYSTEMS·APP.
- 0단계 환경: 로컬 D1 마이그레이션, Worker 8787(`npm run dev`), 웹 5173(`MWG_WORKER`), `/m/`·`?device=touch` 200, 에뮬레이터 `shuttle` + 테스트 앱(서버 `http://10.0.2.2:5173`) 공원 표시 확인.
- 변경 파일: `server/src/{tickets,index,accounts,queue,room,park}.js`, 새 `server/src/standing.js`·`server/src/limiter.js`, 새 `server/migrations/0009_ranked_standing.sql`, `server/wrangler.toml`(LIMITER, v4), `server/package.json`(dev 플래그), `lobby/accounts.mjs`(가입 경합 동일 처리), `tools/load-test.mjs`(errorRate), 테스트 `tests/server-{standing,room,queue,security}.test.mjs`·`tests/d1-sqlite.mjs`·`tests/tour-rank.test.mjs`(가짜 DB batch), `.gitignore`, 문서 3개.
- 검증:
  - `npm test` 160/160(기존 136 + 신규 24). 변이 확인: 스냅샷 저장 조건·가입 `ON CONFLICT(name)`을 되돌리면 해당 시험이 실패.
  - `cd server && npx wrangler deploy --dry-run` 통과(바인딩 ROOMS·QUEUE·PARK·LIMITER·DB).
  - 로컬 D1에 0009 적용(트리거 6개 생성). 실제 로컬 스택 통합 점검: 동시 가입 201/409("이미 사용 중인 닉네임입니다."), 싱글 결과 6회 등급·포인트·전적과 `ranked_standing.logs=6`, 방 만들기·참가, 대기열 두 명 같은 방, `lobby/status`.
  - dev 플래그 없이 Worker를 띄우면 `/api/park/enter`·`/ws/park` 503 + 로그 `{"at":"worker",...,"error":"TICKET_SECRET is not set"}`.
  - 운영 Worker `wrangler secret list`에 `TICKET_SECRET` 있음(읽기만).
  - 부하 시험 전후(DEVELOPER_GUIDE 9절): 종단 수치는 잡음 범위, 스냅샷 인코딩 2.6배 빠름(바이트 동일).
- 발견(기존 문제, 고치지 않음): 에뮬레이터·폰 LAN IP에서 연 PC 개발 서버의 API가 `ALLOWED_ORIGINS` 때문에 403(개선 전 로그에도 있음). 제안 D.
- 안 한 것 / 제안(승인 대기): A 스냅샷 델타 전송, B 서버 RTT 기반 지연 보정 상한, C 공원 채널 나누기, D 개발 서버 출처 허용 - DEVELOPER_GUIDE 11절 '미결 제안'. WAF 규칙 설정(소유자 작업).
- 커밋·배포 안 함(사용자 지시 대기). 운영 반영 순서: `npm run db:remote`(0009) → `wrangler deploy` → main.
- 실행 중: Worker 8787, 웹 5173, 에뮬레이터. writer: Claude(이 워크트리).

### 2026-12-11 (2) 문제점 시뮬레이션 (Claude, 사용자 지시 "여러 방향으로 돌려서 정리")

- 방법: ① 프로세스 안 시뮬레이션 - 개선 전(`staging f5fa77b`)·지금·개선안 Room/Queue에 같은 클라이언트 행동(실제 경기 규칙, 60Hz 루프, 10초) ② 로컬 Worker 3개(8789 개선 전, 8790 지금+dev 키, 8788 지금+시크릿 없음) 대상 네트워크 시나리오. 스크립트는 세션 임시 폴더(`sim-room.mjs`, `sim-net.mjs`), 저장소 밖.
- 고쳐진 것 확인: 시크릿 없는 배포에서 위조 입장권으로 계정 사칭(개선 전 성공 → 503), 방 `/init` 실패 시 대기자 2명 증발(→ 복구 후 매칭), 끝난 경기의 재접속 타이머가 `left`를 보내 자리 삭제(→ 없음), 끝난 방 재사용 시 이전 자리·`over`·`recorded`가 남아 방이 못 쓰임(→ 초기화), 코드 충돌 시 진행 중 방 설정이 바뀜(→ 409), 안 쓴 방 저장소가 남음(→ 알람이 삭제), 위조 `at=0` 스윙 되감기 0.30초(→ 0.12초=기본 여유만), 스윙 50연타 50회 처리(→ 1회 이하), 대기 중 이탈자 때문에 혼자 방에 들어간 사람 4명(→ 1명).
- 남은 문제(내 구현의 한계, 문서 정정함): 위치 위조 7.7 → 6.6m/s만(정상 3.35), 상시 boost 7.4 → 6.9, 둘 다 11.2 → 9.8~10.1. 80ms 정상 클라이언트 보정 일부 잘림. 개선안 E(경로 길이 검사 + 사인 곡선 boost 상한)는 임시 폴더 프로토타입으로 3.5 / 5.0 / 5.5m/s, 정상 클라이언트 거절 0회 - 저장소에는 넣지 않음(승인 대기). 빠른 대전 이탈자 처리 개선안 F.
- 바뀌지 않은 것: 공원 205명 → 200명 입장·5명 `full`, 대화 10연타 → 6개 전달·4개 `slow`(전후 같음). 입장 알림이 200명 기준 19,900건(O(N²)). 방·API 예외 경로 13가지 전후 같음. 같은 IP 로그인 26번째부터 429(전후 같음, 여러 인스턴스 공유 효과는 로컬 한 프로세스라 확인 불가). 동시 가입 경합은 로컬 `wrangler dev`에서 개선 전에도 재현 안 됨(단위 시험으로만 재현). 방 50개 부하는 전후 모두 로컬 포화(스냅샷 초당 11~14회).
- 환경 주의: 09:32부터 메인 체크아웃(다른 세션)의 Worker도 127.0.0.1:8787을 잡고 있음 → 5173 → 8787 요청이 어느 Worker로 갈지 보장 안 됨. 앞선 측정은 모두 그 이전.

## 2026-12-11 · Antigravity · 앱 아이콘 v2 확정, TWA 빌드 및 Play Console 페이지 배포 (사용자 요청)

- 확정 아이콘: 3D 미니 공원 디오라마 시안 9 수정본(`docs/marketing/app-icons/icon-9-park-diorama-v2.png`)을 `lobby/icons/mwg-{512,192,180,64,32}.png` 및 `mwg-512-maskable.png`에 적용.
- PWA/TWA 웹 준비: `sw.js`, `.well-known/assetlinks.json`, `manifest.webmanifest`, `index.html`, `vercel.json`, `tools/build-playtest.mjs`, `dev-server.mjs` 갱신.
- Play Console 공개 페이지 및 에셋: `privacy/index.html`(`/privacy/`), `delete-account/index.html`(`/delete-account/`), `docs/marketing/playstore/feature-graphic-1024x500.png`, 스크린샷, 등록 가이드(`플레이콘솔-등록-가이드.md`).
- 안드로이드 TWA 빌드: `app.shuttlepark.game` v1.0.0 서명된 AAB/APK(`docs/marketing/android-release/shuttlepark-v1.0.0-release.{aab,apk}`) 생성 및 `jarsigner`/`apksigner` 검증 완료(키스토어는 `.local/twa/`에 보관, Git 제외).

## 2026-12-12 · Codex · PC·모바일 접수와 모바일 탐색·화면 QA

- 기준선은 feat/missions 71cb572다. 공부·QA 작업의 싱글 일일 1,000금화 상한, 시작 토큰·최소 20초·종료 점수 검증, 방/대기열 복구, 공원 채널 분할, 선택형 델타 스냅샷, CI와 D1 0011 미션을 커밋과 개발자 가이드에서 확인했다.
- 수정 파일은 index.html, lobby/park.js, lobby/park.css, docs/APP.md, docs/DEVELOPER_GUIDE.md, 이 기록이다. 접수·미션 날짜는 한국 시간 MM.DD. 모바일 대회·두 레슨 도장은 스크롤 밖에 찍히고, 뒤로가기는 시설·프로필·경기 탐색에 연결했다. 모바일 공원 시작 화면, 세로 상점 손잡이와 썸네일, 선수증 뒤 고리를 별도로 구성했다.
- npm run check 193/193, 마이그레이션 11개·정적 빌드·Worker dry-run 통과. 기존 5173을 재사용해 PC 1280×800과 모바일 360×748 검증. 별도 5174→로컬 Worker 8797(격리 D1)에서 공원 상태 API 200 및 AI 연습 중 Back→일시정지 확인. 모바일 세 가지 도장, 뒤로가기, 손잡이 터치 드래그(목록 약 157px 증가), 카드 뒤집기, 제한 회선 시작 화면 확인. 캡처는 .cache/park-mobile-arrival.png, park-mobile-shop.png, park-mobile-medal.png, park-desktop-date.png.
- 운영 Digital Asset Links는 HTTP 200이고 패키지명과 인증서 두 개가 저장소와 일치한다. 설치 실기기에서 앱 자체 시스템 스플래시와 주소 표시줄은 확인하지 못했다. 다음은 실제 Google Play 설치본의 서명/출처 및 Back 제스처 검증이다. 변경은 사용자 요청 범위이며 원격 배포 없이 로컬에서 확인했다. writer: Codex.

## 2026-12-12 · Codex · 운영 배포 및 Android 출시 APK 검증

- 요청 범위는 모바일 수정 배포와 운영 앱의 시스템 뒤로가기·주소창 확인이다. 시작 기준 main 1585d55의 웹 파일이 이미 운영과 일치했다. Android API 34 Chrome 113에서 출시 APK(app.shuttlepark.game 1.0.0)가 모바일 UA와 터치 5점을 보고했지만 기본 포인터 판별은 false였다. 상점을 열어도 history.length=1이어서 실제 가장자리 뒤로가기가 앱을 닫았다.
- 변경한 index.html, lobby/park.js, docs/DEVELOPER_GUIDE.md를 cedcda4로 main에 배포했다. 모바일 UA와 포인터를 함께 판단하고 공원 화면과 뒤로가기가 같은 data-device를 사용한다. 위 세 파일이 운영 변경분이고 이 항목은 검증 인계 기록이다.
- npm run check 193/193 및 정적 빌드, GitHub CI와 Vercel shuttlepark 성공. Chromium 1280×800은 pointer, 360×748 모바일 UA는 touch. 운영 출시 APK에서 상점을 열면 이력 1→2, 왼쪽 가장자리 스와이프 후 공원. 레슨 접수에서 오른쪽 가장자리 스와이프로 공원 복귀. 운영 주소를 여는 Capacitor prod 디버그 패키지도 상점에서 시스템 스와이프로 공원 복귀. 두 앱 모두 브라우저 주소 UI 없음. Google DAL 응답과 APK 서명 및 Android 도메인 verified 확인. 출시 APK의 복귀 화면은 .cache/deploy-twa-after-back.png.
- 확인 범위는 Android 가상 기기에 설치한 APK까지다. 사용자의 실제 폰·Play 경유 설치본은 미확인이다. 담당 Codex, 사용자 배포 승인 범위 완료.

### 2026-12-12 · Google Play 설치본 후속 QA (Codex)

- 운영 기준선 cedcda4. 연결한 실기기가 없고 emulator-5582의 패키지 설치 출처는 installer=null이었다. Play 스토어에서 app.shuttlepark.game 상세 페이지를 열자 로그인 화면이 표시됐다. 스토어 경유 설치, 해당 설치본의 뒤로가기·주소창은 미검증 상태다.
- 운영 로비 HTTP 200. Google Digital Asset Links의 assetlinks:check가 운영 주소에 등록된 두 지문에 각각 linked=true를 반환했다. 앱 또는 배포 설정 변경 없음. 다음 단계는 Google Play 설치본이 있는 휴대폰 연결 후 설치 출처와 가장자리 뒤로가기·주소창 확인이다.

### 2026-12-12 · 사용자 실기기 확인 및 대회 랭킹 UI 시안
- 사용자가 실기기 뒤로가기 정상 동작을 확인했다. 이번 답변에서 실기기 주소창에 관한 추가 확인은 없었다.
- Codex가 기존 대회 공개 급수와 프리시즌 기준을 읽고 PC·모바일 랭킹 화면을 이미지 한 장으로 제안했다. 1~3위 시상대, 순위·닉네임·급수·포인트 목록, 내 순위 고정행 구성. 예시 데이터이며 디자인 승인 전이다. 출력 이미지 exec-09720dd9-e200-40f0-b994-df56852e3efa.png는 대화에 표시했다. 게임·서버 변경 또는 배포 없음.
- 후속 시안(Codex): PC·모바일 1~3위 캐릭터에 기존 프로필 선수증을 본뜬 버건디 목걸이와 홀로그램 배너를 추가했다. 출력 exec-1af46709-80c7-43b7-af28-c436632939d7.png를 양쪽 화면에서 확인했다. 디자인 검토용이며 게임 코드와 운영 배포 변경 없음.

### 2026-12-13 · 승인한 대회 랭킹 화면 인계 및 실시간 갱신 검증
- 담당 Codex. 기준선 7207fe3에서 인계된 단상 이미지와 선수별 프로필 카드, PC 가로 호버 메뉴, 모바일 로그인/랭킹 분기, 미션 탭 즉시 전환을 확인했다.
- 변경 파일은 lobby/park.js, lobby/park.css, server/src/{ranking-feed,index,room,accounts,leaderboard}.js, server/wrangler.toml, tests/leaderboard.test.mjs, tests/e2e/park.e2e.mjs, docs/DEVELOPER_GUIDE.md 및 이 기록이다. 대회 경기 및 이탈 기록 반영 후 순위 변경을 푸시하고, 열려 있는 순위표와 선수증을 동기화한다. 픽셀 검토에서 단상 이름표와 발이 겹친 부분도 수정했다.
- npm run check 전체 214개 통과 및 정적 빌드 성공. npm run test:e2e에서 Chromium PC 1280×800·모바일 360×748 메뉴와 미션 및 동적 선수증 확인. 격리된 4명 데이터로 순위 변경 알림 후 3.5초 이내 1·2위 이름/꾸미기 교체 확인. 캡처 .cache/ranking-pc.png, .cache/ranking-mobile.png.
- Wrangler dry-run의 v5 바인딩 검증 및 Miniflare의 실제 WebSocket 두 개에서 changed 동시 수신 확인. 5174 개발 서버의 랭킹 HTTP 500을 재현해 로컬 QA D1에 기존 0012·0013을 적용했고, 이후 프리시즌 HTTP 200 및 8797 구독 연결 성공. 로컬 DB에는 아직 순위 기록이 없다.
- 개발 환경 적용 완료. 운영 반영은 미실행이다. 출시 시 운영 D1 마이그레이션 상태 확인 후 Worker와 프런트엔드를 함께 배포한다.

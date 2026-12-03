# archive — 보관 자료

게임 실행에는 쓰지 않지만 지식과 데이터로 남겨 둔 것들이다(2026-12-03, 사용자 지시: 1인칭 게임 삭제, 관련 지식·데이터 보관). 이 폴더의 코드는 현재 경로와 맞지 않을 수 있으며 서버·배포에 포함되지 않는다.

## first-person/ — 1인칭 복식 게임

- `court.with-first-person.js`, `match.with-first-person.js`: 1인칭 코드를 걷어내기 직전의 원본 전체(당시 `doubles/court.js`, `doubles/match.js`).
- 1인칭에 있던 것
  - **시점:** 선수 눈높이 카메라(설정 `eye` 1.35~2.05 m, 네트 기준 시선 `pitch`, 시야각 `fov`). 마우스로 시선을 돌리고 F키로 콕을 바로 본다.
  - **라켓:** 카메라에 붙은 1인칭 라켓. 준비 자세는 `createRacketReady`(지금도 `game/render/player-motion.js`에 남아 있음)로 정하고, 누르고 끄는 동안 백스윙, 놓으면 0.065초 가속 후 0.42초 팔로스루. 포핸드/백핸드 스윙 폭 설정(`arc`, `backArc`).
  - **입력:** 좌클릭 백핸드 / 우클릭 포핸드, 누른 채 드래그한 궤적으로 구질을 판정했다(`readSwing`, 지금도 `game/rules/simulation.js`에 있고 테스트와 서버가 씀). 두 버튼이 겹칠 때 스윙이 묶이던 문제를 `e.buttons`로 해결했다.
  - **조준점 거리:** 화면 중앙에서 콕까지의 거리(m)를 표시하고 0 m에 가까울수록 임팩트를 강하게(`focusFactor`, 시뮬레이션에 남음 — 3인칭에서는 거리 0으로 항상 최대).
  - **정타 멈춤:** PERFECT 때 55 ms, 파워샷 120 ms 정지.
- 작업 경과는 `docs/motion-lab-task.md`의 2026-11-27~12-01 기록.

## third-prototype/ — 초기 3인칭 단독 시제품

- `game.js`, `shuttle.js`, `timing.js`, `third.css`, `play3/index.html`. 2026-11-30에 본 게임(`/play/`)에 합쳐진 뒤 쓰이지 않던 단독 페이지. `config.js`는 라켓 스윙이 계속 써서 `game/racket/config.js`로 옮겼다. `/play3` 주소는 개발 서버에서 `/play/`로 넘긴다.

## shuttle-lab/ — 최초 3인칭 단식 프로토타입 (SHUTTLE LAB)

- 루트에 있던 `game.js`, `style.css`, `renderer3d.js`, `motion.js`, `footwork-clips.js`와 `data/`(발놀림 영상 관절 좌표, 학습 모션 뱅크, 관절 확인 시트), 전용 테스트 3개(`tests/`). 설명은 `docs/legacy-prototype.md`.

## 함께 보관 중인 연구 자료 (위치 그대로)

- `motion-lab/` — 경기 사진·영상 관절 데이터, 검수 도구, 학습 기록.
- `court-studio/` — 선수 모델·67개 모션의 Blender 원본과 출처.

# mwg-server (Cloudflare Worker)

계정·저장 데이터(D1)와 온라인 대전(친구 초대·빠른 대전, 단식·복식, Durable Object)을 맡는 게임 서버입니다. 게임 화면은 지금처럼 Vercel 정적 배포이고, `/api/*` 요청만 이 Worker로 보냅니다.

| 경로 | 내용 |
|---|---|
| `/api/account/me·register·login·logout·result` | 계정 (PBKDF2 비밀번호, HttpOnly 세션 쿠키 `astra_session`) |
| `/api/account/data` | 로그인한 사용자의 설정·튜토리얼 감도·도전과제 (GET / PUT, 32 KB) |
| `POST /api/room/create`, `POST /api/room/join` | 친구 초대 방 만들기(단식·복식, 11/15/21점) / 코드로 입장 → 2분짜리 서명 티켓과 WebSocket 주소 |
| `/ws/room/:code?t=` | 방 WebSocket. 방 하나 = Durable Object 하나가 `game/rules/simulation.js`로 경기를 직접 돌립니다 (120 Hz, 상태 전송 30 Hz) |
| `POST /api/match/quick {mode}`, `/ws/queue` | 빠른 대전 대기열 (Durable Object 하나). 단식은 2명, 복식은 4명이 모이면(20초 뒤에는 2명 이상이면, 빈 자리는 AI) 21점 방을 만들어 각자에게 입장권을 보냅니다 |

## 로컬 실행

```bash
cd server
npm install
npm run db:local        # D1 로컬 테이블 생성 (최초 1회)
npm run dev             # http://127.0.0.1:8787
```

`npm run dev`는 개발용 고정 티켓 키를 명시적으로 켭니다(`--var DEV_INSECURE_TICKETS:1`). 원하면 `server/.dev.vars`에 `TICKET_SECRET=<임의의 긴 문자열>`을 넣어도 됩니다 (git에 올리지 않음). 12-11부터 둘 다 없으면 방·대기열·공원 요청이 503입니다(시크릿 없이 배포돼도 티켓을 위조할 수 없게). 게임 페이지는 저장소 루트에서 Worker를 가리키게 실행합니다.

```bash
MWG_WORKER=http://127.0.0.1:8787 node dev-server.mjs    # http://localhost:5173
```

## 배포 현황 (2026-12-02)

- Worker: `https://mwg-server.mwg-server.workers.dev` (D1 `mwg`, APAC), TICKET_SECRET 설정 완료
- `vercel.json` rewrite로 게임 사이트의 `/api/*`가 이 Worker로 갑니다 (게임 사이트를 다시 배포해야 적용)
- 서버 코드를 고친 뒤에는 `cd server && npm run deploy`

## 처음부터 배포할 때 (Cloudflare 계정 필요, 사용자가 직접 로그인)

```bash
cd server
npx wrangler login                       # 브라우저에서 Cloudflare 로그인
npx wrangler d1 create mwg               # 출력된 database_id를 wrangler.toml에 넣기
npm run db:remote                        # 원격 D1에 테이블 생성
npx wrangler secret put TICKET_SECRET    # 임의의 긴 문자열 입력
npm run deploy                           # https://mwg-server.<계정 서브도메인>.workers.dev
```

그다음 저장소 루트 `vercel.json`에 rewrite를 추가하고 게임을 다시 배포합니다.

```json
{ "rewrites": [ { "source": "/api/:path*", "destination": "https://mwg-server.<계정 서브도메인>.workers.dev/api/:path*" } ] }
```

배포 주소가 바뀌면 `wrangler.toml`의 `ALLOWED_ORIGINS`도 맞춰 주세요. 무료 플랜에서 쓸 수 있는 기능(Workers, SQLite Durable Objects, D1)만 씁니다. 다만 동시 접속과 경기 수가 많아지면 무료 한도를 넘을 수 있으니 Cloudflare 대시보드에서 사용량을 확인하세요.

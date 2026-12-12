// 12-11 (server stability): fail-closed tickets, structured error logs, the sign-up nickname race and the shared
// sign-in rate limit.
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../server/src/index.js';
import { ticket, readTicket, singleToken, readSingleToken } from '../server/src/tickets.js';
import { handleAccount, allowedOrigin } from '../server/src/accounts.js';
import { Limiter } from '../server/src/limiter.js';
import { migratedD1 } from './d1-sqlite.mjs';

function captureErrors() { const lines = [], log = console.error; console.error = m => lines.push(m); return { lines, done: () => { console.error = log; } }; }

test('tickets: no secret -> nothing is signed or accepted (503); the dev flag must be explicit', async () => {
  await assert.rejects(ticket({}, 'PARK', 'a', null), e => e.status === 503);
  await assert.rejects(readTicket({}, 'x.y'), e => e.status === 503);
  await assert.rejects(ticket({ DEV_INSECURE_TICKETS: 'true' }, 'PARK', 'a', null), e => e.status === 503);
  const dev = { DEV_INSECURE_TICKETS: '1' }, prod = { TICKET_SECRET: 's3cret' };
  assert.equal((await readTicket(dev, await ticket(dev, 'PARK', '셔틀', 7))).name, '셔틀');
  const t = await ticket(prod, 'ABCDE', 'kim', 3);
  assert.deepEqual(await readTicket(prod, t), { code: 'ABCDE', name: 'kim', account: '3' });
  // A ticket signed with the dev secret is worthless on a server that has its own.
  assert.equal(await readTicket(prod, await ticket(dev, 'ABCDE', 'kim', 3)), null);
  // Tampered body or signature.
  const [body, sig] = t.split('.');
  const forged = btoa(atob(body).replace('kim', 'kom')).replace(/=+$/, '');
  assert.equal(await readTicket(prod, forged + '.' + sig), null);
  assert.equal(await readTicket(prod, body + '.' + sig.slice(0, -2) + 'AA'), null);
  assert.equal(await readTicket(prod, 'garbage'), null);
});

test('worker: a missing secret answers 503 and leaves one structured log line', async () => {
  const cap = captureErrors();
  let res;
  try { res = await worker.fetch(new Request('http://w/ws/park?t=abc'), { ALLOWED_ORIGINS: '' }); } finally { cap.done(); }
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /서버 설정/);
  const line = JSON.parse(cap.lines[0]);
  assert.deepEqual([line.at, line.path, line.status, line.error], ['worker', '/ws/park', 503, 'TICKET_SECRET is not set']);
});

test('worker: an unexpected failure is a plain 500 for the player and a JSON line with the cause for us', async () => {
  const env = { TICKET_SECRET: 's', ROOMS: { idFromName: () => 1, get: () => ({ fetch: async () => { throw new Error('DO overloaded'); } }) }, DB: null };
  const cap = captureErrors();
  let res;
  try { res = await worker.fetch(new Request('http://w/api/room/join', { method: 'POST', body: JSON.stringify({ code: 'ABCDE' }) }), env); } finally { cap.done(); }
  assert.equal(res.status, 500);
  assert.equal((await res.json()).error, '요청을 처리하지 못했습니다.');
  const line = JSON.parse(cap.lines.find(l => l.includes('"worker"')));
  assert.equal(line.error, 'DO overloaded'); assert.equal(line.path, '/api/room/join'); assert.ok(line.stack.length > 0);
});

const register = (env, body, ip = '1.2.3.4') => handleAccount(new Request('http://w/api/account/register', {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip }, body: JSON.stringify(body) }), env, 'register');

test('sign-up race: two new IDs with the same nickname at once -> one account, and the other hears "nickname taken"', async () => {
  const { d1, db } = migratedD1();
  const env = { DB: d1 };
  // Both requests pass the nickname check before either inserts (the password hash in between takes a while).
  const [a, b] = await Promise.all([register(env, { name: 'racer_one', password: 'abcdefgh', nickname: '동시닉' }),
    register(env, { name: 'racer_two', password: 'abcdefgh', nickname: '동시닉' })]);
  const statuses = [a.status, b.status].sort();
  assert.deepEqual(statuses, [201, 409]);
  const loser = a.status === 409 ? a : b;
  assert.equal((await loser.json()).error, '이미 사용 중인 닉네임입니다.');
  assert.equal(db.prepare("SELECT count(*) AS n FROM accounts WHERE nickname = '동시닉'").get().n, 1);
  // The same ID twice at once: "ID taken" for the second.
  const [c, d] = await Promise.all([register(env, { name: 'same_id', password: 'abcdefgh', nickname: '닉하나' }),
    register(env, { name: 'same_id', password: 'abcdefgh', nickname: '닉둘' })]);
  const late = c.status === 409 ? c : d;
  assert.deepEqual([c.status, d.status].sort(), [201, 409]);
  assert.equal((await late.json()).error, '이미 사용 중인 아이디입니다.');
});

test('shared rate limit: one count for every isolate, cleared by the alarm', async () => {
  const store = new Map(); let alarm = null;
  const ctx = { storage: { get: async k => store.get(k), put: async (k, v) => store.set(k, v), setAlarm: async t => { alarm = t; }, deleteAll: async () => store.clear() } };
  const hit = limiter => limiter.fetch(new Request('https://limiter/hit', { method: 'POST', body: JSON.stringify({ limit: 3, windowMs: 60000 }) })).then(r => r.json());
  const one = new Limiter(ctx);
  assert.deepEqual([(await hit(one)).ok, (await hit(one)).ok, (await hit(one)).ok], [true, true, true]);
  // A fresh instance (another isolate / a restart) sees the same count from storage.
  assert.equal((await hit(new Limiter(ctx))).ok, false);
  assert.ok(alarm > Date.now());
  await one.alarm();
  assert.equal(store.size, 0);
  assert.equal((await hit(new Limiter(ctx))).ok, true);
});

test('sign-in is refused (429) when the shared limiter says so, and goes on if the limiter is down', async () => {
  const { d1 } = migratedD1();
  const limiter = ok => ({ idFromName: k => k, get: () => ({ fetch: async () => (ok === null ? Promise.reject(new Error('down')) : Response.json({ ok })) }) });
  const blocked = await register({ DB: d1, LIMITER: limiter(false) }, { name: 'blocked_one', password: 'abcdefgh', nickname: '막힘' }, '9.9.9.1');
  assert.equal(blocked.status, 429);
  const cap = captureErrors();
  let open; try { open = await register({ DB: d1, LIMITER: limiter(null) }, { name: 'open_one', password: 'abcdefgh', nickname: '열림' }, '9.9.9.2'); } finally { cap.done(); }
  assert.equal(open.status, 201);
  assert.equal(JSON.parse(cap.lines[0]).at, 'limiter');
});

test('single-play result anti-abuse: token, min duration, score check, 0-gold daily cap, rate limit', async () => {
  const { d1, db } = migratedD1();
  const env = { DB: d1, TICKET_SECRET: 'test-secret' };
  const post = (action, body, cookie = '', extraEnv = env) => handleAccount(new Request('http://w/api/account/' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.1', ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body)
  }), extraEnv, action);

  const reg = await post('register', { name: 'single_qa', password: 'abcdefgh', nickname: '싱글검증' });
  assert.equal(reg.status, 201);
  const cookie = reg.headers.get('set-cookie').split(';')[0];
  const uid = db.prepare("SELECT id FROM accounts WHERE name = 'single_qa'").get().id;

  // Missing / forged / wrong-account / wrong-match tokens are refused (403).
  assert.equal((await post('result', { match: '1-1-1-1', rank: 0, won: true, score: [15, 9] }, cookie)).status, 403);
  assert.equal((await post('result', { match: '1-1-1-1', rank: 0, won: true, score: [15, 9], token: 'bad.sig' }, cookie)).status, 403);
  const wrongUserTok = await singleToken(env, uid + 999, '1-1-1-1', Date.now() - 60000);
  assert.equal((await post('result', { match: '1-1-1-1', rank: 0, won: true, score: [15, 9], token: wrongUserTok }, cookie)).status, 403);

  // Start endpoint issues a real token, but submitting immediately (< 20s) is refused (403).
  const started = await post('start', { match: '1-1-1-2' }, cookie);
  assert.equal(started.status, 200);
  const freshTok = (await started.json()).token;
  assert.ok(await readSingleToken(env, freshTok));
  assert.equal((await post('result', { match: '1-1-1-2', rank: 0, won: true, score: [15, 9], token: freshTok }, cookie)).status, 403);

  // Invalid scores (tie [15,15], inflated [30,0]) are refused (400).
  const agedTok = await singleToken(env, uid, '1-1-1-3', Date.now() - 30000);
  assert.equal((await post('result', { match: '1-1-1-3', rank: 0, won: false, score: [15, 15], token: agedTok }, cookie)).status, 400);
  assert.equal((await post('result', { match: '1-1-1-3', rank: 0, won: true, score: [30, 0], token: agedTok }, cookie)).status, 400);

  // Valid aged token succeeds once; replay of same match pays nothing.
  const okRes = await post('result', { match: '1-1-1-3', rank: 0, won: true, score: [15, 9], token: agedTok }, cookie);
  assert.equal(okRes.status, 200);
  const okBody = await okRes.json();
  assert.equal(okBody.gold.total, 52);
  const replayRes = await post('result', { match: '1-1-1-3', rank: 0, won: true, score: [15, 9], token: agedTok }, cookie);
  assert.equal((await replayRes.json()).gold, null);

  // Once 1,000 daily single gold is reached, additional single wins pay 0 gold (not half).
  db.prepare("INSERT INTO gold_log(account, amount, reason, ref, at) VALUES(?, 1000, 'single', 'single:cap-fill', ?)").run(uid, Date.now());
  const capTok = await singleToken(env, uid, '1-1-1-4', Date.now() - 30000);
  const capped = await post('result', { match: '1-1-1-4', rank: 0, won: true, score: [15, 0], token: capTok }, cookie);
  assert.equal(capped.status, 200);
  assert.equal((await capped.json()).gold.total, 0);

  // Shared limiter blocks result spam (429).
  const blockedEnv = { ...env, LIMITER: { idFromName: k => k, get: () => ({ fetch: async () => Response.json({ ok: false }) }) } };
  const limTok = await singleToken(env, uid, '1-1-1-5', Date.now() - 30000);
  assert.equal((await post('result', { match: '1-1-1-5', rank: 0, won: true, score: [15, 9], token: limTok }, cookie, blockedEnv)).status, 429);
});

test('proposal D: DEV_ALLOW_LAN=1 allows Android emulator and private LAN dev origins only in local dev', () => {
  const req = origin => new Request('http://127.0.0.1:8787/api/park/enter', { headers: { Origin: origin } });
  const prod = { ALLOWED_ORIGINS: 'https://shuttlepark.vercel.app' };
  const dev = { ...prod, DEV_ALLOW_LAN: '1' };
  assert.equal(allowedOrigin(prod, req('http://10.0.2.2:5173')), false);
  assert.equal(allowedOrigin(prod, req('http://192.168.0.12:5173')), false);
  assert.equal(allowedOrigin(dev, req('http://10.0.2.2:5173')), true);
  assert.equal(allowedOrigin(dev, req('http://192.168.0.12:5173')), true);
  assert.equal(allowedOrigin(dev, req('http://172.16.1.5:5173')), true);
  assert.equal(allowedOrigin(dev, req('https://evil.example.com')), false);
  assert.equal(allowedOrigin(dev, req('http://8.8.8.8:5173')), false);
});

test('QA-09: renaming to current nickname is refused (400, 0 gold spent) and UNIQUE race maps to 409', async () => {
  const { d1, db } = migratedD1();
  const env = { DB: d1, TICKET_SECRET: 'test-secret' };
  const post = (action, body, cookie = '') => handleAccount(new Request('http://w/api/account/' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.2', ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body)
  }), env, action);

  const reg1 = await post('register', { name: 'nick_one', password: 'abcdefgh', nickname: '기존닉네임' });
  assert.equal(reg1.status, 201);
  const c1 = reg1.headers.get('set-cookie').split(';')[0];
  const u1 = db.prepare("SELECT id FROM accounts WHERE name = 'nick_one'").get().id;
  db.prepare("INSERT INTO gold_log(account, amount, reason, ref, at) VALUES(?, 2000, 'test', 't1', ?)").run(u1, Date.now());

  // Renaming to the exact same nickname must return 400 and NOT deduct 1,000 gold.
  const same = await post('nickname', { nickname: '기존닉네임' }, c1);
  assert.equal(same.status, 400);
  const bal = db.prepare('SELECT sum(amount) AS total FROM gold_log WHERE account = ?').get(u1).total;
  assert.equal(bal, 2500);

  // Concurrent UNIQUE violation inside payRename maps cleanly to 409 (not 500).
  const reg2 = await post('register', { name: 'nick_two', password: 'abcdefgh', nickname: '둘째닉네임' });
  assert.equal(reg2.status, 201);
  const c2 = reg2.headers.get('set-cookie').split(';')[0];
  const u2 = db.prepare("SELECT id FROM accounts WHERE name = 'nick_two'").get().id;
  db.prepare("INSERT INTO gold_log(account, amount, reason, ref, at) VALUES(?, 2000, 'test', 't2', ?)").run(u2, Date.now());
  // Simulate race where SELECT passes before the other user commits, then UPDATE hits UNIQUE constraint.
  const raceEnv = {
    ...env,
    DB: {
      prepare: sql => {
        const stmt = d1.prepare(sql);
        if (sql.includes('SELECT 1 FROM accounts WHERE nickname = ? AND id <> ?')) {
          return { bind: () => ({ first: async () => null }) };
        }
        return stmt;
      },
      batch: stmts => d1.batch(stmts),
    },
  };
  const raceRes = await handleAccount(new Request('http://w/api/account/nickname', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: c2 }, body: JSON.stringify({ nickname: '기존닉네임' })
  }), raceEnv, 'nickname');
  assert.equal(raceRes.status, 409);
  assert.equal(db.prepare('SELECT sum(amount) AS total FROM gold_log WHERE account = ?').get(u2).total, 2500);
});

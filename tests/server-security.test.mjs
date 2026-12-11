// 12-11 (server stability): fail-closed tickets, structured error logs, the sign-up nickname race and the shared
// sign-in rate limit.
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../server/src/index.js';
import { ticket, readTicket } from '../server/src/tickets.js';
import { handleAccount } from '../server/src/accounts.js';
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

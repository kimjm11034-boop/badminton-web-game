// 일일·주간 미션 (2026-12-12, Track B):
//   - KST day/week boundaries, deterministic per-account mission picking, board & bonus progression.
//   - Worker /api/account/{me,result,lesson,mission} including stat caps, idempotent/concurrent claims, rate limit, master block.
//   - Room authoritative shot tracking (smash/PERFECT) and finish() mission_log persistence (tour, friend, forfeit filter).
//   - Local dev server lobby/accounts.mjs parity.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DAILY, WEEKLY, DAILY_BONUS, WEEKLY_BONUS, SINGLE_SMASH_MAX, SINGLE_PERFECT_MAX, weekStart, pickMissions, missionBoard, claimable } from '../game/rules/missions.js';
import { dayStart } from '../game/rules/gold.js';
import { claimMissions, missions } from '../server/src/missions.js';
import { handleAccount } from '../server/src/accounts.js';
import { singleToken } from '../server/src/tickets.js';
import { Room } from '../server/src/room.js';
import { createAccounts } from '../lobby/accounts.mjs';
import { migratedD1 } from './d1-sqlite.mjs';

test('missions rules: KST weekStart (Monday 00:00) and deterministic per-account pick', () => {
  // 2026-12-13 23:30 KST (Sunday) -> week started Monday 2026-12-07 00:00 KST (= 2026-12-06 15:00 UTC)
  const sunLate = Date.UTC(2026, 11, 13, 14, 30);
  assert.equal(weekStart(sunLate), Date.UTC(2026, 11, 6, 15, 0));
  // 2026-12-14 00:00 KST (Monday) -> new week 2026-12-14 00:00 KST (= 2026-12-13 15:00 UTC)
  const monStart = Date.UTC(2026, 11, 13, 15, 0);
  assert.equal(weekStart(monStart), Date.UTC(2026, 11, 13, 15, 0));

  const a1 = pickMissions(DAILY, '42:mission:d:2026-12-12');
  const a2 = pickMissions(DAILY, '42:mission:d:2026-12-12');
  assert.equal(a1.length, 3);
  assert.equal(new Set(a1.map(m => m.id)).size, 3);
  assert.deepEqual(a1.map(m => m.id), a2.map(m => m.id));
  assert.equal(pickMissions(WEEKLY, '42:mission:w:2026-12-07').length, 3);
});

test('missions rules: board progress, all-clear bonus, and claimable filtering', () => {
  const now = Date.UTC(2026, 11, 12, 3, 0);   // 2026-12-12 12:00 KST
  const today = dayStart(now);
  const yesterday = today - 3600000;          // still in the same KST week (Friday), not today
  const events = [
    // Yesterday: should count for weekly only, not daily
    { kind: 'tour', won: true, margin: 8, smash: 15, perfect: 25, at: yesterday },
    // Today: enough to finish every possible daily mission
    { kind: 'tour', won: true, margin: 7, smash: 12, perfect: 22, at: today + 1000 },
    { kind: 'single', won: true, margin: 6, smash: 5, perfect: 5, at: today + 2000 },
    { kind: 'friend', won: false, margin: 2, smash: 2, perfect: 3, at: today + 3000 },
    { kind: 'lesson', won: false, margin: 0, smash: 0, perfect: 0, at: today + 4000 },
  ];
  const board = missionBoard(events, '7', now, new Set());
  assert.equal(board.daily.list.every(m => m.done), true);
  assert.equal(board.daily.bonus.done, true);
  assert.equal(board.daily.bonus.gold, DAILY_BONUS);
  assert.equal(board.weekly.bonus.gold, WEEKLY_BONUS);

  // Claiming one daily mission reduces ready by 1.
  const firstRef = board.daily.list[0].ref;
  const afterOne = missionBoard(events, '7', now, new Set([firstRef]));
  assert.equal(afterOne.ready, board.ready - 1);
  assert.equal(afterOne.daily.list[0].claimed, true);
  assert.equal(claimable(afterOne).some(c => c.ref === firstRef), false);
});

test('worker missions API: single stat caps, lesson idempotency & rate limit, claim & concurrent double-claim', async () => {
  const { d1, db } = migratedD1();
  const env = { DB: d1, TICKET_SECRET: 'mission-secret' };
  const post = (action, body, cookie = '', extraEnv = env, ip = '10.20.30.40') => handleAccount(new Request('http://w/api/account/' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip, ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body)
  }), extraEnv, action);
  const get = (action, cookie = '') => handleAccount(new Request('http://w/api/account/' + action, {
    method: 'GET', headers: { ...(cookie ? { Cookie: cookie } : {}) }
  }), env, action);

  // Register account
  const reg = await post('register', { name: 'mission_u1', password: 'abcdefgh', nickname: '미션테스터' });
  assert.equal(reg.status, 201);
  const cookie = reg.headers.get('set-cookie').split(';')[0];
  const regBody = await reg.json();
  assert.ok(regBody.user.missions);
  assert.equal(regBody.user.missions.daily.list.length, 3);
  assert.equal(regBody.user.missions.weekly.list.length, 3);
  const uid = db.prepare("SELECT id FROM accounts WHERE name = 'mission_u1'").get().id;

  // Single play result with inflated smash/perfect is clamped to SINGLE_SMASH_MAX / SINGLE_PERFECT_MAX
  const tok = await singleToken(env, uid, '10-20-30-1', Date.now() - 30000);
  const res1 = await post('result', {
    match: '10-20-30-1', rank: 0, won: true, score: [15, 7], doubles: false, token: tok,
    stats: { smash: 999, perfect: 999 }
  }, cookie);
  assert.equal(res1.status, 200);
  const mRow = db.prepare("SELECT kind, won, margin, smash, perfect FROM mission_log WHERE account = ? AND ref = 'single:10-20-30-1'").get(uid);
  assert.deepEqual({ ...mRow }, { kind: 'single', won: 1, margin: 8, smash: SINGLE_SMASH_MAX, perfect: SINGLE_PERFECT_MAX });

  // Lesson completion: invalid id rejected (400), valid id inserted once (idempotent)
  assert.equal((await post('lesson', { id: 'bad id!' }, cookie)).status, 400);
  assert.equal((await post('lesson', { id: 'less-abc-1' }, cookie)).status, 200);
  assert.equal((await post('lesson', { id: 'less-abc-1' }, cookie)).status, 200);
  assert.equal(db.prepare("SELECT count(*) AS n FROM mission_log WHERE account = ? AND kind = 'lesson'").get(uid).n, 1);

  // Lesson rate limit via shared limiter (429)
  const blockLimiter = { idFromName: k => k, get: () => ({ fetch: async () => Response.json({ ok: false }) }) };
  assert.equal((await post('lesson', { id: 'less-abc-2' }, cookie, { ...env, LIMITER: blockLimiter })).status, 429);

  // Seed enough additional games so at least all daily missions are done
  const now = Date.now();
  for (let i = 0; i < 3; i++) {
    db.prepare('INSERT OR IGNORE INTO mission_log(account, ref, kind, won, margin, smash, perfect, at) VALUES(?,?,?,?,?,?,?,?)')
      .run(uid, 'tour:seed-' + i, 'tour', 1, 7, 15, 25, now);
  }
  const meBefore = (await (await get('me', cookie)).json()).user;
  assert.ok(meBefore.missions.ready >= 4, 'all 3 daily missions + daily bonus should be claimable');

  // Claim a single mission concurrently twice -> one succeeds with exact gold, the other gets 409 (no phantom gold)
  const target = meBefore.missions.daily.list[0];
  const [c1, c2] = await Promise.all([
    claimMissions(d1, uid, target.ref, now).then(v => ({ ok: true, v }), e => ({ ok: false, status: e.status })),
    claimMissions(d1, uid, target.ref, now).then(v => ({ ok: true, v }), e => ({ ok: false, status: e.status })),
  ]);
  const wins = [c1, c2].filter(x => x.ok), fails = [c1, c2].filter(x => !x.ok);
  assert.equal(wins.length, 1);
  assert.equal(wins[0].v, target.gold);
  assert.equal(fails.length, 1);
  assert.equal(fails[0].status, 409);

  // Claim remaining via POST /api/account/mission {ref: 'all'}
  const coinsBeforeAll = (await (await get('me', cookie)).json()).user.coins;
  const claimAll = await post('mission', { ref: 'all' }, cookie);
  assert.equal(claimAll.status, 200);
  const allBody = await claimAll.json();
  assert.ok(allBody.gold > 0);
  assert.equal(allBody.user.coins, coinsBeforeAll + allBody.gold);
  assert.equal(allBody.user.missions.ready, 0);

  // Repeating 'all' returns 409 and adds 0 gold
  assert.equal((await post('mission', { ref: 'all' }, cookie)).status, 409);
  assert.equal((await (await get('me', cookie)).json()).user.coins, coinsBeforeAll + allBody.gold);
});

test('worker missions API: master account cannot claim mission gold (403)', async () => {
  const { d1 } = migratedD1();
  const env = { DB: d1, TICKET_SECRET: 'mission-secret' };
  const post = (action, body, cookie = '') => handleAccount(new Request('http://w/api/account/' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.9', ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body)
  }), env, action);
  const reg = await post('register', { name: 'kimjaemin', password: '1234', nickname: '마스터' });
  assert.equal(reg.status, 201);
  const cookie = reg.headers.get('set-cookie').split(';')[0];
  assert.equal((await post('mission', { ref: 'all' }, cookie)).status, 403);
});

test('online Room: authoritative shotStats tracking & finish() mission_log (tour, friend, forfeit filter)', async () => {
  const { d1, db } = migratedD1();
  db.prepare("INSERT INTO accounts(id, name, salt, verifier, created, nickname) VALUES(1, 'p1', 's', 'v', 1, '하나')").run();
  db.prepare("INSERT INTO accounts(id, name, salt, verifier, created, nickname) VALUES(2, 'p2', 's', 'v', 1, '둘')").run();

  function makeRoom(id, cfg) {
    const waits = [];
    const ctx = { id: { toString: () => id }, blockConcurrencyWhile: f => f(), storage: { get: async () => null, put: async () => {} }, waitUntil: p => waits.push(p) };
    const room = new Room(ctx, { DB: d1 });
    room.cfg = { target: 15, doubles: false, quick: true, need: 2, ...cfg };
    room.exists = true;
    room.reportCourt = () => {};
    room.seats.set(0, { ws: null, name: '하나', account: 1, rank: 2, guest: false, ready: true, gear: {} });
    room.seats.set(2, { ws: null, name: '둘', account: 2, rank: 2, guest: false, ready: true, gear: {} });
    room.game = { s: { score: [15, 9], winner: 0, over: true, lastShot: null } };
    return { room, waits };
  }

  // 1. Tournament match with tracked smash & PERFECT shots (deduplicated by seq)
  {
    const { room, waits } = makeRoom('TOUR1', { quick: true });
    room.game.s.lastShot = { seq: 1, id: 0, type: 'smash', grade: 'PERFECT' };
    room.trackShot();
    room.trackShot(); // same seq must not double-count
    room.game.s.lastShot = { seq: 2, id: 0, type: 'clear', grade: 'PERFECT' };
    room.trackShot();
    room.game.s.lastShot = { seq: 3, id: 2, type: 'smash', grade: 'GOOD' };
    room.trackShot();
    room.game.s.lastShot = { seq: 4, id: 1, type: 'smash', grade: 'PERFECT' }; // AI seat (not in seats) ignored
    room.trackShot();
    room.finish(null);
    await Promise.all(waits);

    const r1 = db.prepare("SELECT kind, won, margin, smash, perfect FROM mission_log WHERE account = 1 AND ref = 'room:TOUR1'").get();
    const r2 = db.prepare("SELECT kind, won, margin, smash, perfect FROM mission_log WHERE account = 2 AND ref = 'room:TOUR1'").get();
    assert.deepEqual({ ...r1 }, { kind: 'tour', won: 1, margin: 6, smash: 1, perfect: 2 });
    assert.deepEqual({ ...r2 }, { kind: 'tour', won: 0, margin: 6, smash: 1, perfect: 0 });
  }

  // 2. Friend match with normal score records kind='friend' for both players
  {
    const { room, waits } = makeRoom('FRND1', { quick: false });
    room.game.s.score = [15, 11];
    room.finish(null);
    await Promise.all(waits);
    assert.equal(db.prepare("SELECT kind FROM mission_log WHERE account = 1 AND ref = 'room:FRND1'").get().kind, 'friend');
    assert.equal(db.prepare("SELECT kind FROM mission_log WHERE account = 2 AND ref = 'room:FRND1'").get().kind, 'friend');
  }

  // 3. Friend match instant forfeit (total score < 5) must NOT count toward friend3 farming
  {
    const { room, waits } = makeRoom('FRND2', { quick: false });
    room.game.s.score = [2, 1];
    room.game.s.winner = 0;
    room.finish(2);
    await Promise.all(waits);
    assert.equal(db.prepare("SELECT count(*) AS n FROM mission_log WHERE ref = 'room:FRND2'").get().n, 0);
  }

  // 4. Tournament forfeit records winner only (excludes leaver)
  {
    const { room, waits } = makeRoom('TOUR2', { quick: true });
    room.game.s.score = [4, 2];
    room.game.s.winner = 0;
    room.finish(2);
    await Promise.all(waits);
    assert.equal(db.prepare("SELECT won FROM mission_log WHERE account = 1 AND ref = 'room:TOUR2'").get().won, 1);
    assert.equal(db.prepare("SELECT count(*) AS n FROM mission_log WHERE account = 2 AND ref = 'room:TOUR2'").get().n, 0);
  }
});

test('local dev server (lobby/accounts.mjs): profile missions, lesson, result stats, and mission claim parity', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'astra-mission-'));
  const file = path.join(dir, 'accounts.sqlite');
  const accounts = createAccounts(file, { minMatchMs: 0 });
  const server = http.createServer((req, res) => accounts.handle(req, res, new URL(req.url, 'http://localhost')));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const raw = new DatabaseSync(file);
  t.after(async () => { await new Promise(resolve => server.close(resolve)); raw.close(); accounts.close(); await rm(dir, { recursive: true, force: true }); });

  const root = 'http://127.0.0.1:' + server.address().port + '/api/account/';
  const post = async (action, data, cookie = '') => {
    const r = await fetch(root + action, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(data) });
    return { status: r.status, headers: r.headers, body: await r.json() };
  };

  const made = await post('register', { name: 'local_m', password: 'abcdefgh', nickname: '로컬미션' });
  assert.equal(made.status, 201);
  const cookie = made.headers.get('set-cookie').split(';')[0];
  assert.ok(made.body.user.missions);
  const uid = raw.prepare("SELECT id FROM accounts WHERE name = 'local_m'").get().id;

  // Lesson + single match with stats
  assert.equal((await post('lesson', { id: 'local-lesson-1' }, cookie)).status, 200);
  const st = await post('start', { match: '11-22-33-1' }, cookie);
  assert.equal(st.status, 200);
  const res = await post('result', {
    match: '11-22-33-1', rank: 0, won: true, score: [15, 8], doubles: false, token: st.body.token,
    stats: { smash: 15, perfect: 25 }
  }, cookie);
  assert.equal(res.status, 200);

  // Seed 2 more tour games so all daily missions are guaranteed complete
  const now = Date.now();
  for (let i = 0; i < 2; i++) {
    raw.prepare('INSERT OR IGNORE INTO mission_log(account, ref, kind, won, margin, smash, perfect, at) VALUES(?,?,?,?,?,?,?,?)')
      .run(uid, 'tour:l-' + i, 'tour', 1, 7, 15, 25, now);
  }
  const meRes = await (await fetch(root + 'me', { headers: { cookie } })).json();
  assert.ok(meRes.user.missions.ready >= 4);

  const coinsBefore = meRes.user.coins;
  const claimed = await post('mission', { ref: 'all' }, cookie);
  assert.equal(claimed.status, 200);
  assert.ok(claimed.body.gold > 0);
  assert.equal(claimed.body.user.coins, coinsBefore + claimed.body.gold);
  assert.equal(claimed.body.user.missions.ready, 0);
  // Idempotent 409 on re-claim
  assert.equal((await post('mission', { ref: 'all' }, cookie)).status, 409);
});

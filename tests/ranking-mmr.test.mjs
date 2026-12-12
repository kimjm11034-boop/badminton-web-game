// 단식·복식 분리 대회 랭킹 + MMR 매칭 + 서브 시작 시간 동기화 테스트 (2026-12-13)
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  DEFAULT_MMR,
  SEASON_ONE,
  applyMmr,
  softResetMmr,
  replaySplitLadder,
} from '../game/rules/ladder.js';
import { mmrTolerance, buildSeatPlan, pickMatchGroup } from '../server/src/queue.js';
import { Room } from '../server/src/room.js';
import { getLeaderboard } from '../server/src/leaderboard.js';
import worker from '../server/src/index.js';
import { createAccounts } from '../lobby/accounts.mjs';
import { migratedD1 } from './d1-sqlite.mjs';

test('ladder: replaySplitLadder isolates singles & doubles ratings/MMR while combining profile W/L record', () => {
  const now = Date.UTC(2026, 11, 13, 12, 0);
  const events = [
    // 3 big singles wins -> promoted to D조 (rank 1) in singles
    { won: 1, margin: 15, at: now - 5000, doubles: 0 },
    { won: 1, margin: 15, at: now - 4000, doubles: 0 },
    { won: 1, margin: 15, at: now - 3000, doubles: 0 },
    // 1 doubles loss -> stays 초심 in doubles with MMR < 1000
    { won: 0, margin: 10, at: now - 2000, doubles: 1 },
  ];
  const r = replaySplitLadder(events, now);
  // Singles vs doubles are fully independent
  assert.equal(r.singles.rank, 1);
  assert.equal(r.singles.wins, 3);
  assert.equal(r.singles.losses, 0);
  assert.ok(r.singles.mmr > DEFAULT_MMR + 40);

  assert.equal(r.doubles.rank, 0);
  assert.equal(r.doubles.wins, 0);
  assert.equal(r.doubles.losses, 1);
  assert.ok(r.doubles.mmr < DEFAULT_MMR);

  // Representative public tier follows the higher mode (singles D조)
  assert.equal(r.rank, 1);
  // Profile record combines singles + doubles (4 games: 3W 1L, best streak 3)
  assert.equal(r.games, 4);
  assert.equal(r.wins, 3);
  assert.equal(r.losses, 1);
  assert.equal(r.best, 3);
  assert.deepEqual(r.recent, ['l', 'w', 'w', 'w']);

  // Season transition applies 25% soft-reset toward DEFAULT_MMR independently
  const nextSeason = replaySplitLadder(events, SEASON_ONE + 3600000);
  assert.equal(nextSeason.singles.mmr, softResetMmr(r.singles.mmr));
  assert.equal(nextSeason.doubles.mmr, softResetMmr(r.doubles.mmr));
  assert.ok(applyMmr(1000, true, 12) > 1000);
  assert.ok(applyMmr(1000, false, 12) < 1000);
});

test('queue: singles MMR matching prefers tight MMR pairs and expands tolerance over wait time', () => {
  const now = 100000;
  assert.equal(mmrTolerance(0), 120);
  assert.equal(mmrTolerance(6000), 200);
  assert.equal(mmrTolerance(30000), Infinity);

  // Wide gap (1000 vs 1450) does NOT match immediately at t=0
  const a = { account: '1', name: '초보', mmr: 1000, since: now };
  const b = { account: '2', name: '고수', mmr: 1450, since: now };
  assert.equal(pickMatchGroup([a, b], 'singles', now), null);

  // Adding a 1080 player immediately matches 1000 & 1080 (gap 80 <= 120)
  const c = { account: '3', name: '중수', mmr: 1080, since: now };
  const picked = pickMatchGroup([a, b, c], 'singles', now);
  assert.deepEqual(picked.map(p => p.account), ['1', '3']);

  // After 30s wait, wide gap eventually matches (unlimited tolerance)
  const late = pickMatchGroup([a, b], 'singles', now + 31000);
  assert.deepEqual(late.map(p => p.account), ['1', '2']);
});

test('queue: doubles MMR matching clusters 4 players, balances 2v2 teams (p0+p3 vs p1+p2), and falls back after 20s', () => {
  const now = 200000;
  const p1 = { account: '1', name: 'A', mmr: 950, since: now };
  const p2 = { account: '2', name: 'B', mmr: 1020, since: now };
  const p3 = { account: '3', name: 'C', mmr: 1040, since: now };
  const p4 = { account: '4', name: 'D', mmr: 1100, since: now };
  const outlier = { account: '5', name: 'E', mmr: 1900, since: now };

  const group = pickMatchGroup([outlier, p3, p1, p4, p2], 'doubles', now);
  assert.equal(group.length, 4);
  assert.deepEqual(group.map(p => p.account), ['1', '2', '3', '4']);

  // Balanced 2v2 seatPlan: Team A (seats 0,1) = p0 (950) + p3 (1100) = 2050 vs Team B (seats 2,3) = p1 (1020) + p2 (1040) = 2060
  const plan = buildSeatPlan(group, true);
  assert.deepEqual(plan, [
    { key: 'a:1', seat: 0 },
    { key: 'a:4', seat: 1 },
    { key: 'a:2', seat: 2 },
    { key: 'a:3', seat: 3 },
  ]);

  // Partial fallback: 2 players waiting > 20s start with AI filling remaining seats
  const partialEarly = pickMatchGroup([p1, p2], 'doubles', now + 10000);
  assert.equal(partialEarly, null);
  const partialLate = pickMatchGroup([p1, p2], 'doubles', now + 21000);
  assert.equal(partialLate.length, 2);
});

test('leaderboard & room: Room.finish writes doubles flag and separates singles/doubles standings (Worker + local parity)', async t => {
  const { d1, db } = migratedD1();
  db.prepare("INSERT INTO accounts(id, name, salt, verifier, created, nickname) VALUES(1, 's1', 's', 'v', 1, '단식왕')").run();
  db.prepare("INSERT INTO accounts(id, name, salt, verifier, created, nickname) VALUES(2, 's2', 's', 'v', 1, '복식왕')").run();

  const makeRoom = (id, doubles) => {
    const waits = [];
    const ctx = {
      id: { toString: () => id },
      blockConcurrencyWhile: f => f(),
      storage: { get: async () => null, put: async () => {} },
      waitUntil: p => waits.push(p),
    };
    const room = new Room(ctx, { DB: d1 });
    room.cfg = { target: 15, doubles, quick: true, need: doubles ? 4 : 2 };
    room.exists = true;
    room.reportCourt = () => {};
    return { room, waits };
  };

  // Match 1: Singles - 단식왕 beats 복식왕 15:5
  {
    const { room, waits } = makeRoom('S-1', false);
    room.seats.set(0, { ws: null, name: '단식왕', account: 1, rank: 0, guest: false, ready: true, gear: {} });
    room.seats.set(2, { ws: null, name: '복식왕', account: 2, rank: 0, guest: false, ready: true, gear: {} });
    room.game = { s: { score: [15, 5], winner: 0, over: true, lastShot: null } };
    await room.finish(null);
    await Promise.all(waits);
  }

  // Match 2: Doubles - 복식왕 beats 단식왕 15:4
  {
    const { room, waits } = makeRoom('D-1', true);
    room.seats.set(0, { ws: null, name: '단식왕', account: 1, rank: 0, guest: false, ready: true, gear: {} });
    room.seats.set(2, { ws: null, name: '복식왕', account: 2, rank: 0, guest: false, ready: true, gear: {} });
    room.game = { s: { score: [4, 15], winner: 1, over: true, lastShot: null } };
    await room.finish(null);
    await Promise.all(waits);
  }

  // Verify ranking_log doubles flags
  const logRows = db.prepare('SELECT room, account, won, doubles FROM ranking_log ORDER BY room, account').all();
  assert.deepEqual(logRows.map(r => [r.room, r.account, r.won, r.doubles]), [
    ['D-1', 1, 0, 1],
    ['D-1', 2, 1, 1],
    ['S-1', 1, 1, 0],
    ['S-1', 2, 0, 0],
  ]);

  // Worker HTTP endpoint returns distinct leaderboards for ?mode=singles vs ?mode=doubles
  const sRes = await worker.fetch(new Request('http://w/api/ranking/leaderboard?mode=singles'), { DB: d1, ALLOWED_ORIGINS: '' });
  const dRes = await worker.fetch(new Request('http://w/api/ranking/leaderboard?mode=doubles'), { DB: d1, ALLOWED_ORIGINS: '' });
  const sBoard = await sRes.json();
  const dBoard = await dRes.json();
  assert.equal(sBoard.mode, 'singles');
  assert.equal(dBoard.mode, 'doubles');
  assert.equal(sBoard.entries[0].nickname, '단식왕');
  assert.ok(sBoard.entries[0].mmr > DEFAULT_MMR);
  assert.equal(dBoard.entries[0].nickname, '복식왕');
  assert.ok(dBoard.entries[0].mmr > DEFAULT_MMR);

  // Direct helper parity check
  const directDoubles = await getLeaderboard(d1, { mode: 'doubles', viewerAccount: 2 });
  assert.equal(directDoubles.me.pos, 1);
  assert.equal(directDoubles.me.nickname, '복식왕');

  // Local dev server (lobby/accounts.mjs) parity check
  const dir = await mkdtemp(path.join(tmpdir(), 'astra-split-'));
  const file = path.join(dir, 'accounts.sqlite');
  const accounts = createAccounts(file, { minMatchMs: 0 });
  const server = http.createServer((req, res) => accounts.handle(req, res, new URL(req.url, 'http://localhost')));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const raw = new DatabaseSync(file);
  t.after(async () => { await new Promise(resolve => server.close(resolve)); raw.close(); accounts.close(); await rm(dir, { recursive: true, force: true }); });

  const base = 'http://127.0.0.1:' + server.address().port;
  const reg = await fetch(base + '/api/account/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'split_u', password: 'abcdefgh', nickname: '로컬분리' }) });
  const cookie = reg.headers.get('set-cookie').split(';')[0];
  const uid = raw.prepare("SELECT id FROM accounts WHERE name = 'split_u'").get().id;
  raw.prepare('INSERT INTO ranking_log(account, room, won, margin, at, doubles) VALUES(?,?,?,?,?,1)').run(uid, 'loc-d-1', 1, 13, Date.now());

  const locS = await (await fetch(base + '/api/ranking/leaderboard?mode=singles', { headers: { cookie } })).json();
  const locD = await (await fetch(base + '/api/ranking/leaderboard?mode=doubles', { headers: { cookie } })).json();
  assert.equal(locS.total, 0);
  assert.equal(locD.total, 1);
  assert.equal(locD.entries[0].nickname, '로컬분리');
  assert.equal(locD.me.pos, 1);

  const meRes = await (await fetch(base + '/api/account/me', { headers: { cookie } })).json();
  assert.equal(meRes.user.ranking.games, 1);
  assert.equal(meRes.user.ranking.singles.games, 0);
  assert.equal(meRes.user.ranking.doubles.games, 1);
});

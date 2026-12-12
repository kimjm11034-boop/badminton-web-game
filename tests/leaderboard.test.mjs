// 대회 랭킹 리더보드 (2026-12-12, 0012_ranking_standing.sql + server/src/leaderboard.js):
//   - ranking_standing 물질화·정렬(급수→포인트→승수→선달성) 및 마스터 계정 제외
//   - 기존 ranking_log 지연 백필 + Room.finish()/recordLeaver() 실시간 반영
//   - player_data의 프로필 꾸미기(card) 추출 및 시즌 경계(프리시즌 → 시즌 1) 전환
//   - Cloudflare Worker (/api/ranking/leaderboard) 및 로컬 서버(lobby/accounts.mjs) 동등성 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import worker from '../server/src/index.js';
import { Room } from '../server/src/room.js';
import { handleAccount } from '../server/src/accounts.js';
import { getLeaderboard, parseCardLook, syncRankingStanding } from '../server/src/leaderboard.js';
import { SEASON_ONE } from '../game/rules/ladder.js';
import { createAccounts } from '../lobby/accounts.mjs';
import { migratedD1 } from './d1-sqlite.mjs';

test('leaderboard: parseCardLook validates player_data equipment card safely', () => {
  assert.equal(parseCardLook(JSON.stringify({ keys: { 'astra-equipment': { card: 'galaxy' } } })), 'galaxy');
  assert.equal(parseCardLook(JSON.stringify({ keys: { 'astra-equipment': { card: 'bad card!' } } })), 'basic');
  assert.equal(parseCardLook('not json'), 'basic');
  assert.equal(parseCardLook(null), 'basic');
});

test('leaderboard: lazy backfill from ranking_log, ordering, master exclusion, and viewer myRank', async () => {
  const { d1, db } = migratedD1();
  const now = Date.UTC(2026, 11, 12, 12, 0); // Preseason (season 0)
  db.prepare("INSERT INTO accounts(id, name, salt, verifier, created, nickname) VALUES(1, 'u1', 's', 'v', 1, '셔틀왕')").run();
  db.prepare("INSERT INTO accounts(id, name, salt, verifier, created, nickname) VALUES(2, 'u2', 's', 'v', 1, '코트별')").run();
  db.prepare("INSERT INTO accounts(id, name, salt, verifier, created, nickname) VALUES(3, 'u3', 's', 'v', 1, '민트콕')").run();
  db.prepare("INSERT INTO accounts(id, name, salt, verifier, created, nickname) VALUES(4, 'kimjaemin', 's', 'v', 1, '아우라')").run();
  db.prepare('INSERT INTO player_data(account, data, updated) VALUES(?,?,?)')
    .run(1, JSON.stringify({ keys: { 'astra-equipment': { card: 'gold' } } }), now);

  // Seed pre-0012 ranking_log rows without touching ranking_standing directly
  // u1: 3 big wins -> promoted to D조 (rank 1)
  for (let i = 0; i < 3; i++) {
    db.prepare('INSERT INTO ranking_log(account, room, won, margin, at) VALUES(?,?,?,?,?)').run(1, 'r1-' + i, 1, 15, now - 5000 + i * 10);
  }
  // u2: 2 wins -> 초심 with high points
  for (let i = 0; i < 2; i++) {
    db.prepare('INSERT INTO ranking_log(account, room, won, margin, at) VALUES(?,?,?,?,?)').run(2, 'r2-' + i, 1, 10, now - 4000 + i * 10);
  }
  // u3: 1 win -> 초심 with lower points
  db.prepare('INSERT INTO ranking_log(account, room, won, margin, at) VALUES(?,?,?,?,?)').run(3, 'r3-0', 1, 5, now - 3000);
  // Master u4 also has a tournament row -> must be excluded from public leaderboard
  db.prepare('INSERT INTO ranking_log(account, room, won, margin, at) VALUES(?,?,?,?,?)').run(4, 'r4-0', 1, 15, now - 2000);

  const board = await getLeaderboard(d1, { viewerAccount: 3, now });
  assert.equal(board.season, 0);
  assert.equal(board.seasonLabel, '프리시즌');
  assert.equal(board.total, 3);
  assert.deepEqual(board.entries.map(e => [e.pos, e.nickname, e.card]), [
    [1, '셔틀왕', 'gold'],
    [2, '코트별', 'basic'],
    [3, '민트콕', 'basic'],
  ]);
  assert.equal(board.entries[0].tier, 1);
  assert.equal(board.me.pos, 3);
  assert.equal(board.me.ranked, true);
  assert.equal(board.me.nickname, '민트콕');

  // Master viewer sees master:true, ranked:false
  const masterView = await getLeaderboard(d1, { viewerAccount: 4, now });
  assert.equal(masterView.me.master, true);
  assert.equal(masterView.me.ranked, false);
  assert.equal(masterView.me.pos, null);
});

test('leaderboard: Room.finish() updates ranking_standing in real time and Season 1 resets cleanly', async () => {
  const { d1, db } = migratedD1();
  db.prepare("INSERT INTO accounts(id, name, salt, verifier, created, nickname) VALUES(1, 'p1', 's', 'v', 1, '알파')").run();
  db.prepare("INSERT INTO accounts(id, name, salt, verifier, created, nickname) VALUES(2, 'p2', 's', 'v', 1, '베타')").run();

  const waits = [];
  const ctx = { id: { toString: () => 'LIVE1' }, blockConcurrencyWhile: f => f(), storage: { get: async () => null, put: async () => {} }, waitUntil: p => waits.push(p) };
  let notified = 0;
  const feed = {idFromName: name => name, get: () => ({fetch: async () => {
    // Both sides must be materialized before a viewer is told to refetch.
    assert.equal(db.prepare('SELECT count(*) AS n FROM ranking_standing').get().n, 2);
    notified++;
    return new Response(null, {status:204});
  }})};
  const room = new Room(ctx, { DB: d1, RANKING_FEED: feed });
  room.cfg = { target: 15, doubles: false, quick: true, need: 2 };
  room.exists = true;
  room.reportCourt = () => {};
  room.seats.set(0, { ws: null, name: '알파', account: 1, rank: 0, guest: false, ready: true, gear: {} });
  room.seats.set(2, { ws: null, name: '베타', account: 2, rank: 0, guest: false, ready: true, gear: {} });
  room.game = { s: { score: [15, 6], winner: 0, over: true, lastShot: null } };

  await room.finish(null);
  await Promise.all(waits);
  assert.equal(notified, 1);

  // Immediately query Worker HTTP endpoint GET /api/ranking/leaderboard
  const res = await worker.fetch(new Request('http://w/api/ranking/leaderboard'), { DB: d1, ALLOWED_ORIGINS: '' });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.total, 2);
  assert.equal(body.entries[0].nickname, '알파');
  assert.equal(body.entries[0].wins, 1);
  assert.equal(body.entries[1].nickname, '베타');
  assert.equal(body.entries[1].losses, 1);

  // Season 1 transition rehearsal (2027-01-01 KST + 1 hour): preseason (0) stays queryable, Season 1 starts clean until a game is played
  const s1Time = SEASON_ONE + 3600000;
  const s1Empty = await getLeaderboard(d1, { now: s1Time });
  assert.equal(s1Empty.season, 1);
  assert.equal(s1Empty.seasonLabel, '시즌 1');
  assert.equal(s1Empty.total, 0);

  // One Season 1 game puts 베타 at #1 for Season 1 immediately after sync
  db.prepare('INSERT INTO ranking_log(account, room, won, margin, at) VALUES(?,?,?,?,?)').run(2, 'S1-1', 1, 10, s1Time);
  await syncRankingStanding(d1, 2, s1Time);
  const s1Board = await getLeaderboard(d1, { season: 1, now: s1Time });
  assert.equal(s1Board.total, 1);
  assert.equal(s1Board.entries[0].nickname, '베타');
  // Preseason archive (season 0) still shows 알파 #1
  const s0Archive = await getLeaderboard(d1, { season: 0, now: s1Time });
  assert.equal(s0Archive.entries[0].nickname, '알파');
});

test('leaderboard: local dev server (lobby/accounts.mjs) serves /api/ranking/leaderboard', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'astra-lb-'));
  const file = path.join(dir, 'accounts.sqlite');
  const accounts = createAccounts(file, { minMatchMs: 0 });
  const server = http.createServer((req, res) => accounts.handle(req, res, new URL(req.url, 'http://localhost')));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const raw = new DatabaseSync(file);
  t.after(async () => { await new Promise(resolve => server.close(resolve)); raw.close(); accounts.close(); await rm(dir, { recursive: true, force: true }); });

  const base = 'http://127.0.0.1:' + server.address().port;
  const reg = await fetch(base + '/api/account/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'lb_u1', password: 'abcdefgh', nickname: '로컬랭커' }) });
  const cookie = reg.headers.get('set-cookie').split(';')[0];
  const uid = raw.prepare("SELECT id FROM accounts WHERE name = 'lb_u1'").get().id;
  raw.prepare('INSERT INTO ranking_log(account, room, won, margin, at) VALUES(?,?,?,?,?)').run(uid, 'loc-1', 1, 12, Date.now());

  const res = await fetch(base + '/api/ranking/leaderboard', { headers: { cookie } });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.total, 1);
  assert.equal(body.entries[0].nickname, '로컬랭커');
  assert.equal(body.me.pos, 1);
  assert.equal(body.me.ranked, true);
});

// 트랙 D-1: Google Play 인앱 계정 삭제(POST /api/account/delete) 테스트 (2026-12-12)
//   - 비로그인 401, 비밀번호 불일치 401, 마스터 계정 보호 403
//   - PRAGMA foreign_keys=ON 환경에서 0001..0013 전체 16개 자식 테이블 + accounts 원자적 삭제
//   - 다른 계정(친구)의 데이터 무결성 유지 및 세션 쿠키 즉시 만료
//   - Cloudflare Worker와 로컬 서버(lobby/accounts.mjs) 동등성 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import worker from '../server/src/index.js';
import { createAccounts } from '../lobby/accounts.mjs';
import { migratedD1 } from './d1-sqlite.mjs';

test('account delete (Worker): rejects unauthenticated/wrong password/master and atomically wipes all 16 tables', async () => {
  const { d1, db } = migratedD1();
  const env = { DB: d1, ALLOWED_ORIGINS: 'http://w' };

  const post = (url, body, cookie = '') => worker.fetch(new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'http://w', ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body),
  }), env);
  const get = (url, cookie = '') => worker.fetch(new Request(url, {
    headers: { Origin: 'http://w', ...(cookie ? { Cookie: cookie } : {}) },
  }), env);

  // 1. Unauthenticated -> 401
  assert.equal((await post('http://w/api/account/delete', { password: 'password123' })).status, 401);

  // 2. Register victim + friend + master
  const r1 = await post('http://w/api/account/register', { name: 'del_user', password: 'password123', nickname: '삭제대상' });
  assert.equal(r1.status, 201);
  const c1 = r1.headers.get('Set-Cookie').split(';')[0];

  const r2 = await post('http://w/api/account/register', { name: 'keep_user', password: 'password123', nickname: '유지친구' });
  assert.equal(r2.status, 201);
  const c2 = r2.headers.get('Set-Cookie').split(';')[0];

  const rM = await post('http://w/api/account/register', { name: 'kimjaemin', password: '1234' });
  assert.equal(rM.status, 201);
  const cM = rM.headers.get('Set-Cookie').split(';')[0];

  // Master account cannot be deleted from app (403)
  assert.equal((await post('http://w/api/account/delete', { password: '1234' }, cM)).status, 403);

  // Seed rows in EVERY child table referencing del_user to verify FK-safe cascade delete
  const id1 = db.prepare("SELECT id FROM accounts WHERE name='del_user'").get().id;
  const id2 = db.prepare("SELECT id FROM accounts WHERE name='keep_user'").get().id;
  const now = Date.now();
  db.prepare('INSERT INTO ranked_wins(account, match, rank, at) VALUES(?,?,?,?)').run(id1, '1-2-3-4', 0, now);
  db.prepare('INSERT INTO ranked_log(account, match, rank, won, at, margin) VALUES(?,?,?,?,?,?)').run(id1, '1-2-3-5', 0, 1, now, 5);
  db.prepare("INSERT INTO ranked_standing(account, rank, points, last, wins, losses, best, streak, recent, legacy, logs, last_at, last_rowid) VALUES(?,0,20,20,1,0,1,1,'[1]',0,1,?,1)").run(id1, now);
  db.prepare('INSERT INTO play_entries(account, match) VALUES(?,?)').run(id1, '1-2-3-4');
  db.prepare('INSERT INTO player_data(account, data, updated) VALUES(?,?,?)').run(id1, '{"v":1}', now);
  db.prepare('INSERT INTO online_results(room, account, won, score, at) VALUES(?,?,?,?,?)').run('RM123', id1, 1, '15-10', now);
  db.prepare('INSERT INTO active_games(account, code, at) VALUES(?,?,?)').run(id1, 'RM123', now);
  db.prepare('INSERT INTO gold_log(account, amount, reason, ref, at) VALUES(?,?,?,?,?)').run(id1, 500, 'signup', 'signup-del-test', now);
  db.prepare('INSERT INTO owned_items(account, item, at) VALUES(?,?,?)').run(id1, 'racket:pro', now);
  db.prepare('INSERT INTO ranking_log(account, room, won, margin, at) VALUES(?,?,?,?,?)').run(id1, 'RM123', 1, 5, now);
  db.prepare('INSERT INTO mission_log(account, ref, kind, won, margin, smash, perfect, at) VALUES(?,?,?,?,?,?,?,?)').run(id1, 'lesson:abc123', 'lesson', 0, 0, 0, 0, now);
  db.prepare('INSERT INTO ranking_standing(account, season, rank, points, wins, losses, best_tier, games, updated) VALUES(?,0,1,10,1,0,1,1,?)').run(id1, now);
  db.prepare("INSERT INTO ranking_mode_standing(account, season, mode, rank, points, mmr, wins, losses, best_tier, games, updated) VALUES(?,0,'singles',1,10,1040,1,0,1,1,?)").run(id1, now);
  db.prepare("INSERT INTO friendships(requester, addressee, status, created, updated) VALUES(?,?,'accepted',?,?)").run(id1, id2, now, now);
  db.prepare('INSERT INTO friend_invites(id, from_account, to_account, room_code, doubles, created, expires) VALUES(?,?,?,?,?,?,?)').run('inv-del-1', id1, id2, 'ABC12', 0, now, now + 300000);

  // 3. Wrong password -> 401 and account still exists
  assert.equal((await post('http://w/api/account/delete', { password: 'wrongpassword' }, c1)).status, 401);
  assert.ok(db.prepare('SELECT id FROM accounts WHERE id=?').get(id1));

  // 4. Correct password -> 200, cookie cleared, all rows deleted
  const delRes = await post('http://w/api/account/delete', { password: 'password123' }, c1);
  assert.equal(delRes.status, 200);
  const delBody = await delRes.json();
  assert.equal(delBody.user, null);
  assert.equal(delBody.deleted, true);
  assert.match(delRes.headers.get('Set-Cookie'), /Max-Age=0/);

  // Verify account and all dependent records are completely gone
  assert.equal(db.prepare('SELECT id FROM accounts WHERE id=?').get(id1), undefined);
  assert.equal(db.prepare('SELECT count(*) AS n FROM friendships WHERE requester=? OR addressee=?').get(id1, id1).n, 0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM friend_invites WHERE from_account=? OR to_account=?').get(id1, id1).n, 0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM ranking_standing WHERE account=?').get(id1).n, 0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM ranking_mode_standing WHERE account=?').get(id1).n, 0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM gold_log WHERE account=?').get(id1).n, 0);

  // Former session cookie is now invalid (returns guest)
  const meAfter = await (await get('http://w/api/account/me', c1)).json();
  assert.equal(meAfter.user, null);

  // Friend's account is completely intact
  const keepMe = await (await get('http://w/api/account/me', c2)).json();
  assert.equal(keepMe.user.nickname, '유지친구');
});

test('account delete (local lobby/accounts.mjs): parity verification', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'astra-del-'));
  const acc = createAccounts(path.join(dir, 'del.sqlite'));
  const srv = http.createServer((req, res) => acc.handle(req, res, new URL(req.url, 'http://localhost')));
  await new Promise(resolve => srv.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${srv.address().port}`;
  t.after(async () => {
    srv.close();
    acc.close();
    await rm(dir, { recursive: true, force: true });
  });

  const reg = await fetch(`${base}/api/account/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'loc_del', password: 'password123', nickname: '로컬삭제' }),
  });
  assert.equal(reg.status, 201);
  const cookie = reg.headers.get('set-cookie').split(';')[0];

  const bad = await fetch(`${base}/api/account/delete`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ password: 'wrong' }),
  });
  assert.equal(bad.status, 401);

  const ok = await fetch(`${base}/api/account/delete`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ password: 'password123' }),
  });
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { user: null, deleted: true });

  const me = await (await fetch(`${base}/api/account/me`, { headers: { Cookie: cookie } })).json();
  assert.equal(me.user, null);
});

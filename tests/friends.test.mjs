// 친구 관계 및 1클릭 크로스채널 대전 초대 테스트 (2026-12-12, Track F-3):
//   - server/migrations/0013_friends.sql + server/src/friends.js 핵심 로직
//   - 검색(로그인 ID 비노출·관계 상태), 요청/중복/자동수락, 수락/거절/삭제, 100명 상한
//   - 5분 TTL 대전 초대(비친구 403 차단, 재초대 교체, 만료 정리, 수락/거절 dismiss)
//   - Cloudflare Worker (/api/friends*) 및 로컬 서버(lobby/accounts.mjs) HTTP 동등성 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import worker from '../server/src/index.js';
import {
  searchUsers, listFriends, requestFriend, respondFriend, removeFriend, sendInvite, dismissInvite,
  MAX_FRIENDS, INVITE_TTL_MS,
} from '../server/src/friends.js';
import { createAccounts } from '../lobby/accounts.mjs';
import { migratedD1 } from './d1-sqlite.mjs';

function seedAccount(db, id, name, nickname = null) {
  db.prepare('INSERT INTO accounts(id, name, salt, verifier, created, nickname) VALUES(?,?,?,?,?,?)')
    .run(id, name, 's', 'v', 1, nickname);
}

test('friends: search, request, reciprocal auto-accept, respond, remove, and privacy', async () => {
  const { d1, db } = migratedD1();
  const now = Date.UTC(2026, 11, 12, 12, 0);
  seedAccount(db, 1, 'login_alpha', '셔틀알파');
  seedAccount(db, 2, 'login_beta', '셔틀베타');
  seedAccount(db, 3, 'login_gamma', '민트감마');
  seedAccount(db, 4, 'kimjaemin', null); // master -> displayName is 아우라
  db.prepare('INSERT INTO ranking_standing(account, season, rank, points, wins, losses, best_tier, games, updated) VALUES(?,0,3,45,6,2,3,8,?)')
    .run(2, now);

  // Search by nickname finds 셔틀베타 (excludes self 셔틀알파), does NOT leak login_beta
  const s1 = await searchUsers(d1, 1, '셔틀', now);
  assert.equal(s1.users.length, 1);
  assert.equal(s1.users[0].account, 2);
  assert.equal(s1.users[0].nickname, '셔틀베타');
  assert.equal(s1.users[0].tier, 3);
  assert.equal(s1.users[0].relation, 'none');
  assert.equal('name' in s1.users[0], false);

  // Searching raw login ID of a user who has a nickname does NOT match
  const sLeak = await searchUsers(d1, 1, 'login_beta', now);
  assert.equal(sLeak.users.length, 0);

  // Self request rejected (400)
  await assert.rejects(() => requestFriend(d1, 1, { account: 1 }, now), e => e.status === 400);

  // 1 -> 2 friend request
  const r1 = await requestFriend(d1, 1, { account: 2 }, now);
  assert.equal(r1.status, 'pending');

  // Duplicate request rejected (409)
  await assert.rejects(() => requestFriend(d1, 1, { account: 2 }, now), e => e.status === 409);

  // Check lists from both sides
  const list1 = await listFriends(d1, 1, now);
  assert.equal(list1.outgoing.length, 1);
  assert.equal(list1.outgoing[0].nickname, '셔틀베타');
  const list2 = await listFriends(d1, 2, now);
  assert.equal(list2.incoming.length, 1);
  assert.equal(list2.counts.alerts, 1);

  // Reciprocal request 2 -> 1 auto-accepts immediately!
  const r2 = await requestFriend(d1, 2, { account: 1 }, now + 1000);
  assert.equal(r2.status, 'accepted');

  const afterAccept = await listFriends(d1, 1, now + 1000);
  assert.equal(afterAccept.friends.length, 1);
  assert.equal(afterAccept.friends[0].nickname, '셔틀베타');
  assert.equal(afterAccept.friends[0].tier, 3);
  assert.equal(afterAccept.outgoing.length, 0);

  // 3 -> 1 request, then 1 declines
  await requestFriend(d1, 3, { nickname: '셔틀알파' }, now + 2000);
  const dec = await respondFriend(d1, 1, 3, false, now + 2500);
  assert.equal(dec.status, 'declined');
  assert.equal((await listFriends(d1, 1, now + 2500)).incoming.length, 0);

  // Remove friend 1 <-> 2
  const rem = await removeFriend(d1, 1, 2);
  assert.equal(rem.removed, true);
  assert.equal((await listFriends(d1, 1, now + 3000)).friends.length, 0);
  assert.equal((await listFriends(d1, 2, now + 3000)).friends.length, 0);
});

test('friends: 5-minute TTL match invite blocks non-friends, deduplicates, expires, and dismisses', async () => {
  const { d1, db } = migratedD1();
  const now = Date.UTC(2026, 11, 12, 12, 0);
  seedAccount(db, 1, 'p1', '민턴원');
  seedAccount(db, 2, 'p2', '민턴투');
  seedAccount(db, 3, 'p3', '민턴삼');

  // Non-friend invite is blocked (403)
  await assert.rejects(() => sendInvite(d1, 1, 2, { code: 'AB12C', doubles: false }, now), e => e.status === 403);

  // Become friends (1 -> 2, 2 accepts)
  await requestFriend(d1, 1, { account: 2 }, now);
  await respondFriend(d1, 2, 1, true, now + 100);

  // Invalid room code rejected (400)
  await assert.rejects(() => sendInvite(d1, 1, 2, { code: 'BAD', doubles: false }, now + 200), e => e.status === 400);

  // Valid singles invite
  const inv1 = await sendInvite(d1, 1, 2, { code: 'ab12c', doubles: false }, now + 300);
  assert.equal(inv1.code, 'AB12C');
  assert.equal(inv1.doubles, false);
  assert.equal(inv1.expires, now + 300 + INVITE_TTL_MS);

  // Re-inviting same friend replaces old invite with new doubles room code (deduplicated)
  const inv2 = await sendInvite(d1, 1, 2, { code: 'XY98Z', doubles: true }, now + 500);
  const bList = await listFriends(d1, 2, now + 1000);
  assert.equal(bList.invites.length, 1);
  assert.equal(bList.invites[0].id, inv2.id);
  assert.equal(bList.invites[0].code, 'XY98Z');
  assert.equal(bList.invites[0].doubles, true);
  assert.equal(bList.counts.alerts, 1);

  // Dismiss cleans up invite
  await dismissInvite(d1, 2, inv2.id);
  assert.equal((await listFriends(d1, 2, now + 1500)).invites.length, 0);

  // Expiration after INVITE_TTL_MS
  await sendInvite(d1, 1, 2, { code: 'TTL99', doubles: false }, now + 2000);
  assert.equal((await listFriends(d1, 2, now + 2000 + INVITE_TTL_MS - 1)).invites.length, 1);
  assert.equal((await listFriends(d1, 2, now + 2000 + INVITE_TTL_MS + 1)).invites.length, 0);
});

test('friends: enforces MAX_FRIENDS (100) cap', async () => {
  const { d1, db } = migratedD1();
  const now = Date.UTC(2026, 11, 12, 12, 0);
  seedAccount(db, 1, 'cap_me', '상한나');
  for (let i = 2; i <= MAX_FRIENDS + 2; i++) {
    seedAccount(db, i, 'cap_u' + i, '친구' + i);
  }
  for (let i = 2; i <= MAX_FRIENDS + 1; i++) {
    db.prepare("INSERT INTO friendships(requester, addressee, status, created, updated) VALUES(?, ?, 'accepted', ?, ?)")
      .run(1, i, now, now);
  }
  await assert.rejects(() => requestFriend(d1, 1, { account: MAX_FRIENDS + 2 }, now), e => e.status === 409);
});

test('friends: Cloudflare Worker HTTP & local lobby/accounts.mjs parity', async t => {
  const { d1 } = migratedD1();
  const env = { DB: d1, ALLOWED_ORIGINS: 'http://w' };

  const post = (url, body, cookie = '') => worker.fetch(new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'http://w', ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body),
  }), env);
  const get = (url, cookie = '') => worker.fetch(new Request(url, {
    headers: { Origin: 'http://w', ...(cookie ? { Cookie: cookie } : {}) },
  }), env);

  // Unauthenticated GET /api/friends -> 401
  assert.equal((await get('http://w/api/friends')).status, 401);

  // Register two accounts on Worker
  const rA = await post('http://w/api/account/register', { name: 'w_alice', password: 'password123', nickname: '워커앨리스' });
  assert.equal(rA.status, 201);
  const cookieA = rA.headers.get('Set-Cookie').split(';')[0];

  const rB = await post('http://w/api/account/register', { name: 'w_bob', password: 'password123', nickname: '워커밥' });
  assert.equal(rB.status, 201);
  const cookieB = rB.headers.get('Set-Cookie').split(';')[0];

  // Cross-site blocked (403)
  const csrf = await worker.fetch(new Request('http://w/api/friends', {
    headers: { Cookie: cookieA, 'Sec-Fetch-Site': 'cross-site' },
  }), env);
  assert.equal(csrf.status, 403);

  // Search -> Request -> Accept -> Invite -> List -> Dismiss
  const search = await (await get('http://w/api/friends/search?q=' + encodeURIComponent('워커밥'), cookieA)).json();
  assert.equal(search.users.length, 1);
  const bobId = search.users[0].account;

  assert.equal((await post('http://w/api/friends/request', { account: bobId }, cookieA)).status, 200);
  const bIncoming = await (await get('http://w/api/friends', cookieB)).json();
  assert.equal(bIncoming.incoming.length, 1);
  const aliceId = bIncoming.incoming[0].account;

  assert.equal((await post('http://w/api/friends/respond', { account: aliceId, accept: true }, cookieB)).status, 200);
  const invRes = await post('http://w/api/friends/invite', { account: bobId, code: 'WK777', doubles: true }, cookieA);
  assert.equal(invRes.status, 200);
  const inv = await invRes.json();

  const bAfterInv = await (await get('http://w/api/friends', cookieB)).json();
  assert.equal(bAfterInv.invites.length, 1);
  assert.equal(bAfterInv.invites[0].code, 'WK777');
  assert.equal(bAfterInv.invites[0].doubles, true);

  assert.equal((await post('http://w/api/friends/invite/dismiss', { id: inv.id }, cookieB)).status, 200);
  assert.equal((await (await get('http://w/api/friends', cookieB)).json()).invites.length, 0);

  // Local dev server (lobby/accounts.mjs) parity check
  const dir = await mkdtemp(path.join(tmpdir(), 'astra-fr-'));
  const acc = createAccounts(path.join(dir, 'friends.sqlite'));
  const srv = http.createServer((req, res) => acc.handle(req, res, new URL(req.url, 'http://localhost')));
  await new Promise(resolve => srv.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${srv.address().port}`;
  t.after(async () => {
    srv.close();
    acc.close();
    await rm(dir, { recursive: true, force: true });
  });

  const reg1 = await fetch(`${base}/api/account/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'loc_u1', password: 'password123', nickname: '로컬하나' }),
  });
  const c1 = reg1.headers.get('set-cookie').split(';')[0];
  const reg2 = await fetch(`${base}/api/account/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'loc_u2', password: 'password123', nickname: '로컬둘' }),
  });
  const c2 = reg2.headers.get('set-cookie').split(';')[0];

  const ls = await (await fetch(`${base}/api/friends/search?q=${encodeURIComponent('로컬둘')}`, { headers: { Cookie: c1 } })).json();
  assert.equal(ls.users.length, 1);
  await fetch(`${base}/api/friends/request`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: c1 },
    body: JSON.stringify({ account: ls.users[0].account }),
  });
  const l2 = await (await fetch(`${base}/api/friends`, { headers: { Cookie: c2 } })).json();
  assert.equal(l2.incoming.length, 1);
  assert.equal(l2.incoming[0].nickname, '로컬하나');
});

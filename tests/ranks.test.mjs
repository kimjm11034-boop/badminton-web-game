import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createAccounts } from '../lobby/accounts.mjs';
import { tiers, PROMOTE_POINTS, promotionMatch, selectable, replay, applyResult, pointsFor, DEMOTE_TO } from '../game/rules/ranks.js';
import { createMatch, defaults } from '../game/rules/simulation.js';

test('points by score margin: bigger wins move further, 100 points promote, records before still count (user 12-04)', () => {
  assert.equal(pointsFor(true, 2), 13); assert.equal(pointsFor(true, 20), 40); assert.equal(pointsFor(true, 0), 12);
  assert.ok(Math.abs(pointsFor(false, 2) + 7.4) < 1e-9); assert.equal(pointsFor(false, 21), -30);
  assert.ok(pointsFor(true, 15) > pointsFor(true, 3) && pointsFor(false, 15) < pointsFor(false, 3));
  // ten old-style wins (no margin) still promote, as before
  const ten = replay(Array.from({ length: 10 }, () => ({ rank: 0, won: true })));
  assert.equal(ten.rank, 1); assert.equal(ten.points, 0);
  // three big wins promote; the extra carries over (max 30)
  const fast = replay([0, 0, 0].map(() => ({ rank: 0, won: true, margin: 20 })));
  assert.equal(fast.rank, 1); assert.equal(fast.points, 20);
  assert.equal(replay(tiers.flatMap((_, r) => Array.from({ length: 6 }, () => ({ rank: r, won: true, margin: 21 })))).rank, tiers.length - 1);
});

test('signed-in wins are stored on the account and shown as the tier after the name', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'minton-rank-'));
  const accounts = createAccounts(path.join(dir, 'accounts.sqlite'), { minMatchMs: 0 });
  const server = http.createServer((req, res) => accounts.handle(req, res, new URL(req.url, 'http://localhost')));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); accounts.close(); await rm(dir, { recursive: true, force: true }); });
  const root = 'http://127.0.0.1:' + server.address().port + '/api/account/';
  const post = (action, data, cookie = '') => fetch(root + action, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(data) });
  const finish = async (data, cookie) => {
    const { token } = await (await post('start', { match: data.match }, cookie)).json();
    return (await post('result', { ...data, token }, cookie)).json();
  };

  assert.equal((await post('result', { match: '9-9-9-9', rank: 0, won: true, score: [15, 5] })).status, 401);
  const created = await post('register', { name: '승급러', password: 'test-password-123' });
  const cookie = created.headers.get('set-cookie').split(';')[0];
  const st = u => ({ rank: u.standing.rank, points: u.standing.points });
  assert.deepEqual(st((await created.json()).user), { rank: 0, points: 0 });

  let user;
  for (let i = 0; i < 4; i++) user = (await finish({ match: '1-2-3-' + i, rank: 0, won: true, score: [15, 5] }, cookie)).user;
  assert.deepEqual(st(user), { rank: 1, points: 0 });
  assert.equal(tiers[user.standing.rank].name, 'D조');

  // Replays of a match and results at another tier do not count; the score margin sets the points.
  user = (await finish({ match: '1-2-3-0', rank: 1, won: true, score: [15, 5] }, cookie)).user;
  assert.deepEqual(st(user), { rank: 1, points: 0 });
  user = (await finish({ match: '1-2-3-10', rank: 1, won: true, score: [15, 5] }, cookie)).user;
  assert.deepEqual(st(user), { rank: 1, points: 25 });
  user = (await finish({ match: '1-2-3-10', rank: 1, won: true, score: [15, 5] }, cookie)).user;
  assert.equal(user.standing.points, 25);
  user = (await finish({ match: '2-2-2-1', rank: 1, won: false, score: [10, 15] }, cookie)).user;
  assert.equal(user.standing.points, 14);
  assert.deepEqual(user.record, { wins: 5, losses: 1, best: 5, recent: ['l', 'w', 'w', 'w', 'w'] });
  user = (await finish({ match: '2-2-2-2', rank: 5, won: true, score: [21, 1] }, cookie)).user;
  assert.deepEqual(st(user), { rank: 1, points: 14 });
  assert.equal((await post('result', { match: 'bad id', rank: 1, won: true, score: [15, 5] }, cookie)).status, 400);

  const me = await (await fetch(root + 'me', { headers: { cookie } })).json();
  assert.deepEqual(st(me.user), { rank: 1, points: 14 });
});

test('losses take points by margin; below 0 drops a tier (landing at 60); 초심 stays at 0; 승급전 near 100 (user 12-04)', () => {
  let s = { rank: 2, points: 20 };
  s = applyResult(s, 2, false, 3); assert.ok(Math.abs(s.points - 11.4) < 1e-9);
  s = applyResult(s, 2, false, 15); assert.equal(s.rank, 1); assert.equal(s.points, DEMOTE_TO);
  assert.equal(applyResult({ rank: 1, points: 50 }, 0, false, 21).points, 50, 'another tier does not count');
  assert.deepEqual(applyResult({ rank: 0, points: 5 }, 0, false, 21), { rank: 0, points: 0, last: -30 });
  assert.equal(promotionMatch({ rank: 2, points: 88 }), true); assert.equal(promotionMatch({ rank: 2, points: 87 }), false);
  assert.equal(promotionMatch({ rank: tiers.length - 1, points: 99 }), false);
  assert.equal(PROMOTE_POINTS, 100);
});

test('ranked play allows own tier and below; AI practice allows every tier', () => {
  const c = { rank: 2, wins: 4 };   // C조
  assert.deepEqual(tiers.map((_, i) => selectable(i, c)), [true, true, true, false, false, false, false, false]);
  assert.ok(tiers.every((_, i) => selectable(i, { rank: 0, wins: 0 }, true)));
});

test('AI practice at chosen partner / opponent tiers keeps score but never a rank', () => {
  const game = createMatch({ ...defaults, target: 11 }, () => .1, true);
  game.start(7, 2);
  assert.equal(game.s.rank, null);
  game.swing('fore', [{x:0,y:0,t:0},{x:0,y:-60,t:80}], .08);
  for (let i = 0; i < 2400 && game.s.phase !== 'point'; i++) game.tick(1 / 120);
  assert.equal(game.s.score[0] + game.s.score[1], 1);
});

test('AI practice opponents play sharper than the same tier in a ranked game', async () => {
  const { practiceSkill } = await import('../game/rules/ranks.js');
  for (const t of tiers) {
    const p = practiceSkill(t);
    assert.ok(p.speed > t.speed && p.reaction < t.reaction && p.miss < t.miss && p.attack >= t.attack && p.placement >= t.placement, t.name);
  }
  const ranked = createMatch({ ...defaults }, () => .5, false), drill = createMatch({ ...defaults }, () => .5, true);
  ranked.start(3); drill.start(3);
  assert.equal(ranked.s.aiSkill.speed, tiers[3].speed);
  assert.ok(drill.s.aiSkill.speed > tiers[3].speed && drill.s.aiSkill.miss < tiers[3].miss);
});

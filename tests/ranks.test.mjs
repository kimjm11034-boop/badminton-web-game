import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createAccounts } from '../lobby/accounts.mjs';
import { standing, tiers, winsToPromote, promotionMatch, selectable } from '../game/rules/ranks.js';
import { createMatch, defaults } from '../game/rules/simulation.js';

test('standing promotes after ten wins per tier and stops at 국가대표', () => {
  assert.deepEqual(standing([]), { rank: 0, wins: 0 });
  assert.deepEqual(standing([10, 3]), { rank: 1, wins: 3 });
  assert.equal(tiers[standing([10, 10, 10, 10]).rank].name, 'A조');
  assert.deepEqual(standing(tiers.map(() => 12)), { rank: tiers.length - 1, wins: winsToPromote });
});

test('signed-in wins are stored on the account and shown as the tier after the name', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'minton-rank-'));
  const accounts = createAccounts(path.join(dir, 'accounts.sqlite'));
  const server = http.createServer((req, res) => accounts.handle(req, res, new URL(req.url, 'http://localhost')));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); accounts.close(); await rm(dir, { recursive: true, force: true }); });
  const root = 'http://127.0.0.1:' + server.address().port + '/api/account/';
  const post = (action, data, cookie = '') => fetch(root + action, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(data) });

  assert.equal((await post('result', { match: '9-9-9-9', rank: 0, won: true })).status, 401);
  const created = await post('register', { name: '승급러', password: 'test-password-123' });
  const cookie = created.headers.get('set-cookie').split(';')[0];
  assert.deepEqual((await created.json()).user.standing, { rank: 0, wins: 0, streak: 0 });

  let user;
  for (let i = 0; i < winsToPromote; i++) user = (await (await post('result', { match: '1-2-3-' + i, rank: 0, won: true }, cookie)).json()).user;
  assert.deepEqual(user.standing, { rank: 1, wins: 0, streak: 0 });
  assert.equal(tiers[user.standing.rank].name, 'D조');

  // Replays of a match, losses, and wins at another tier do not count.
  user = (await (await post('result', { match: '1-2-3-0', rank: 1, won: true }, cookie)).json()).user;
  assert.deepEqual(user.standing, { rank: 1, wins: 0, streak: 0 });
  user = (await (await post('result', { match: '1-2-3-10', rank: 1, won: true }, cookie)).json()).user;
  assert.deepEqual(user.standing, { rank: 1, wins: 1, streak: 0 });
  user = (await (await post('result', { match: '1-2-3-10', rank: 1, won: true }, cookie)).json()).user;
  assert.equal(user.standing.wins, 1);
  user = (await (await post('result', { match: '2-2-2-1', rank: 1, won: false }, cookie)).json()).user;
  assert.equal(user.standing.wins, 1);
  user = (await (await post('result', { match: '2-2-2-2', rank: 5, won: true }, cookie)).json()).user;
  assert.deepEqual(user.standing, { rank: 1, wins: 1, streak: 0 });
  assert.equal((await post('result', { match: 'bad id', rank: 1, won: true }, cookie)).status, 400);

  const me = await (await fetch(root + 'me', { headers: { cookie } })).json();
  assert.deepEqual(me.user.standing, { rank: 1, wins: 1, streak: 0 });
});

test('three losses in a row take a win away, and at 1/10 drop a tier (user 12-04)', async () => {
  const { applyResult, replay, LOSS_STREAK, DEMOTE_TO } = await import('../game/rules/ranks.js');
  const lose = (s, n, rank = s.rank) => { for (let i = 0; i < n; i++) s = applyResult(s, rank, false); return s; };
  let s = { rank: 2, wins: 3, streak: 0 };                      // C조 3/10
  s = lose(s, LOSS_STREAK - 1); assert.deepEqual(s, { rank: 2, wins: 3, streak: 2 });
  s = lose(s, 1); assert.deepEqual(s, { rank: 2, wins: 2, streak: 0 });   // 3연패 -> 2/10
  s = lose(s, 3); assert.deepEqual(s, { rank: 2, wins: 1, streak: 0 });
  s = lose(s, 3); assert.deepEqual(s, { rank: 1, wins: DEMOTE_TO, streak: 0 });   // 1/10 에서 3연패 -> D조
  // a win ends the streak; losses at another tier do not count; 초심 cannot drop
  s = lose(s, 2); s = applyResult(s, 1, true); assert.deepEqual(s, { rank: 1, wins: DEMOTE_TO + 1, streak: 0 });
  assert.deepEqual(lose({ rank: 1, wins: 4, streak: 0 }, 3, 0), { rank: 1, wins: 4, streak: 0 });
  assert.deepEqual(lose({ rank: 0, wins: 1, streak: 0 }, 3), { rank: 0, wins: 0, streak: 0 });
  // replaying ten wins still promotes
  assert.deepEqual(replay(Array.from({ length: 10 }, () => ({ rank: 0, won: true }))), { rank: 1, wins: 0, streak: 0 });
});

test('승급전 appears only one win before promotion, never at the top tier', () => {
  for (let wins = 0; wins < winsToPromote; wins++) assert.equal(promotionMatch({ rank: 2, wins }), wins === winsToPromote - 1);
  assert.equal(promotionMatch({ rank: tiers.length - 1, wins: winsToPromote - 1 }), false);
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

// 금화 (user 2026-12-09, docs/DEVELOPER_GUIDE.md section 10): the amounts, the daily limit, the tier gap, and the ledger
// (sign-up gift, single play paid once, buying, renaming, promotion gifts, monthly salary) on the local account server.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createAccounts } from '../lobby/accounts.mjs';
import { singleGold, capSingle, validSingleScore, tourGold, catalogItem, ownsItem, benefitUnlocked, monthStart, monthKey, dayStart } from '../game/rules/gold.js';
import { settle } from '../server/src/gold.js';

// 12-11 (user): single play is a challenge and pays little; tournament games carry the economy.
test('gold amounts follow the confirmed table', () => {
  assert.equal(singleGold({ won: true, mine: 15, theirs: 9, tier: 0 }).total, 52);     // 40 + 2 x 6
  assert.equal(singleGold({ won: false, mine: 9, theirs: 15, tier: 0 }).total, 15);    // 10 + 0.5 x 9 (each line rounded)
  assert.equal(singleGold({ won: true, mine: 15, theirs: 9, tier: 0, doubles: true }).total, 42);   // 80%
  assert.equal(singleGold({ won: true, mine: 15, theirs: 5, tier: 7 }).total, 120);                  // x2.0
  // Tournament (C조 = 2 vs A조 = 4, 15:12): 200 + 8 x margin, 60 + 3 x own score, then the tier gap.
  assert.equal(tourGold({ won: true, mine: 15, theirs: 12, tier: 2, gap: 2 }).total, 349);
  assert.equal(tourGold({ won: false, mine: 12, theirs: 15, tier: 4, gap: -2 }).total, 69);
  assert.equal(tourGold({ won: true, mine: 15, theirs: 12, tier: 4, gap: -2 }).total, 260);
  assert.equal(tourGold({ won: false, mine: 12, theirs: 15, tier: 2, gap: 2 }).total, 135);
  assert.equal(tourGold({ won: true, mine: 15, theirs: 11, tier: 2 }).total, 278);
  // A big favourite's loss never goes under 10; the win cut stops at 30%.
  assert.equal(tourGold({ won: false, mine: 0, theirs: 15, tier: 7, gap: -7 }).total, 10);
  assert.equal(tourGold({ won: true, mine: 15, theirs: 0, tier: 0, gap: -5 }).total, Math.round(320 * .7));
  // Forfeit win: base only. First win of the day and a streak add on.
  assert.equal(tourGold({ won: true, mine: 3, theirs: 1, tier: 2, gap: 3, forfeit: true, firstWin: true, streak: 5 }).total, 240);
  assert.equal(tourGold({ won: true, mine: 15, theirs: 13, tier: 0, firstWin: true, streak: 3 }).total, 216 + 100 + 30);
  // The parts add up to the total.
  const r = tourGold({ won: true, mine: 15, theirs: 12, tier: 4, gap: -1, firstWin: true, streak: 4 });
  assert.equal(r.parts.reduce((t, [, v]) => t + v, 0), r.total);
});

test('single play: past 1,000 a day pays 0 gold (user 12-12)', () => {
  const g = singleGold({ won: true, mine: 15, theirs: 0, tier: 7 });   // 140
  assert.equal(capSingle(g, 0).total, 140);
  assert.equal(capSingle(g, 900).total, 100);
  assert.equal(capSingle(g, 1000).total, 0);
  assert.equal(capSingle(g, 5000).total, 0);
});

test('single play score validation blocks ties, inflated scores and mismatches', () => {
  for (const [score, won] of [[[15, 9], true], [[9, 15], false], [[16, 14], true], [[21, 20], true], [[21, 0], true], [[30, 29], true]])
    assert.equal(validSingleScore(score, won), true, JSON.stringify({ score, won }));
  for (const [score, won] of [[[15, 15], false], [[30, 30], false], [[30, 0], true], [[25, 0], true], [[15, 14], true], [[9, 15], true], [[14, 10], true], [null, true]])
    assert.equal(validSingleScore(score, won), false, JSON.stringify({ score, won }));
});

test('shop catalogue: prices, free items, consumable ticket', () => {
  assert.deepEqual(catalogItem('racket:thunder'), { item: 'racket:thunder', price: 1800, minTier: 0 });
  assert.equal(catalogItem('racket:starter').price, 0);
  assert.equal(catalogItem('head:cap').price, 500);
  assert.equal(catalogItem('face:cap'), null);
  assert.equal(catalogItem('grip:#f4f4f0').price, 0);
  assert.equal(catalogItem('grip:#e23b3b').price, 200);
  assert.equal(catalogItem('rename').consumable, true);
  assert.equal(catalogItem('racket:nothing'), null);
  assert.equal(ownsItem([], 'racket:starter'), true);
  assert.equal(ownsItem([], 'racket:thunder'), false);
  assert.equal(ownsItem(['racket:thunder'], 'racket:thunder'), true);
  assert.equal(ownsItem([], 'racket:thunder', true), true);
  // Smash effects (user 12-13): arcade default free; grade 1-3 shop items; 4 benefit-only tier exclusives.
  assert.equal(catalogItem('smash:arcade').price, 0);
  assert.equal(ownsItem([], 'smash:arcade'), true);
  assert.equal(catalogItem('smash:sonic').price, 1200);
  assert.equal(catalogItem('smash:paint').price, 1200);
  assert.equal(catalogItem('smash:comic').price, 2000);
  assert.equal(catalogItem('smash:prism').price, 2000);
  assert.equal(catalogItem('smash:laser').price, 3200);
  assert.equal(ownsItem([], 'smash:laser'), false);
  assert.equal(ownsItem(['smash:laser'], 'smash:laser'), true);
  // Benefit-only exclusives: A조(4)=blaze, 자강조(5)=volt, 실업 선수(6)=meteor, 국가대표(7)=ink
  for (const [id, tier] of [['blaze', 4], ['volt', 5], ['meteor', 6], ['ink', 7]]) {
    assert.equal(catalogItem('smash:' + id).benefitOnly, true);
    assert.equal(catalogItem('smash:' + id).unlockTier, tier);
    assert.equal(benefitUnlocked('smash:' + id, tier - 1), false);
    assert.equal(benefitUnlocked('smash:' + id, tier), true);
    assert.equal(ownsItem([], 'smash:' + id, false, tier - 1), false);
    assert.equal(ownsItem(['smash:' + id], 'smash:' + id, false, tier - 1), false);
    assert.equal(ownsItem([], 'smash:' + id, false, tier), true);
    assert.equal(ownsItem([], 'smash:' + id, true, 0), true);
  }
});

test('Korean days and months', () => {
  const t = Date.UTC(2026, 11, 31, 16, 0);                 // 2027-01-01 01:00 KST
  assert.equal(monthKey(monthStart(t)), '2027-01');
  assert.equal(monthKey(monthStart(t, 1)), '2026-12');
  assert.equal(dayStart(t), Date.UTC(2026, 11, 31, 15, 0));
});

test('ledger: sign-up gift, single play once, buying, renaming, promotion gifts, salary', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'astra-gold-'));
  const file = path.join(dir, 'accounts.sqlite');
  const accounts = createAccounts(file, { minMatchMs: 0 });
  const server = http.createServer((req, res) => accounts.handle(req, res, new URL(req.url, 'http://localhost')));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const raw = new DatabaseSync(file);
  t.after(async () => { await new Promise(resolve => server.close(resolve)); raw.close(); accounts.close(); await rm(dir, { recursive: true, force: true }); });
  const root = 'http://127.0.0.1:' + server.address().port + '/api/account/';
  const send = async (action, data, cookie) => { const r = await fetch(root + action, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(data) }); return { status: r.status, ...(await r.json()) }; };
  const made = await fetch(root + 'register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'gold_one', password: 'abcdefgh', nickname: '금화왕' }) });
  const cookie = made.headers.get('set-cookie').split(';')[0];
  assert.equal((await made.json()).user.coins, 500);
  // Single play win 15:9 at 초심: +52, paid once per match (requires start token).
  const start4 = await send('start', { match: '1-2-3-4' }, cookie);
  assert.equal(start4.status, 200);
  assert.equal((await send('result', { match: '1-2-3-4', rank: 0, won: true, margin: 6, score: [15, 9] }, cookie)).status, 403);
  const win = await send('result', { match: '1-2-3-4', rank: 0, won: true, margin: 6, score: [15, 9], doubles: false, token: start4.token }, cookie);
  assert.equal(win.gold.total, 52);
  assert.equal(win.user.coins, 552);
  assert.equal((await send('result', { match: '1-2-3-4', rank: 0, won: true, margin: 6, score: [15, 9], token: start4.token }, cookie)).gold, null);
  // A score that does not match the result or is a tie / inflated score is rejected (400).
  const start5 = await send('start', { match: '1-2-3-5' }, cookie);
  assert.equal((await send('result', { match: '1-2-3-5', rank: 0, won: true, margin: 1, score: [9, 15], token: start5.token }, cookie)).status, 400);
  assert.equal((await send('result', { match: '1-2-3-5', rank: 0, won: false, margin: 0, score: [15, 15], token: start5.token }, cookie)).status, 400);
  assert.equal((await send('result', { match: '1-2-3-5', rank: 0, won: true, margin: 30, score: [30, 0], token: start5.token }, cookie)).status, 400);
  // Buying: a 500 uniform, then a racket that costs more than what is left.
  const bought = await send('buy', { item: 'uniform:blue' }, cookie);
  assert.equal(bought.user.coins, 52);
  assert.deepEqual(bought.user.owned, ['uniform:blue']);
  assert.equal((await send('buy', { item: 'uniform:blue' }, cookie)).status, 409);
  assert.equal((await send('buy', { item: 'racket:thunder' }, cookie)).status, 402);
  assert.equal((await send('buy', { item: 'racket:nothing' }, cookie)).status, 400);
  // Benefit-only smash effect cannot be bought with gold (403).
  assert.equal((await send('buy', { item: 'smash:blaze' }, cookie)).status, 403);
  // Rename for 1,000 once there is enough gold.
  const id = raw.prepare('SELECT id FROM accounts WHERE name=?').get('gold_one').id;
  raw.prepare("INSERT INTO gold_log(account, amount, reason, ref, at) VALUES(?, 2000, 'test', 'test', ?)").run(id, Date.now());
  const renamed = await send('nickname', { nickname: '새금화왕' }, cookie);
  assert.equal(renamed.user.nickname, '새금화왕');
  assert.equal(renamed.user.coins, 52 + 2000 - 1000);
  // Promotion gift (12-11): by the ranking tier. Single-play promotions pay nothing; three big tournament wins reach
  // D조 -> +300, once.
  const me = async () => (await (await fetch(root + 'me', { headers: { cookie } })).json()).user;
  for (let i = 0; i < 4; i++) raw.prepare('INSERT INTO ranked_log(account, match, rank, won, at, margin) VALUES(?,?,?,?,?,?)').run(id, 'p' + i, 0, 1, Date.now() + i, 15);
  assert.equal((await me()).coins, 1052);
  for (let i = 0; i < 3; i++) raw.prepare('INSERT INTO ranking_log(account, room, won, margin, at) VALUES(?,?,?,?,?)').run(id, 'r' + i, 1, 15, Date.now() + i);
  const promoted = await me();
  assert.equal(promoted.ranking.rank, 1);
  assert.equal(promoted.coins, 1052 + 300);
  assert.equal((await me()).coins, 1352);
});

test('tier benefits switched off: only the sign-up gift', async () => {
  const rows = [];
  const db = { prepare: sql => ({ bind: (...a) => ({ first: async () => null, run: async () => rows.push(a), all: async () => ({ results: [] }) }) }), batch: async () => assert.fail('no batch') };
  await settle(db, 1, { peak: 7, season: 2, history: [{ season: 1, best: 7, games: 9 }] }, Date.UTC(2027, 0, 5), async () => 7, false);
  assert.deepEqual(rows.map(a => a[2]), ['signup']);
});

test('monthly salary (when tier benefits are on): A조 and up, 4 tournament games last month, tier at the end of last month', async () => {
  const rows = [], now = Date.UTC(2027, 0, 5), last = monthStart(now, 1);
  const db = {
    prepare: sql => ({ bind: (...a) => ({
      all: async () => ({ results: [] }),
      first: async () => ({ n: sql.includes('count(*)') ? 4 : 0 }),
      run: async () => {}, sql, a }) }),
    batch: async list => rows.push(...list),
  };
  await settle(db, 1, { peak: 4, season: 2, history: [{ season: 0, best: 2, games: 9 }, { season: 1, best: 3, games: 5 }, { season: 2, best: 4, games: 9 }] }, now, async to => { assert.equal(to, monthStart(now)); return 4; }, true);
  const refs = rows.map(r => r.a[3]);
  assert.ok(refs.includes('signup'));
  assert.ok(refs.includes('salary:' + monthKey(last)));
  assert.deepEqual(rows.filter(r => r.a[2] === 'salary').map(r => r.a[1]), [800]);
  assert.deepEqual(rows.filter(r => r.a[2] === 'promote').map(r => r.a[1]), [300, 500, 800, 1200]);
  // Season reward: only finished seasons from 1 up (not the preseason, not the current one), by the season's best tier.
  assert.deepEqual(rows.filter(r => r.a[2] === 'season').map(r => [r.a[3], r.a[1]]), [['season:1', 500]]);
});

// 12-11 (server stability): career() keeps a running fold per account (D1 ranked_standing, migration 0010) and reads
// only the rows written since. It must give exactly what replaying the whole log gives (game/rules/ranks.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { tiers, replay, rankedRecord, legacyEvents } from '../game/rules/ranks.js';
import { career, fold, view, EMPTY } from '../server/src/standing.js';
import { migratedD1 } from './d1-sqlite.mjs';

// The career() of 12-09: read everything, replay everything.
function reference(db, account, until = Number.MAX_SAFE_INTEGER) {
  const wins = tiers.map(() => 0);
  for (const r of db.prepare('SELECT rank, count(*) AS n FROM ranked_wins WHERE account = ? GROUP BY rank').all(account)) if (tiers[r.rank]) wins[r.rank] = r.n;
  const log = db.prepare('SELECT rank, won, margin FROM ranked_log WHERE account = ? AND at < ? ORDER BY at, rowid').all(account, until);
  const events = [...legacyEvents(wins), ...log.map(e => ({ rank: e.rank, won: !!e.won, margin: e.margin ?? undefined }))];
  const standing = replay(events);
  if (['kimjaemin', 'kimjaemin1'].includes(db.prepare('SELECT name FROM accounts WHERE id = ?').get(account)?.name?.toLowerCase()))
    Object.assign(standing, { rank: tiers.length - 1, points: 100 });
  return { standing, record: rankedRecord(events) };
}
// Deterministic random numbers, so a failure can be replayed.
function rng(seed) { return () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648); }
const event = rand => ({ rank: Math.floor(rand() * 3), won: rand() < .55, margin: rand() < .15 ? undefined : Math.floor(rand() * 16) });

test('fold in pieces = replay + rankedRecord of the whole list', () => {
  const rand = rng(7);
  for (let round = 0; round < 300; round++) {
    const events = Array.from({ length: Math.floor(rand() * 80) }, () => event(rand));
    // A player who climbs: mostly wins at their own tier.
    let s = EMPTY, cut = 0;
    while (cut < events.length) { const next = cut + 1 + Math.floor(rand() * 10); s = fold(s, events.slice(cut, next)); cut = next; }
    assert.deepEqual(view(s), { standing: replay(events), record: rankedRecord(events) });
  }
});

function account(db, name) { return Number(db.prepare('INSERT INTO accounts(name, salt, verifier, created, nickname) VALUES(?,?,?,?,?)').run(name, 's', 'v', 0, name).lastInsertRowid); }
const logRow = (db, a, match, e, at) => db.prepare('INSERT OR IGNORE INTO ranked_log(account, match, rank, won, at, margin) VALUES(?,?,?,?,?,?)').run(a, match, e.rank, e.won ? 1 : 0, at, e.margin ?? null);

test('career() equals the full replay on random histories, late rows, legacy wins and time limits', async () => {
  const { d1, db, stats } = migratedD1();
  const env = { DB: d1 }, rand = rng(42);
  const ids = ['alpha', 'bravo', 'charlie', 'kimjaemin'].map(n => account(db, n));
  // Legacy wins (before 12-04) for one account.
  for (let i = 0; i < 4; i++) db.prepare('INSERT INTO ranked_wins(account, match, rank, at) VALUES(?,?,?,?)').run(ids[1], 'old' + i, i % 2, i);
  let clock = 1_000_000, n = 0;
  for (let step = 0; step < 600; step++) {
    const a = ids[Math.floor(rand() * ids.length)], r = rand();
    if (r < .55) {
      // Usually "now"; sometimes a clock that is behind (another server) or the same millisecond.
      const at = rand() < .1 ? clock - Math.floor(rand() * 5000) : rand() < .1 ? clock : (clock += 1 + Math.floor(rand() * 900));
      logRow(db, a, 'm' + n++, { ...event(rand), rank: rand() < .7 ? (await career(env, a)).standing.rank : Math.floor(rand() * 4) }, at);
    } else if (r < .9) {
      assert.deepEqual(await career(env, a), reference(db, a), 'step ' + step);
    } else {
      const until = clock - Math.floor(rand() * 20000);   // salary / single-play gold ask for a time limit
      assert.deepEqual(await career(env, a, until), reference(db, a, until), 'until, step ' + step);
    }
  }
  for (const a of ids) assert.deepEqual(await career(env, a), reference(db, a));
  // The snapshot is used: once up to date, a read fetches no log rows.
  const before = stats.logRows; await career(env, ids[0]);
  assert.equal(stats.logRows, before);
  assert.ok(db.prepare('SELECT count(*) AS n FROM ranked_standing').get().n >= 3);
});

test('a read only fetches the rows since the last one', async () => {
  const { d1, db, stats } = migratedD1();
  const env = { DB: d1 }, a = account(db, 'reader');
  for (let i = 0; i < 200; i++) logRow(db, a, 'h' + i, { rank: 0, won: i % 3 > 0, margin: i % 15 }, 1000 + i);
  await career(env, a);
  const start = stats.logRows;
  for (let i = 0; i < 5; i++) logRow(db, a, 'n' + i, { rank: 0, won: true, margin: 4 }, 5000 + i);
  assert.deepEqual(await career(env, a), reference(db, a));
  assert.equal(stats.logRows - start, 5);
});

test('changing old history drops the snapshot (it is rebuilt, never wrong)', async () => {
  const { d1, db } = migratedD1();
  const env = { DB: d1 }, a = account(db, 'editor');
  for (let i = 0; i < 30; i++) logRow(db, a, 'e' + i, { rank: 0, won: i % 4 > 0, margin: 6 }, 100 + i * 10);
  await career(env, a);
  const has = () => db.prepare('SELECT count(*) AS n FROM ranked_standing WHERE account = ?').get(a).n;
  assert.equal(has(), 1);
  db.prepare("UPDATE ranked_log SET won = 0 WHERE account = ? AND match = 'e3'").run(a); assert.equal(has(), 0);
  assert.deepEqual(await career(env, a), reference(db, a)); assert.equal(has(), 1);
  db.prepare("DELETE FROM ranked_log WHERE account = ? AND match = 'e5'").run(a); assert.equal(has(), 0);
  assert.deepEqual(await career(env, a), reference(db, a));
  logRow(db, a, 'late', { rank: 0, won: false, margin: 15 }, 105); assert.equal(has(), 0);   // before the cursor
  assert.deepEqual(await career(env, a), reference(db, a));
  db.prepare('INSERT INTO ranked_wins(account, match, rank, at) VALUES(?,?,?,?)').run(a, 'legacy', 0, 1); assert.equal(has(), 0);
  assert.deepEqual(await career(env, a), reference(db, a));
});

test('a late row that lands between the read and the save is not lost', async () => {
  let slip = null;
  const { d1, db } = migratedD1({ afterBatch: () => { if (slip) { const f = slip; slip = null; f(); } } });
  const env = { DB: d1 }, a = account(db, 'racer');
  for (let i = 0; i < 10; i++) logRow(db, a, 'r' + i, { rank: 0, won: true, margin: 2 }, 1000 + i * 100);
  await career(env, a);
  logRow(db, a, 'r10', { rank: 0, won: true, margin: 9 }, 5000);
  // After this read sees r10, a row from a slower clock (at 1050, before r10) is written before the snapshot is saved.
  slip = () => logRow(db, a, 'slow', { rank: 0, won: false, margin: 15 }, 1050);
  await career(env, a);
  assert.deepEqual(await career(env, a), reference(db, a));
});

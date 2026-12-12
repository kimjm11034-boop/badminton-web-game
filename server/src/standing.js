// An account's ranked standing without replaying its whole history on every read (12-11, server stability).
// career() used to read every ranked_log row of the account and run game/rules/ranks.js replay() + rankedRecord()
// on each call (me, result, buy, nickname, /ws/park, /ws/room, Room.finish) - O(history) per call. Now D1 keeps one
// running fold per account (ranked_standing, migration 0010) and a call folds only the rows written since.
// The fold applies the same applyResult() in the same order (legacy ranked_wins events, then ranked_log by at, rowid),
// so the result is identical to replay()/rankedRecord() - tests/server-standing.test.mjs checks this on random logs.
// Safety: the snapshot is only a cache. Triggers (0010) drop it when a row lands before its cursor or old rows change,
// and it is written only if the log still holds exactly the rows it was built from (no lost late rows in a race).
import {tiers, applyResult, legacyEvents} from '../../game/rules/ranks.js';
import {isMaster} from '../../game/rules/masters.js';

export const EMPTY = Object.freeze({rank: 0, points: 0, last: null, wins: 0, losses: 0, best: 0, streak: 0, recent: ''});

// state + events -> state. `recent` keeps the last five results oldest first ('w'/'l').
export function fold(state, events) {
  let s = {rank: state.rank, points: state.points, last: state.last};
  let {wins, losses, best, streak, recent} = state;
  for (const e of events) {
    s = applyResult(s, e.rank, e.won, e.margin);
    if (e.won) { wins++; best = Math.max(best, ++streak); } else { losses++; streak = 0; }
    recent = (recent + (e.won ? 'w' : 'l')).slice(-5);
  }
  return {rank: s.rank, points: s.points, last: s.last ?? null, wins, losses, best, streak, recent};
}
// The shape career() has always returned: replay() -> standing, rankedRecord() -> record.
export const view = f => ({standing: {rank: f.rank, points: f.points, last: f.last},
  record: {wins: f.wins, losses: f.losses, best: f.best, recent: [...f.recent].reverse()}});

const logEvent = e => ({rank: e.rank, won: !!e.won, margin: e.margin ?? undefined});
function legacyFold(rows) {
  const wins = tiers.map(() => 0);
  for (const r of rows) if (tiers[r.rank]) wins[r.rank] = r.n;
  return fold(EMPTY, legacyEvents(wins));
}
const LEGACY_SQL = 'SELECT rank, count(*) AS n FROM ranked_wins WHERE account = ? GROUP BY rank';

// The old way, kept for reads the snapshot cannot answer (a time limit before the snapshot's cursor - the monthly
// salary asks for the tier at the start of the month).
async function fullCareer(db, account, until) {
  const [{results: legacy}, {results: log}] = await Promise.all([
    db.prepare(LEGACY_SQL).bind(account).all(),
    db.prepare('SELECT rank, won, margin FROM ranked_log WHERE account = ? AND at < ? ORDER BY at, rowid').bind(account, until).all()]);
  return fold(legacyFold(legacy), log.map(logEvent));
}

// Wins recorded before 12-04 (ranked_wins), then every ranked result in order (ranked_log) - see ranks.js replay.
// `until` (12-09, monthly salary / single-play gold): only results before that time.
export async function career(env, account, until = Number.MAX_SAFE_INTEGER) {
  const db = env.DB;
  // One transaction: the owner, the snapshot, and the rows after the snapshot's cursor (all rows when there is none).
  const [{results: owner}, {results: snap}, {results: rows}] = await db.batch([
    db.prepare('SELECT name FROM accounts WHERE id = ?').bind(account),
    db.prepare('SELECT * FROM ranked_standing WHERE account = ?').bind(account),
    db.prepare(`SELECT rowid AS rid, rank, won, margin, at FROM ranked_log WHERE account = ? AND at < ?
      AND at >= (SELECT coalesce(max(last_at), -1) FROM ranked_standing WHERE account = ?)
      AND (at, rowid) > (SELECT coalesce(max(last_at), -1), coalesce(max(last_rowid), -1) FROM ranked_standing WHERE account = ?)
      ORDER BY at, rowid`).bind(account, until, account, account)]);
  const s = snap[0] ?? null;
  let f;
  if (s && s.last_at >= until) f = await fullCareer(db, account, until);   // snapshot is past the time limit
  else {
    let base = s, legacy = s?.legacy;
    if (!s) {
      const {results} = await db.prepare(LEGACY_SQL).bind(account).all();
      base = legacyFold(results); legacy = results.reduce((n, r) => n + r.n, 0);
    }
    f = fold(base, rows.map(logEvent));
    if (!s || rows.length) {
      const end = rows.at(-1), lastAt = end ? end.at : s?.last_at ?? -1, lastRow = end ? end.rid : s?.last_rowid ?? -1;
      const logs = (s?.logs ?? 0) + rows.length;
      try { await save(db, account, f, legacy, logs, lastAt, lastRow); } catch (e) { console.error(JSON.stringify({at: 'standing.save', account, error: e.message})); }
    }
  }
  const out = view(f);
  // Master accounts are 국가대표 (user 12-06).
  if (isMaster(owner[0]?.name)) Object.assign(out.standing, {rank: tiers.length - 1, points: 100});
  return out;
}

// Written only when the log still holds exactly what was folded: `logs` rows up to the cursor and `legacy` legacy rows
// (otherwise a row slipped in meanwhile and the next read rebuilds). An older snapshot never replaces a newer one.
function save(db, account, f, legacy, logs, lastAt, lastRow) {
  return db.prepare(`INSERT INTO ranked_standing(account, rank, points, last, wins, losses, best, streak, recent, legacy, logs, last_at, last_rowid)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    WHERE (SELECT count(*) FROM ranked_log WHERE account = ? AND at <= ? AND NOT (at = ? AND rowid > ?)) = ?
      AND (SELECT count(*) FROM ranked_wins WHERE account = ?) = ?
    ON CONFLICT(account) DO UPDATE SET rank = excluded.rank, points = excluded.points, last = excluded.last, wins = excluded.wins,
      losses = excluded.losses, best = excluded.best, streak = excluded.streak, recent = excluded.recent, legacy = excluded.legacy,
      logs = excluded.logs, last_at = excluded.last_at, last_rowid = excluded.last_rowid
    WHERE excluded.last_at > ranked_standing.last_at OR (excluded.last_at = ranked_standing.last_at AND excluded.last_rowid > ranked_standing.last_rowid)`)
    .bind(account, f.rank, f.points, f.last, f.wins, f.losses, f.best, f.streak, f.recent, legacy, logs, lastAt, lastRow,
      account, lastAt, lastAt, lastRow, logs, account, legacy).run();
}

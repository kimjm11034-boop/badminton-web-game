// 금화 ledger (12-09, server/migrations/0008_gold.sql). Works on the D1 API (prepare().bind().first/all/run, batch);
// lobby/accounts.mjs gives node:sqlite the same shape for local development. The amounts come from game/rules/gold.js.
import {singleGold, capSingle, tourGold, TIER_BENEFITS, PROMOTE_GOLD, SALARY, SALARY_GAMES, SIGNUP_GOLD, dayStart, monthStart, monthKey, catalogItem}
  from '../../game/rules/gold.js';
import {tiers} from '../../game/rules/ranks.js';
import {SEASON_REWARD, SEASON_GAMES} from '../../game/rules/ladder.js';

const fail = (status, message) => { throw Object.assign(new Error(message), {status}); };
const grant = (db, account, amount, reason, ref, at) =>
  db.prepare('INSERT OR IGNORE INTO gold_log(account, amount, reason, ref, at) VALUES(?,?,?,?,?)').bind(account, Math.round(amount), reason, ref, at);
const paid = async (db, account, ref) => !!(await db.prepare('SELECT 1 FROM gold_log WHERE account = ? AND ref = ?').bind(account, ref).first());

export async function balance(db, account) {
  return (await db.prepare('SELECT coalesce(sum(amount), 0) AS g FROM gold_log WHERE account = ?').bind(account).first())?.g ?? 0;
}
export async function ownedItems(db, account) {
  return (await db.prepare('SELECT item FROM owned_items WHERE account = ? ORDER BY at').bind(account).all()).results.map(r => r.item);
}

// Grants that are due whenever the profile is read. `ranking` is game/rules/ladder.js replayLadder's result:
//   sign-up gift (always);
//   promotion gifts - each tier once per account, up to the highest ranking tier ever reached (`peak`);
//   monthly salary - last month, at least SALARY_GAMES tournament games, by the ranking tier at the end of last month
//     (`tierAt(time)`);
//   season reward (12-11) - each finished season (1 and up) with at least SEASON_GAMES games, by its best tier.
// The tier benefits only when `benefits` (TIER_BENEFITS).
export async function settle(db, account, ranking, now, tierAt, benefits = TIER_BENEFITS) {
  if (!benefits) { if (!(await paid(db, account, 'signup'))) await grant(db, account, SIGNUP_GOLD, 'signup', 'signup', now).run(); return; }
  const from = monthStart(now, 1), to = monthStart(now), salaryRef = 'salary:' + monthKey(from);
  const have = new Set((await db.prepare("SELECT ref FROM gold_log WHERE account = ? AND reason IN ('signup', 'promote', 'salary', 'season')").bind(account).all()).results.map(r => r.ref));
  const rows = [];
  if (!have.has('signup')) rows.push(grant(db, account, SIGNUP_GOLD, 'signup', 'signup', now));
  for (let t = 1; t <= (ranking.peak ?? 0); t++) if (!have.has('promote:' + t)) rows.push(grant(db, account, PROMOTE_GOLD[t], 'promote', 'promote:' + t, now));
  if (!have.has(salaryRef)) {
    const {n} = await db.prepare("SELECT count(*) AS n FROM gold_log WHERE account = ? AND reason IN ('tour-win', 'tour-loss') AND at >= ? AND at < ?").bind(account, from, to).first();
    if (n >= SALARY_GAMES) { const tier = await tierAt(to); if (SALARY[tier]) rows.push(grant(db, account, SALARY[tier], 'salary', salaryRef, now)); }
  }
  for (const h of ranking.history ?? [])
    if (h.season >= 1 && h.season < ranking.season && h.games >= SEASON_GAMES && !have.has('season:' + h.season))
      rows.push(grant(db, account, SEASON_REWARD[h.best], 'season', 'season:' + h.season, now));
  if (rows.length) await db.batch(rows);
}

// Single play against the AI. `rank` is the tier the game was played at (never above the player's own tier).
// Paid once per match id; over the daily limit only half (single results come from the browser).
export async function paySingle(db, account, {match, won, mine, theirs, doubles, rank}, now) {
  const ref = 'single:' + match;
  if (await paid(db, account, ref)) return null;
  const {g} = await db.prepare("SELECT coalesce(sum(amount), 0) AS g FROM gold_log WHERE account = ? AND reason = 'single' AND at >= ?").bind(account, dayStart(now)).first();
  const result = capSingle(singleGold({won, mine, theirs, doubles, tier: rank}), g);
  await grant(db, account, result.total, 'single', ref, now).run();
  return result;
}

// Tournament game (written by the room when it ends). gap = opponent team's average tier - my team's.
export async function payTour(db, account, {room, won, mine, theirs, rank, gap, forfeit}, now) {
  const ref = 'tour:' + room;
  if (await paid(db, account, ref)) return null;
  const [first, {results}] = await Promise.all([
    won ? db.prepare("SELECT 1 FROM gold_log WHERE account = ? AND reason = 'tour-win' AND at >= ?").bind(account, dayStart(now)).first() : null,
    db.prepare("SELECT reason FROM gold_log WHERE account = ? AND reason IN ('tour-win', 'tour-loss') ORDER BY at DESC, id DESC LIMIT 10").bind(account).all()]);
  let streak = 0;
  if (won) { streak = 1; for (const r of results) { if (r.reason !== 'tour-win') break; streak++; } }
  const result = tourGold({won, mine, theirs, tier: rank, gap, forfeit, firstWin: won && !first, streak});
  await grant(db, account, result.total, won ? 'tour-win' : 'tour-loss', ref, now).run();
  return result;
}

// Buying one item: the spend row is only written when the balance covers it, and the item only when the spend row is
// there (one transaction), so two quick taps cannot overdraw.
export async function buy(db, account, item, rank, now) {
  const it = catalogItem(item);
  if (!it || it.consumable) fail(400, '살 수 없는 품목입니다.');
  if (it.benefitOnly) fail(403, tiers[it.unlockTier].name + ' 달성 혜택으로만 받을 수 있습니다.');
  if (!it.price || (it.unlockTier > 0 && rank >= it.unlockTier)) return it;
  if (rank < it.minTier) fail(403, tiers[it.minTier].name + ' 이상만 살 수 있습니다.');
  if (await db.prepare('SELECT 1 FROM owned_items WHERE account = ? AND item = ?').bind(account, it.item).first()) fail(409, '이미 가지고 있는 품목입니다.');
  const ref = 'buy:' + it.item;
  await db.batch([
    db.prepare('INSERT OR IGNORE INTO gold_log(account, amount, reason, ref, at) SELECT ?,?,?,?,? WHERE (SELECT coalesce(sum(amount), 0) FROM gold_log WHERE account = ?) >= ?')
      .bind(account, -it.price, 'buy', ref, now, account, it.price),
    db.prepare('INSERT OR IGNORE INTO owned_items(account, item, at) SELECT ?,?,? WHERE EXISTS (SELECT 1 FROM gold_log WHERE account = ? AND ref = ?)')
      .bind(account, it.item, now, account, ref)]);
  if (!await db.prepare('SELECT 1 FROM owned_items WHERE account = ? AND item = ?').bind(account, it.item).first()) fail(402, '금화가 부족합니다.');
  return it;
}

// 닉네임 변경권: pay and rename in one transaction (the name changes only if the payment row went in).
export async function payRename(db, account, nickname, now) {
  const price = catalogItem('rename').price, ref = 'rename:' + now;
  try {
    await db.batch([
      db.prepare('INSERT OR IGNORE INTO gold_log(account, amount, reason, ref, at) SELECT ?,?,?,?,? WHERE (SELECT coalesce(sum(amount), 0) FROM gold_log WHERE account = ?) >= ?')
        .bind(account, -price, 'rename', ref, now, account, price),
      db.prepare('UPDATE accounts SET nickname = ? WHERE id = ? AND EXISTS (SELECT 1 FROM gold_log WHERE account = ? AND ref = ?)').bind(nickname, account, account, ref)]);
  } catch (e) {
    if (/unique|constraint/i.test(String(e?.message))) fail(409, '이미 사용 중인 닉네임입니다.');
    throw e;
  }
  if (!await paid(db, account, ref)) fail(402, '금화가 부족합니다. 닉네임 변경권은 ' + price.toLocaleString() + ' 금화입니다.');
}

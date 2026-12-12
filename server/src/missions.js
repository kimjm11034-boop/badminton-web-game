// 일일·주간 미션 (12-11/12-12): progress rows (mission_log, 0011) and claiming the rewards into the gold ledger (gold_log,
// reason 'mission', ref = the mission's ref so each one pays once). Rules: game/rules/missions.js.
// Works on the D1 API; lobby/accounts.mjs gives node:sqlite the same shape.
import {missionBoard, claimable, weekStart} from '../../game/rules/missions.js';

const fail = (status, message) => { throw Object.assign(new Error(message), {status}); };

// One game or lesson. ref is unique per account (single:<match>, room:<id>, lesson:<id>), so a resend counts once.
export function missionRow(db, account, {ref, kind, won = false, margin = 0, smash = 0, perfect = 0}, at) {
  return db.prepare('INSERT OR IGNORE INTO mission_log(account, ref, kind, won, margin, smash, perfect, at) VALUES(?,?,?,?,?,?,?,?)')
    .bind(account, ref, kind, won ? 1 : 0, margin | 0, smash | 0, perfect | 0, at);
}

export async function missions(db, account, now = Date.now()) {
  const from = weekStart(now);
  const [{results: events}, {results: paid}] = await Promise.all([
    db.prepare('SELECT kind, won, margin, smash, perfect, at FROM mission_log WHERE account = ? AND at >= ?').bind(account, from).all(),
    db.prepare("SELECT ref FROM gold_log WHERE account = ? AND reason = 'mission' AND at >= ?").bind(account, from).all()]);
  return missionBoard(events.map(e => ({...e, won: !!e.won})), String(account), now, new Set(paid.map(r => r.ref)));
}

// Claim one finished mission (or its bonus), or every finished one with ref 'all'. Answers the gold paid.
export async function claimMissions(db, account, ref, now = Date.now()) {
  if (typeof ref !== 'string' || ref.length > 60) fail(400, '미션을 확인해 주세요.');
  const open = claimable(await missions(db, account, now)), pick = ref === 'all' ? open : open.filter(m => m.ref === ref);
  if (!pick.length) fail(409, ref === 'all' ? '받을 미션 보상이 없습니다.' : '아직 끝나지 않았거나 이미 받은 미션입니다.');
  const res = await db.batch(pick.map(m => db.prepare("INSERT OR IGNORE INTO gold_log(account, amount, reason, ref, at) VALUES(?,?,'mission',?,?)").bind(account, m.gold, m.ref, now)));
  // Count only rows that actually inserted (guards concurrent double-claim from reporting phantom gold).
  let total = 0;
  for (let i = 0; i < pick.length; i++) {
    const changes = res?.[i]?.meta?.changes ?? res?.[i]?.changes;
    if (changes == null || changes > 0) total += pick[i].gold;
  }
  if (!total) fail(409, '이미 받은 미션입니다.');
  return total;
}

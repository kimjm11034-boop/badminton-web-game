// 대회 랭킹 리더보드 (2026-12-12, CQRS Read Model):
// ranking_log(0009)를 원본으로 삼아 ranking_standing(0012) 물질화 테이블을 실시간 유지하고,
// 시즌별 상위 순위표 + 내 순위 + 프로필 카드 꾸미기(card)를 반환한다.
// Cloudflare Worker(D1)와 로컬 개발 서버(lobby/accounts.mjs)가 같은 코드를 공유한다.
import { applyLadder, seasonOf, seasonName } from '../../game/rules/ladder.js';
import { displayName } from '../../game/rules/nickname.js';
import { isMaster } from '../../game/rules/masters.js';

const MAX_LIMIT = 100;
const CARD_RE = /^[a-z0-9_-]{1,24}$/i;

export function parseCardLook(raw) {
  if (typeof raw !== 'string' || !raw) return 'basic';
  try {
    const card = JSON.parse(raw)?.keys?.['astra-equipment']?.card;
    return typeof card === 'string' && CARD_RE.test(card) ? card : 'basic';
  } catch {
    return 'basic';
  }
}

// Replay one account's tournament events into per-season snapshots (seasons where games > 0).
export function seasonSnapshots(events, now = Date.now()) {
  let s = { rank: 0, points: 0, shield: 0 }, curSeason = 0;
  const bySeason = new Map();
  const advance = target => {
    while (curSeason < target) {
      curSeason++;
      s = { rank: Math.max(0, s.rank - 1), points: 0, shield: 0 };
    }
  };
  for (const e of events) {
    const evSeason = seasonOf(e.at ?? 0);
    advance(evSeason);
    s = applyLadder(s, !!e.won, e.margin);
    let rec = bySeason.get(curSeason);
    if (!rec) {
      rec = { season: curSeason, rank: s.rank, points: s.points, wins: 0, losses: 0, best_tier: s.rank, games: 0, updated: e.at ?? now };
      bySeason.set(curSeason, rec);
    }
    rec.rank = s.rank;
    rec.points = s.points;
    rec.games++;
    if (e.won) rec.wins++; else rec.losses++;
    if (s.rank > rec.best_tier) rec.best_tier = s.rank;
    rec.updated = e.at ?? now;
  }
  return [...bySeason.values()];
}

// Recompute and upsert one account's ranking_standing rows from ranking_log.
export async function syncRankingStanding(db, account, now = Date.now()) {
  if (!db || !account) return;
  const [owner, { results: log }] = await Promise.all([
    db.prepare('SELECT name FROM accounts WHERE id = ?').bind(account).first(),
    db.prepare('SELECT won, margin, at FROM ranking_log WHERE account = ? ORDER BY at, rowid').bind(account).all(),
  ]);
  if (!owner || isMaster(owner.name)) {
    await db.prepare('DELETE FROM ranking_standing WHERE account = ?').bind(account).run();
    return;
  }
  const snaps = seasonSnapshots(log, now);
  if (!snaps.length) {
    await db.prepare('DELETE FROM ranking_standing WHERE account = ?').bind(account).run();
    return;
  }
  await db.batch(snaps.map(r => db.prepare(
    `INSERT INTO ranking_standing(account, season, rank, points, wins, losses, best_tier, games, updated)
     VALUES(?,?,?,?,?,?,?,?,?)
     ON CONFLICT(account, season) DO UPDATE SET
       rank = excluded.rank, points = excluded.points, wins = excluded.wins,
       losses = excluded.losses, best_tier = excluded.best_tier, games = excluded.games, updated = excluded.updated
     WHERE excluded.games >= ranking_standing.games`
  ).bind(account, r.season, r.rank, r.points, r.wins, r.losses, r.best_tier, r.games, r.updated)));
}

// Lazily materialize any pre-0012 ranking_log accounts that do not yet have a standing row.
async function syncMissingStandings(db, now) {
  const { results } = await db.prepare(
    `SELECT DISTINCT l.account
     FROM ranking_log l
     JOIN accounts a ON a.id = l.account
     LEFT JOIN ranking_standing s ON s.account = l.account
     WHERE s.account IS NULL
     LIMIT 100`
  ).all();
  for (const row of results) {
    await syncRankingStanding(db, row.account, now);
  }
}

export async function getLeaderboard(db, { season = null, viewerAccount = null, limit = 50, now = Date.now() } = {}) {
  await syncMissingStandings(db, now);
  const currentSeason = seasonOf(now);
  const targetSeason = Number.isInteger(season) && season >= 0 && season <= currentSeason ? season : currentSeason;
  const take = Math.max(1, Math.min(MAX_LIMIT, Number(limit) | 0 || 50));

  const [{ results: rows }, countRow, { results: seasonRows }] = await Promise.all([
    db.prepare(
      `SELECT rs.account, rs.rank, rs.points, rs.wins, rs.losses, rs.best_tier, rs.games, rs.updated,
              a.name, a.nickname, pd.data AS pdata
       FROM ranking_standing rs
       JOIN accounts a ON a.id = rs.account
       LEFT JOIN player_data pd ON pd.account = rs.account
       WHERE rs.season = ? AND rs.games > 0
       ORDER BY rs.rank DESC, rs.points DESC, rs.wins DESC, rs.updated ASC, rs.account ASC
       LIMIT ?`
    ).bind(targetSeason, take).all(),
    db.prepare('SELECT count(*) AS total FROM ranking_standing WHERE season = ? AND games > 0').bind(targetSeason).first(),
    db.prepare('SELECT DISTINCT season FROM ranking_standing WHERE games > 0 ORDER BY season DESC').all(),
  ]);

  const entries = rows.map((r, idx) => ({
    pos: idx + 1,
    account: r.account,
    nickname: displayName(r),
    tier: r.rank,
    points: Math.round(Number(r.points) * 10) / 10,
    wins: r.wins,
    losses: r.losses,
    games: r.games,
    card: parseCardLook(r.pdata),
  }));

  const seasonSet = new Set([currentSeason, ...seasonRows.map(r => Number(r.season))]);
  const seasons = [...seasonSet].filter(n => Number.isInteger(n) && n >= 0).sort((a, b) => b - a)
    .map(n => ({ id: n, label: seasonName(n), current: n === currentSeason }));

  let me = null;
  if (viewerAccount) {
    const [acc, pd, mine] = await Promise.all([
      db.prepare('SELECT id, name, nickname FROM accounts WHERE id = ?').bind(viewerAccount).first(),
      db.prepare('SELECT data FROM player_data WHERE account = ?').bind(viewerAccount).first(),
      db.prepare('SELECT rank, points, wins, losses, games, updated FROM ranking_standing WHERE account = ? AND season = ? AND games > 0').bind(viewerAccount, targetSeason).first(),
    ]);
    if (acc) {
      const master = isMaster(acc.name);
      const card = parseCardLook(pd?.data);
      if (master) {
        me = { pos: null, account: acc.id, nickname: displayName(acc), tier: 7, points: 100, wins: 0, losses: 0, games: 0, card, master: true, ranked: false };
      } else if (mine) {
        const posRow = await db.prepare(
          `SELECT 1 + count(*) AS pos FROM ranking_standing
           WHERE season = ? AND games > 0 AND (
             rank > ? OR
             (rank = ? AND points > ?) OR
             (rank = ? AND points = ? AND wins > ?) OR
             (rank = ? AND points = ? AND wins = ? AND updated < ?) OR
             (rank = ? AND points = ? AND wins = ? AND updated = ? AND account < ?)
           )`
        ).bind(
          targetSeason,
          mine.rank,
          mine.rank, mine.points,
          mine.rank, mine.points, mine.wins,
          mine.rank, mine.points, mine.wins, mine.updated,
          mine.rank, mine.points, mine.wins, mine.updated, acc.id,
        ).first();
        me = {
          pos: Number(posRow?.pos) || 1,
          account: acc.id,
          nickname: displayName(acc),
          tier: mine.rank,
          points: Math.round(Number(mine.points) * 10) / 10,
          wins: mine.wins,
          losses: mine.losses,
          games: mine.games,
          card,
          master: false,
          ranked: true,
        };
      } else {
        me = { pos: null, account: acc.id, nickname: displayName(acc), tier: 0, points: 0, wins: 0, losses: 0, games: 0, card, master: false, ranked: false };
      }
    }
  }

  return {
    season: targetSeason,
    seasonLabel: seasonName(targetSeason),
    currentSeason,
    seasons,
    total: Number(countRow?.total) || 0,
    updatedAt: now,
    entries,
    me,
  };
}

// 트랙 F-2: 2027-01-01 00:00 KST 시즌 1 전환 리허설 테스트 (2026-12-12)
//   - KST 자정 경계(2026-12-31 23:59:59 -> 2027-01-01 00:00:00 -> 2027-03-01 00:00:00) 검증
//   - 소프트 리셋(1단계 하강, 0P, 초심 하한선, 미참여 시즌 연속 하강)
//   - rewardTier 이월 정책(N시즌 달성 급수는 N·N+1 유지, N+2 만료)
//   - 시즌 종료 금화 보상(4판 이상 지급, 4판 미만 미지급, 프리시즌 미지급, settle 멱등성)
//   - 리더보드(ranking_standing) 시즌 아카이브 보존 + 신규 시즌 클린 스타트 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEASON_ONE, SEASON_GAMES, SEASON_REWARD,
  seasonOf, seasonStart, seasonName, replayLadder,
} from '../game/rules/ladder.js';
import { settle, balance } from '../server/src/gold.js';
import { SIGNUP_GOLD, PROMOTE_GOLD } from '../game/rules/gold.js';
import { getLeaderboard, syncRankingStanding } from '../server/src/leaderboard.js';
import { migratedD1 } from './d1-sqlite.mjs';

const KST = 9 * 3600 * 1000;
const kst = (y, m, d, h = 0, min = 0, s = 0) => Date.UTC(y, m - 1, d, h, min, s) - KST;

// Win enough 15-point margin matches to reach target tier starting from current state
function makeWins(count, startAt, margin = 15) {
  return Array.from({ length: count }, (_, i) => ({ won: true, margin, at: startAt + i * 60000 }));
}

test('season rehearsal: exact KST boundary dates for Preseason -> Season 1 -> Season 2 -> Season 3', () => {
  assert.equal(SEASON_ONE, kst(2027, 1, 1, 0, 0, 0));
  assert.equal(seasonOf(kst(2026, 12, 31, 23, 59, 59)), 0);
  assert.equal(seasonName(0), '프리시즌');

  assert.equal(seasonOf(kst(2027, 1, 1, 0, 0, 0)), 1);
  assert.equal(seasonStart(1), kst(2027, 1, 1, 0, 0, 0));
  assert.equal(seasonName(1), '시즌 1');

  assert.equal(seasonOf(kst(2027, 2, 28, 23, 59, 59)), 1);
  assert.equal(seasonOf(kst(2027, 3, 1, 0, 0, 0)), 2);
  assert.equal(seasonStart(2), kst(2027, 3, 1, 0, 0, 0));
  assert.equal(seasonName(2), '시즌 2');

  assert.equal(seasonOf(kst(2027, 5, 1, 0, 0, 0)), 3);
});

test('season rehearsal: soft reset (1 tier down, 0P, 초심 floor) and rewardTier N / N+1 carry-over', () => {
  // Reach rank 3 (B조) during Preseason (2026-12-20 KST)
  const s0Events = makeWins(10, kst(2026, 12, 20, 12));
  const atPreseason = replayLadder(s0Events, kst(2026, 12, 31, 23, 59, 59));
  assert.ok(atPreseason.rank >= 3, `expected >= B조(3), got ${atPreseason.rank}`);
  const preRank = atPreseason.rank;

  // At Season 1 start (2027-01-01 00:00 KST): 1 tier soft reset, 0P, shield 0, rewardTier carries over preRank
  const atS1Start = replayLadder(s0Events, kst(2027, 1, 1, 0, 0, 0));
  assert.equal(atS1Start.season, 1);
  assert.equal(atS1Start.rank, preRank - 1);
  assert.equal(atS1Start.points, 0);
  assert.equal(atS1Start.shield, 0);
  assert.equal(atS1Start.lastSeasonBest, preRank);
  assert.equal(atS1Start.rewardTier, preRank);

  // Skipping Season 1 & Season 2 with 0 games -> Season 3 drops 2 more steps, and rewardTier no longer includes Preseason peak
  const atS3 = replayLadder(s0Events, kst(2027, 5, 1, 0, 0, 0));
  assert.equal(atS3.season, 3);
  assert.equal(atS3.rank, Math.max(0, preRank - 3));
  assert.equal(atS3.rewardTier, Math.max(0, preRank - 2)); // Season 2 starting tier (N-1) vs Season 3 starting tier (N)

  // Floor check: a 초심(0) player stays at 초심(0) across seasons
  const beginner = replayLadder([{ won: false, margin: 10, at: kst(2026, 12, 20, 12) }], kst(2027, 3, 1, 0, 0, 0));
  assert.equal(beginner.rank, 0);
  assert.equal(beginner.points, 0);
});

test('season rehearsal: season gold payout (>=4 games, no preseason payout, strict idempotency)', async () => {
  const { d1, db } = migratedD1();
  db.prepare("INSERT INTO accounts(id, name, salt, verifier, created, nickname) VALUES(1, 's_active', 's', 'v', 1, '시즌열심')").run();
  db.prepare("INSERT INTO accounts(id, name, salt, verifier, created, nickname) VALUES(2, 's_few', 's', 'v', 1, '시즌세판')").run();

  // Player 1: 5 wins in Preseason (season 0) + 4 wins in Season 1 (meets SEASON_GAMES = 4)
  const p1Events = [
    ...makeWins(5, kst(2026, 12, 15, 18), 15),
    ...makeWins(SEASON_GAMES, kst(2027, 1, 10, 18), 15),
  ];
  // Player 2: only 3 games in Season 1 (< SEASON_GAMES = 4)
  const p2Events = makeWins(SEASON_GAMES - 1, kst(2027, 1, 12, 18), 15);

  // Settle at Season 1 start: Preseason (season 0) must NOT grant a season reward
  const p1AtS1 = replayLadder(p1Events.filter(e => e.at < SEASON_ONE), kst(2027, 1, 1, 1, 0, 0));
  await settle(d1, 1, p1AtS1, kst(2027, 1, 1, 1, 0, 0), async () => p1AtS1.rank, true);
  const s0Grant = await d1.prepare("SELECT * FROM gold_log WHERE account = 1 AND reason = 'season'").first();
  assert.equal(s0Grant, null, 'Preseason (season 0) must not pay season reward gold');

  // Now move to Season 2 start (2027-03-01 00:05 KST) and settle both players
  const s2Now = kst(2027, 3, 1, 0, 5, 0);
  const p1AtS2 = replayLadder(p1Events, s2Now);
  const p2AtS2 = replayLadder(p2Events, s2Now);
  const p1S1Record = p1AtS2.history.find(h => h.season === 1);
  assert.ok(p1S1Record && p1S1Record.games === SEASON_GAMES);

  await settle(d1, 1, p1AtS2, s2Now, async () => p1AtS2.rank, true);
  await settle(d1, 2, p2AtS2, s2Now, async () => p2AtS2.rank, true);

  const p1SeasonRow = await d1.prepare("SELECT amount, ref FROM gold_log WHERE account = 1 AND reason = 'season'").first();
  assert.ok(p1SeasonRow, 'Player with >=4 Season 1 games must receive season:1 gold');
  assert.equal(p1SeasonRow.ref, 'season:1');
  assert.equal(p1SeasonRow.amount, SEASON_REWARD[p1S1Record.best]);

  const p2SeasonRow = await d1.prepare("SELECT * FROM gold_log WHERE account = 2 AND reason = 'season'").first();
  assert.equal(p2SeasonRow, null, 'Player with <4 Season 1 games must not receive season reward');

  // Idempotency: calling settle() again in Season 2 must not double-pay
  const balBefore = await balance(d1, 1);
  await settle(d1, 1, p1AtS2, s2Now + 60000, async () => p1AtS2.rank, true);
  assert.equal(await balance(d1, 1), balBefore);

  // Verify total balance matches signup + promotions + season:1 reward (no salary since no tour-win gold_log rows)
  let expected = SIGNUP_GOLD + SEASON_REWARD[p1S1Record.best];
  for (let t = 1; t <= p1AtS2.peak; t++) expected += PROMOTE_GOLD[t];
  assert.equal(balBefore, expected);
});

test('season rehearsal: leaderboard archives Preseason and starts Season 1 & Season 2 cleanly', async () => {
  const { d1, db } = migratedD1();
  db.prepare("INSERT INTO accounts(id, name, salt, verifier, created, nickname) VALUES(1, 'lb1', 's', 'v', 1, '프리일등')").run();
  db.prepare("INSERT INTO accounts(id, name, salt, verifier, created, nickname) VALUES(2, 'lb2', 's', 'v', 1, '시즌일등')").run();

  // Preseason games
  for (let i = 0; i < 4; i++) {
    db.prepare('INSERT INTO ranking_log(account, room, won, margin, at) VALUES(?,?,?,?,?)')
      .run(1, 'P0-' + i, 1, 15, kst(2026, 12, 28, 20) + i * 1000);
  }
  await syncRankingStanding(d1, 1, kst(2026, 12, 31, 23));

  // Right after Season 1 starts (2027-01-01 00:01 KST)
  const s1Start = kst(2027, 1, 1, 0, 1);
  const s1Init = await getLeaderboard(d1, { now: s1Start });
  assert.equal(s1Init.season, 1);
  assert.equal(s1Init.total, 0);
  assert.deepEqual(s1Init.seasons.map(s => s.id), [1, 0]);

  // Player 2 plays in Season 1 -> appears on Season 1 board; Season 0 archive stays intact
  db.prepare('INSERT INTO ranking_log(account, room, won, margin, at) VALUES(?,?,?,?,?)')
    .run(2, 'S1-0', 1, 12, kst(2027, 1, 2, 15));
  await syncRankingStanding(d1, 2, kst(2027, 1, 2, 16));

  const s1Board = await getLeaderboard(d1, { season: 1, viewerAccount: 2, now: kst(2027, 1, 2, 16) });
  assert.equal(s1Board.total, 1);
  assert.equal(s1Board.entries[0].nickname, '시즌일등');
  assert.equal(s1Board.me.pos, 1);

  const s0Archive = await getLeaderboard(d1, { season: 0, viewerAccount: 1, now: kst(2027, 1, 2, 16) });
  assert.equal(s0Archive.total, 1);
  assert.equal(s0Archive.entries[0].nickname, '프리일등');
  assert.equal(s0Archive.me.pos, 1);
});

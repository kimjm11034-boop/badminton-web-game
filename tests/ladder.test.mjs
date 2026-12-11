// 랭킹 급수 (user 2026-12-11): tournament-only public tier, 초심 start, harder higher up, promotion shield.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ladderPoints, applyLadder, replayLadder, ladderMarginToPromote, SHIELD_GAMES, seasonOf, seasonStart, SEASON_ONE} from '../game/rules/ladder.js';

test('wins give less and losses take more as the tier goes up (15:10)', () => {
  const at = r => [ladderPoints(r, true, 5).delta, ladderPoints(r, false, 5).delta];
  assert.deepEqual(at(0), [26.3, -5.5]);
  assert.deepEqual(at(2), [20.1, -9.3]);
  assert.deepEqual(at(4), [15.8, -12.1]);
  assert.deepEqual(at(6), [12.3, -14.8]);
  assert.deepEqual(at(7), [10.5, -16.5]);
  for (let r = 1; r < 8; r++) { assert.ok(at(r)[0] < at(r - 1)[0]); assert.ok(at(r)[1] < at(r - 1)[1]); }
});

test('everyone starts at 초심 0P; 100P promotes with up to 30P carried', () => {
  assert.deepEqual(replayLadder([], SEASON_ONE - 1).rank, 0);
  let s = {rank: 0, points: 80};
  s = applyLadder(s, true, 15);                         // (10 + 1.5 x 15) x 1.5 = 48.8 -> 128.8
  assert.equal(s.rank, 1); assert.equal(s.points, 28.8); assert.equal(s.shield, SHIELD_GAMES); assert.equal(s.promoted, true);
});

test('promotion shield: the next 3 games cannot demote, the 4th can', () => {
  let s = {rank: 3, points: 5, shield: 3};
  for (let i = 0; i < 3; i++) { s = applyLadder(s, false, 15); assert.equal(s.rank, 3); assert.equal(s.points, 0); }
  assert.equal(s.shield, 0);
  s = applyLadder(s, false, 15);
  assert.equal(s.rank, 2); assert.equal(s.points, 60); assert.equal(s.demoted, true);
  // 초심 never drops.
  assert.equal(applyLadder({rank: 0, points: 0}, false, 15).points, 0);
});

test('record and promotion margin', () => {
  const r = replayLadder([{won: true, margin: 5}, {won: true, margin: 2}, {won: false, margin: 3}, {won: true, margin: 9}], SEASON_ONE - 1);
  assert.equal(r.games, 4); assert.equal(r.wins, 3); assert.equal(r.losses, 1); assert.equal(r.best, 2);
  assert.deepEqual(r.recent, ['w', 'l', 'w', 'w']);
  assert.equal(ladderMarginToPromote({rank: 0, points: 90}), 0);
  assert.equal(ladderMarginToPromote({rank: 0, points: 0}), undefined);
  assert.equal(ladderMarginToPromote({rank: 7, points: 99}), undefined);
});

// 시즌 (user 2026-12-11): two months from 2027-01-01 KST; one tier down and 0P at each season end; tier rewards from
// season N are usable in N and N+1.
test('seasons: two months each, preseason before 2027', () => {
  const kst = (y, m, d) => Date.UTC(y, m - 1, d) - 9 * 3600000;
  assert.equal(seasonOf(kst(2026, 12, 31)), 0);
  assert.equal(seasonOf(kst(2027, 1, 1)), 1);
  assert.equal(seasonOf(kst(2027, 2, 28)), 1);
  assert.equal(seasonOf(kst(2027, 3, 1)), 2);
  assert.equal(seasonOf(kst(2028, 1, 1)), 7);
  assert.equal(seasonStart(2), kst(2027, 3, 1));
});

test('season end: one tier down at 0P; rewards of the last season stay usable one more season', () => {
  const s1 = seasonStart(1), s2 = seasonStart(2), s3 = seasonStart(3), s4 = seasonStart(4);
  // Season 1: climb to C조 (rank 2) with big wins.
  const wins = Array.from({length: 6}, (_, i) => ({won: true, margin: 15, at: s1 + 1000 + i}));
  const inS1 = replayLadder(wins, s1 + 10000);
  assert.equal(inS1.season, 1); assert.equal(inS1.rank, 2); assert.equal(inS1.seasonBest, 2); assert.equal(inS1.rewardTier, 2);
  // Season 2, no games yet: D조 0P, but the C조 rewards from season 1 are still usable.
  const inS2 = replayLadder(wins, s2 + 10);
  assert.equal(inS2.rank, 1); assert.equal(inS2.points, 0); assert.equal(inS2.seasonBest, 1); assert.equal(inS2.lastSeasonBest, 2); assert.equal(inS2.rewardTier, 2);
  // Season 3: season 2's best (D조) is what counts now.
  const inS3 = replayLadder(wins, s3 + 10);
  assert.equal(inS3.rank, 0); assert.equal(inS3.rewardTier, 1);
  assert.equal(replayLadder(wins, s4 + 10).rewardTier, 0);
  // History lists the seasons that had games; the peak stays.
  assert.deepEqual(inS3.history.map(h => [h.season, h.best, h.games]), [[1, 2, 6]]);
  assert.equal(inS3.peak, 2);
});

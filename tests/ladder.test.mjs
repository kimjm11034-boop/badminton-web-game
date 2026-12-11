// 랭킹 급수 (user 2026-12-11): tournament-only public tier, 초심 start, harder higher up, promotion shield.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ladderPoints, applyLadder, replayLadder, ladderMarginToPromote, SHIELD_GAMES} from '../game/rules/ladder.js';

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
  assert.deepEqual(replayLadder([]).rank, 0);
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
  const r = replayLadder([{won: true, margin: 5}, {won: true, margin: 2}, {won: false, margin: 3}, {won: true, margin: 9}]);
  assert.equal(r.games, 4); assert.equal(r.wins, 3); assert.equal(r.losses, 1); assert.equal(r.best, 2);
  assert.deepEqual(r.recent, ['w', 'l', 'w', 'w']);
  assert.equal(ladderMarginToPromote({rank: 0, points: 90}), 0);
  assert.equal(ladderMarginToPromote({rank: 0, points: 0}), undefined);
  assert.equal(ladderMarginToPromote({rank: 7, points: 99}), undefined);
});

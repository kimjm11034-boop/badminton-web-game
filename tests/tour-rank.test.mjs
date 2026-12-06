// 12-06 (user): tournament games (quick match) count for the tier like single play; friend rooms do not.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Room} from '../server/src/room.js';
import {applyResult} from '../game/rules/ranks.js';

function fakeRoom({quick, doubles = false, seats, score}) {
  const batches = [];
  const DB = {
    prepare(sql) { return {bind(...args) { return {sql, args, all: async () => ({results: []}), first: async () => null, run: async () => {}}; }}; },
    batch: async rows => { batches.push(rows); },
  };
  const ctx = {id: {toString: () => 'ROOM1'}, blockConcurrencyWhile: f => f(), storage: {get: async () => null, put: async () => {}}};
  const room = new Room(ctx, {DB});
  room.cfg = {target: 15, doubles, quick, need: 2};
  room.reportCourt = () => {}; room.broadcast = () => {};
  for (const [seat, account] of Object.entries(seats)) room.seats.set(Number(seat), {account, ws: {send() {}}});
  room.game = {s: {score}};
  return {room, rows: () => batches.flat()};
}
const ranked = rows => rows.filter(r => r.sql.includes('ranked_log')).map(r => ({account: r.args[0], rank: r.args[2], won: r.args[3], margin: r.args[5]}));

test('a quick-match result goes into the tier record of both players with the score margin', async () => {
  const {room, rows} = fakeRoom({quick: true, seats: {0: 1, 2: 2}, score: [15, 9]});
  await room.finish();
  assert.deepEqual(ranked(rows()), [{account: 1, rank: 0, won: 1, margin: 6}, {account: 2, rank: 0, won: 0, margin: 6}]);
  // Same rule as single play: a new player (초심, 0P) gains 19P for a 6-point win.
  assert.equal(applyResult({rank: 0, points: 0}, 0, true, 6).points, 19);
});

test('friend rooms never touch the tier record', async () => {
  const {room, rows} = fakeRoom({quick: false, seats: {0: 1, 2: 2}, score: [15, 3]});
  await room.finish();
  assert.equal(ranked(rows()).length, 0);
  assert.equal(rows().filter(r => r.sql.includes('online_results')).length, 2);
});

test('a leaver loses by the full margin; the partner they left behind is not marked down', async () => {
  const {room, rows} = fakeRoom({quick: true, doubles: true, seats: {0: 1, 1: 2, 2: 3, 3: 4}, score: [4, 6]});
  await room.finish(3);
  assert.deepEqual(ranked(rows()).sort((a, b) => a.account - b.account),
    [{account: 1, rank: 0, won: 1, margin: 15}, {account: 2, rank: 0, won: 1, margin: 15}, {account: 4, rank: 0, won: 0, margin: 15}]);
});

test('doubles: a player who leaves while their partner stays is replaced by the AI at the average tier', async () => {
  const {room, rows} = fakeRoom({quick: true, doubles: true, seats: {0: 1, 1: 2, 2: 3, 3: 4}, score: [4, 6]});
  const ranks = {0: 2, 1: 4, 2: 3, 3: 5}, released = [];
  for (const [seat, p] of room.seats) p.rank = ranks[seat];
  room.game.release = (seat, rank) => released.push([seat, rank]);
  room.humans = [0, 2, 1, 3];
  const waits = []; room.ctx.waitUntil = p => waits.push(p);
  room.leave(3); await Promise.all(waits);
  assert.deepEqual(released, [[3, 4]]);            // (2+4+3+5)/4 = 3.5 -> A조(4)
  assert.equal(room.over, false);
  assert.deepEqual(room.humans, [0, 2, 1]);
  assert.deepEqual(ranked(rows()), [{account: 4, rank: 0, won: 0, margin: 15}]);   // only the leaver, a full-margin loss
  // The partner then leaves too: nobody is left on that team, so it forfeits.
  room.finish = leftSeat => { room.forfeitBy = leftSeat; };
  room.leave(2);
  assert.equal(room.forfeitBy, 2);
});

test('singles still forfeits when a player leaves', async () => {
  const {room} = fakeRoom({quick: true, seats: {0: 1, 2: 2}, score: [3, 2]});
  room.game.release = () => { throw new Error('no AI in singles'); };
  let forfeit = null; room.finish = s => { forfeit = s; };
  room.leave(2);
  assert.equal(forfeit, 2);
});

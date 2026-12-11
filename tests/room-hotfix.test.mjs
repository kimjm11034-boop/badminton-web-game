// 12-11 hotfix (deploy QA on origin/main e8d883d):
//   QA-01 a tournament game that ends while the players leave still pays the winner (gold_log) at the right tier gap.
//   QA-03 a doubles friend room waits for all four friends; the host may start early with AI in the empty seats.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Room} from '../server/src/room.js';
import {tourGold} from '../game/rules/gold.js';

// The Worker runtime pieces room.js uses on a join (WebSocketPair, a 101 Response).
class FakeSocket {
  constructor() { this.sent = []; this.closed = null; this.on = {}; }
  accept() {} send(m) { this.sent.push(m); } close(code) { this.closed = code; }
  addEventListener(type, fn) { (this.on[type] ??= []).push(fn); }
}
globalThis.WebSocketPair = class { constructor() { this[0] = new FakeSocket(); this[1] = new FakeSocket(); } };
const NodeResponse = globalThis.Response;
globalThis.Response = class extends NodeResponse {
  constructor(body, init) { super(body, init?.status === 101 ? {...init, status: 200} : init); this.webSocket = init?.webSocket; }
};

function makeRoom(cfg, DB = null) {
  const waits = [];
  const ctx = {id: {toString: () => 'ROOM1'}, blockConcurrencyWhile: f => f(), storage: {get: async () => null, put: async () => {}},
    waitUntil: p => waits.push(p)};
  const room = new Room(ctx, {DB});
  room.cfg = {target: 15, doubles: false, quick: false, need: 2, ...cfg}; room.exists = true;
  room.reportCourt = () => {};
  return {room, waits};
}
// A player opens the room's websocket (as the Worker forwards it). Returns the seat, or null when turned away.
async function join(room, name, rank = 0) {
  const pair = [];
  const Real = globalThis.WebSocketPair;
  globalThis.WebSocketPair = class extends Real { constructor() { super(); pair.push(this[1]); } };
  try {
    await room.fetch({url: 'https://room/ws?ready=manual', headers: new Headers({Upgrade: 'websocket', 'X-Player-Name': name, 'X-Player-Rank': String(rank)})});
  } finally { globalThis.WebSocketPair = Real; }
  const ws = pair[0];
  if (ws.closed === 4001) return null;
  return JSON.parse(ws.sent.find(m => JSON.parse(m).t === 'hello')).seat;
}
const send = (room, seat, m) => room.message(seat, JSON.stringify(m));
const stubStart = room => { room.start = function () { this.game = {s: {}}; this.startedWith = [...this.seats.keys()].sort(); }; };

// ---- QA-03 ----
test('QA-03: a doubles friend room does not start when only the first two are ready; friends 3 and 4 still get in', async () => {
  const {room} = makeRoom({doubles: true}); stubStart(room);
  assert.equal(await join(room, 'A'), 0); assert.equal(await join(room, 'B'), 2);
  send(room, 0, {t: 'ready'}); send(room, 2, {t: 'ready'});
  assert.equal(room.game, null, 'two ready players do not start a four-seat room');
  assert.equal(await join(room, 'C'), 1); assert.equal(await join(room, 'D'), 3);
  send(room, 1, {t: 'ready'});
  assert.equal(room.game, null);
  send(room, 3, {t: 'ready'});
  assert.deepEqual(room.startedWith, [0, 1, 2, 3], 'starts once all four are in and ready');
  assert.equal(await join(room, 'E'), null, 'a fifth is turned away');
});

test('QA-03: a singles friend room still starts when both are ready', async () => {
  const {room} = makeRoom({doubles: false}); stubStart(room);
  await join(room, 'A'); await join(room, 'B');
  send(room, 0, {t: 'ready'}); assert.equal(room.game, null);
  send(room, 2, {t: 'ready'}); assert.deepEqual(room.startedWith, [0, 2]);
});

test('QA-03: the host may start a doubles friend room early; the empty seats are AI', async () => {
  const {room} = makeRoom({doubles: true}); stubStart(room);
  await join(room, 'A'); await join(room, 'B'); await join(room, 'C');
  assert.equal(room.info().host, 0);
  send(room, 2, {t: 'start_now'});
  assert.equal(room.startNow, undefined, 'only the host can ask');
  send(room, 2, {t: 'ready'});
  send(room, 0, {t: 'start_now'});
  assert.equal(room.game, null, 'waits for C to be ready');
  assert.equal(room.info().startNow, true);
  send(room, 1, {t: 'ready'});
  assert.deepEqual(room.startedWith, [0, 1, 2]);
});

test('QA-03: start-now ends with the host who asked; the one left longest in becomes host', async () => {
  const {room} = makeRoom({doubles: true}); stubStart(room);
  await join(room, 'A'); await join(room, 'B'); await join(room, 'C');
  send(room, 0, {t: 'start_now'});
  room.leave(0);
  assert.equal(room.info().startNow, false);
  assert.equal(room.info().host, 2);
  assert.equal(await join(room, 'D'), 0, 'a newcomer takes the free seat but is not the host');
  assert.equal(room.info().host, 2);
  for (const s of [0, 1, 2]) send(room, s, {t: 'ready'});
  assert.equal(room.game, null, 'three ready players wait for the fourth without a new start-now');
});

test('QA-03: when the one who was not ready leaves a start-now room, the rest start', async () => {
  const {room} = makeRoom({doubles: true}); stubStart(room);
  await join(room, 'A'); await join(room, 'B'); await join(room, 'C');
  send(room, 2, {t: 'ready'}); send(room, 0, {t: 'start_now'});
  assert.equal(room.game, null);
  room.leave(1);
  assert.deepEqual(room.startedWith, [0, 2]);
});

test('QA-03: start-now is ignored in quick match', async () => {
  const {room} = makeRoom({doubles: true, quick: true, need: 4}); stubStart(room);
  room.seats.set(0, {ready: true, joined: 1, ws: null}); room.seats.set(2, {ready: true, joined: 2, ws: null});
  room.firstJoin = Date.now();
  send(room, 0, {t: 'start_now'});
  assert.equal(room.game, null);
  assert.equal(room.startNow, undefined);
});

// ---- QA-01 ----
// A D1 stand-in whose result batch is held until the test lets it go, so players can leave while finish() waits.
function slowDB() {
  const log = [];
  let release; const gate = new Promise(r => { release = r; });
  const DB = {
    prepare(sql) { return {bind(...args) { return {sql, args, all: async () => ({results: []}), first: async () => null, run: async () => { log.push({sql, args}); }}; }}; },
    batch: async rows => { await gate; log.push(...rows); },
  };
  return {DB, log, release};
}
const goldRows = log => log.filter(r => r.sql.includes('INSERT OR IGNORE INTO gold_log'))
  .map(r => ({account: r.args[0], amount: r.args[1], reason: r.args[2], ref: r.args[3]}));
const seat = (account, rank) => ({account, rank, ws: {send() {}}});

test('QA-01: a forfeit win is paid even when the leaver and then the winner are gone before the D1 write ends', async () => {
  const {DB, log, release} = slowDB();
  const {room, waits} = makeRoom({quick: true}, DB);
  room.seats.set(0, seat(1, 2)); room.seats.set(2, seat(2, 5));
  room.game = {s: {score: [6, 4]}};
  room.leave(2);                              // the loser leaves: forfeit, finish() starts and waits on D1
  room.leave(0);                              // the winner closes the tab on 'over'
  assert.equal(room.seats.size, 0);
  assert.equal(waits.length, 1, 'finish() is kept alive with waitUntil');
  release(); await Promise.all(waits);
  const paid = goldRows(log);
  // Winner: tier 2 against the leaver's tier 5 (not the AI tier) -> a 3-step bounty.
  const want = tourGold({won: true, mine: 6, theirs: 4, tier: 2, gap: 3, forfeit: true, firstWin: true, streak: 1}).total;
  assert.deepEqual(paid, [{account: 1, amount: want, reason: 'tour-win', ref: 'tour:ROOM1'}], 'only the winner is paid, the leaver gets nothing');
  assert.equal(log.filter(r => r.sql.includes('ranking_log')).length, 2, 'both results reach ranking_log');
});

test('QA-01: a game that ends on points pays both players after both left', async () => {
  const {DB, log, release} = slowDB();
  const {room, waits} = makeRoom({quick: true, doubles: true}, DB);
  for (const [s, a, r] of [[0, 1, 2], [1, 2, 4], [2, 3, 3], [3, 4, 5]]) room.seats.set(s, seat(a, r));
  room.game = {s: {score: [15, 11]}};
  room.keep(room.finish(null));               // the room loop path
  for (const s of [0, 1, 2, 3]) room.leave(s);
  release(); await Promise.all(waits);
  const paid = goldRows(log).sort((a, b) => a.account - b.account);
  assert.deepEqual(paid.map(p => [p.account, p.reason]), [[1, 'tour-win'], [2, 'tour-win'], [3, 'tour-loss'], [4, 'tour-loss']]);
  // Team A (2, 4) avg 3 vs team B (3, 5) avg 4: the winners beat a team one step higher.
  const want = tourGold({won: true, mine: 15, theirs: 11, tier: 2, gap: 1, firstWin: true, streak: 1}).total;
  assert.equal(paid[0].amount, want);
});

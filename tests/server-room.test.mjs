// 12-11 (server stability): the room Durable Object - snapshot encoding, /init and clean-up, timers, and the checks on
// what clients send (dash cooldown, position lead, swing time, message rate).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, defaults } from '../game/rules/simulation.js';
import { Room, round4, TICK, IDLE_TTL_MS, OVER_TTL_MS } from '../server/src/room.js';

// The snapshot exactly as it was built before 12-11 (Object.fromEntries + a JSON.stringify replacer).
const pickOld = (o, keys) => o ? Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, o[k]])) : null;
const PLAYER_KEYS = ['id', 'x', 'y', 'vx', 'vy', 'jump', 'swing', 'strikeAt', 'hand', 'shot', 'hit', 'aim', 'cutSign', 'dash'];
const SHOT_KEYS = ['id', 'type', 'hand', 'power', 'speed', 'angle', 'error', 'at', 'boost', 'pushed', 'grade', 'mishit', 'kill', 'pressure', 'beaten', 'seq'];
function oldMessage(s) {
  const snap = {phase: s.phase, time: s.time, score: s.score, server: s.server, receiver: s.receiver, last: s.last, rally: s.rally,
    serviceFlight: s.serviceFlight, deadline: s.deadline, event: s.event,
    ball: s.ball ? pickOld(s.ball, ['x', 'y', 'z', 'vx', 'vy', 'vz', 'drag', 'brake', 'early', 'dir']) : null,
    landing: s.landing, gauge: s.gauge, gauges: s.gauges,
    plan: s.plan ? {actor: s.plan.actor, humans: s.plan.humans ? Object.fromEntries(Object.entries(s.plan.humans).map(([k, v]) => [k, pickOld(v, ['x', 'y', 'z', 'at', 'standX', 'standY'])])) : {}} : null,
    players: s.players.map(p => pickOld(p, PLAYER_KEYS)), lastShot: pickOld(s.lastShot, SHOT_KEYS)};
  return JSON.stringify({t: 'state', s: snap}, round4);
}

function fakeCtx() {
  const store = new Map(); let alarm = null;
  const storage = {
    get: async k => store.get(k), put: async (k, v) => { store.set(k, v); },
    getAlarm: async () => alarm, setAlarm: async t => { alarm = t; }, deleteAlarm: async () => { alarm = null; },
    deleteAll: async () => { store.clear(); },
  };
  return {id: {toString: () => 'ROOMID'}, storage, store, alarmAt: () => alarm, blockConcurrencyWhile: f => f(), waitUntil() {}};
}
const socket = () => ({sent: [], closed: null, send(raw) { this.sent.push(JSON.parse(raw)); }, close(code) { this.closed = code; }});
const init = (room, body) => room.fetch(new Request('https://room/init', {method: 'POST', body: JSON.stringify(body)}));

for (const [label, singles, humans, seed] of [['doubles, one human', false, [0], 11], ['singles, two humans', true, [0, 2], 5]]) {
  test('snapshot: the new encoding is byte-identical to the old one over a whole match (' + label + ')', () => {
    let r = seed; const rand = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    const game = createMatch({...defaults, singles, view: 'third', humans, target: 11, pace: .72, gears: {}}, rand, true);
    game.start(3, 3);
    const room = new Room(fakeCtx(), {}); room.game = game;
    const others = Object.fromEntries(humans.filter(h => h).map(h => [h, {x: 0, y: 0}]));
    let compared = 0, bytes = 0;
    for (let i = 0; i < 120 * 60 * 8 && game.s.phase !== 'over'; i++) {
      game.tick(TICK, {x: Math.sin(i / 90), y: Math.cos(i / 70), boost: 1}, others);
      if (i % 2) continue;
      const fresh = room.stateMessage();
      assert.equal(fresh, oldMessage(game.s), 'tick ' + i);
      compared++; bytes += fresh.length;
    }
    assert.ok(compared > 1000, 'compared ' + compared);
    assert.ok(bytes / compared < 2500);
  });
}

test('/init: a live room is not taken over; a finished one starts completely fresh', async () => {
  const ctx = fakeCtx(), room = new Room(ctx, {});
  assert.equal((await init(room, {code: 'ABCDE', target: 15})).status, 200);
  assert.equal(ctx.alarmAt() > Date.now() + IDLE_TTL_MS - 5000, true);
  assert.equal((await init(room, {code: 'ABCDE', target: 21})).status, 409);   // waiting room: busy
  // Pretend a match was played and finished, with an away seat whose reconnect timer is still running.
  const ws = socket(); let left = 0;
  room.leave = () => { left++; };
  room.seats.set(0, {ws, account: null, input: {x: 0, y: 0, boost: 1}, awayTimer: setTimeout(() => room.leave(0), 30)});
  room.seats.set(2, {ws: null, away: Date.now(), account: null, input: {x: 0, y: 0, boost: 1}, awayTimer: setTimeout(() => room.leave(2), 30)});
  room.game = {s: {score: [11, 4]}}; room.reportCourt = () => {};
  await room.finish(null);
  assert.equal(room.over, true);
  assert.ok(ctx.alarmAt() <= Date.now() + OVER_TTL_MS);
  await new Promise(r => setTimeout(r, 60));
  assert.equal(left, 0, 'away timers are cleared when the match ends');
  // The finished room's id comes up again: everything from the last match is gone.
  assert.equal((await init(room, {code: 'ABCDE', target: 21, doubles: true})).status, 200);
  assert.equal(room.seats.size, 0); assert.equal(room.game, null); assert.equal(room.over, false);
  assert.equal(room.recorded, false); assert.equal(room.overMsg, null); assert.equal(room.timer, null);
  assert.deepEqual([room.cfg.target, room.cfg.doubles], [21, true]);
  assert.equal(ws.closed, 4002);
});

test('alarm: an idle room is wiped, a running match is left alone, a finished room is cleared', async () => {
  const ctx = fakeCtx(), room = new Room(ctx, {});
  await init(room, {code: 'IDLE1'});
  room.game = {s: {phase: 'rally'}}; room.over = false;
  await room.alarm();
  assert.equal(room.exists, true); assert.ok(ctx.store.has('cfg')); assert.ok(ctx.alarmAt());   // re-armed
  room.over = true;
  await room.alarm();
  assert.equal(room.exists, false); assert.equal(ctx.store.size, 0); assert.equal(ctx.alarmAt(), null);
  // A lobby nobody started: closed with a message.
  await init(room, {code: 'IDLE2'});
  const ws = socket(); room.seats.set(0, {ws, input: {}}); room.created = Date.now() - 40 * 60000;
  await room.alarm();
  assert.equal(ws.sent.at(-1).code, 'expired'); assert.equal(room.exists, false);
  // A room made before the alarms existed gets one when it wakes up.
  const old = fakeCtx(); old.store.set('cfg', {code: 'OLD00', target: 21});
  const legacy = new Room(old, {}); await new Promise(r => setTimeout(r, 0));
  assert.equal(legacy.exists, true); assert.ok(old.alarmAt());
});

function playing(seat = 0) {
  const room = new Room(fakeCtx(), {});
  room.cfg = {target: 21, doubles: false, quick: false, need: 2};
  room.settings = {...defaults, singles: true};
  room.game = createMatch({...defaults, singles: true, view: 'third', humans: [0, 2], target: 21, pace: .72, gears: {}}, Math.random, true);
  room.game.start(3, 3); room.game.s.phase = 'rally';
  const p = {ws: socket(), input: {x: 0, y: 0, boost: 1}, seen: Date.now()};
  room.seats.set(seat, p);
  return {room, p, s: room.game.s, send: m => room.message(seat, JSON.stringify(m))};
}

test('dash: a boost only inside a window, then the cooldown; a boost that outlives its window is ended', () => {
  const {room, p, s} = playing();
  s.time = 10;
  assert.equal(room.dashBoost(p, 2.1), 2.1);       // opens a window
  s.time = 10.35; assert.equal(room.dashBoost(p, 1.6), 1.6);   // still inside (0.3 s + slack)
  s.time = 10.42; assert.equal(room.dashBoost(p, 2.1), 1);     // cooldown: refused
  s.time = 10.46; assert.equal(room.dashBoost(p, 2.1), 2.1);   // after 0.55 s - slack: a new dash
  // Holding boost 2.2 forever: walking speed once the window has passed.
  const {room: r2, p: p2, s: s2, send} = playing();
  s2.time = 20; send({t: 'input', x: 1, y: 0, boost: 2.2});
  assert.equal(p2.input.boost, 2.2);
  s2.time = 21;
  for (const q of r2.seats.values()) if (q.input.boost > 1 && s2.time > (q.dashUntil ?? -1)) q.input = {...q.input, boost: 1};   // same rule as the loop
  assert.equal(p2.input.boost, 1);
  assert.ok(p2.dashUntil < 21);
});

test('position lead: a forged position gains at most ~LEAD_CAP; a real back-and-forth is not clipped', () => {
  const {room, p} = playing();
  // Forged: every 16 ms the client claims to be 0.5 m further along x than the server has it.
  let gained = 0;
  for (let i = 0; i < 300; i++) gained += room.leadStep(p, .5 * .14, 0, .016).x;   // blend at 16 ms ~ 0.14
  assert.ok(gained < 1.0 + 300 * .016 * 1.05, 'gained ' + gained);   // cap + what the fade gives back (~1 m/s)
  assert.ok(p.leadClipped > 0);
  // Real: lead 0.3 m when starting, give it back when stopping, many times.
  const {room: r2, p: p2} = playing();
  let applied = 0, wanted = 0;
  for (let i = 0; i < 40; i++) for (const d of [.3, -.3]) { applied += Math.abs(r2.leadStep(p2, d, 0, .25).x); wanted += Math.abs(d); }
  assert.equal(p2.leadClipped ?? 0, 0); assert.ok(Math.abs(applied - wanted) < 1e-9);
});

test('swing time: never in the future, never stale, never before the same player\'s last swing', () => {
  const {room, p, s} = playing();
  s.time = 50;
  assert.equal(room.swingTime(p, 49.8), 49.8);
  assert.equal(room.swingTime(p, 60), 50);        // future -> now
  s.time = 51;
  assert.equal(room.swingTime(p, 0), 51);         // far back (a forged "maximum lag") -> now, no rewind
  assert.equal(room.swingTime(p, 50.5), 51);      // earlier than the previous swing -> that swing's time
  assert.equal(room.swingTime(p, NaN), 51);
});

test('swings closer than 80 ms and message floods are dropped', () => {
  const {room, p, send} = playing();
  let swings = 0; room.game.swing = () => { swings++; };
  send({t: 'swing', hand: 'fore', at: room.game.s.time}); send({t: 'swing', hand: 'fore', at: room.game.s.time});
  assert.equal(swings, 1);
  for (let i = 0; i < 400; i++) send({t: 'input', x: 0, y: 0, boost: 1});
  assert.ok(p.dropped >= 400 - 240);
});

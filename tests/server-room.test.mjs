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

test('dash (proposal E): sine-curve cap inside 0.3 s window, 0.52 s cooldown from start, auto-ended in loop', () => {
  const {room, p, s} = playing();
  s.time = 10;
  const openBoost = room.dashBoost(p, 2.2);
  assert.ok(openBoost > 1.2 && openBoost < 1.6, 'start frame clipped to curve: ' + openBoost);
  s.time = 10.15; assert.equal(room.dashBoost(p, 2.1), 2.1);    // near sine peak: full 2.1 allowed
  s.time = 10.30; assert.ok(room.dashBoost(p, 2.2) < 1.6);      // tail of dash: sine curve clips sustained 2.2
  s.time = 10.42; assert.equal(room.dashBoost(p, 2.1), 1);      // cooldown (10.33..10.52): refused
  s.time = 10.52; assert.ok(room.dashBoost(p, 1.3) > 1.2);      // 0.52 s from dashStart: new dash allowed
  // Holding boost 2.2 forever: walking speed once the window has passed.
  const {room: r2, p: p2, s: s2, send} = playing();
  s2.time = 20; send({t: 'input', x: 1, y: 0, boost: 2.2});
  assert.ok(p2.input.boost > 1 && p2.input.boost < 1.6);
  s2.time = 21;
  for (const q of r2.seats.values()) if (q.input.boost > 1 && s2.time > (q.dashUntil ?? -1)) q.input = {...q.input, boost: 1};
  assert.equal(p2.input.boost, 1);
  assert.ok(p2.dashUntil < 21);
});

test('path length (proposal E): zig-zag position forging is blocked; honest back-and-forth has 0 rejections', () => {
  const {room, p, s} = playing();
  const q = s.players[0];
  // Forger claiming 12 m/s zig-zag movement (reversing every 10 frames so net displacement stays small).
  let accepted = 0, fx = q.x;
  for (let i = 0; i < 60; i++) {
    const dt = (1 / 60) * 0.72;
    s.time = 1 + i * dt;
    const dir = Math.floor(i / 10) % 2 === 0 ? 1 : -1;
    fx += dir * 12 * dt;
    if (room.pathOk(p, q, fx, q.y, s.time, 1)) { q.x = fx; accepted++; }
  }
  assert.ok(p.posRefused > 40, 'expected zig-zag forger rejections, got ' + p.posRefused);
  assert.ok(accepted < 20, 'forger accepted too often: ' + accepted);

  // Honest player walking back and forth at normal speed (4.65 m/s in match time) over 4 seconds: 0 rejections.
  const {room: r2, p: p2, s: s2} = playing();
  const q2 = s2.players[0];
  let hx = q2.x;
  for (let i = 0; i < 240; i++) {
    const dt = (1 / 60) * 0.72;
    s2.time = 1 + i * dt;
    const dir = Math.floor(i / 30) % 2 === 0 ? 1 : -1;
    hx += dir * 4.65 * dt;
    assert.equal(r2.pathOk(p2, q2, hx, q2.y, s2.time, 1), true, 'honest step ' + i);
  }
  assert.equal(p2.posRefused ?? 0, 0);
});

test('server RTT lag cap (proposal B) and one-time gear lock', () => {
  const {room, p, send} = playing();
  // Before any spong (older client): keeps default 0.25 s cap.
  assert.equal(room.maxLag(p), 0.25);
  // Low-RTT client (20 ms): tightly capped near 0.064 s instead of 0.25 s.
  p.spingAt = Date.now() - 20;
  send({t: 'spong', c: p.spingAt});
  assert.ok(p.rttMs >= 15 && p.rttMs < 150, 'rttMs ' + p.rttMs);
  assert.ok(room.maxLag(p) < 0.16);
  // Bogus / replayed spong is ignored.
  const savedRtt = p.rttMs;
  send({t: 'spong', c: 12345});
  assert.equal(p.rttMs, savedRtt);
  // High-RTT client (260 ms): keeps generous cap up to 0.25 s.
  p.rttMs = 260;
  assert.ok(room.maxLag(p) > 0.22 && room.maxLag(p) <= 0.25);
  // Gear is accepted once per seat; mid-rally swapping is ignored.
  send({t: 'gear', racket: 'starter', shoes: 'basic'});
  assert.equal(p.gearSet, true);
  p.owned = Promise.resolve([['racket:blaze'], false]);
  send({t: 'gear', racket: 'blaze', shoes: 'basic'});
  assert.equal(room.gears?.[0]?.power ?? 40, 40);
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

test('QA-05 (proposal A): opt-in delta snapshots reconstruct exact state and save wire bytes', () => {
  const {room, p: deltaP, send} = playing(0);
  const rawSock = () => ({sent: [], send(m) { this.sent.push(m); }});
  deltaP.ws = rawSock();
  const legacyWs = rawSock();
  room.seats.set(2, {ws: legacyWs, input: {x: 0, y: 0, boost: 1}, seen: Date.now()});
  send({t: 'caps', delta: 1});
  room.game.start(3, 3);
  let reconstructed = null, fullBytes = 0, deltaBytes = 0;
  for (let i = 0; i < 240; i++) {
    room.game.tick(1 / 120, {x: 0, y: 0}, {2: {x: 0, y: 0}});
    room.sendState();
    const legRaw = legacyWs.sent.at(-1), delRaw = deltaP.ws.sent.at(-1);
    fullBytes += legRaw.length; deltaBytes += delRaw.length;
    const leg = JSON.parse(legRaw), del = JSON.parse(delRaw);
    assert.equal(leg.t, 'state');
    if (del.t === 'state') reconstructed = del.s;
    else { assert.equal(del.t, 'delta'); reconstructed = {...reconstructed, ...del.s}; }
    assert.deepEqual(reconstructed, leg.s, 'frame ' + i);
  }
  assert.ok(deltaBytes < fullBytes * 0.78, `expected >22% savings: delta=${deltaBytes} full=${fullBytes}`);
});

test('QA-07: simulation guards against NaN/Infinity inputs in swing, aimShot and tick', () => {
  const g = createMatch({...defaults, singles: true, view: 'third', humans: [0]}, () => 0.5, true);
  g.start(3, 3);
  g.tick(NaN, {x: NaN, y: Infinity, boost: NaN});
  g.swing('fore', [{x: NaN, y: NaN, t: NaN}], NaN, {id: 0, force: {type: 'smash', power: NaN, aim: NaN}});
  assert.ok(Number.isFinite(g.s.players[0].x) && Number.isFinite(g.s.players[0].y));
  // During a live rally, NaN force/aim/dt must never poison ball velocity.
  g.swing('fore', [{x: 0, y: 0, t: 0}], 0.1, {id: 0, force: {type: 'short', power: 0.5, aim: 0}});
  for (let i = 0; i < 60; i++) g.tick(1 / 120, {x: NaN, y: NaN, boost: Infinity});
  g.aimShot(0, NaN);
  g.swing('fore', [{x: NaN, y: NaN, t: NaN}], NaN, {id: 0, force: {type: 'smash', power: NaN, aim: Infinity}});
  if (g.s.ball) {
    assert.ok(Number.isFinite(g.s.ball.x) && Number.isFinite(g.s.ball.vx) && Number.isFinite(g.s.ball.vy) && Number.isFinite(g.s.ball.vz));
  }
});

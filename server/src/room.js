// One online room = one Durable Object (12-02). The room runs the real match (game/rules/simulation.js); clients only
// send inputs and receive state, so neither side can cheat and nobody has a host advantage. Snapshots go out 30 times
// a second; the match itself steps at 120 Hz.
//   singles: seats 0 (first in) and 2.
//   doubles: seats 0, 2, 1, 3 in joining order - team A = seats 0 and 1, team B = seats 2 and 3. Seats nobody took
//            are played by the AI.
//   friend room (invite code): starts when everyone in the room pressed ready and at least two are in.
//   quick match (queue.js): starts as soon as the matched players are in (or after 12 s with two or more).
import {createMatch, defaults} from '../../game/rules/simulation.js';
import {gearStats} from '../../game/rules/gear.js';

// 12-03: snapshots 40 times a second (was 30) - the client advances the shuttle between them with the same physics.
const TICK = 1 / 120, SNAP_MS = 25, QUICK_WAIT_MS = 12000;
const pick = (o, keys) => o ? Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, o[k]])) : null;
const PLAYER_KEYS = ['id', 'x', 'y', 'vx', 'vy', 'jump', 'swing', 'strikeAt', 'hand', 'shot', 'hit', 'aim', 'cutSign', 'dash'];
const SHOT_KEYS = ['id', 'type', 'hand', 'power', 'speed', 'angle', 'error', 'at', 'boost', 'pushed'];

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env; this.seats = new Map(); this.game = null; this.timer = null;
    this.cfg = {target: 21, doubles: false, quick: false, need: 2}; this.exists = false; this.lastSnap = 0; this.over = false; this.recorded = false;
    // A room exists once /init ran (kept in storage so it survives the object being unloaded before anyone joins).
    ctx.blockConcurrencyWhile(async () => { const c = await ctx.storage.get('cfg'); if (c) { this.exists = true; this.cfg = c; } });
  }
  get order() { return this.cfg.doubles ? [0, 2, 1, 3] : [0, 2]; }
  info() {
    return {exists: this.exists, players: this.order.filter(s => this.seats.has(s)).map(s => ({seat: s, name: this.seats.get(s).name, ready: this.seats.get(s).ready})),
      started: !!this.game, over: this.over, target: this.cfg.target, doubles: this.cfg.doubles, quick: this.cfg.quick, capacity: this.order.length};
  }
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/init') {
      const b = await request.json();
      this.cfg = {target: [11, 15, 21].includes(b.target) ? b.target : 21, doubles: !!b.doubles, quick: !!b.quick, need: Math.max(2, Math.min(4, Number(b.need) || 2))};
      this.exists = true; this.created = Date.now(); await this.ctx.storage.put('cfg', this.cfg);
      return Response.json(this.info());
    }
    if (url.pathname === '/info') return Response.json(this.info());
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', {status: 426});
    const seat = this.order.find(s => !this.seats.has(s));
    const pair = new WebSocketPair(), [client, ws] = Object.values(pair);
    ws.accept();
    if (seat === undefined || this.over || this.game || !this.exists) { ws.send(JSON.stringify({t: 'error', message: '방이 가득 찼거나 이미 시작한 경기입니다.'})); ws.close(4001, 'full'); return new Response(null, {status: 101, webSocket: client}); }
    const player = {ws, name: decodeURIComponent(request.headers.get('X-Player-Name') || '게스트'), account: Number(request.headers.get('X-Account')) || null,
      ready: this.cfg.quick, input: {x: 0, y: 0, boost: 1}};
    this.seats.set(seat, player);
    ws.addEventListener('message', e => this.message(seat, e.data));
    ws.addEventListener('close', () => this.leave(seat));
    ws.addEventListener('error', () => this.leave(seat));
    ws.send(JSON.stringify({t: 'hello', seat, target: this.cfg.target, doubles: this.cfg.doubles, quick: this.cfg.quick}));
    this.broadcast({t: 'lobby', ...this.info()});
    if (this.cfg.quick) {
      this.firstJoin ??= Date.now();
      if (!this.waitTimer) this.waitTimer = setInterval(() => this.maybeStart(), 1000);
    }
    this.maybeStart();
    return new Response(null, {status: 101, webSocket: client});
  }
  maybeStart() {
    if (this.game || this.over) { clearInterval(this.waitTimer); this.waitTimer = null; return; }
    const present = [...this.seats.values()];
    if (this.cfg.quick) {
      const waited = Date.now() - (this.firstJoin ?? Date.now());
      if (present.length >= this.cfg.need || (present.length >= 2 && waited > QUICK_WAIT_MS)) this.start();
      else if (waited > QUICK_WAIT_MS * 2) { this.over = true; this.broadcast({t: 'error', message: '상대가 들어오지 않아 매칭을 취소했습니다. 다시 찾아 주세요.'}); clearInterval(this.waitTimer); this.waitTimer = null; }
      return;
    }
    if (present.length >= 2 && present.every(p => p.ready)) this.start();
  }
  message(seat, raw) {
    const p = this.seats.get(seat); if (!p || typeof raw !== 'string' || raw.length > 4096) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'ping') return p.ws.send(JSON.stringify({t: 'pong', c: m.c, s: this.game?.s.time ?? 0}));
    // Equipment (12-04): racket and shoe ids; the stats come from game/rules/gear.js, never from the client.
    if (m.t === 'gear') { this.gears ??= {}; this.gears[seat] = gearStats({racket: String(m.racket ?? ''), shoes: String(m.shoes ?? '')}); if (this.settings) this.settings.gears = this.gears; return; }
    if (m.t === 'ready') { p.ready = true; this.broadcast({t: 'lobby', ...this.info()}); this.maybeStart(); return; }
    if (!this.game || this.over) return;
    const num = (v, lo, hi) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : 0;
    if (m.t === 'input') {
      p.input = {x: num(m.x, -1, 1), y: num(m.y, -1, 1), boost: m.boost > 1 ? 2.2 : 1};
      // 12-03: the player's own screen leads its movement. Its position is taken when it is plausible - within what
      // a dash could cover since the last message plus a margin - and stays on the player's half of the court.
      const q = this.game.s.players[seat], s = this.game.s;
      if (Number.isFinite(m.px) && Number.isFinite(m.py) && q && s.phase === 'rally') {
        const since = Math.min(.5, (Date.now() - (p.posAt ?? 0)) / 1000), limit = .6 + 4.65 * 2.2 * .72 * since;
        if (Math.hypot(m.px - q.x, m.py - q.y) <= limit) {
          const sd = seat >= 2 ? 1 : -1;
          q.x = Math.max(-3.4, Math.min(3.4, m.px)); q.y = sd * Math.max(.35, Math.min(7.13, sd * m.py));
        }
      }
      p.posAt = Date.now();
    }
    else if (m.t === 'jump') this.game.jump(seat);
    else if (m.t === 'aim') this.game.aimShot(seat, Math.round(num(m.lane, -1, 1)));
    else if (m.t === 'swing') {
      const force = m.force && typeof m.force.type === 'string' ? {type: m.force.type, power: num(m.force.power, 0, 1), aim: num(m.force.aim, -1, 1), lane: !!m.force.lane, auto: !!m.force.auto} : null;
      const points = Array.isArray(m.points) ? m.points.slice(0, 96).map(q => ({x: num(q.x, -2000, 2000), y: num(q.y, -2000, 2000), t: num(q.t, -1e9, 1e12)})) : [];
      // Lag compensation (12-03): m.at is the match time the shuttle was shown at on the player's screen; the swing may
      // meet the shuttle where it was then (up to 0.3 s back), plus the usual keyboard / mouse allowance.
      const at = num(m.at, 0, 1e7), late = Math.max(0, Math.min(.25, this.game.s.time - at));
      this.game.swing(m.hand === 'back' ? 'back' : 'fore', points.length ? points : [{x: 0, y: 0, t: 0}], num(m.seconds, .012, 2), {id: seat, distance: 0, force, at, lookback: late + (force ? .12 : .06)});
    }
  }
  start() {
    clearInterval(this.waitTimer); this.waitTimer = null;
    const humans = this.order.filter(s => this.seats.has(s));
    this.humans = humans;
    const settings = {...defaults, singles: !this.cfg.doubles, view: 'third', humans, target: this.cfg.target, pace: .72, gears: this.gears ?? {}};
    this.settings = settings;
    this.game = createMatch(settings, Math.random, true);
    this.game.start(3); this.over = false;
    this.broadcast({t: 'start', target: this.cfg.target, doubles: this.cfg.doubles, humans, ...this.info()});
    let last = Date.now(), acc = 0;
    this.timer = setInterval(() => {
      const now = Date.now(), dt = Math.min(.1, (now - last) / 1000); last = now;
      acc += dt * settings.pace;
      const s = this.game.s, others = {};
      for (const seat of humans) if (seat !== 0) others[seat] = this.seats.get(seat)?.input ?? {x: 0, y: 0};
      while (acc >= TICK) { this.game.tick(TICK, this.seats.get(0)?.input ?? {x: 0, y: 0}, others); acc -= TICK; }
      if (now - this.lastSnap >= SNAP_MS) { this.lastSnap = now; this.broadcast({t: 'state', s: this.snapshot()}); }
      if (s.phase === 'over') this.finish(null);
    }, 1000 / 60);
  }
  snapshot() {
    const s = this.game.s;
    return {phase: s.phase, time: s.time, score: s.score, server: s.server, receiver: s.receiver, last: s.last, rally: s.rally,
      serviceFlight: s.serviceFlight, deadline: s.deadline, event: s.event,
      ball: s.ball ? pick(s.ball, ['x', 'y', 'z', 'vx', 'vy', 'vz', 'drag', 'brake', 'early', 'dir']) : null,
      landing: s.landing, gauge: s.gauge, gauges: s.gauges,
      plan: s.plan ? {actor: s.plan.actor, humans: s.plan.humans ? Object.fromEntries(Object.entries(s.plan.humans).map(([k, v]) => [k, pick(v, ['x', 'y', 'z', 'at', 'standX', 'standY'])])) : {}} : null,
      players: s.players.map(p => pick(p, PLAYER_KEYS)), lastShot: pick(s.lastShot, SHOT_KEYS)};
  }
  async finish(leftSeat) {
    if (this.over && this.recorded) return;
    this.over = true; clearInterval(this.timer); this.timer = null;
    const s = this.game?.s, score = s ? s.score : [0, 0];
    // Team 0 = seats 0 and 1, team 1 = seats 2 and 3. A player who leaves forfeits for the team.
    const winnerTeam = leftSeat != null ? 1 - (leftSeat >> 1) : score[0] > score[1] ? 0 : 1;
    this.broadcast({t: 'over', score, winnerTeam, winnerSeat: winnerTeam ? 2 : 0, forfeit: leftSeat != null});
    if (this.recorded || !s) return; this.recorded = true;
    const now = Date.now(), rows = [];
    for (const [seat, p] of this.seats) {
      if (!p?.account) continue;
      rows.push(this.env.DB.prepare('INSERT INTO online_results(room, account, won, score, at) VALUES(?,?,?,?,?)')
        .bind(this.ctx.id.toString(), p.account, (seat >> 1) === winnerTeam ? 1 : 0, score.join(':'), now));
    }
    if (rows.length) try { await this.env.DB.batch(rows); } catch (e) { console.error('room result:', e.message); }
  }
  leave(seat) {
    if (!this.seats.has(seat)) return;
    // Record the leaver before removing them so their forfeit lands in their history too.
    if (this.game && !this.over) this.finish(seat);
    this.seats.delete(seat);
    this.broadcast({t: 'left', seat, ...this.info()});
  }
  broadcast(m) { const raw = JSON.stringify(m); for (const p of this.seats.values()) try { p.ws.send(raw); } catch {} }
}

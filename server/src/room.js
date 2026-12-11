// One online room = one Durable Object (12-02). The room runs the real match (game/rules/simulation.js); clients only
// send inputs and receive state, so neither side can cheat and nobody has a host advantage. Snapshots go out 30 times
// a second; the match itself steps at 120 Hz.
//   singles: seats 0 (first in) and 2.
//   doubles: seats 0, 2, 1, 3 in joining order - team A = seats 0 and 1, team B = seats 2 and 3. Seats nobody took
//            are played by the AI.
//   friend room (invite code): starts when every seat is taken and everyone pressed ready. QA-03 (12-11 hotfix): a
//            doubles room no longer starts as soon as two are ready - the third and fourth friend were shut out
//            (4001 full). With two or three in, the host (the one in the room longest) can ask to start now
//            ({t:'start_now'}); it then starts once everyone present is ready, and the empty seats are AI.
//   quick match (queue.js): starts as soon as the matched players are in (or after 12 s with two or more).
//   AI seats play at the average tier of the people in the room (user 12-06). In doubles, a player who leaves while
//   their partner stays is replaced by that AI and the game goes on; only the leaver is recorded as a forfeit loss.
//   Singles, or a team with nobody left, forfeits as before.
//   Reconnect (12-06): a player whose connection drops during the game is not out at once. The AI plays their seat
//   for up to GRACE_MS while their client reconnects with the private `resume` key it got in hello; then they take
//   the seat back where the rally is. Only when the grace time runs out does the drop count as leaving (above).
//   A socket that stays silent for SILENT_MS (no input, no ping) is treated as dropped. A client that leaves on
//   purpose says {t:'bye'} (or closes with code 4000) and leaves at once. A page reload is not leaving: the tab keeps
//   the key (game/screen/match.js localStorage) and resumes the seat.
//   Another device (12-06): a signed-in player's game is listed in D1 active_games while it runs; the Worker asks
//   /seat?account= for that account's seat key (GET /api/match/active) so the player can take the seat on any device.
import {createMatch, defaults} from '../../game/rules/simulation.js';
import {gearStats} from '../../game/rules/gear.js';
import {ownsItem} from '../../game/rules/gold.js';
import {isMaster} from '../../game/rules/masters.js';
import {payTour} from './gold.js';

// 12-03: snapshots 40 times a second (was 30) - the client advances the shuttle between them with the same physics.
// 12-07: the room loop and its snapshot run 60 times a second (was 40). Outgoing messages are not billed by Cloudflare, so
// this costs only bandwidth (~0.76 KB x 60/s per player); it shortens the wait for a snapshot (avg 12.5 -> 8 ms) and for
// an input to be applied (up to 25 -> 17 ms), and lets the clients keep a shorter smoothing buffer.
const TICK = 1 / 120, SNAP_MS = 1000 / 60, QUICK_WAIT_MS = 12000, GRACE_MS = 60000, SILENT_MS = 6000;
// 12-06 (optimisation): snapshots carry numbers to 4 decimals (0.1 mm, 0.1 ms) - full doubles like 0.38267870995020453
// made a snapshot ~1.6 KB; rounded it is about half, sent 40 times a second to every player in the room.
const round4 = (k, v) => typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e4) / 1e4 : v;
const pick = (o, keys) => o ? Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, o[k]])) : null;
const PLAYER_KEYS = ['id', 'x', 'y', 'vx', 'vy', 'jump', 'swing', 'strikeAt', 'hand', 'shot', 'hit', 'aim', 'cutSign', 'dash'];
// 12-04: grade, mishit and the rally-pressure fields travel with the shot so every client shows the same call.
const SHOT_KEYS = ['id', 'type', 'hand', 'power', 'speed', 'angle', 'error', 'at', 'boost', 'pushed', 'grade', 'mishit', 'kill', 'pressure', 'beaten', 'seq'];

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env; this.seats = new Map(); this.game = null; this.timer = null;
    this.cfg = {target: 21, doubles: false, quick: false, need: 2}; this.exists = false; this.lastSnap = 0; this.over = false; this.recorded = false;
    // A room exists once /init ran (kept in storage so it survives the object being unloaded before anyone joins).
    ctx.blockConcurrencyWhile(async () => { const c = await ctx.storage.get('cfg'); if (c) { this.exists = true; this.cfg = c; } });
  }
  get order() { return this.cfg.doubles ? [0, 2, 1, 3] : [0, 2]; }
  // The friend room's host: whoever has been in the room longest (seat order breaks a tie).
  get host() { let best; for (const s of this.order) { const p = this.seats.get(s); if (p && (best === undefined || p.joined < this.seats.get(best).joined)) best = s; } return best ?? null; }
  info() {
    return {exists: this.exists, players: this.order.filter(s => this.seats.has(s)).map(s => ({seat: s, name: this.seats.get(s).name, rank:this.seats.get(s).rank, guest: !this.seats.get(s).account, ready: this.seats.get(s).ready, away: !!this.seats.get(s).away})),
      started: !!this.game, over: this.over, target: this.cfg.target, doubles: this.cfg.doubles, quick: this.cfg.quick, capacity: this.order.length,
      host: this.host, startNow: !!this.startNow};
  }
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/init') {
      const b = await request.json();
      this.cfg = {code: /^[A-Z0-9]{5}$/.test(b.code || '') ? b.code : null, target: [11, 15, 21].includes(b.target) ? b.target : 21, doubles: !!b.doubles, quick: !!b.quick, need: Math.max(2, Math.min(4, Number(b.need) || 2))};
      this.exists = true; this.created = Date.now(); await this.ctx.storage.put('cfg', this.cfg);
      return Response.json(this.info());
    }
    if (url.pathname === '/info') return Response.json(this.info());
    if (url.pathname === '/seat') {
      const account = Number(url.searchParams.get('account')), hit = account ? [...this.seats].find(([, p]) => p.account === account) : null;
      if (!hit || !this.game || this.over) return Response.json({found: false});
      const [seat, p] = hit;
      return Response.json({found: true, seat, key: p.key, away: !!p.away, doubles: this.cfg.doubles, target: this.cfg.target, quick: this.cfg.quick});
    }
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', {status: 426});
    if (url.searchParams.has('resume')) return this.resume(url.searchParams.get('resume'));
    const seat = this.order.find(s => !this.seats.has(s));
    const pair = new WebSocketPair(), [client, ws] = Object.values(pair);
    ws.accept();
    if (seat === undefined || this.over || this.game || !this.exists) { ws.send(JSON.stringify({t: 'error', message: '방이 가득 찼거나 이미 시작한 경기입니다.'})); ws.close(4001, 'full'); return new Response(null, {status: 101, webSocket: client}); }
    const player = {ws, key: crypto.randomUUID(), seen: Date.now(), joined: (this.joins = (this.joins ?? 0) + 1), name: decodeURIComponent(request.headers.get('X-Player-Name') || '게스트'), account: Number(request.headers.get('X-Account')) || null,
      ready: this.cfg.quick && url.searchParams.get('ready')!=='manual', input: {x: 0, y: 0, boost: 1}};
    player.rank=Number(request.headers.get('X-Player-Rank'))||0;this.seats.set(seat, player);
    // 금화 상점 (12-09): what this account bought, so a racket or shoes it does not own cannot be brought into the game.
    if (player.account && this.env.DB) player.owned = Promise.all([
      this.env.DB.prepare('SELECT item FROM owned_items WHERE account = ?').bind(player.account).all().then(r => r.results.map(x => x.item)),
      this.env.DB.prepare('SELECT name FROM accounts WHERE id = ?').bind(player.account).first().then(r => isMaster(r?.name))]).catch(() => [[], false]);
    this.listen(seat, ws);
    ws.send(JSON.stringify({t: 'hello', seat, resume: player.key, target: this.cfg.target, doubles: this.cfg.doubles, quick: this.cfg.quick}));
    this.broadcast({t: 'lobby', ...this.info()});
    if (this.cfg.quick) {
      this.firstJoin ??= Date.now();
      if (!this.waitTimer) this.waitTimer = setInterval(() => this.maybeStart(), 1000);
    }
    this.maybeStart();
    return new Response(null, {status: 101, webSocket: client});
  }
  // Every socket of a seat reports to the seat only while it is the seat's current socket (a resumed seat may still
  // hear the old one closing).
  listen(seat, ws) {
    ws.addEventListener('message', e => { const p = this.seats.get(seat); if (p?.ws === ws) { p.seen = Date.now(); this.message(seat, e.data); } });
    // Close code 4000 = the client left on purpose (online.js close): free the seat now, no reconnect wait.
    const gone = e => { if (this.seats.get(seat)?.ws === ws) e?.code === 4000 ? this.leave(seat) : this.drop(seat); };
    ws.addEventListener('close', gone); ws.addEventListener('error', () => gone());
  }
  // A dropped connection: before the start (or after the end) the seat is simply free; during the game the AI keeps
  // the seat warm for GRACE_MS.
  drop(seat) {
    const p = this.seats.get(seat); if (!p || p.away) return;
    if (!this.game || this.over) return this.leave(seat);
    const old = p.ws; p.ws = null; p.away = Date.now(); p.input = {x: 0, y: 0, boost: 1};
    try { old?.close(4004, 'dropped'); } catch {}
    const rank = this.averageRank();
    this.game.release?.(seat, rank); this.humans = (this.humans ?? []).filter(s => s !== seat);
    p.awayTimer = setTimeout(() => { if (this.seats.get(seat) === p && p.away) this.leave(seat); }, GRACE_MS);
    this.broadcast({t: 'away', seat, ai: rank, grace: GRACE_MS, ...this.info()});
  }
  resume(key) {
    const pair = new WebSocketPair(), [client, ws] = Object.values(pair);
    ws.accept();
    // Only a running (or just finished) game is resumed; before the start a dropped seat is simply free again.
    const seat = key && (this.game || this.overMsg) ? [...this.seats].find(([, q]) => q.key === key)?.[0] : undefined;
    if (seat === undefined) {
      ws.send(this.overMsg ?? JSON.stringify({t: 'error', code: 'expired', message: '재접속 시간이 지나 경기에서 빠졌습니다.'}));
      ws.close(4002, 'expired'); return new Response(null, {status: 101, webSocket: client});
    }
    const p = this.seats.get(seat), old = p.ws, wasAway = !!p.away;
    clearTimeout(p.awayTimer); p.away = null; p.ws = ws; p.seen = Date.now(); p.posAt = 0;
    this.listen(seat, ws);
    try { old?.close(4003, 'replaced'); } catch {}
    if (wasAway && this.game && !this.over) { this.game.claim?.(seat); if (!this.humans.includes(seat)) this.humans.push(seat); }
    ws.send(JSON.stringify({...this.info(), t: 'hello', seat, resume: p.key, resumed: true, started: !!this.game}));
    if (this.overMsg) ws.send(this.overMsg);
    else if (this.game) ws.send(JSON.stringify({t: 'state', s: this.snapshot()}, round4));
    if (wasAway) this.broadcast({t: 'back', seat, ...this.info()});
    return new Response(null, {status: 101, webSocket: client});
  }
  maybeStart() {
    if (this.game || this.over) { clearInterval(this.waitTimer); this.waitTimer = null; return; }
    const present = [...this.seats.values()];
    if (this.cfg.quick) {
      const waited = Date.now() - (this.firstJoin ?? Date.now());
      if (present.every(p=>p.ready) && (present.length >= this.cfg.need || (present.length >= 2 && waited > QUICK_WAIT_MS))) this.start();
      else if (present.length < 2 && waited > QUICK_WAIT_MS * 2) { this.over = true; this.broadcast({t: 'error', message: '상대가 들어오지 않아 매칭을 취소했습니다. 다시 찾아 주세요.'}); clearInterval(this.waitTimer); this.waitTimer = null; }
      return;
    }
    if (present.length < 2 || !present.every(p => p.ready)) return;
    if (present.length >= this.order.length || this.startNow) this.start();
  }
  message(seat, raw) {
    const p = this.seats.get(seat); if (!p || typeof raw !== 'string' || raw.length > 4096) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'bye') return this.leave(seat);
    if (m.t === 'ping') return p.ws.send(JSON.stringify({t: 'pong', c: m.c, s: this.game?.s.time ?? 0}));
    // Equipment (12-04): racket and shoe ids; the stats come from game/rules/gear.js, never from the client.
    if (m.t === 'gear') {
      // 12-11: a guest has no ranking tier (rank 0, shown as 손님); the browser's own tier is no longer taken.
      // Only items the player owns (12-09); anything else plays as the starter racket / basic shoes.
      const want = {racket: String(m.racket ?? ''), shoes: String(m.shoes ?? '')};
      Promise.resolve(p.owned ?? [[], false]).then(([owned, master]) => {
        const kit = Object.fromEntries(Object.entries(want).map(([k, id]) => [k, ownsItem(owned, k + ':' + id, master) ? id : '']));
        this.gears ??= {}; this.gears[seat] = gearStats(kit); if (this.settings) this.settings.gears = this.gears;
      });
      return; }
    if (m.t === 'ready') { p.ready = true; this.broadcast({t: 'lobby', ...this.info()}); this.maybeStart(); return; }
    // QA-03: only the host of a friend room, before the start; pressing it also counts as the host's ready.
    if (m.t === 'start_now') {
      if (this.cfg.quick || this.game || this.over || seat !== this.host) return;
      p.ready = true; this.startNow = true; this.broadcast({t: 'lobby', ...this.info()}); this.maybeStart(); return;
    }
    if (!this.game || this.over) return;
    const num = (v, lo, hi) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : 0;
    if (m.t === 'input') {
      p.input = {x: num(m.x, -1, 1), y: num(m.y, -1, 1), boost: Math.max(1, num(m.boost, 1, 2.2))};   // 12-04: eased dash curve
      // 12-03: the player's own screen leads its movement. Its position is taken when it is plausible - within what
      // a dash could cover since the last message plus a margin - and stays on the player's half of the court.
      const q = this.game.s.players[seat], s = this.game.s;
      const canWalk=s.phase==='rally'||(s.phase==='serve'&&seat!==s.server&&seat!==s.receiver);
      if (Number.isFinite(m.px) && Number.isFinite(m.py) && q && canWalk) {
        const since = Math.min(.5, (Date.now() - (p.posAt ?? 0)) / 1000), limit = .6 + 4.65 * 2.2 * .72 * since;
        if (Math.hypot(m.px - q.x, m.py - q.y) <= limit) {
          const sd = seat >= 2 ? 1 : -1;
          const edge=this.settings.width*.5*(this.settings.singles?5.18/6.10:1)+.36;
          const blend=1-Math.exp(-Math.min(since,.1)*9);
          q.x += (Math.max(-edge,Math.min(edge,m.px))-q.x)*blend;
          q.y += (sd*Math.max(.35,Math.min(this.settings.length*.5+.43,sd*m.py))-q.y)*blend;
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
  reportCourt(active){
    const lobby=this.env.QUEUE.get(this.env.QUEUE.idFromName('global'));
    this.ctx.waitUntil(lobby.fetch('https://lobby/courts',{method:'POST',body:JSON.stringify({room:this.ctx.id.toString(),active})}).catch(()=>{}));
  }
  start() {
    clearInterval(this.waitTimer); this.waitTimer = null;
    const humans = this.order.filter(s => this.seats.has(s));
    this.humans = humans;
    this.aiRank = this.averageRank();
    const settings = {...defaults, singles: !this.cfg.doubles, view: 'third', humans, target: this.cfg.target, pace: .72, gears: this.gears ?? {}};
    this.settings = settings;
    this.game = createMatch(settings, Math.random, true);
    this.game.start(this.aiRank, this.aiRank); this.over = false;
    this.broadcast({t: 'start', target: this.cfg.target, doubles: this.cfg.doubles, humans, ...this.info()});
    this.listActive();
    this.reportCourt(true);
    let last = Date.now(), acc = 0, reported=last;
    // 12-07: a self-timed loop on a fixed 25 ms grid - each round is scheduled for its own slot, so the work done in a
    // round (simulation + snapshot) does not push the next one later (measured: setInterval(25) gave ~31 ms gaps).
    let slot = Date.now();
    const round = () => {
      if (!this.timer) return;
      try { loop(); } finally {
        slot += SNAP_MS; const now = Date.now();
        if (now - slot > 200) slot = now;   // fell far behind (object paused): start a fresh grid
        if (this.timer) this.timer = setTimeout(round, Math.max(0, slot - now));
      }
    };
    const loop = () => {
      const now = Date.now(), dt = Math.min(.1, (now - last) / 1000); last = now;
      if(now-reported>=20000){reported=now;this.reportCourt(true);}
      // Silent sockets count as dropped; with nobody connected the match waits instead of playing AI against AI.
      if (now - (this.checked ?? 0) >= 1000) { this.checked = now; for (const [seat, q] of this.seats) if (q.ws && now - q.seen > SILENT_MS) this.drop(seat); }
      if (!this.game || this.over) return;
      if (![...this.seats.values()].some(q => q.ws)) return;
      acc += dt * settings.pace;
      const s = this.game.s, others = {};
      for (const seat of this.humans) if (seat !== 0) others[seat] = this.seats.get(seat)?.input ?? {x: 0, y: 0};
      while (acc >= TICK) { this.game.tick(TICK, this.seats.get(0)?.input ?? {x: 0, y: 0}, others); acc -= TICK; }
      // 12-07: one steady snapshot per loop (every 25 ms). The loop used to run at 60 Hz and send when 25 ms had passed,
      // so snapshots came 17 and 33 ms apart in turn (measured p50 29 ms, jittery) and the clients' smoothing had to
      // cover the long gaps.
      this.lastSnap = now; this.broadcastRaw(JSON.stringify({t: 'state', s: this.snapshot()}, round4));
      if (s.phase === 'over') this.keep(this.finish(null));
    };
    this.timer = setTimeout(round, SNAP_MS);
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
  // QA-01 (12-11 hotfix): everything finish() needs from the room is fixed here, before the first await - the
  // seats, the AI tier and each team's average tier. A leaver's seat is deleted right after this call (leave), and
  // the winner may close the tab as soon as 'over' arrives; reading this.seats after the D1 write paid nobody.
  async finish(leftSeat) {
    if (this.over && this.recorded) return;
    const roster = [...this.seats.entries()], ai = this.averageRank();
    this.reportCourt(false);
    this.over = true; clearTimeout(this.timer); this.timer = null;
    const s = this.game?.s, score = s ? s.score : [0, 0];
    // Team 0 = seats 0 and 1, team 1 = seats 2 and 3. A player who leaves forfeits for the team.
    const winnerTeam = leftSeat != null ? 1 - (leftSeat >> 1) : score[0] > score[1] ? 0 : 1;
    this.unlistActive(roster.map(([, p]) => p.account));
    this.overMsg = JSON.stringify({t: 'over', score, winnerTeam, winnerSeat: winnerTeam ? 2 : 0, forfeit: leftSeat != null});
    this.broadcastRaw(this.overMsg);
    if (this.recorded || !s) return; this.recorded = true;
    const now = Date.now(), rows = [];
    // 12-06 (user): tournament games (quick match, not friend rooms) count for the tier exactly like single play - each
    // player's result goes into ranked_log at their own current tier, with the score margin (a forfeit counts as the
    // full target margin for the one who left), so points, promotion and demotion follow game/rules/ranks.js.
    const margin = leftSeat != null ? this.cfg.target : Math.abs(score[0] - score[1]);
    for (const [seat, p] of roster) {
      if (!p?.account) continue;
      const won = (seat >> 1) === winnerTeam ? 1 : 0;
      rows.push(this.env.DB.prepare('INSERT INTO online_results(room, account, won, score, at) VALUES(?,?,?,?,?)')
        .bind(this.ctx.id.toString(), p.account, won, score.join(':'), now));
      // 랭킹 (12-11): tournament results go to ranking_log only (game/rules/ladder.js), not the single-play tier.
      // A team-mate who stayed when their partner left is not marked down; the leaver is.
      if (this.cfg.quick && (won || leftSeat == null || seat === leftSeat))
        rows.push(this.env.DB.prepare('INSERT OR IGNORE INTO ranking_log(account, room, won, margin, at) VALUES(?,?,?,?,?)')
          .bind(p.account, this.ctx.id.toString(), won, margin, now));
    }
    if (rows.length) try { await this.env.DB.batch(rows); } catch (e) { console.error('room result:', e.message); }
    if (this.cfg.quick) await this.payGold(score, winnerTeam, leftSeat, now, roster, ai);
  }
  // 금화 (12-09): tournament games pay each signed-in player who stayed (the one who left gets nothing). The tier gap is
  // the other team's average tier minus their own team's (an AI seat counts at the room's AI tier). Each player gets
  // their own breakdown as {t:'gold'} after 'over'.
  // `roster` and `ai` are the room as it was when the game ended (finish), not as it is after the D1 write.
  async payGold(score, winnerTeam, leftSeat, now, roster = [...this.seats.entries()], ai = this.averageRank()) {
    const id = this.ctx.id.toString(), at = new Map(roster);
    const teamRank = t => { const seats = this.cfg.doubles ? [t * 2, t * 2 + 1] : [t * 2];
      return seats.reduce((sum, x) => sum + (at.has(x) ? Number(at.get(x).rank) || 0 : ai), 0) / seats.length; };
    for (const [seat, p] of roster) {
      if (!p?.account || seat === leftSeat) continue;
      const team = seat >> 1;
      try {
        const gold = await payTour(this.env.DB, p.account, {room: id, won: team === winnerTeam, mine: score[team], theirs: score[1 - team],
          rank: Number(p.rank) || 0, gap: teamRank(1 - team) - teamRank(team), forfeit: leftSeat != null}, now);
        if (gold && p.ws) try { p.ws.send(JSON.stringify({t: 'gold', ...gold})); } catch {}
      } catch (e) { console.error('tour gold:', e.message); }
    }
  }
  // D1 active_games: which room each signed-in player is in (another device finds it there).
  listActive() {
    if (!this.cfg.code || !this.env.DB) return;
    const rows = [...this.seats.values()].filter(p => p.account).map(p => this.env.DB.prepare('INSERT INTO active_games(account, code, at) VALUES(?,?,?) ON CONFLICT(account) DO UPDATE SET code = excluded.code, at = excluded.at').bind(p.account, this.cfg.code, Date.now()));
    if (rows.length) this.ctx.waitUntil(this.env.DB.batch(rows).catch(e => console.error('active games:', e.message)));
  }
  unlistActive(accounts) {
    if (!this.cfg.code || !this.env.DB) return;
    const rows = accounts.filter(Boolean).map(a => this.env.DB.prepare('DELETE FROM active_games WHERE account = ? AND code = ?').bind(a, this.cfg.code));
    if (rows.length) this.ctx.waitUntil(this.env.DB.batch(rows).catch(e => console.error('active games:', e.message)));
  }
  averageRank() {
    const ranks = [...this.seats.values()].map(p => Number(p.rank) || 0);
    return ranks.length ? Math.max(0, Math.min(7, Math.round(ranks.reduce((a, b) => a + b, 0) / ranks.length))) : 3;
  }
  // The one who left a doubles game their partner is still playing: a loss by the full target, like any forfeit.
  async recordLeaver(seat, p) {
    if (!p?.account || !this.env.DB) return;
    const now = Date.now(), score = this.game?.s?.score ?? [0, 0], id = this.ctx.id.toString();
    const rows = [this.env.DB.prepare('INSERT INTO online_results(room, account, won, score, at) VALUES(?,?,?,?,?)').bind(id, p.account, 0, score.join(':'), now)];
    if (this.cfg.quick) rows.push(this.env.DB.prepare('INSERT OR IGNORE INTO ranking_log(account, room, won, margin, at) VALUES(?,?,?,?,?)')
      .bind(p.account, id, 0, this.cfg.target, now));
    try { await this.env.DB.batch(rows); } catch (e) { console.error('room leaver:', e.message); }
  }
  leave(seat) {
    if (!this.seats.has(seat)) return;
    clearTimeout(this.seats.get(seat).awayTimer);
    if (this.game) this.unlistActive([this.seats.get(seat).account]);
    if (this.game && !this.over && this.cfg.doubles && this.seats.has(seat ^ 1)) {
      const p = this.seats.get(seat), rank = this.averageRank();
      this.game.release?.(seat, rank); this.humans = (this.humans ?? []).filter(s => s !== seat);
      this.seats.delete(seat);
      const done = this.recordLeaver(seat, p); this.ctx.waitUntil?.(done);
      this.broadcast({t: 'left', seat, ai: rank, ...this.info()});
      return;
    }
    // Record the leaver before removing them so their forfeit lands in their history too.
    if (this.game && !this.over) this.keep(this.finish(seat));
    // QA-03: a start-now request belongs to the host who made it; the next host decides again.
    if (!this.game && seat === this.host) this.startNow = false;
    this.seats.delete(seat);
    this.broadcast({t: 'left', seat, ...this.info()});
    // The one who was not ready left: everyone still in may now be ready (start-now rooms).
    if (!this.game && !this.over && !this.cfg.quick) this.maybeStart();
  }
  // QA-01: the D1 result and gold writes outlive the sockets - the object is kept up until they are done.
  keep(task) { if (task) this.ctx.waitUntil?.(task); return task; }
  broadcast(m) { this.broadcastRaw(JSON.stringify(m)); }
  broadcastRaw(raw) { for (const p of this.seats.values()) if (p.ws) try { p.ws.send(raw); } catch {} }
}

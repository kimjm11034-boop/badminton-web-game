// Quick match (12-02, 12-13 MMR matchmaking): one Durable Object holds the waiting players for singles and doubles.
// Players wait on a WebSocket; as soon as a skill-compatible match can be made the queue opens a room and sends each
// player a signed ticket for it.
// - Singles: pairs two players within an expanding MMR window (base 120 MMR, +40 every 3 s, unlimited after 30 s).
// - Doubles: groups four players within an expanding MMR spread and assigns balanced 2v2 teams (highest+lowest vs middle+middle).
//   After DOUBLES_WAIT_MS (20 s), 2-3 players start and AI fills the empty seats.
import {ticket, newCode} from './tickets.js';
import {DEFAULT_MMR} from '../../game/rules/ladder.js';

const NEED = {singles: 2, doubles: 4}, DOUBLES_WAIT_MS = 20000;
const BASE_MMR_TOL = 120, MMR_EXPAND_STEP = 40, MMR_EXPAND_MS = 3000, MMR_UNLIMITED_MS = 30000;
export const COURT_TTL_MS = 300000;

export function mmrTolerance(waitMs) {
  const w = Math.max(0, Number(waitMs) || 0);
  if (w >= MMR_UNLIMITED_MS) return Infinity;
  return BASE_MMR_TOL + Math.floor(w / MMR_EXPAND_MS) * MMR_EXPAND_STEP;
}

const playerMmr = p => (Number.isFinite(Number(p?.mmr)) ? Number(p.mmr) : DEFAULT_MMR);
const playerKey = p => (p?.account ? 'a:' + p.account : 'n:' + (p?.name || ''));

// Pair 4 players sorted by MMR [p0 <= p1 <= p2 <= p3] into Team A (p0+p3, seats 0,1) vs Team B (p1+p2, seats 2,3).
export function buildSeatPlan(group, doubles) {
  if (!doubles || group.length < 4) return null;
  const sorted = [...group].sort((a, b) => playerMmr(a) - playerMmr(b));
  // Team A = seats 0 & 1 (lowest + highest), Team B = seats 2 & 3 (two middle players).
  return [
    {key: playerKey(sorted[0]), seat: 0},
    {key: playerKey(sorted[3]), seat: 1},
    {key: playerKey(sorted[1]), seat: 2},
    {key: playerKey(sorted[2]), seat: 3},
  ];
}

// Pure MMR group picker (unit-tested in tests/ranking-mmr.test.mjs).
export function pickMatchGroup(list, mode, now = Date.now()) {
  const pool = list.filter(p => !p.gone);
  if (mode === 'singles') {
    if (pool.length < NEED.singles) return null;
    let bestPair = null, bestScore = Infinity;
    for (let i = 0; i < pool.length; i++) {
      const a = pool[i], tolA = mmrTolerance(now - (a.since ?? now));
      for (let j = i + 1; j < pool.length; j++) {
        const b = pool[j], tolB = mmrTolerance(now - (b.since ?? now));
        const gap = Math.abs(playerMmr(a) - playerMmr(b));
        if (gap > Math.max(tolA, tolB)) continue;
        // Favor smallest MMR gap, gently prioritizing players who waited longer.
        const waitSec = Math.max(0, (now - Math.min(a.since ?? now, b.since ?? now)) / 1000);
        const score = gap - waitSec * 3;
        if (score < bestScore) { bestScore = score; bestPair = [a, b]; }
      }
    }
    return bestPair;
  }

  // Doubles: 4-player MMR-clustered group when >= 4 waiting
  if (pool.length >= NEED.doubles) {
    const sorted = [...pool].sort((a, b) => playerMmr(a) - playerMmr(b));
    let bestGroup = null, bestScore = Infinity;
    for (let i = 0; i <= sorted.length - 4; i++) {
      const win = sorted.slice(i, i + 4);
      const spread = playerMmr(win[3]) - playerMmr(win[0]);
      const oldestWait = Math.max(...win.map(p => Math.max(0, now - (p.since ?? now))));
      // Doubles allows a slightly wider 4-player total spread (1.4x pairwise tolerance)
      const tol = mmrTolerance(oldestWait);
      const allowed = tol === Infinity ? Infinity : tol * 1.4;
      if (spread > allowed) continue;
      // Team balance score: |(p0 + p3) - (p1 + p2)| + spread penalty - wait priority
      const imbalance = Math.abs((playerMmr(win[0]) + playerMmr(win[3])) - (playerMmr(win[1]) + playerMmr(win[2])));
      const score = spread + imbalance * 0.5 - (oldestWait / 1000) * 4;
      if (score < bestScore) { bestScore = score; bestGroup = win; }
    }
    return bestGroup;
  }

  // Doubles partial fallback (2 or 3 players) after DOUBLES_WAIT_MS
  if (pool.length >= 2 && now - (pool[0].since ?? now) > DOUBLES_WAIT_MS) {
    return pool.slice(0, pool.length);
  }
  return null;
}

export class Queue {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; this.waiting = {singles: [], doubles: []}; this.timer = null; this.courts = new Map(); this.busy = {}; }
  pruneCourts(now = Date.now()) { for (const [room, last] of this.courts) if (now - last > COURT_TTL_MS) this.courts.delete(room); }
  async fetch(request) {
    const url = new URL(request.url);
    if(url.hostname==='lobby'){
      if(url.pathname==='/courts' && request.method==='POST'){
        const {room,active}=await request.json();
        if(active)this.courts.set(room,Date.now());else this.courts.delete(room);
        this.pruneCourts();
        return new Response(null,{status:204});
      }
      if(url.pathname==='/status'){
        this.pruneCourts();
        return Response.json({waiting:this.waiting.singles.length+this.waiting.doubles.length,courts:this.courts.size});
      }
    }
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', {status: 426});
    const mode=url.searchParams.get('mode')==='doubles'?'doubles':'singles';
    const pair = new WebSocketPair(), [client, ws] = Object.values(pair);
    ws.accept();
    const mmrHeader = Number(request.headers.get('X-Player-Mmr'));
    const player = {
      ws, mode,
      target: url.searchParams.get('target') === '15' ? 15 : 21,
      name: decodeURIComponent(request.headers.get('X-Player-Name') || '게스트'),
      account: request.headers.get('X-Account') || null,
      mmr: Number.isFinite(mmrHeader) && mmrHeader > 0 ? mmrHeader : DEFAULT_MMR,
      rank: Number(request.headers.get('X-Player-Rank')) || 0,
      since: Date.now(),
      base: request.headers.get('X-WS-Base'),
    };
    this.waiting[mode].push(player);
    const drop = () => { player.gone = true; this.waiting[mode] = this.waiting[mode].filter(p => p !== player); this.status(mode); };
    ws.addEventListener('close', drop); ws.addEventListener('error', drop);
    ws.addEventListener('message', e => { if (e.data === '"ping"' || e.data === 'ping') try { ws.send('"pong"'); } catch {} });
    this.status(mode);
    await this.match(mode);
    if (!this.timer) this.timer = setInterval(() => { for (const m of ['singles', 'doubles']) this.match(m); if (!this.waiting.singles.length && !this.waiting.doubles.length) { clearInterval(this.timer); this.timer = null; } }, 2000);
    return new Response(null, {status: 101, webSocket: client});
  }
  status(mode) {
    const list = this.waiting[mode];
    for (const p of list) {
      try { p.ws.send(JSON.stringify({t: 'queue', mode, waiting: list.length, need: NEED[mode], mmr: p.mmr})); } catch {}
    }
  }
  async match(mode) {
    if (this.busy[mode]) return;
    const group = pickMatchGroup(this.waiting[mode], mode, Date.now());
    if (!group) return;
    this.waiting[mode] = this.waiting[mode].filter(p => !group.includes(p));
    this.busy[mode] = true;
    try {
      const {code, tickets} = await this.openRoom(mode, group);
      const ready = group.filter(p => !p.gone);
      if (ready.length < 2) {
        if (ready.length) this.waiting[mode] = [...ready, ...this.waiting[mode]];
      } else {
        for (const p of ready) {
          try { p.ws.send(JSON.stringify({t: 'matched', code, name: p.name, ticket: tickets.get(p), ws: p.base + '/ws/room/' + code, players: ready.length})); p.ws.close(1000, 'matched'); } catch {}
        }
      }
    } catch (e) {
      console.error(JSON.stringify({at: 'queue.match', mode, players: group.length, error: e.message}));
      this.waiting[mode] = [...group.filter(p => !p.gone), ...this.waiting[mode]];
    } finally {
      this.busy[mode] = false;
      this.status(mode);
    }
  }
  async openRoom(mode, group) {
    const seatPlan = buildSeatPlan(group, mode === 'doubles');
    for (let tries = 0; ; tries++) {
      const code = newCode();
      const res = await this.env.ROOMS.get(this.env.ROOMS.idFromName(code), {locationHint: 'apac'}).fetch('https://room/init', {method: 'POST',
        body: JSON.stringify({code, target: group[0].target, doubles: mode === 'doubles', quick: true, need: group.length, seatPlan})});
      if (res.ok) {
        const tickets = new Map(await Promise.all(group.map(async p => [p, await ticket(this.env, code, p.name, p.account)])));
        return {code, tickets};
      }
      if (res.status !== 409 || tries >= 4) throw new Error('room init ' + res.status);
    }
  }
}

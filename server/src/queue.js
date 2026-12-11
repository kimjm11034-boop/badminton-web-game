// Quick match (12-02): one Durable Object holds the waiting players for singles and doubles. Players wait on a
// WebSocket; as soon as a match can be made the queue opens a 21-point room and sends each player a signed ticket
// for it. Singles needs two players. Doubles starts with four, or with two or three after 20 s (AI fills the rest).
// 12-11 (stability): a match is made in two steps. The group is taken off the list (so the 2 s timer and a new
// arrival cannot match the same people twice while the room is being set up), the room is initialised, and only when
// that and the tickets worked are the players told. If anything fails the group goes back to the front of the list,
// in the same order, minus anyone who left meanwhile - nobody vanishes from the queue any more.
// The queue named 'global' also counts the courts in play for GET /api/lobby/status (rooms report start / heartbeat /
// end, see room.js reportCourt).
import {ticket, newCode} from './tickets.js';

const NEED = {singles: 2, doubles: 4}, DOUBLES_WAIT_MS = 20000;
// A court that has not reported for this long is dropped (its room was unloaded without saying it ended).
// Rooms send a heartbeat every COURT_BEAT_MS (room.js), so a live court is never older than that.
export const COURT_TTL_MS = 300000;

export class Queue {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; this.waiting = {singles: [], doubles: []}; this.timer = null; this.courts = new Map(); this.busy = {}; }
  pruneCourts(now = Date.now()) { for (const [room, last] of this.courts) if (now - last > COURT_TTL_MS) this.courts.delete(room); }
  async fetch(request) {
    const url = new URL(request.url);
    // Internal calls use this host. Public sockets are forwarded with the browser's URL.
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
    const player = {ws, mode, target:url.searchParams.get('target')==='15'?15:21, name: decodeURIComponent(request.headers.get('X-Player-Name') || '게스트'),
      account: request.headers.get('X-Account') || null, since: Date.now(), base: request.headers.get('X-WS-Base')};
    this.waiting[mode].push(player);
    // `gone` also covers a player who leaves while their group is being matched (not on the list at that moment).
    const drop = () => { player.gone = true; this.waiting[mode] = this.waiting[mode].filter(p => p !== player); this.status(mode); };
    ws.addEventListener('close', drop); ws.addEventListener('error', drop);
    ws.addEventListener('message', e => { if (e.data === '"ping"' || e.data === 'ping') try { ws.send('"pong"'); } catch {} });
    this.status(mode);
    await this.match(mode);
    if (!this.timer) this.timer = setInterval(() => { for (const m of ['singles', 'doubles']) this.match(m); if (!this.waiting.singles.length && !this.waiting.doubles.length) { clearInterval(this.timer); this.timer = null; } }, 2000);
    return new Response(null, {status: 101, webSocket: client});
  }
  status(mode) {
    const list = this.waiting[mode], raw = JSON.stringify({t: 'queue', mode, waiting: list.length, need: NEED[mode]});
    for (const p of list) try { p.ws.send(raw); } catch {}
  }
  async match(mode) {
    // One match at a time per mode: the room set-up below waits on the network.
    if (this.busy[mode]) return;
    const list = this.waiting[mode].filter(p => !p.gone);
    let take = 0;
    if (list.length >= NEED[mode]) take = NEED[mode];
    else if (mode === 'doubles' && list.length >= 2 && Date.now() - list[0].since > DOUBLES_WAIT_MS) take = list.length;
    if (!take) return;
    const group = list.slice(0, take);
    this.waiting[mode] = this.waiting[mode].filter(p => !group.includes(p));   // reserved
    this.busy[mode] = true;
    try {
      const {code, tickets} = await this.openRoom(mode, group);
      const ready = group.filter(p => !p.gone);
      // Proposal F (12-11): if dropouts left fewer than 2 players (e.g. singles opponent left during /init),
      // return the remaining player to the front of the queue instead of sending them into a lone room that times out
      // after 24 s. Doubles with 2+ survivors still starts (AI fills empty seats). Unused rooms expire via alarm.
      if (ready.length < 2) {
        if (ready.length) this.waiting[mode] = [...ready, ...this.waiting[mode]];
      } else {
        for (const p of ready) {
          try { p.ws.send(JSON.stringify({t: 'matched', code, name: p.name, ticket: tickets.get(p), ws: p.base + '/ws/room/' + code, players: ready.length})); p.ws.close(1000, 'matched'); } catch {}
        }
      }
    } catch (e) {
      console.error(JSON.stringify({at: 'queue.match', mode, players: group.length, error: e.message}));
      // Back to the front, in the same order, without the ones who left meanwhile.
      this.waiting[mode] = [...group.filter(p => !p.gone), ...this.waiting[mode]];
    } finally {
      this.busy[mode] = false;
      this.status(mode);
    }
  }
  // Initialise a room under a fresh code (a code that is still a live room answers 409: try another) and sign every
  // player's ticket. Throws if either fails - match() then puts the group back.
  async openRoom(mode, group) {
    for (let tries = 0; ; tries++) {
      const code = newCode();
      const res = await this.env.ROOMS.get(this.env.ROOMS.idFromName(code), {locationHint: 'apac'}).fetch('https://room/init', {method: 'POST',
        body: JSON.stringify({code, target: group[0].target, doubles: mode === 'doubles', quick: true, need: group.length})});
      if (res.ok) {
        const tickets = new Map(await Promise.all(group.map(async p => [p, await ticket(this.env, code, p.name, p.account)])));
        return {code, tickets};
      }
      if (res.status !== 409 || tries >= 4) throw new Error('room init ' + res.status);
    }
  }
}

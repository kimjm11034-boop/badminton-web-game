// Quick match (12-02): one Durable Object holds the waiting players for singles and doubles. Players wait on a
// WebSocket; as soon as a match can be made the queue opens a 21-point room and sends each player a signed ticket
// for it. Singles needs two players. Doubles starts with four, or with two or three after 20 s (AI fills the rest).
import {ticket, newCode, wsBase} from './tickets.js';

const NEED = {singles: 2, doubles: 4}, DOUBLES_WAIT_MS = 20000;

export class Queue {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; this.waiting = {singles: [], doubles: []}; this.timer = null; }
  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', {status: 426});
    const url = new URL(request.url), mode = url.searchParams.get('mode') === 'doubles' ? 'doubles' : 'singles';
    const pair = new WebSocketPair(), [client, ws] = Object.values(pair);
    ws.accept();
    const player = {ws, mode, name: decodeURIComponent(request.headers.get('X-Player-Name') || '게스트'),
      account: request.headers.get('X-Account') || null, since: Date.now(), base: request.headers.get('X-WS-Base')};
    this.waiting[mode].push(player);
    const drop = () => { this.waiting[mode] = this.waiting[mode].filter(p => p !== player); this.status(mode); };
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
    const list = this.waiting[mode];
    let take = 0;
    if (list.length >= NEED[mode]) take = NEED[mode];
    else if (mode === 'doubles' && list.length >= 2 && Date.now() - list[0].since > DOUBLES_WAIT_MS) take = list.length;
    if (!take) return;
    const group = list.splice(0, take), code = newCode();
    await this.env.ROOMS.get(this.env.ROOMS.idFromName(code)).fetch('https://room/init', {method: 'POST',
      body: JSON.stringify({target: 21, doubles: mode === 'doubles', quick: true, need: group.length})});
    for (const p of group) {
      const t = await ticket(this.env, code, p.name, p.account);
      try { p.ws.send(JSON.stringify({t: 'matched', code, name: p.name, ticket: t, ws: p.base + '/ws/room/' + code, players: group.length})); p.ws.close(1000, 'matched'); } catch {}
    }
    this.status(mode);
  }
}

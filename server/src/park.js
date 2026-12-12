// Live park (user 12-06): everyone on the lobby - web and phone alike - shares one park. One Durable Object holds who
// is there and relays what people send each other. Nobody's position is sent: every visitor wanders the park paths on
// a route derived from their own seed and join time (lobby/park-live.js), so all screens agree without traffic.
//   client -> server  {t:'chat', to, text} · {t:'challenge', to, format} · {t:'reply', to, ok, code, busy} · 'ping'
//   server -> client  {t:'welcome', id, now, people} · {t:'join', person} · {t:'leave', id} · {t:'chat'|'challenge'|'reply', from, ...}
// Names, tiers and records come from the account (index.js puts them on the request), never from the client.
// Sockets use the hibernation API, so an idle park costs nothing; each person rides on their socket's attachment.

export const MAX_TEXT = 80, BURST = 6, BURST_MS = 3000, MAX_PEOPLE = 200, MAX_CHANNELS = 16, STALE_MS = 90000, SWEEP_GAP_MS = 15000;
export const parkChannelName = ch => (ch > 1 ? 'main-' + ch : 'main');
export const parkTicketCode = ch => (ch > 1 ? 'PARK:' + ch : 'PARK');
const clean = text => String(text ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, MAX_TEXT);
const num = (v, lo, hi, d = 0) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };

export class Park {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env; this.sent = new Map();
    try { ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); } catch {}
  }
  // 12-06 (optimisation): the list of people is built once and kept until someone joins or leaves, instead of
  // deserialising every socket's attachment for each message. After hibernation the object is new and rebuilds it.
  people() { return this.list ??= this.ctx.getWebSockets().map(ws => ({ws, p: ws.deserializeAttachment()})).filter(e => e.p); }
  find(id) { return this.people().find(e => e.p.id === id); }
  send(ws, m) { try { ws.send(JSON.stringify(m)); } catch {} }
  broadcast(m, except = null) { const raw = JSON.stringify(m); for (const {ws} of this.people()) if (ws !== except) try { ws.send(raw); } catch {} }
  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') {
      const now = Date.now();
      if (this.people().length >= MAX_PEOPLE) this.sweep(now);
      return Response.json({people: this.people().length, capacity: MAX_PEOPLE});
    }
    const [client, ws] = Object.values(new WebSocketPair());
    // 12-11: the sweep reads every socket's ping time, so during a rush of arrivals it runs at most every
    // SWEEP_GAP_MS - but always before someone would be turned away as full (ghosts must not fill the park).
    const now = Date.now();
    if (now - (this.swept ?? 0) >= SWEEP_GAP_MS || this.people().length >= MAX_PEOPLE) this.sweep(now);
    const everyone = this.people();
    this.ctx.acceptWebSocket(ws);
    if (everyone.length >= MAX_PEOPLE) { ws.send(JSON.stringify({t: 'full'})); ws.close(4001, 'full'); return new Response(null, {status: 101, webSocket: client}); }
    const h = request.headers, url = new URL(request.url);
    const channel = num(h.get('X-Park-Channel'), 1, MAX_CHANNELS, 1);
    const person = {id: crypto.randomUUID().slice(0, 8), name: decodeURIComponent(h.get('X-Player-Name') || '게스트'), account: !!h.get('X-Account'),
      tier: num(h.get('X-Rank'), 0, 7), points: num(h.get('X-Points'), 0, 100), games: num(h.get('X-Games'), 0, 1e6), wins: num(h.get('X-Wins'), 0, 1e6),
      device: url.searchParams.get('device') === 'touch' ? 'touch' : 'web', seed: Math.floor(Math.random() * 2 ** 31), since: Date.now()};
    ws.serializeAttachment(person); this.list = null;
    this.send(ws, {t: 'welcome', id: person.id, channel, now: Date.now(), people: [...everyone.map(e => e.p), person]});
    this.broadcast({t: 'join', person}, ws);
    return new Response(null, {status: 101, webSocket: client});
  }
  webSocketMessage(ws, raw) {
    const p = ws.deserializeAttachment();
    if (!p || typeof raw !== 'string' || raw.length > 600) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    // A few messages per person per few seconds is plenty for chat and challenges.
    const now = Date.now(), sent = (this.sent.get(p.id) || []).filter(t => now - t < BURST_MS);
    if (sent.length >= BURST) return this.send(ws, {t: 'slow'});
    sent.push(now); this.sent.set(p.id, sent);
    const to = this.find(String(m?.to || ''));
    if (!to || to.ws === ws) return;
    if (m.t === 'chat') { const text = clean(m.text); if (!text) return; this.send(to.ws, {t: 'chat', from: p.id, text}); this.send(ws, {t: 'chat', from: p.id, to: to.p.id, text}); }
    else if (m.t === 'challenge') this.send(to.ws, {t: 'challenge', from: p.id, format: 'singles'});
    else if (m.t === 'reply') this.send(to.ws, {t: 'reply', from: p.id, ok: !!m.ok, busy: !!m.busy, code: /^[A-Z0-9]{5}$/.test(m.code || '') ? m.code : null});
  }
  leave(ws) {
    const p = ws.deserializeAttachment(); if (!p) return;
    ws.serializeAttachment(null); this.sent.delete(p.id); this.list = null;
    try { ws.close(1000, 'bye'); } catch {}
    this.broadcast({t: 'leave', id: p.id}, ws);
  }
  // 12-08 (stability): a phone that lost its network never closes its socket, so it stayed in everyone's park.
  // Clients ping every 25 s (answered by the auto-response, which records the time); when someone joins, anyone
  // silent for 90 s is let go. No alarm, so an idle park still costs nothing.
  sweep(now = Date.now()) {
    this.swept = now;
    for (const {ws, p} of [...this.people()]) {
      if (now - p.since < STALE_MS) continue;
      let last = null; try { last = this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? null; } catch { continue; }
      if (last === null || now - last > STALE_MS) this.leave(ws);
    }
  }
  webSocketClose(ws) { this.leave(ws); }
  webSocketError(ws) { this.leave(ws); }
}

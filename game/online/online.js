// Online client (12-02). The room server (server/src/room.js) runs the match; this side sends inputs and swings and
// receives state 30 times a second. Every player sees themselves as player 0 on the near court: server seat v maps to
// local id 0 by id ^ v - seats 2 and 3 also get the court turned 180 degrees and the score swapped (the other team).
//   singles: seats 0 and 2 · doubles: seats 0, 2, 1, 3 (team A = 0 and 1, team B = 2 and 3).
import { updateJitter } from './jitter.js';

const flipPoint = p => p ? {...p, x: -p.x, y: -p.y, ...(p.vx !== undefined ? {vx: -p.vx, vy: -p.vy} : {}), ...(p.standX !== undefined ? {standX: -p.standX, standY: -p.standY} : {})} : p;

export function mirrorState(st, seat) {
  if (!seat || !st) return st;
  const swap = id => (typeof id === 'number' ? id ^ seat : id), flip = seat >= 2, pt = p => (flip ? flipPoint(p) : p);
  const players = [0, 1, 2, 3].map(k => { const p = st.players[k ^ seat]; return p ? {...pt(p), id: k, hit: pt(p.hit)} : p; });
  const humans = {}; for (const [k, v] of Object.entries(st.plan?.humans ?? {})) humans[swap(Number(k))] = pt(v);
  const gaugeOf = id => (id === 0 ? st.gauge ?? 0 : st.gauges?.[id] ?? 0);
  return {...st, players, score: flip ? [st.score[1], st.score[0]] : st.score, server: swap(st.server), receiver: swap(st.receiver), last: swap(st.last),
    ball: st.ball ? {...pt(st.ball), dir: flip && st.ball.dir ? -st.ball.dir : st.ball.dir} : null, landing: pt(st.landing),
    plan: st.plan ? {actor: swap(st.plan.actor), humans} : null,
    lastShot: st.lastShot ? {...st.lastShot, id: swap(st.lastShot.id)} : null,
    gauge: gaugeOf(seat), gauges: Object.fromEntries([1, 2, 3].map(k => [k, gaugeOf(k ^ seat)]))};
}
// Input and swings go to the server in court coordinates: for seats 2 and 3, "toward the net" is the server's -y.
export const toCourt = (v, seat) => (seat >= 2 ? {...v, x: -v.x, y: -v.y} : v);

async function post(path, body) {
  let r;
  // 12-08: give up after 12 s (a stalled network otherwise kept the room / queue button waiting with no message).
  try { r = await fetch(path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body), signal: AbortSignal.timeout?.(12000)}); }
  catch { throw Error('게임 서버에 연결하지 못했습니다.'); }
  const info = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(info.error || '게임 서버에 연결하지 못했습니다.');
  return info;
}

// Quick match: wait in the queue until the server pairs us, then join the room it made. on.queue({waiting, need}).
export async function findMatch({mode, name, target}, on) {
  const info = await post('/api/match/quick', {mode, name, target});
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(info.ws + '&t=' + encodeURIComponent(info.ticket));
    let done = false;
    const ping = setInterval(() => { try { ws.send('"ping"'); } catch {} }, 20000);
    const cancel = () => { done = true; clearInterval(ping); try { ws.close(); } catch {} };
    on.cancel?.(cancel);
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m?.t === 'queue') on.queue?.(m);
      if (m?.t === 'matched') { done = true; clearInterval(ping); resolve(m); }
    };
    ws.onclose = () => { clearInterval(ping); if (!done) reject(Error('매칭 서버와 연결이 끊겼습니다.')); };
  });
}

// Friend room (mode create / join) or a room the quick match found (mode matched, with {code, ticket, ws}).
// Reconnect (12-06): once the game has started, a dropped or silent connection is retried with the seat's private
// resume key for up to RESUME_MS (the room keeps the seat that long, the AI playing it meanwhile). The handlers hear
// on.reconnecting({until}) and on.reconnected(hello); on.closed only when the connection is really gone.
const RESUME_MS = 60000, SILENT_MS = 3500;
// resume ({code, key, ws, seat}, 12-06): after a page reload, go straight back to the seat with its key; the handlers
// hear on.resumed(hello) - with the room's players - instead of on.hello.
export async function connectOnline({mode, code, target, doubles, name, matched, manualReady=false, resume=null}, on) {
  const info = resume ? {code: resume.code, ws: resume.ws} : matched ?? await post(mode === 'create' ? '/api/room/create' : '/api/room/join', {code, target, doubles, name});
  let lastMsg = performance.now(), lostAt = 0, attempt = 0, retryTimer = null, deadline = null, gone = false, first = !!resume, hasPong = false;
  const jitterState = { lastArrival: null, jitter: null };
  const net = {code: info.code, name: info.name, wsUrl: info.ws, seat: resume?.seat ?? null, rtt: 120, jitter: 0, pace: .72, ws: null, open: false, est: null, key: null, started: false, over: false,
    get reconnecting() { return !!lostAt; },
    send(m) { if (net.ws?.readyState === 1) net.ws.send(JSON.stringify(m)); },
    // Estimated match time on the server now (for swing timing): last snapshot time + half the round trip + time since.
    serverTime() { return net.est ? net.est.time + ((performance.now() - net.est.at) + net.rtt / 2) / 1000 * net.pace : null; },
    // Leaving on purpose: the room frees the seat at once instead of waiting for a reconnect.
    close() { if (gone) return; gone = true; clearInterval(ping); clearTimeout(retryTimer); net.send({t: 'bye'}); try { net.ws?.close(4000, 'bye'); } catch {} }};
  const end = e => { if (gone) return; gone = true; lostAt = 0; clearInterval(ping); clearTimeout(retryTimer); clearTimeout(deadline); on.closed?.(e); };
  const drop = ws => { ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null; try { ws.close(); } catch {} };
  function lost(e) {
    net.open = false;
    // Before the start the seat is simply free again; after the end, or when the room says the seat is gone (4002) or
    // taken over by another tab (4003), stop.
    if (gone || !net.key || !net.started || net.over || [4000, 4001, 4002, 4003].includes(e?.code)) return end(e);
    const now = performance.now();
    if (!lostAt) { lostAt = now; attempt = 0; on.reconnecting?.({until: Date.now() + RESUME_MS});
      deadline = setTimeout(() => { if (lostAt) { if (net.ws) drop(net.ws); end({code: 4002, reason: 'resume timeout'}); } }, RESUME_MS - 500); }
    if (now - lostAt > RESUME_MS - 500) return end({code: 4002, reason: 'resume timeout'});
    clearTimeout(retryTimer); retryTimer = setTimeout(retry, Math.min(3000, 300 * 2 ** attempt++));
  }
  function retry() {
    clearTimeout(retryTimer); if (gone || !lostAt) return; if (net.ws) drop(net.ws);
    const ws = open(info.ws + '?resume=' + encodeURIComponent(net.key));
    // A try that has not got the seat back within 4 s (a half-dead network) is given up and tried again.
    retryTimer = setTimeout(() => { if (net.ws === ws && lostAt) { drop(ws); lost({code: 1006}); } }, 4000);
  }
  function open(url) {
    let rawState = null;
    const ws = new WebSocket(url); net.ws = ws; lastMsg = performance.now();
    ws.onopen = () => { net.open = true; lastMsg = performance.now(); net.send({t: 'caps', delta: 1}); net.send({t: 'ping', c: performance.now()}); };
    ws.onmessage = e => {
      lastMsg = performance.now();
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'pong') { const rtt = performance.now() - m.c; net.rtt = hasPong ? net.rtt * .7 + rtt * .3 : rtt; hasPong = true; return; }
      if (m.t === 'sping') { net.send({t: 'spong', c: m.c}); return; }
      if (m.t === 'hello') {
        net.seat = m.seat; net.doubles = m.doubles; net.key = m.resume ?? net.key;
        if (m.resumed && first) { first = false; lostAt = 0; attempt = 0; clearTimeout(deadline); clearTimeout(retryTimer); net.started = !!m.started; on.resumed?.(m); return; }
        if (m.resumed) { const was = !!lostAt; lostAt = 0; attempt = 0; clearTimeout(deadline); clearTimeout(retryTimer); if (m.started) net.started = true; if (was) on.reconnected?.(m); return; }
        on.hello?.(m); return;
      }
      if (m.t === 'start') net.started = true;
      if (m.t === 'state') { rawState = m.s; net.jitter = updateJitter(jitterState, lastMsg); net.est = {time: rawState.time, at: lastMsg}; on.state?.(mirrorState(rawState, net.seat)); return; }
      if (m.t === 'delta') { if (!rawState) return; rawState = {...rawState, ...m.s}; net.jitter = updateJitter(jitterState, lastMsg); net.est = {time: rawState.time, at: lastMsg}; on.state?.(mirrorState(rawState, net.seat)); return; }
      if (m.t === 'over') { net.over = true; lostAt = 0; clearTimeout(deadline); const mine = net.seat >> 1; on.over?.({...m, won: (m.winnerTeam ?? (m.winnerSeat >> 1)) === mine, score: mine ? [m.score[1], m.score[0]] : m.score}); return; }
      on[m.t]?.(m);
    };
    ws.onclose = e => { if (net.ws === ws) lost(e); };
    ws.onerror = () => {};
    return ws;
  }
  // Ping for the round trip; during the game, a connection that has gone quiet (snapshots come 60 times a second)
  // is dropped and resumed rather than waited on.
  // 12-07: the round-trip ping goes every 2 s (was every second; it is a billed incoming message); the silence check
  // still runs every second.
  let beat = 0;
  const ping = setInterval(() => {
    if (beat++ % 2 === 0) net.send({t: 'ping', c: performance.now()});
    if (net.started && !net.over && !lostAt && net.ws?.readyState === 1 && performance.now() - lastMsg > SILENT_MS) { const ws = net.ws; drop(ws); lost({code: 4005, reason: 'silent'}); }
  }, 1000);
  // Back online or back to the tab: try again now instead of waiting for the next back-off step.
  const hurry = () => { if (lostAt && !gone && document.visibilityState !== 'hidden') { attempt = 0; retry(); } };
  addEventListener('online', hurry); document.addEventListener('visibilitychange', hurry);
  // No 'bye' on pagehide: a reload must keep the seat (match.js saves the key then). Leaving on purpose calls close().
  if (resume) { net.key = resume.key; net.started = true; open(info.ws + '?resume=' + encodeURIComponent(resume.key)); }
  else open(info.ws + '?t=' + encodeURIComponent(info.ticket) + (manualReady ? '&ready=manual' : ''));
  return net;
}

// Online client (12-02). The room server (server/src/room.js) runs the match; this side sends inputs and swings and
// receives state 30 times a second. Every player sees themselves as player 0 on the near court: server seat v maps to
// local id 0 by id ^ v - seats 2 and 3 also get the court turned 180 degrees and the score swapped (the other team).
//   singles: seats 0 and 2 · doubles: seats 0, 2, 1, 3 (team A = 0 and 1, team B = 2 and 3).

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
  try { r = await fetch(path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)}); }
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
export async function connectOnline({mode, code, target, doubles, name, matched, manualReady=false}, on) {
  const info = matched ?? await post(mode === 'create' ? '/api/room/create' : '/api/room/join', {code, target, doubles, name});
  const ws = new WebSocket(info.ws + '?t=' + encodeURIComponent(info.ticket) + (manualReady ? '&ready=manual' : ''));
  const net = {code: info.code, name: info.name, seat: null, rtt: 120, pace: .72, ws, open: false, est: null,
    send(m) { if (ws.readyState === 1) ws.send(JSON.stringify(m)); },
    // Estimated match time on the server now (for swing timing): last snapshot time + half the round trip + time since.
    serverTime() { return net.est ? net.est.time + ((performance.now() - net.est.at) + net.rtt / 2) / 1000 * net.pace : null; },
    close() { clearInterval(ping); try { ws.close(); } catch {} }};
  const ping = setInterval(() => net.send({t: 'ping', c: performance.now()}), 2000);
  ws.onopen = () => { net.open = true; net.send({t: 'ping', c: performance.now()}); };
  ws.onmessage = e => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.t === 'pong') { const rtt = performance.now() - m.c; net.rtt = net.rtt * .7 + rtt * .3; return; }
    if (m.t === 'hello') { net.seat = m.seat; net.doubles = m.doubles; on.hello?.(m); return; }
    if (m.t === 'state') { net.est = {time: m.s.time, at: performance.now()}; on.state?.(mirrorState(m.s, net.seat)); return; }
    if (m.t === 'over') { const mine = net.seat >> 1; on.over?.({...m, won: (m.winnerTeam ?? (m.winnerSeat >> 1)) === mine, score: mine ? [m.score[1], m.score[0]] : m.score}); return; }
    on[m.t]?.(m);
  };
  ws.onclose = e => { clearInterval(ping); on.closed?.(e); };
  return net;
}

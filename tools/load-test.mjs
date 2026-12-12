// Load test (12-06): many people at once against a running server (default: local `wrangler dev` on :8787).
//   node tools/load-test.mjs [--base http://127.0.0.1:8787] [--origin https://shuttlepark.vercel.app] [--park 100] [--rooms 25] [--seconds 30] [--delta]
// Park: N guests enter the live park; we time the welcome and count join messages.
// Rooms: R doubles friend rooms with 4 players each; everyone readies, then sends movement input 30 times a second
// and swings now and then while we record the gap between state snapshots each player receives (smoothness).
// Uses only Node 22 built-ins (fetch, WebSocket). Nothing is written to accounts: everyone is a guest.
const arg = (name, d) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : d; };
const flag = name => process.argv.includes('--' + name);
const BASE = arg('base', 'http://127.0.0.1:8787'), ORIGIN = arg('origin', '');
const PARK = +arg('park', 100), ROOMS = +arg('rooms', 25), SECONDS = +arg('seconds', 30), DELTA = flag('delta');
const post = async (path, body) => {
  const headers = {'content-type': 'application/json', ...(ORIGIN ? {Origin: ORIGIN} : {})};
  const r = await fetch(BASE + path, {method: 'POST', headers, body: JSON.stringify(body)});
  const j = await r.json(); if (!r.ok) throw new Error(path + ' ' + r.status + ' ' + JSON.stringify(j)); return j;
};
const pct = (a, p) => a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : NaN;
const name = (k, i) => k + String(i).padStart(3, '0');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function park() {
  const t0 = performance.now(), welcome = [], sockets = []; let joins = 0, errors = 0;
  await Promise.all(Array.from({length: PARK}, async (_, i) => {
    try {
      const e = await post('/api/park/enter', {name: name('공원', i)}), start = performance.now();
      const ws = new WebSocket(e.ws + '?t=' + encodeURIComponent(e.ticket) + '&device=web'); sockets.push(ws);
      await new Promise((ok, bad) => {
        ws.onmessage = m => { const d = JSON.parse(m.data); if (d.t === 'welcome') { welcome.push(performance.now() - start); ok(); } else if (d.t === 'join') joins++; };
        ws.onerror = () => bad(new Error('ws')); setTimeout(() => bad(new Error('timeout')), 15000);
      });
    } catch { errors++; }
  }));
  welcome.sort((a, b) => a - b);
  return {sockets, report: () => ({people: PARK, connected: welcome.length, errors, welcomeMs: {p50: Math.round(pct(welcome, .5)), p95: Math.round(pct(welcome, .95)), max: Math.round(welcome.at(-1))}, joinMessages: joins, allInMs: Math.round(performance.now() - t0)})};
}

async function room(r) {
  const made = await post('/api/room/create', {target: 15, doubles: true, name: name('방', r * 4)});
  const tickets = [made, ...await Promise.all([1, 2, 3].map(k => post('/api/room/join', {code: made.code, name: name('방', r * 4 + k)})))];
  return Promise.all(tickets.map(t => new Promise((ok, bad) => {
    const ws = new WebSocket(t.ws + '?t=' + encodeURIComponent(t.ticket)), gaps = [], rtts = [];
    let last = 0, states = 0, deltas = 0, bytes = 0, started = false, timer = null, pinger = null;
    ws.onopen = () => {
      if (DELTA) ws.send(JSON.stringify({t: 'caps', delta: 1}));
      ws.send(JSON.stringify({t: 'ready'}));
      ws.send(JSON.stringify({t: 'ping', c: performance.now()}));
      pinger = setInterval(() => { if (ws.readyState === 1) ws.send(JSON.stringify({t: 'ping', c: performance.now()})); }, 2000);
    };
    ws.onmessage = m => {
      const d = JSON.parse(m.data);
      if (d.t === 'pong' && typeof d.c === 'number') rtts.push(performance.now() - d.c);
      if (d.t === 'sping') ws.send(JSON.stringify({t: 'spong', c: d.c}));
      if (d.t === 'start') { started = true; timer = setInterval(() => {
        ws.send(JSON.stringify({t: 'input', x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, boost: 1}));
        if (Math.random() < .03) ws.send(JSON.stringify({t: 'swing', hand: 'fore', points: [{x: 0, y: 0, t: 0}], seconds: .1, at: 0, force: {type: 'clear', power: .7, aim: 0}}));
      }, 33); }
      if (d.t === 'state' || d.t === 'delta') { const now = performance.now(); if (last) gaps.push(now - last); last = now; states++; if (d.t === 'delta') deltas++; bytes += m.data.length; }
    };
    ws.onerror = () => bad(new Error('room ws'));
    setTimeout(() => { clearInterval(timer); clearInterval(pinger); ws.close(); ok({started, gaps, rtts, states, deltas, bytes}); }, SECONDS * 1000 + 3000);
  })));
}

const p = PARK ? await park() : null;
console.log('park', p ? JSON.stringify(p.report()) : 'skipped');
const t0 = performance.now();
const rooms = await Promise.all(Array.from({length: ROOMS}, (_, r) => room(r).catch(e => [{error: e.message}])));
const players = rooms.flat(), gaps = players.flatMap(x => x.gaps || []).sort((a, b) => a - b);
const rtts = players.flatMap(x => x.rtts || []).sort((a, b) => a - b);
const late = gaps.filter(g => g > 100).length;
const roomErrors = players.filter(x => x.error).length;
const totalStates = players.reduce((s, x) => s + (x.states || 0), 0);
const totalDeltas = players.reduce((s, x) => s + (x.deltas || 0), 0);
// 12-11: errorRate = players whose room could not be made, joined or connected / all players.
console.log('rooms', JSON.stringify({delta: DELTA, rooms: ROOMS, players: players.length, started: players.filter(x => x.started).length, errors: roomErrors, errorRate: +(roomErrors / Math.max(1, players.length)).toFixed(3),
  snapshotsPerSecond: +(totalStates / Math.max(1, players.length) / SECONDS).toFixed(1),
  deltaRatio: +(totalDeltas / Math.max(1, totalStates)).toFixed(3),
  rttMs: rtts.length ? {p50: +pct(rtts, .5).toFixed(1), p95: +pct(rtts, .95).toFixed(1)} : null,
  gapMs: {p50: +pct(gaps, .5).toFixed(1), p95: +pct(gaps, .95).toFixed(1), p99: +pct(gaps, .99).toFixed(1), max: +gaps.at(-1)?.toFixed(1)}, gapsOver100ms: late,
  avgSnapshotBytes: Math.round(players.reduce((s, x) => s + (x.bytes || 0), 0) / Math.max(1, totalStates)), seconds: Math.round((performance.now() - t0) / 1000)}));
for (const ws of p?.sockets ?? []) try { ws.close(); } catch {}
await sleep(300); process.exit(0);

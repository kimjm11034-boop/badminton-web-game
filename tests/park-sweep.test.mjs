// 12-08 (stability): the live park lets go of sockets that stopped pinging (a phone that lost its network).
import test from 'node:test';
import assert from 'node:assert/strict';
import {Park, MAX_PEOPLE, MAX_CHANNELS, parkChannelName} from '../server/src/park.js';
import worker from '../server/src/index.js';
import {ticket} from '../server/src/tickets.js';

function fakePark(people) {
  const sockets = people.map(({p, last}) => {
    let att = p;
    return {sent: [], closed: false, last, deserializeAttachment: () => att, serializeAttachment(v) { att = v; },
      send(raw) { this.sent.push(JSON.parse(raw)); }, close() { this.closed = true; }};
  });
  const ctx = {getWebSockets: () => sockets, setWebSocketAutoResponse() {},
    getWebSocketAutoResponseTimestamp: ws => (ws.last == null ? null : new Date(ws.last))};
  return {park: new Park(ctx, {}), sockets};
}

test('park sweep drops only people silent for 90 s', () => {
  const now = 1_000_000_000;
  const {park, sockets} = fakePark([
    {p: {id: 'fresh', since: now - 10_000}, last: null},            // just joined, no ping yet: kept
    {p: {id: 'alive', since: now - 600_000}, last: now - 20_000},   // pinged 20 s ago: kept
    {p: {id: 'ghost', since: now - 600_000}, last: now - 200_000},  // silent for 200 s: dropped
    {p: {id: 'never', since: now - 600_000}, last: null},           // never pinged in 10 min: dropped
  ]);
  park.sweep(now);
  assert.deepEqual(sockets.map(s => s.closed), [false, false, true, true]);
  const left = sockets[0].sent.filter(m => m.t === 'leave').map(m => m.id).sort();
  assert.deepEqual(left, ['ghost', 'never']);
  assert.equal(park.people().length, 2);
});

test('proposal C: park shards into main, main-2, main-3 when a channel reaches 200 and sweeps ghosts first', async () => {
  const now = Date.now();
  // A channel at 200 with 1 stale ghost drops the ghost during HTTP status check and stays open at 199.
  const entries = Array.from({length: 199}, (_, i) => ({p: {id: 'u' + i, since: now - 5_000}, last: now - 1_000}));
  entries.push({p: {id: 'stale', since: now - 600_000}, last: now - 200_000});
  const {park} = fakePark(entries);
  const st = await (await park.fetch(new Request('https://park/status'))).json();
  assert.equal(st.people, 199);

  // Worker channel routing: main full (200) -> channel 2; main & main-2 full -> channel 3; all full -> 503.
  const counts = {main: 120, 'main-2': 0, 'main-3': 0};
  const routed = [];
  const makeEnv = () => ({
    TICKET_SECRET: 'park-shard-secret',
    ALLOWED_ORIGINS: '',
    PARK: {
      idFromName: name => name,
      get: name => ({
        fetch: async req => {
          const url = typeof req === 'string' ? req : req.url;
          if (url === 'https://park/status') return Response.json({people: counts[name] ?? 0, capacity: MAX_PEOPLE});
          routed.push({doName: name, channel: req.headers.get('X-Park-Channel')});
          return new Response('ok', {status: 200});
        },
      }),
    },
  });
  const enter = env => worker.fetch(new Request('http://w/api/park/enter', {
    method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({name: '테스터'}),
  }), env);

  // Channel 1 open (120 < 200): /ws/park on 'main'.
  let res = await enter(makeEnv());
  assert.equal(res.status, 200);
  let body = await res.json();
  assert.equal(body.channel, 1);
  assert.equal(body.ws, 'ws://w/ws/park');

  // Channel 1 full (200): overflows to channel 2 (/ws/park/2 -> 'main-2').
  counts.main = MAX_PEOPLE;
  res = await enter(makeEnv());
  assert.equal(res.status, 200);
  body = await res.json();
  assert.equal(body.channel, 2);
  assert.equal(body.ws, 'ws://w/ws/park/2');

  // Channel 2 ticket works on /ws/park/2 and routes to 'main-2', but is rejected (401) on /ws/park.
  const env = makeEnv();
  const ws2 = await worker.fetch(new Request('http://w/ws/park/2?t=' + encodeURIComponent(body.ticket)), env);
  assert.equal(ws2.status, 200);
  assert.deepEqual(routed.at(-1), {doName: 'main-2', channel: '2'});
  const wrong1 = await worker.fetch(new Request('http://w/ws/park?t=' + encodeURIComponent(body.ticket)), env);
  assert.equal(wrong1.status, 401);
  const ch1Tok = await ticket(env, 'PARK', '테스터', null);
  const wrong2 = await worker.fetch(new Request('http://w/ws/park/2?t=' + encodeURIComponent(ch1Tok)), env);
  assert.equal(wrong2.status, 401);

  // Channels 1 and 2 full -> channel 3.
  counts['main-2'] = MAX_PEOPLE;
  res = await enter(makeEnv());
  body = await res.json();
  assert.equal(body.channel, 3);
  assert.equal(body.ws, 'ws://w/ws/park/3');

  // Out-of-range channel numbers are rejected (404).
  assert.equal((await worker.fetch(new Request('http://w/ws/park/0?t=' + encodeURIComponent(ch1Tok)), env)).status, 404);
  assert.equal((await worker.fetch(new Request('http://w/ws/park/99?t=' + encodeURIComponent(ch1Tok)), env)).status, 404);

  // All MAX_CHANNELS full -> 503.
  for (let n = 1; n <= MAX_CHANNELS; n++) counts[parkChannelName(n)] = MAX_PEOPLE;
  assert.equal((await enter(makeEnv())).status, 503);
});

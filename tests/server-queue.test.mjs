// 12-11 (server stability): quick match never loses players when the room cannot be set up, never matches the same
// players twice, and counts courts by start / heartbeat / end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Queue, COURT_TTL_MS } from '../server/src/queue.js';
import { readTicket } from '../server/src/tickets.js';

const SECRET = { TICKET_SECRET: 'test-secret' };
const player = (name, extra = {}) => ({ name, account: null, target: 21, since: Date.now(), base: 'ws://x', mode: 'singles',
  ws: { sent: [], closed: null, send(raw) { this.sent.push(JSON.parse(raw)); }, close(code) { this.closed = code; } }, ...extra });
function queueWith(rooms) {
  const inits = [];
  const env = { ...SECRET, ROOMS: { idFromName: code => code, get: code => ({ fetch: async (url, opts) => { inits.push(code); return rooms(code, JSON.parse(opts.body)); } }) } };
  return { q: new Queue({}, env), inits, env };
}
const matched = p => p.ws.sent.filter(m => m.t === 'matched');

test('a room that fails to start puts the group back at the front, in order', async () => {
  let fail = true;
  const { q, env } = queueWith(() => (fail ? new Response('boom', { status: 500 }) : Response.json({})));
  const [a, b, c] = ['가', '나', '다'].map(n => player(n));
  q.waiting.singles.push(a, b, c);
  const errors = []; const log = console.error; console.error = m => errors.push(m);
  try { await q.match('singles'); } finally { console.error = log; }
  assert.deepEqual(q.waiting.singles.map(p => p.name), ['가', '나', '다']);
  assert.equal(matched(a).length + matched(b).length, 0);
  assert.equal(JSON.parse(errors[0]).at, 'queue.match');
  // Next round works: the first two are matched with valid tickets, the third keeps waiting.
  fail = false;
  await q.match('singles');
  assert.deepEqual(q.waiting.singles.map(p => p.name), ['다']);
  const [ma, mb] = [matched(a)[0], matched(b)[0]];
  assert.equal(ma.code, mb.code);
  assert.deepEqual(await readTicket(env, ma.ticket), { code: ma.code, name: '가', account: null });
  assert.equal(a.ws.closed, 1000);
});

test('someone who leaves while the room is being set up is not put back', async () => {
  let release; const gate = new Promise(r => { release = r; });
  const { q } = queueWith(async () => { await gate; return new Response('no', { status: 503 }); });
  const [a, b] = [player('a'), player('b')];
  q.waiting.singles.push(a, b);
  const run = q.match('singles');
  b.gone = true;                       // what the close handler marks
  const log = console.error; console.error = () => {};
  release(); await run; console.error = log;
  assert.deepEqual(q.waiting.singles.map(p => p.name), ['a']);
});

test('the timer and a new arrival cannot match the same players twice', async () => {
  let release; const gate = new Promise(r => { release = r; });
  const { q, inits } = queueWith(async () => { await gate; return Response.json({}); });
  const people = ['1', '2', '3', '4'].map(n => player(n));
  q.waiting.singles.push(...people);
  const first = q.match('singles'), second = q.match('singles');   // second waits for the first
  release(); await Promise.all([first, second]);
  await q.match('singles');
  assert.equal(inits.length, 2);
  for (const p of people) assert.equal(matched(p).length, 1, p.name);
  assert.equal(q.waiting.singles.length, 0);
});

test('a code that is still a live room is skipped (409) and another code is tried', async () => {
  let n = 0;
  const { q, inits } = queueWith(() => (++n === 1 ? Response.json({ error: 'busy' }, { status: 409 }) : Response.json({})));
  const [a, b] = [player('a'), player('b')];
  q.waiting.singles.push(a, b);
  await q.match('singles');
  assert.equal(inits.length, 2); assert.notEqual(inits[0], inits[1]);
  assert.equal(matched(a)[0].code, inits[1]);
});

test('courts: start / heartbeat / end, and a court that stopped reporting expires', async () => {
  const { q } = queueWith(() => Response.json({}));
  const post = (room, active) => q.fetch(new Request('https://lobby/courts', { method: 'POST', body: JSON.stringify({ room, active }) }));
  const status = async () => (await q.fetch(new Request('https://lobby/status'))).json();
  await post('r1', true); await post('r2', true);
  assert.equal((await status()).courts, 2);
  await post('r1', false);
  assert.equal((await status()).courts, 1);
  q.courts.set('r2', Date.now() - COURT_TTL_MS - 1);   // unloaded without saying goodbye
  assert.equal((await status()).courts, 0);
});

test('proposal F: if a singles opponent drops during /init, the survivor returns to the front of the queue', async () => {
  let release; const gate = new Promise(r => { release = r; });
  const { q } = queueWith(async () => { await gate; return Response.json({}); });
  const [a, b, c] = ['가', '나', '다'].map(n => player(n));
  q.waiting.singles.push(a, b, c);
  const run = q.match('singles');
  b.gone = true;   // leaves while the room is being initialised
  release(); await run;
  assert.equal(matched(a).length, 0, 'lone survivor is not sent into an empty room');
  assert.deepEqual(q.waiting.singles.map(p => p.name), ['가', '다']);
  // Next match pairs 가 and 다 immediately.
  await q.match('singles');
  assert.equal(matched(a).length, 1); assert.equal(matched(c).length, 1);
  assert.equal(matched(a)[0].code, matched(c)[0].code);
});

test('proposal F: doubles with 2+ survivors still starts; with only 1 survivor returns to queue', async () => {
  let release1; const gate1 = new Promise(r => { release1 = r; });
  const { q } = queueWith(async () => { await gate1; return Response.json({}); });
  const [p1, p2, p3, p4] = ['1', '2', '3', '4'].map(n => player(n, { mode: 'doubles' }));
  q.waiting.doubles.push(p1, p2, p3, p4);
  const run1 = q.match('doubles');
  p3.gone = true; p4.gone = true;   // 2 survivors remain -> still starts
  release1(); await run1;
  assert.equal(matched(p1).length, 1); assert.equal(matched(p2).length, 1);
  assert.equal(matched(p1)[0].players, 2);

  let release2; const gate2 = new Promise(r => { release2 = r; });
  const { q: q2 } = queueWith(async () => { await gate2; return Response.json({}); });
  const [d1, d2, d3, d4] = ['a', 'b', 'c', 'd'].map(n => player(n, { mode: 'doubles' }));
  q2.waiting.doubles.push(d1, d2, d3, d4);
  const run2 = q2.match('doubles');
  d2.gone = true; d3.gone = true; d4.gone = true;   // only 1 survivor -> back to queue
  release2(); await run2;
  assert.equal(matched(d1).length, 0);
  assert.deepEqual(q2.waiting.doubles.map(p => p.name), ['a']);
});

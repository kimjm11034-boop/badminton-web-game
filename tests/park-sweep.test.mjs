// 12-08 (stability): the live park lets go of sockets that stopped pinging (a phone that lost its network).
import test from 'node:test';
import assert from 'node:assert/strict';
import {Park} from '../server/src/park.js';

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

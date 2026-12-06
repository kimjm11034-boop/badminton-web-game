import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,defaults} from '../game/rules/simulation.js';

// Online 1:1 (12-02): two human seats, 0 and 2, in singles. Each moves to its planned contact and swings there.
function bot(g, s, id, plan) {
  const q = s.players[id], t = s.plan?.humans?.[id];
  if (!t || s.phase !== 'rally' || (s.last >> 1) === (id >> 1)) return {x: 0, y: 0};
  const dx = t.standX - q.x, dy = t.standY - q.y;
  if (!plan.swung && t.at - s.time < .07) { plan.swung = true; g.swing('fore', [], .1, {id, distance: 0, force: {type: t.z >= 1.55 ? 'clear' : 'lift', power: .85, aim: 0}}); }
  return Math.hypot(dx, dy) > .05 ? {x: dx, y: dy} : {x: 0, y: 0};
}
test('two humans rally in singles: both seats move and hit, the AI never plays their shots', () => {
  const g = createMatch({...defaults, singles: true, view: 'third', humans: [0, 2]}, () => .5, false), s = g.s;
  g.start(0);
  assert.ok(g.isHuman(0) && g.isHuman(2) && !g.isHuman(1));
  g.swing('fore', [], .1, {id: 0, distance: 0, force: {type: 'long', power: .8, aim: 0}});
  const hitters = new Set(), plans = {0: {}, 2: {}};
  let lastShot = s.lastShot;
  for (let i = 0; i < 120 * 30 && s.phase !== 'point'; i++) {
    if (s.lastShot !== lastShot) { lastShot = s.lastShot; hitters.add(lastShot.id); plans[0] = {}; plans[2] = {}; }
    g.tick(1 / 120, bot(g, s, 0, plans[0]), {2: bot(g, s, 2, plans[2])});
  }
  assert.ok(hitters.has(2) && hitters.has(0), `hitters ${[...hitters]}`);
  assert.ok(s.rally >= 3, `rally ${s.rally}`);
  for (const id of hitters) assert.ok(id === 0 || id === 2);
});
test('the second human serves from its own court when it wins the serve', () => {
  const g = createMatch({...defaults, singles: true, view: 'third', humans: [0, 2]}, () => .5, false), s = g.s;
  g.start(0); g.swing('fore', [], .1, {id: 0, distance: 0, force: {type: 'long', power: .8, aim: 0}});
  // Player 2 returns, player 0 stands still: the point goes to player 2's side.
  let plan = {}, last = s.lastShot;
  for (let i = 0; i < 120 * 12 && !(s.phase === 'serve' && s.server === 2); i++) {
    if (s.lastShot !== last) { last = s.lastShot; plan = {}; }
    g.tick(1 / 120, {}, {2: bot(g, s, 2, plan)});
  }
  assert.equal(s.server, 2); assert.equal(s.phase, 'serve');
  const deadline = s.deadline; for (let i = 0; i < 120 * 6; i++) g.tick(1 / 120, {}, {});
  assert.equal(s.phase, 'serve', 'a human server is not auto-served by the AI'); assert.ok(s.time > deadline);
  assert.ok(s.players[2].y > 0, 'player 2 serves from its own half');
  g.swing('fore', [], .1, {id: 2, distance: 0, force: {type: 'long', power: .8, aim: 0}});
  assert.equal(s.lastShot.id, 2); assert.ok(s.ball.vy < 0, 'the serve goes toward player 0');
});
// Online doubles (12-02): humans on any seats, the AI plays the seats nobody took.
for (const humans of [[0, 2], [0, 2, 1, 3], [0, 2, 1]]) test(`doubles with humans ${humans}: humans and AI share the rally, the AI never plays a human seat`, () => {
  const g = createMatch({...defaults, singles: false, view: 'third', humans}, () => .5, false), s = g.s;
  g.start(3);
  for (const id of [0, 1, 2, 3]) assert.equal(g.isHuman(id), humans.includes(id));
  g.swing('fore', [], .1, {id: 0, distance: 0, force: {type: 'long', power: .8, aim: 0}});
  const plans = Object.fromEntries(humans.map(id => [id, {}])), hitters = [];
  let last = s.lastShot, points = 0;
  for (let i = 0; i < 120 * 60 && points < 3; i++) {
    if (s.lastShot !== last) { last = s.lastShot; if (last) hitters.push(last.id); for (const id of humans) plans[id] = {}; }
    if (s.phase === 'point') { points++; while (s.phase === 'point') g.tick(1 / 120, {}, {}); }
    if (s.phase === 'serve' && humans.includes(s.server) && s.time > s.deadline - 3) g.swing('fore', [], .1, {id: s.server, distance: 0, force: {type: 'short', power: .6, aim: 0}});
    const others = {}; for (const id of humans) if (id) others[id] = bot(g, s, id, plans[id]);
    g.tick(1 / 120, bot(g, s, 0, plans[0]), others);
  }
  assert.ok(hitters.length >= 3, `shots ${hitters}`);
  assert.ok(hitters.some(id => humans.includes(id) && id !== 0), `another human hit: ${hitters}`);
  for (const id of hitters) assert.ok([0, 1, 2, 3].includes(id));
});

test('service formation fixes the diagonal pair and allows both doubles partners to move', () => {
 for(const singles of [false,true]){
  const g=createMatch({...defaults,singles,humans:singles?[0,2]:[0,1,2,3]});
  g.start(0);const s=g.s,before=s.players.map(({x,y})=>({x,y}));
  assert.equal(before[0].x,-before[2].x);assert.equal(before[0].y,-before[2].y);
  assert.ok(Math.abs(before[0].x)<defaults.width*.15);
  if(!singles){assert.equal(before[1].x,0);assert.ok(before[1].y<before[0].y);}
  for(let i=0;i<24;i++)g.tick(1/120,{x:1},{1:{x:-1},2:{x:1},3:{x:1}});
  for(const id of [s.server,s.receiver])assert.deepEqual({x:s.players[id].x,y:s.players[id].y},before[id]);
  if(!singles){assert.ok(s.players[1].x<-.5);assert.ok(s.players[3].x>.5);}
  g.swing('fore',[],.1,{force:{type:'long',power:.8}});
  g.tick(1/120,{x:1},{2:{x:1}});assert.ok(s.players[0].x>before[0].x);assert.ok(s.players[2].x>before[2].x);
 }
});

// Reconnect (12-06): a dropped seat is played by the AI (release) and handed back when the player returns (claim).
test('a released online seat is played by the AI and can be claimed back', () => {
  const g = createMatch({...defaults, singles: true, view: 'third', humans: [0, 2], target: 15}, Math.random, true);
  g.start(3, 3);
  assert.ok(g.isHuman(2));
  g.release(2, 3); assert.equal(g.isHuman(2), false);
  for (let i = 0; i < 240; i++) g.tick(1 / 120, {x: 0, y: 0}, {});
  g.claim(2); assert.ok(g.isHuman(2));
  g.claim(2); assert.ok(g.isHuman(2));   // claiming twice is harmless
  const before = {...g.s.players[2]};
  for (let i = 0; i < 60; i++) g.tick(1 / 120, {x: 0, y: 0}, {2: {x: 1, y: 0}});
  if (g.s.phase === 'rally') assert.notEqual(g.s.players[2].x, before.x);
});

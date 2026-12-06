import test from 'node:test';
import assert from 'node:assert/strict';
import { keyShot, createMatch, defaults } from '../game/rules/simulation.js';

test('three shot keys pick the stroke from where the shuttle is met (user 12-03)', () => {
  // attack: smash overhead, drive from the side or in defence, push at the net
  assert.equal(keyShot('attack', 2.3, false), 'smash');
  assert.equal(keyShot('attack', 1.7, false), 'drive');
  assert.equal(keyShot('attack', 1.0, false), 'drive');
  assert.equal(keyShot('attack', .5, false), 'drive');
  assert.equal(keyShot('attack', 1.5, true), 'push');
  // lift: clear overhead, underarm lift below
  assert.equal(keyShot('lift', 2.1, false), 'clear');
  assert.equal(keyShot('lift', .9, false), 'lift');
  assert.equal(keyShot('lift', .6, true), 'lift');
  // place: drop overhead (cut with an arrow), hairpin at the net (cross with an arrow), cuts elsewhere
  // overhead placement: drop from the rear court, cut (faster) from mid-court forward (user 12-04); arrows only aim
  assert.equal(keyShot('place', 2.1, false, 2.1, 0, true), 'drop');
  assert.equal(keyShot('place', 2.1, false, 2.1, 1, true), 'drop');
  assert.equal(keyShot('place', 2.1, false, 2.1, 0, false), 'slice');
  assert.equal(keyShot('place', .7, true), 'net');
  assert.equal(keyShot('place', 2.25, true), 'net');
  assert.equal(keyShot('place', 1.45, true, 1.45, -1), 'crossNet');
  assert.equal(keyShot('place', .7, true, .7, -1), 'crossNet');
  assert.equal(keyShot('place', 1.4, false), 'slice');
  assert.equal(keyShot('place', .7, false), 'block');
});

function rally(drill) {
  const game = createMatch({ ...defaults, view: 'third' }, () => .37, true);
  game.start(0, 0); game.feed(drill);
  const s = game.s, p = s.players[0];
  let entered = null, left = null;
  for (let i = 0; i < 1200 && left === null; i++) {
    const plan = s.plan?.human;
    if (plan) { p.x += (plan.standX - p.x) * .35; p.y += (plan.standY - p.y) * .35; }
    game.tick(1 / 120, {});
    if (s.phase === 'rally' && (s.last >> 1) === 1 && s.ball) {
      const r = game.reachable(p, s.ball);
      if (r && entered === null) entered = s.time;
      if (!r && entered !== null) left = s.time;
    }
  }
  return { game, s, p, entered, left };
}

test('a keyboard release just after the shuttle left reach still meets it where it was', () => {
  const { game, s, entered, left } = rally('drive');
  assert.ok(entered !== null && left !== null, 'the fed shuttle passes through reach');
  for (let i = 0; i < 6; i++) game.tick(1 / 120, {});   // 0.05 s late
  game.swing('fore', [{ x: 0, y: 0, t: 0 }], .2, { force: { type: 'attack', power: .8, aim: 0 } });
  assert.equal(s.lastShot?.id, 0, 'the late keyboard swing hit the shuttle');
});

test('a swing far too late still misses', () => {
  const { game, s } = rally('drive');
  for (let i = 0; i < 60 && s.phase === 'rally'; i++) game.tick(1 / 120, {});   // 0.5 s late
  const before = s.lastShot;
  game.swing('fore', [{ x: 0, y: 0, t: 0 }], .2, { force: { type: 'attack', power: .8, aim: 0 } });
  assert.equal(s.lastShot, before, 'no hit half a second late');
});

// A fed drive coming to player 0; returns the match at the planned contact with player 0 in place.
function atContact(drill = 'drive') {
  const game = createMatch({ ...defaults, view: 'third' }, () => .37, true);
  game.start(0, 0); game.feed(drill);
  const s = game.s, p = s.players[0];
  for (let i = 0; i < 1200; i++) {
    const plan = s.plan?.human;
    if (plan) { p.x += (plan.standX - p.x) * .35; p.y += (plan.standY - p.y) * .35; }
    if (plan && s.plan.actor === 0 && s.time >= plan.at - .065 - 1e-9) break;
    game.tick(1 / 120, {});
  }
  return { game, s, p };
}
function hitWith(lane, place) {
  const { game, s } = atContact();
  const put = () => { s.players[2].x = place[0]; s.players[3].x = place[1]; };
  put();
  game.swing('fore', [{ x: 0, y: 0, t: 0 }], .1, { force: { type: 'attack', power: 1, aim: lane, lane: true, auto: true } });
  for (let i = 0; i < 30 && s.lastShot?.id !== 0; i++) { put(); game.tick(1 / 120, {}); }
  assert.equal(s.lastShot?.id, 0, 'hit');
  return s;
}

test('keyboard course follows the opponents: left of the left one, between them, right of the right one (user 12-04)', () => {
  const opp = [-1.6, 1.0];    // opponents seen from player 0 (court x = hitter-view x for player 0)
  const xs = [-1, 0, 1].map(lane => hitWith(lane, opp).landing.x);
  assert.ok(xs[0] < -1.6 && xs[1] > -1.6 && xs[1] < 1.0 && xs[2] > 1.0, `landings ${xs.map(v => v.toFixed(2))}`);
  // one behind the other: plain left / middle / right of the court
  const ys = [-1, 0, 1].map(lane => hitWith(lane, [.1, .2]).landing.x);
  assert.ok(ys[0] < -1.2 && Math.abs(ys[1]) < .9 && ys[2] > 1.2, `in a line ${ys.map(v => v.toFixed(2))}`);
});

test('keyboard power comes from the timing: on time is stronger than late', () => {
  const onTime = atContact(); onTime.game.swing('fore', [{ x: 0, y: 0, t: 0 }], .1, { force: { type: 'attack', power: 1, aim: 0, lane: true, auto: true } });
  for (let i = 0; i < 30 && onTime.s.lastShot?.id !== 0; i++) onTime.game.tick(1 / 120, {});
  const late = atContact(); for (let i = 0; i < 22; i++) late.game.tick(1 / 120, {});
  late.game.swing('fore', [{ x: 0, y: 0, t: 0 }], .1, { force: { type: 'attack', power: 1, aim: 0, lane: true, auto: true } });
  for (let i = 0; i < 30 && late.s.lastShot?.id !== 0; i++) late.game.tick(1 / 120, {});
  assert.equal(onTime.s.lastShot?.id, 0); assert.equal(late.s.lastShot?.id, 0);
  assert.ok(onTime.s.lastShot.power > late.s.lastShot.power, `on time ${onTime.s.lastShot.power.toFixed(2)} > late ${late.s.lastShot.power.toFixed(2)}`);
});

import { gradeFive, GRADE_EFFECT } from '../game/rules/simulation.js';
test('five timing grades from early to late (user 12-04)', () => {
  assert.deepEqual([-.3, -.12, 0, .12, .3].map(e => gradeFive(e)), ['EARLY', 'GOOD', 'PERFECT', 'BAD', 'LATE']);
  assert.equal(GRADE_EFFECT.PERFECT.mishit, 0);
  assert.ok(GRADE_EFFECT.PERFECT.power > GRADE_EFFECT.GOOD.power && GRADE_EFFECT.GOOD.power > GRADE_EFFECT.EARLY.power);
  assert.ok(GRADE_EFFECT.EARLY.mishit > GRADE_EFFECT.GOOD.mishit && GRADE_EFFECT.GOOD.mishit > 0);
});

// Keyboard attack from the planned contact, with a fixed random source and a timing offset.
function keyHit(random, delay, place = 'attack') {
  const game = createMatch({ ...defaults, view: 'third' }, random, true);
  game.start(0, 0); game.feed('drive');
  const s = game.s, p = s.players[0];
  for (let i = 0; i < 1200; i++) {
    const plan = s.plan?.human;
    if (plan) { p.x += (plan.standX - p.x) * .35; p.y += (plan.standY - p.y) * .35; }
    if (plan && s.plan.actor === 0 && s.time >= plan.at - .065 + delay - 1e-9) break;
    game.tick(1 / 120, {});
  }
  game.swing('fore', [{ x: 0, y: 0, t: 0 }], .1, { force: { type: place, power: 1, aim: 0, lane: true, auto: true } });
  for (let i = 0; i < 30 && s.lastShot?.id !== 0; i++) game.tick(1 / 120, {});
  return s.lastShot;
}
test('PERFECT never mishits; an early hit can, and loses accuracy and power', () => {
  // random .37: below the EARLY/LATE mishit chance (.45), above GOOD/BAD (.15)
  const perfect = keyHit(() => .37, 0);
  assert.equal(perfect.grade, 'PERFECT'); assert.equal(perfect.mishit, false);
  const early = keyHit(() => .37, -.25);
  assert.equal(early.grade, 'EARLY'); assert.equal(early.mishit, true);
  assert.ok(early.power < perfect.power, `power ${early.power} < ${perfect.power}`);
  const lucky = keyHit(() => .99, -.25);
  assert.equal(lucky.mishit, false);
});

test('an arrow pressed just after the shot key still sets the course; singles aims at the court (user 12-04)', () => {
  const land = (late, singles) => {
    const game = createMatch({ ...defaults, view: 'third', ...(singles ? { singles: true } : {}) }, () => .5, true);
    game.start(0, 0); game.feed('clear');
    const s = game.s, p = s.players[0];
    for (let i = 0; i < 1200; i++) {
      const plan = s.plan?.human;
      if (plan) { p.x += (plan.standX - p.x) * .35; p.y += (plan.standY - p.y) * .35; }
      if (plan && s.plan.actor === 0 && s.time >= plan.at - .065 - 1e-9) break;
      game.tick(1 / 120, {});
    }
    game.swing('fore', [{ x: 0, y: 0, t: 0 }], .1, { force: { type: 'lift', power: 1, aim: 0, lane: true, auto: true } });
    game.tick(1 / 120, {}); game.tick(1 / 120, {});   // 17 ms later the player presses ←
    if (late) assert.equal(game.aimShot(0, -1), true);
    for (let i = 0; i < 20 && s.lastShot?.id !== 0; i++) game.tick(1 / 120, {});
    assert.equal(s.lastShot?.id, 0);
    return s.landing.x;
  };
  assert.ok(land(true, false) < -1 && Math.abs(land(false, false)) < .6, 'late arrow re-aims the stroke left');
  assert.ok(land(true, true) < -1.5, 'singles: left of the court');
});

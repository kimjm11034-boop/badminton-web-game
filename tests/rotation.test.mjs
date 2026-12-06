import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, defaults, formationAfter, duty, homeSpot, rotation } from '../game/rules/simulation.js';
import { tiers } from '../game/rules/ranks.js';
import { trace, shotVelocity } from '../game/rules/physics.js';

// Our side: ids 0 (human) and 1 (partner), y < 0. Distance from the net is |y|.
const P = (id, x, y) => ({ id, x, y });

test('a deep lift offers four overhead replies and reserves a jump for a planted forehand', () => {
  for (const [roll, x, deep, shot, jump] of [
    // 12-03: national-team attack .85 after the all-tier difficulty raise -> drop .85-.90, slice .90-.94, clear above.
    [.1,-1,5,'smash',true], [.88,-1,5,'drop',false], [.92,-1,5,'slice',false],
    [.99,-1,5,'clear',false], [.99,-2,5,'clear',false], [.1,-1,.4,null,false],
  ]) {
    const g = createMatch({...defaults}, () => roll), s = g.s;
    g.start(7);
    Object.assign(s, {phase:'rally', last:0, lastShot:{id:0,type:'clear'}, serviceFlight:false,
      ball:{x:-1,y:2,z:5.5,vx:0,vy:4,vz:0}});
    Object.assign(s.players[2], {x,y:deep});
    Object.assign(s.players[3], {x:2,y:1.2});
    g.resize(defaults.width, defaults.length);
    const plan = s.plan;
    assert.equal(!!plan.jumpSmash, jump);
    if (!shot) { assert.equal(plan.overhead, undefined); continue; }
    assert.equal(plan.hand, x === -2 ? 'back' : 'fore');
    assert.ok(plan.target.vz < 0 && plan.target.z >= 2.18);
    for (let i=0; i<200 && s.last===0; i++) g.tick(1/120);
    assert.equal(s.lastShot.type, shot);
    assert.equal(s.players[s.last].jumpStroke, jump);
    assert.ok(Math.abs(s.players[s.last].hit.z - plan.target.z) < .05);
  }
});

test('formation after our shot follows the doubles rotation rules', () => {
  const back = P(0, -1, -5.6), mid = P(1, 1, -3.4);
  assert.deepEqual(formationAfter('smash', back, mid), { mode: 'attack', front: 1 }, 'smash from the back: partner takes the net');
  assert.deepEqual(formationAfter('smash', P(0, 0, -1.8), P(1, 0, -4.5)), { mode: 'attack', front: 0 }, 'net kill: hitter stays in front');
  assert.deepEqual(formationAfter('clear', back, mid), { mode: 'defence', front: null }, 'clear: side by side');
  assert.deepEqual(formationAfter('lift', back, mid), { mode: 'defence', front: null }, 'lift: side by side');
  assert.deepEqual(formationAfter('net', P(0, 0, -1.5), mid), { mode: 'attack', front: 0 }, 'hairpin: hitter is the front player');
  assert.deepEqual(formationAfter('drive', P(0, -1, -3.6), P(1, 1, -3.5)), { mode: 'defence', front: null }, 'mid-court drive: side by side');
  assert.deepEqual(formationAfter('drive', P(0, 0, -2.0), P(1, 0, -4.2)), { mode: 'attack', front: 0 }, 'drive from the front presses');
  assert.equal(formationAfter('block', P(0, -1, -3.8), P(1, 1, -3.8)).mode, 'transition', 'defensive cut waits for someone to step in');
});

test('attacking cut: behind the partner stays back, ahead of the partner takes the net', () => {
  assert.deepEqual(formationAfter('slice', P(0, -1, -5.2), P(1, 1, -3.0)), { mode: 'attack', front: 1 });
  assert.deepEqual(formationAfter('slice', P(0, -1, -3.0), P(1, 1, -5.0)), { mode: 'attack', front: 0 });
  assert.deepEqual(formationAfter('drop', P(0, -1, -5.0), P(1, 1, -3.2)), { mode: 'attack', front: 1 });
});

test('zones: front player owns the net, rear owns the back, both share the mid court; side by side owns a half', () => {
  const frontBack = { mode: 'attack', front: 1 }, user = P(0, 0, -4.5), partner = P(1, 0, -2.2);
  const net = { x: 0, y: -1.2 }, mid = { x: 0, y: -3.4 }, deep = { x: 0, y: -5.8 };
  assert.equal(duty(frontBack, partner, user, net), 0);
  assert.equal(duty(frontBack, user, partner, net), 1);
  assert.equal(duty(frontBack, user, partner, deep), 0);
  assert.equal(duty(frontBack, partner, user, deep), 1);
  assert.equal(duty(frontBack, user, partner, mid), 0);
  assert.equal(duty(frontBack, partner, user, mid), 0);
  const sideBySide = { mode: 'defence', front: null }, left = P(0, -1.5, -3.7), right = P(1, 1.5, -3.7);
  assert.equal(duty(sideBySide, right, left, { x: 2.2, y: -5 }), 0);
  assert.equal(duty(sideBySide, left, right, { x: 2.2, y: -5 }), 1);
});

test('waiting spots: front at the T, rear deep, side by side on the far half from the partner', () => {
  const half = defaults.width / 2;
  const front = homeSpot({ mode: 'attack', front: 1 }, P(1, 0, -3), P(0, 0, -5), { x: 0 }, half);
  assert.ok(Math.abs(Math.abs(front.y) - rotation.frontSpot) < 1e-9);
  const rear = homeSpot({ mode: 'attack', front: 0 }, P(1, 0, -3), P(0, 0, -2), { x: 0 }, half);
  assert.ok(Math.abs(Math.abs(rear.y) - rotation.rearSpot) < 1e-9);
  const sideSpot = homeSpot({ mode: 'defence', front: null }, P(1, 0.2, -3), P(0, -1.4, -3.7), null, half);
  assert.ok(sideSpot.x > half * .4, 'partner covers the right half while the user is on the left');
});

function rally() {
  const g = createMatch({ ...defaults }, () => .5), s = g.s;
  g.start();
  Object.assign(s, { phase: 'rally', last: 2, serviceFlight: false, pending: null });
  return { g, s };
}

test('after the user smashes from the back, the partner moves in to the net', () => {
  const { g, s } = rally();
  Object.assign(s.players[0], { x: -1, y: -5.4 });
  Object.assign(s.players[1], { x: 1.2, y: -4.0 });
  s.ball = { x: -1, y: -5.25, z: 2.55, vx: 0, vy: -.4, vz: -.6 };
  s.plan = { actor: 0, target: { ...s.ball, at: s.time + .065 }, human: { at: s.time + .065 } };
  g.swing('fore', [{ x: 0, y: 0, t: 0 }, { x: 0, y: 130, t: 120 }], .12);
  for (let i = 0; i < 20 && s.last !== 0; i++) g.tick(1 / 120);
  assert.equal(s.lastShot.type, 'smash');
  assert.deepEqual(s.form[0], { mode: 'attack', front: 1 });
  const start = Math.abs(s.players[1].y);
  for (let i = 0; i < 24; i++) g.tick(1 / 120);
  assert.ok(Math.abs(s.players[1].y) < start - .3, 'partner steps forward toward the net');
});

test('after the user clears, our side defends side by side and the opponents split front and back', () => {
  const { g, s } = rally();
  Object.assign(s.players[0], { x: -1, y: -5.2 });
  Object.assign(s.players[1], { x: 1, y: -2.4 });
  s.ball = { x: -1, y: -5.0, z: 2.3, vx: 0, vy: -.3, vz: -.5 };
  s.plan = { actor: 0, target: { ...s.ball, at: s.time + .065 }, human: { at: s.time + .065 } };
  g.swing('fore', [{ x: 0, y: 0, t: 0 }, { x: 0, y: -130, t: 120 }], .12);
  for (let i = 0; i < 20 && s.last !== 0; i++) g.tick(1 / 120);
  assert.equal(s.lastShot.type, 'clear');
  assert.equal(s.form[0].mode, 'defence');
  assert.equal(s.form[1].mode, 'attack');
  assert.equal(s.form[1].front, s.plan.actor ^ 1, 'the opponent going back to hit is the rear attacker');
  const spot = homeSpot(s.form[0], s.players[1], s.players[0], s.ball, defaults.width / 2);
  assert.ok(Math.abs(Math.abs(spot.y) - rotation.defenceSpot) < 1e-9 && spot.x > 0, 'partner takes the right half');
});

test('after a defensive cut, stepping in to the net makes the user the front player and sends the partner back', () => {
  const { g, s } = rally();
  s.last = 0;
  s.ball = { x: 0, y: 3, z: 3, vx: 0, vy: 1, vz: 0 };
  s.plan = null;
  s.form[0] = { mode: 'transition', front: null, blocker: 0 };
  Object.assign(s.players[0], { x: -1, y: -2.0 });
  Object.assign(s.players[1], { x: 1.4, y: -3.7 });
  for (let i = 0; i < 40; i++) g.tick(1 / 120);
  assert.deepEqual(s.form[0], { mode: 'attack', front: 0 });
  const spot = homeSpot(s.form[0], s.players[1], s.players[0], s.ball, defaults.width / 2);
  assert.ok(Math.abs(Math.abs(spot.y) - rotation.rearSpot) < 1e-9);
});

test('in front-back, a user who drops deep hands the net back to the partner', () => {
  const { g, s } = rally();
  s.last = 0;
  s.ball = { x: 0, y: 3, z: 3, vx: 0, vy: 1, vz: 0 };
  s.plan = null;
  s.form[0] = { mode: 'attack', front: 0 };
  Object.assign(s.players[0], { x: 0, y: -5.2 });
  Object.assign(s.players[1], { x: 0, y: -4.5 });
  for (let i = 0; i < 40; i++) g.tick(1 / 120);
  assert.deepEqual(s.form[0], { mode: 'attack', front: 1 });
});

test('the partner stands on the opposite diagonal of the user', () => {
  const half = defaults.width / 2, partner = P(1, 0, -3.5);
  // front and back
  const rear = homeSpot({ mode: 'attack', front: 0 }, partner, P(0, -1.2, -2.2), { x: 0 }, half, 1, true);
  assert.ok(rear.x > .6 && Math.abs(rear.y) > 4, 'user front-left -> partner back-right');
  const front = homeSpot({ mode: 'attack', front: 1 }, partner, P(0, 1.3, -5.0), { x: 0 }, half, 1, true);
  assert.ok(front.x < -.6 && Math.abs(front.y) < 2.5, 'user back-right -> partner front-left');
  // side by side, depth mirrored
  const deepSpot = homeSpot({ mode: 'defence', front: null }, P(1, 1, -3.5), P(0, -1.3, -2.4), null, half, 1, true);
  assert.ok(deepSpot.x > 0 && Math.abs(deepSpot.y) > 4.3, 'user forward-left -> partner deep-right');
  const shallow = homeSpot({ mode: 'defence', front: null }, P(1, -1, -3.5), P(0, 1.3, -5.0), null, half, 1, true);
  assert.ok(shallow.x < 0 && Math.abs(shallow.y) < 3.3, 'user deep-right -> partner forward-left');
});

test('an AI pair in front-back: the rear player takes the diagonal behind the front player', () => {
  const half = defaults.width / 2;
  const rear = homeSpot({ mode: 'attack', front: 2 }, P(3, 0, 4), P(2, -1.1, 2.2), { x: -1 }, half);
  assert.ok(rear.x > 0, 'front player on the left -> rear player covers the right');
});

test('a waiting partner recovers the opposite diagonal when both players start on the same half', () => {
  const half = defaults.width / 2;
  for (const sign of [-1, 1]) {
    const partner = P(1, sign * 1.4, -2.8), ball = { x: sign * half, y: 4 };
    const human = P(0, sign * .65, -2.1);
    const defence = homeSpot({ mode: 'defence', front: null }, partner, human, ball, half, 1, true);
    assert.ok(defence.x * sign < 0 && defence.y < human.y);
    for (const front of [0, 1]) {
      human.y = front === 0 ? -2.1 : -5.1;
      const attack = homeSpot({ mode: 'attack', front }, partner, human, ball, half, 1, true);
      assert.ok(attack.x * sign < 0, 'the shuttle cannot pull the waiting partner back onto the human side');
      assert.ok(front === 0 ? attack.y < human.y : attack.y > human.y);
    }
  }
});

test('the partner crosses to cover the open half, but chases an assigned shuttle on the human half', () => {
  const { g, s } = rally();
  Object.assign(s.players[0], { x: .8, y: -2.1 });
  const partner = Object.assign(s.players[1], { x: .5, y: -4.4 });
  s.ball = { x: 2.8, y: -3.8, z: 5, vx: 0, vy: 0, vz: 0 };
  for (let i = 0; i < 48; i++) g.tick(1 / 120);
  assert.ok(partner.x < 0 && partner.y < s.players[0].y);
  s.plan = { actor: 1, target: { standX: 2.8, standY: -3.8, at: s.time + 1 } };
  for (let i = 0; i < 48; i++) g.tick(1 / 120);
  assert.ok(partner.x > .5, 'intercepting takes priority over the waiting position');
});

test('watching an opponent attack from the sideline closes the central seam on either flank', () => {
  const half = defaults.width / 2, form = { mode: 'defence', front: null };
  for (const sign of [-1, 1]) {
    const me = P(0, sign * 1.45, -3.25), partner = P(1, -sign * 1.5, -4);
    const spot = (x, view) => homeSpot(form, partner, me, { x, y: 4 }, half, 1, true, x, view);
    const neutral = spot(0, 0), straight = spot(sign * half, sign), lookingAway = spot(sign * half, -sign);
    assert.ok(Math.abs(straight.x - me.x) < Math.abs(lookingAway.x - me.x));
    assert.ok(Math.abs(straight.x - me.x) < Math.abs(neutral.x - me.x) - .5);
    assert.ok(straight.x * sign < 0 && Math.abs(straight.y - me.y) < Math.abs(neutral.y - me.y));
  }
});

test('advancing behind a played hairpin sends the partner into the rear court through the next lift', () => {
  const { g, s } = rally();
  Object.assign(s.players[0], { x: .55, y: -1.9 });
  Object.assign(s.players[1], { x: -.75, y: -3.0 });
  Object.assign(s.players[2], { x: .5, y: 1.65 });
  s.ball = { x: .55, y: -1.45, z: 1.45, vx: 0, vy: -.1, vz: -.5 };
  g.swing('fore', [{ x: 0, y: 0, t: 0 }], .08);
  for (let i = 0; i < 16 && s.last !== 0; i++) g.tick(1 / 120, { y: 1 });
  assert.equal(s.lastShot.type, 'net');
  assert.equal(s.form[0].front, 0);
  for (let i = 0; i < 32; i++) g.tick(1 / 120, { y: 1 });
  assert.ok(s.players[1].y < -3.55 && s.players[0].y > -1.4);
  // Stage a reachable low reply; the opponent's normal shot selector plays the lift.
  Object.assign(s.players[2], { x: .5, y: 1.65 });
  Object.assign(s.ball, { x: .5, y: 1.35, z: 1.12, vx: 0, vy: .1, vz: -.2 });
  s.plan = { actor: 2, target: { standX: .5, standY: 1.65, at: s.time } };
  g.tick(1 / 120);
  assert.equal(s.lastShot.type, 'lift');
  assert.equal(s.form[0].front, 0);
  assert.equal(s.plan.actor, 1, 'the partner takes the deep lift');
});

test('a partner receiving in ranked play or practice uses the selected tier reaction and miss probability', () => {
  for (const practice of [false, true]) for (const [rank, tier] of tiers.entries()) {
    const g = createMatch({ ...defaults }, () => .12, practice), s = g.s;
    g.start(rank);
    Object.assign(s, { server: 2, receiver: 1, deadline: 0 });
    g.tick(1 / 120);
    assert.equal(s.plan.actor, 1);
    assert.equal(s.plan.moveAt, s.time + tier.reaction);
    assert.equal(s.plan.miss, .12 < tier.miss);
    const before = { x: s.players[1].x, y: s.players[1].y };
    while (s.time + 1 / 120 < s.plan.moveAt) g.tick(1 / 120);
    assert.equal(s.players[1].x, before.x);
    assert.equal(s.players[1].y, before.y);
    for (let i = 0; i < 3; i++) g.tick(1 / 120);
    assert.ok(Math.abs(Math.hypot(s.players[1].vx, s.players[1].vy) - tier.speed) < 1e-6);
  }
});

test('the partner chooses an attacking stroke and aims into the opposing gap at national-team difficulty', () => {
  for (const rank of [0, 7]) for (const occupied of [-1, 1]) {
    const g = createMatch({ ...defaults }, () => .25), s = g.s;
    g.start(rank);
    Object.assign(s, { phase: 'rally', last: 2, serviceFlight: false });
    Object.assign(s.players[0], { x: -2, y: -1.5 });
    Object.assign(s.players[1], { x: 0, y: -4.8 });
    for (const defender of s.players.slice(2)) defender.x = occupied * 2.4;
    s.ball = { x: 0, y: -4.4, z: 2.25, vx: 0, vy: -.1, vz: -.4 };
    s.plan = { actor: 1, target: { standX: 0, standY: -4.8, at: 0 } };
    g.tick(1 / 120);
    assert.equal(s.lastShot.id, 1);
    assert.equal(s.lastShot.type, rank === 7 ? 'smash' : 'drive');
    if (rank === 7) assert.ok(s.ball.vx * occupied < 0 && s.ball.vy > 0);
  }
});

test('a second deep lift across the court stays with the reachable rear attacker on either team', () => {
  for (const rearId of [1, 0, 3]) {
    const team = rearId >> 1, side = team ? 1 : -1, opponent = team ? 1 : 2;
    let roll = .25;
    const g = createMatch({ ...defaults }, () => roll), s = g.s;
    g.start(7);
    const rear = s.players[rearId], front = s.players[rearId ^ 1];
    Object.assign(s, { phase: 'rally', last: opponent, serviceFlight: false });
    Object.assign(rear, { x: -1.4, y: side * 5.2 });
    Object.assign(front, { x: 1.3, y: side * 3.95 });
    s.ball = { x: rear.x, y: rear.y - side * .25, z: 2.42, vx: 0, vy: 0, vz: 0 };
    s.plan = { actor: rearId, target: { standX: rear.x, standY: rear.y, at: s.time + .065 } };
    const smash = [{ x: 0, y: 0, t: 0 }, { x: 0, y: 120, t: 100 }];
    if (rearId === 0) g.swing('fore', smash, .1);
    for (let i = 0; i < 14 && s.last !== rearId; i++) g.tick(1 / 120);
    assert.equal(s.lastShot.type, 'smash');
    roll = .99;
    // Give the opponent a low contact. Their normal shot selector sends a deep cross-court lift.
    const other = Object.assign(s.players[opponent], { x: 0, y: -side * 3.1 });
    Object.assign(s.ball, { x: 0, y: -side * 2.8, z: 1.25, vx: 0, vy: 0, vz: 0, brake: 0 });
    s.plan = { actor: opponent, target: { standX: other.x, standY: other.y, at: s.time } };
    g.tick(1 / 120);
    assert.equal(s.lastShot.type, 'lift');
    assert.equal(s.plan.actor, rearId);
    assert.ok(s.landing.x > 2 && s.landing.y * side > 5);
    const target = s.plan.target;
    for (let i = 0; i < 450 && s.phase === 'rally' && s.last === opponent; i++) {
      const input = rearId === 0 ? { x: Math.sign(target.standX - rear.x), y: Math.sign(target.standY - rear.y) } : {};
      if (rearId === 0 && !s.pending && target.at - s.time <= .07 && g.reachable(rear, s.ball)) g.swing('fore', smash, .1);
      g.tick(1 / 120, input);
    }
    assert.equal(s.last, rearId);
    assert.ok(rear.x > 1.5, 'the same rear player crossed the court and struck again');
  }
});

test('from the rear attack lane, either team can take a flat exchange and follow the short reply to the net', () => {
  for (const rearId of [1, 0, 3]) {
    const team = rearId >> 1, dir = team ? 1 : -1, opponent = team ? 1 : 2;
    const g = createMatch({ ...defaults }, () => .12), s = g.s;
    g.start(7);
    const rear = s.players[rearId];
    Object.assign(rear, { x: -1.2, y: dir * 4.3 });
    Object.assign(s.players[rearId ^ 1], { x: 1.5, y: dir * 2.8 });
    s.form[team] = { mode: 'attack', front: rearId ^ 1 };
    s.lanes[team] = { id: rearId, x: -1.4 };
    const feed = (type, depth, contactHeight) => {
      Object.assign(s, { phase: 'rally', serviceFlight: false, last: opponent, lastShot: { id: opponent, type } });
      s.ball = { x: -1.4, y: -dir * 2.4, z: contactHeight };
      const v = shotVelocity(s.ball, { x: -1.4, y: dir * depth }, type, .45, { quality: 1, error: 0 });
      Object.assign(s.ball, { vx: v.vx, vy: v.vy, vz: v.vz, drag: v.drag, brake: v.brake, dir: v.dir, early: v.early });
      g.resize(defaults.width, defaults.length); // normal reforecast of the new flight
      assert.equal(s.plan.actor, rearId);
    };
    const returnBall = () => {
      const target = s.plan.target;
      for (let i = 0; i < 240 && s.last === opponent && s.phase === 'rally'; i++) {
        if (rearId !== 0) { g.tick(1 / 120); continue; }
        const dx = target.standX - rear.x, dy = target.standY - rear.y;
        if (!s.pending && target.at - s.time <= .07) g.swing('fore', [{ x: 0, y: 0, t: 0 }], .07);
        g.tick(1 / 120, { x: Math.abs(dx) < .04 ? 0 : Math.sign(dx), y: Math.abs(dy) < .04 ? 0 : Math.sign(dy) });
      }
      assert.equal(s.last, rearId);
    };
    feed('drive', 3.55, 1.8);
    assert.equal(s.form[team].mode, 'defence');
    returnBall();
    assert.equal(s.form[team].mode, 'defence');
    feed('net', 1.25, 1.4);
    returnBall();
    assert.ok(Math.abs(rear.y) < rotation.front);
    assert.deepEqual(s.form[team], { mode: 'attack', front: rearId });
  }
});

test('landing guide follows the live physics including resize, floor contact and net faults', () => {
  const { g, s } = rally();
  g.start();
  assert.equal(s.landing, null);
  g.swing('back', [{ x: 0, y: 0, t: 0 }, { x: 0, y: -100, t: 100 }], .1);
  for (const width of [defaults.width, 7.4]) {
    if (width !== defaults.width) g.resize(width, 15);
    const ground = trace(s.ball, 1 / 120);
    assert.ok(Math.hypot(s.landing.x - ground.x, s.landing.y - ground.y) < .001);
  }
  s.plan.miss = true;
  while (s.phase === 'rally') g.tick(1 / 120);
  assert.equal(s.landing, null);
  Object.assign(s, { phase: 'rally', ball: { x: 0, y: -.5, z: .8, vx: 0, vy: 6, vz: .1 } });
  g.resize(defaults.width, defaults.length);
  assert.equal(s.landing, null, 'a flight stopped by the tape has no floor target beyond it');
});

test('partner shifts wide on its own threatened flank and closes the middle on the opposite flank',()=>{
 for(const side of [-1,1]){
  const half=defaults.width/2,form={mode:'defence',front:null};
  const cover=x=>homeSpot(form,P(1,side*1.4,-4),P(0,-side*1.6,-3.8),{x,y:4},half,1,true,x);
  assert.ok(cover(side*half).x*side>half*.75);
  assert.ok(Math.abs(cover(-side*half).x)<half*.5);
 }
});

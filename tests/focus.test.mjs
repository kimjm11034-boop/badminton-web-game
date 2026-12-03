import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, defaults, focusFactor, focus } from '../game/rules/simulation.js';

test('centre distance: full impact within 25 cm, graded down to the floor at 1.2 m and beyond', () => {
  assert.equal(focusFactor(0), 1);
  assert.equal(focusFactor(focus.sharp), 1);
  assert.equal(focusFactor(undefined), 1, 'no measurement (tests, serve) keeps the old behaviour');
  const steps = [0.2, 0.4, 0.6, 0.8, 1.0].map(focusFactor);
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i] < steps[i - 1], 'monotonic fall-off');
  assert.ok(Math.abs(focusFactor(1.2) - focus.floor) < 1e-9);
  assert.equal(focusFactor(3), focus.floor);
  assert.equal(focusFactor(Infinity), focus.floor, 'shuttle behind the camera');
});

// Same smash, same timing; only the centre distance at the swing differs.
function smashAt(distance) {
  const g = createMatch({ ...defaults }, () => .5), s = g.s;
  g.start();
  Object.assign(s, { phase: 'rally', last: 2, serviceFlight: false, pending: null });
  Object.assign(s.players[0], { x: -1, y: -5.4 });
  Object.assign(s.players[1], { x: 1.2, y: -2.2 });
  s.ball = { x: -1, y: -5.25, z: 2.55, vx: 0, vy: -.4, vz: -.6 };
  s.plan = { actor: 0, target: { ...s.ball, at: s.time + .065 }, human: { at: s.time + .065 } };
  g.swing('fore', [{ x: 0, y: 0, t: 0 }, { x: 0, y: 130, t: 120 }], .12, { distance });
  for (let i = 0; i < 20 && s.last !== 0; i++) g.tick(1 / 120);
  const shot = s.lastShot, b = { ...s.ball };
  while (b.z > 0) { b.x += b.vx / 240; b.y += b.vy / 240; b.z += b.vz / 240; b.vz -= 9.8 / 240; }
  return { shot, speed: shot.speed };
}

test('a centred smash is the hardest; the further from centre, the weaker the impact', () => {
  const centred = smashAt(0.05), mid = smashAt(0.5), wide = smashAt(1.2);
  assert.equal(centred.shot.type, 'smash');
  assert.equal(centred.shot.centre, 0.05);
  assert.equal(centred.shot.trail.grade,'PERFECT');
  assert.equal(wide.shot.trail.grade,'BAD');
  assert.ok(centred.speed > mid.speed && mid.speed > wide.speed, `speed ${centred.speed} > ${mid.speed} > ${wide.speed}`);
});

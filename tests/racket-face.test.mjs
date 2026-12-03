import test from 'node:test';
import assert from 'node:assert/strict';
import { createRacketMotion, racketAxes, squareRoll, faceWindow, FACE_HALF } from '../game/racket/swing.js';

const LENGTH = .455 * 1.0;
function run({ strikeIn = .065, contact = { x: .45, y: .55, z: -.55 }, shot = 'smash', start = null, face = null, until = .6 }) {
  const motion = createRacketMotion(LENGTH), s = { time: 0, lastShot: null, plan: null }, p = { swing: -10, strikeAt: -10, shot };
  const frames = [];
  // optional: wind the racket to the far side first so the stroke has a long way to travel
  if (start) for (let i = 0; i < 90; i++) { s.time += 1 / 60; motion.update(s, p, 1 / 60, start, null, false, null, null); }
  const t0 = s.time;
  p.swing = t0; p.strikeAt = t0 + strikeIn;
  for (let t = 0; t <= until; t += 1 / 240) {
    s.time = t0 + t;
    const pose = motion.update(s, p, 1 / 240, null, contact, false, null, face);
    frames.push({ t: s.time - p.strikeAt, pose: { ...pose } });
  }
  return { motion, frames, strikeAt: p.strikeAt };
}

test('the racket reaches its contact pose exactly when the shuttle is launched', () => {
  for (const strikeIn of [.03, .065, .12]) {
    const { motion, strikeAt } = run({ strikeIn });
    assert.ok(Math.abs(motion.impactAt - strikeAt) < 1e-9, `strikeIn ${strikeIn}`);
  }
  // a long travel from the far (backhand) side no longer stretches the acceleration past the launch
  const far = run({ strikeIn: .065, start: { x: -.8, y: -.2, z: -.4, at: 99 } });
  assert.ok(Math.abs(far.motion.impactAt - far.strikeAt) < 1e-9);
});

test('at the impact the string centre sits on the contact point', () => {
  const contact = { x: .40, y: .50, z: -.55 };
  const { frames } = run({ contact });
  const hit = frames.reduce((a, b) => Math.abs(b.t) < Math.abs(a.t) ? b : a);
  const { shaft } = racketAxes(hit.pose);
  const head = { x: hit.pose.x + LENGTH * shaft.x, y: hit.pose.y + LENGTH * shaft.y, z: hit.pose.z + LENGTH * shaft.z };
  assert.ok(Math.hypot(head.x - contact.x, head.y - contact.y, head.z - contact.z) < .02, 'string centre within 2 cm of the shuttle');
});

test('the strings face the shuttle squarely for 0.3 s around the impact, then the swing roll returns', () => {
  // Shuttle velocity in toy space: coming at the player before the hit, leaving forward-down (smash) after it.
  const incoming = { x: -.2, y: -.35, z: .9 }, outgoing = { x: .1, y: -.45, z: -.9 };
  const squared = run({ face: { incoming, outgoing } }), free = run({ face: null });
  let checked = 0, skipped = 0;
  for (let i = 0; i < squared.frames.length; i++) {
    const { t, pose } = squared.frames[i];
    if (Math.abs(t) <= FACE_HALF - .05) {
      const look = t < 0 ? incoming : outgoing, n = Math.hypot(look.x, look.y, look.z);
      const { normal } = racketAxes(pose);
      const align = Math.abs(normal.x * look.x + normal.y * look.y + normal.z * look.z) / n;
      // a perfectly square face is limited only by how far `look` leans along the shaft
      const { shaft } = racketAxes(pose), along = Math.abs(shaft.x * look.x + shaft.y * look.y + shaft.z * look.z) / n;
      // When the shuttle runs (almost) along the shaft no roll can square the strings; the stroke roll is kept.
      if (Math.sqrt(1 - along * along) < .2) { skipped++; continue; }
      assert.ok(align > Math.sqrt(1 - along * along) - 1e-6, `t=${t.toFixed(3)} align ${align.toFixed(3)}`);
      checked++;
    }
    if (t > FACE_HALF + .01) assert.ok(Math.abs(pose.roll - free.frames[i].pose.roll) < 1e-9, 'outside the window the stroke roll is untouched');
  }
  assert.ok(checked >= 36 && skipped < checked / 4, `checked ${checked} skipped ${skipped}`);
  assert.equal(faceWindow(-.2), 0); assert.equal(faceWindow(0), 1); assert.equal(faceWindow(.2), 0);
});

test('squareRoll has no answer when the shuttle runs along the shaft', () => {
  const pose = { heading: 0, elevation: .5, roll: 0 };
  const { shaft } = racketAxes(pose);
  assert.equal(squareRoll(pose, shaft), null);
});

test('a reachable contact lays the shaft across the shot so the strings face where the shuttle goes', async () => {
  const { shotDirection } = await import('../game/racket/swing.js');
  for (const [shot, contact] of [['smash', { x: .30, y: .62, z: -.45 }], ['drive', { x: .55, y: .08, z: -.40 }], ['lift', { x: .25, y: -.45, z: -.45 }]]) {
    const leave = shotDirection(shot);
    const { frames } = run({ shot, contact, face: { incoming: leave, leave } });
    const hit = frames.reduce((a, b) => Math.abs(b.t) < Math.abs(a.t) ? b : a);
    const { shaft, normal } = racketAxes(hit.pose);
    const across = Math.abs(shaft.x * leave.x + shaft.y * leave.y + shaft.z * leave.z);
    const square = Math.abs(normal.x * leave.x + normal.y * leave.y + normal.z * leave.z);
    assert.ok(across < .2 && square > .97, `${shot}: shaft.leave ${across.toFixed(3)}, face ${square.toFixed(3)}`);
  }
});

test('ready stance beside the body like the reference, then the racket follows the shuttle to its side', async () => {
  const { READY } = await import('../game/racket/swing.js');
  const motion = createRacketMotion(LENGTH), s = { time: 0, lastShot: null, plan: { actor: 0 } }, p = { swing: -10, strikeAt: -10, shot: 'drive' };
  let pose;
  for (let i = 0; i < 120; i++) { s.time += 1 / 60; pose = motion.update(s, p, 1 / 60, null, null, false, null, null); }
  assert.ok(Math.abs(pose.heading - READY.heading) < .05 && Math.abs(pose.elevation - READY.elevation) < .05, 'in the ready stance');
  assert.ok(pose.x > .3, `racket held beside the body on the right (x ${pose.x.toFixed(2)})`);
  // a shuttle coming to the backhand side: within a quarter second the racket has moved over to its side
  const target = { x: -.9, y: .2, z: -.5, at: 99 };
  for (let i = 0; i < 15; i++) { s.time += 1 / 60; pose = motion.update(s, p, 1 / 60, target, null, false, null, { crossed: false }); }
  assert.ok(pose.x < -.1, `racket follows to the shuttle's side (x ${pose.x.toFixed(2)})`);
});

test('follow-through finishes outside the body on the far side and holds there, unless the next shuttle is coming', async () => {
  const { FOLLOW_TIME, HOLD_TIME, READY } = await import('../game/racket/swing.js');
  for (const [shot, contact] of [['drive', { x: .55, y: .08, z: -.40 }], ['smash', { x: .30, y: .62, z: -.45 }]]) {
    const { frames } = run({ shot, contact, until: 1.5 });
    const at = t => frames.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a).pose;
    const finish = at(FOLLOW_TIME + .02), held = at(FOLLOW_TIME + HOLD_TIME - .02), high = at(.18), back = at(FOLLOW_TIME + HOLD_TIME + .3);
    assert.ok(high.x < -.3 && high.elevation > .6, `${shot}: swept across to high on the far side first (x ${high.x.toFixed(2)})`);
    assert.ok(finish.x < -.25 && finish.y < -.1, `${shot}: finishes low on the far (left) side, x ${finish.x.toFixed(2)}`);
    // the reference hold sinks a few centimetres while it is held (12-03 Wii Sports Tennis trace)
    assert.ok(Math.hypot(finish.x - held.x, finish.y - held.y, finish.z - held.z) < .06, `${shot}: finish held`);
    assert.ok(Math.abs(back.heading - READY.heading) < .1 && back.x > .2, `${shot}: back in the ready stance after the hold`);
  }
  // the next shuttle already coming over cuts the hold short
  const motion = createRacketMotion(LENGTH), s = { time: 0, lastShot: null, plan: { actor: 0 } }, p = { swing: 0, strikeAt: .065, shot: 'drive' };
  const target = { x: .8, y: .1, z: -.5, at: 99 };
  let pose;
  for (let t = 0; t <= FOLLOW_TIME + .25; t += 1 / 120) { s.time = t; pose = motion.update(s, p, 1 / 120, target, { x: .55, y: .08, z: -.40 }, false, null, { crossed: t > .2 }); }
  assert.ok(pose.x > 0, `back on the shuttle's side already (x ${pose.x.toFixed(2)})`);
});

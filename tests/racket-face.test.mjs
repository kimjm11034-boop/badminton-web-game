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

test('drive: the strings face the shuttle squarely for 0.3 s around the impact, then the swing roll returns', () => {
  // Shuttle velocity in toy space: coming at the player before the hit, leaving forward-down (smash) after it.
  const incoming = { x: -.2, y: -.35, z: .9 }, outgoing = { x: .1, y: -.45, z: -.9 };
  // drive only since 12-07: the motion-lab shapes keep their own string direction
  const squared = run({ shot: 'drive', face: { incoming, outgoing } }), free = run({ shot: 'drive', face: null });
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
  const leave = shotDirection('drive');
  const { frames } = run({ shot: 'drive', contact: { x: .55, y: .08, z: -.40 }, face: { incoming: leave, leave } });
  const hit = frames.reduce((a, b) => Math.abs(b.t) < Math.abs(a.t) ? b : a);
  const { shaft, normal } = racketAxes(hit.pose);
  const across = Math.abs(shaft.x * leave.x + shaft.y * leave.y + shaft.z * leave.z);
  const square = Math.abs(normal.x * leave.x + normal.y * leave.y + normal.z * leave.z);
  assert.ok(across < .2 && square > .97, `drive: shaft.leave ${across.toFixed(3)}, face ${square.toFixed(3)}`);
});

test('motion-lab contact shapes (12-07): smash leans forward over the racket shoulder, clear upright, hairpin flat, lift low in front', async () => {
  const { shotDirection } = await import('../game/racket/swing.js');
  const out = 10 * Math.PI / 180, lean = 25 * Math.PI / 180;
  for (const [shot, contact, want, faceTo] of [
    ['smash', { x: .30, y: .62, z: -.45 }, [Math.sin(out), Math.cos(lean) * Math.cos(out), -Math.sin(lean) * Math.cos(out)], { x: 0, y: 0, z: -1 }],
    ['clear', { x: .41, y: .60, z: -.12 }, [Math.sin(out), Math.cos(out), 0], { x: 0, y: 0, z: -1 }],
    ['net', { x: .80, y: .00, z: -.70 }, [.82, 0, -.57], { x: 0, y: 1, z: 0 }],
    ['lift', { x: .25, y: -.45, z: -.45 }, [.6, -.15, -.78], { x: 0, y: 1, z: 0 }],
  ]) {
    // as in the match: the shuttle comes in from across the net, low and slightly sideways - it must not turn the strings
    const incoming = { x: .3, y: -.25, z: .92 }, leave = shotDirection(shot);
    const { frames } = run({ shot, contact, face: { incoming, leave } });
    for (const t of [-.08, 0, .08]) {
      const hit = frames.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a);
      const { shaft, normal } = racketAxes(hit.pose), n = Math.hypot(...want);
      if (t === 0) {
        const match = (shaft.x * want[0] + shaft.y * want[1] + shaft.z * want[2]) / n;
        assert.ok(match > .99, `${shot}: shaft follows the lab shape (${match.toFixed(3)})`);
      }
      // the strings face the lab direction (net for overheads, up for hairpin and lift) as far as the shaft allows
      const along = Math.abs(shaft.x * faceTo.x + shaft.y * faceTo.y + shaft.z * faceTo.z);
      const square = Math.abs(normal.x * faceTo.x + normal.y * faceTo.y + normal.z * faceTo.z);
      if (Math.abs(t) < .01 || (shot === 'net' && t > 0)) assert.ok(square > Math.sqrt(1 - along * along) - .02, `${shot} at ${t}s: face ${square.toFixed(3)}`);
    }
  }
});

test('overheads turn the body left after the impact; lifts follow through upward', async () => {
  const { FOLLOW_TURN } = await import('../game/racket/swing.js');
  const smash = run({ shot: 'smash', contact: { x: .30, y: .62, z: -.45 }, until: .8 });
  const at = (f, t) => f.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a).pose;
  assert.ok(Math.abs(at(smash.frames, 0).twist) < .02, 'square to the net at the impact');
  assert.ok(Math.abs(at(smash.frames, .27).twist - FOLLOW_TURN) < .05, 'turned left during the follow-through (before the quick recovery)');
  const lift = run({ shot: 'lift', contact: { x: .25, y: -.45, z: -.45 }, until: .6 });
  const low = at(lift.frames, 0), high = at(lift.frames, .3);
  assert.ok(high.y > low.y + .3 && high.elevation > 1, `hand and racket rise after a lift (y ${low.y.toFixed(2)} -> ${high.y.toFixed(2)})`);
  for (const { pose } of lift.frames.filter(f => f.t > 0 && f.t < .45)) assert.ok(pose.y > low.y - .02, 'never dips below the contact');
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

test('follow-through sweeps across to the far side, then comes straight back to ready - never held (user 12-07)', async () => {
  const { CUT_AFTER, READY } = await import('../game/racket/swing.js');
  for (const [shot, contact] of [['drive', { x: .55, y: .08, z: -.40 }], ['smash', { x: .30, y: .62, z: -.45 }]]) {
    // no next shuttle at all (the rally is over): the racket must not stay in its finish
    const { frames } = run({ shot, contact, until: 1.5 });
    const at = t => frames.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a).pose;
    const high = at(.18), back = at(CUT_AFTER + .35);
    assert.ok(high.x < -.3 && high.elevation > .6, `${shot}: swept across to high on the far side first (x ${high.x.toFixed(2)})`);
    assert.ok(Math.abs(back.heading - READY.heading) < .1 && back.x > .2, `${shot}: back in the ready stance ${CUT_AFTER + .35}s after the contact (x ${back.x.toFixed(2)})`);
  }
});

test('long serve plays the short-serve motion - only the length differs (user 12-07)', () => {
  const contact = { x: .35, y: -.40, z: -.40 };
  const shortServe = run({ shot: 'short', contact, until: .5 }), longServe = run({ shot: 'long', contact, until: .5 });
  assert.equal(longServe.frames.length, shortServe.frames.length);
  for (let i = 0; i < shortServe.frames.length; i++) {
    const a = shortServe.frames[i].pose, b = longServe.frames[i].pose;
    for (const k of ['x', 'y', 'z', 'heading', 'elevation', 'roll', 'twist']) assert.ok(Math.abs(a[k] - b[k]) < 1e-9, `${k} at ${shortServe.frames[i].t.toFixed(3)}s`);
  }
});

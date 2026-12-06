import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, defaults } from '../game/rules/simulation.js';
import { soundProfile } from '../game/audio/impact-audio.js';

// A human stroke from a set position (feet at p, shuttle at b), keyboard, fixed random.
function hit({ px = 0, py = -4.45, bx = 0, by = -4, bz = 1.9, type = 'attack', aim = 0, delay = 0, random = () => .99 } = {}) {
  const g = createMatch({ ...defaults, view: 'third', singles: true }, random, true); g.start(3, 3);
  const s = g.s; Object.assign(s.players[0], { x: px, y: py });
  Object.assign(s, { phase: 'rally', last: 2, serviceFlight: false, ball: { x: bx, y: by, z: bz, vx: 0, vy: 0, vz: 0 }, plan: { actor: 0, human: { at: s.time + .065 + delay } } });
  g.swing('fore', [{ x: 0, y: 0, t: 0 }], .1, { force: { type, power: 1, aim, lane: true, auto: true } });
  for (let i = 0; i < 14 && s.last !== 0; i++) g.tick(1 / 120, {});
  return s;
}

test('every stroke carries a running number so it is heard once, also through online snapshots (12-04)', () => {
  const a = hit(), b = hit();
  assert.ok(Number.isInteger(a.lastShot.seq) && a.lastShot.seq >= 1);
  const copy = JSON.parse(JSON.stringify(a.lastShot));
  assert.equal(copy.seq, a.lastShot.seq, 'a snapshot copy keeps the same number');
  assert.ok(b.lastShot.seq >= 1);
});

test('feet under the contact give more pace than a stretch (user 12-04)', () => {
  const under = hit({ px: .3, py: -4.4 }), stretched = hit({ px: 1.15, py: -4.6, bx: .1 });
  assert.equal(under.last, 0); assert.equal(stretched.last, 0);
  assert.ok(under.lastShot.speed > stretched.lastShot.speed, `${under.lastShot.speed.toFixed(0)} > ${stretched.lastShot.speed.toFixed(0)}`);
});

test('no invisible side wall: an EARLY stroke aimed at the line can land out, a PERFECT one stays in (user 12-04)', () => {
  const H = 3.23, land = s => s.landing?.x ?? 0;
  for (const seed of [.05, .3, .6]) {
    const perfect = hit({ aim: 1, random: () => seed });
    assert.ok(Math.abs(land(perfect)) <= H, `perfect in (${land(perfect).toFixed(2)})`);
  }
  // timing well off, aimed at the edge, unlucky mishit roll: past the side line
  // rolls: low first (the mishit happens), then high (it wanders outward)
  const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };
  const out = hit({ aim: 1, delay: .3, random: seq(.02, .99) });
  assert.equal(out.lastShot.grade, 'EARLY'); assert.equal(out.lastShot.mishit, true);
  assert.ok(Math.abs(land(out)) > H, `an EARLY mishit at the line goes out (${land(out).toFixed(2)})`);
});

test('the AI partner settles into its defensive spot a beat after the human moves (user 12-04)', () => {
  const g = createMatch({ ...defaults }, () => .5, true); g.start(3, 3);
  const s = g.s;
  Object.assign(s, { phase: 'rally', last: 2, serviceFlight: false, ball: { x: 0, y: 5, z: 4, vx: 0, vy: -1, vz: 1 }, plan: null });
  Object.assign(s.players[1],{x:-1.4,y:-4});
  for (let i = 0; i < 60; i++) g.tick(1 / 120, {});
  const mate = s.players[1], before = { x: mate.x, y: mate.y };
  for (let i = 0; i < 12; i++) g.tick(1 / 120, { x: 1, y: 0 });   // the human runs right for 0.1 s
  const moved = Math.hypot(mate.x - before.x, mate.y - before.y);
  assert.ok(moved < .25, `the partner has not chased the step yet (${moved.toFixed(2)} m)`);
});

test('hit sounds differ by stroke and timing; a mishit is a dull knock (user 12-04)', () => {
  const smash = soundProfile({ type: 'smash', speed: 220, grade: 'PERFECT' }), net = soundProfile({ type: 'net', speed: 20, grade: 'PERFECT' });
  assert.ok(smash.gain > net.gain && smash.thump > net.thump && smash.sample !== net.sample);
  const perfect = soundProfile({ type: 'drive', speed: 150, grade: 'PERFECT' }), late = soundProfile({ type: 'drive', speed: 150, grade: 'LATE' });
  assert.ok(perfect.gain > late.gain && perfect.bright > late.bright && perfect.ping > 0 && late.ping === 0);
  const mishit = soundProfile({ type: 'drive', speed: 150, grade: 'GOOD', mishit: true });
  assert.ok(mishit.clack > 0 && mishit.crack === 0 && mishit.bright < late.bright);
  const power = soundProfile({ type: 'smash', speed: 260, grade: 'PERFECT', boost: true });
  assert.ok(power.gain > smash.gain && power.thump > smash.thump);
});

test('the contact ring meets the target exactly when the stroke would be PERFECT, and its grade windows are visible (user 12-07)', async () => {
  const { contactRing, gradeFive, GRADE_WINDOW } = await import('../game/rules/simulation.js');
  assert.equal(contactRing(0), 20);
  // the ring line is 2.5 px wide: a GOOD (early) or EARLY press must sit clearly off the 20 px target
  assert.ok(20 - contactRing(-GRADE_WINDOW.perfect) >= 2.5, 'PERFECT edge 2.5 px or more inside');
  assert.ok(20 - contactRing(-GRADE_WINDOW.fair) >= 7, 'EARLY begins at least 7 px inside');
  assert.equal(gradeFive(-.05), 'PERFECT'); assert.equal(gradeFive(-.12), 'GOOD'); assert.equal(gradeFive(-.25), 'EARLY');
  // the ring reads the same clock as the grade: pressing when timing() is 0 is graded PERFECT, also off the planned spot
  for (const [px, py] of [[0, -4.45], [.9, -4.9]]) {
    const g = createMatch({ ...defaults, view: 'third', singles: true }, () => .99, true); g.start(3, 3);
    const s = g.s; Object.assign(s.players[0], { x: px, y: py });
    Object.assign(s, { phase: 'rally', last: 2, serviceFlight: false, ball: { x: 0, y: -4, z: 1.9, vx: 0, vy: 0, vz: 0 }, plan: { actor: 0, human: { at: s.time + .065, standX: 0, standY: -4.45 } } });
    const ring = g.timing();
    g.swing('fore', [{ x: 0, y: 0, t: 0 }], .1, { force: { type: 'attack', power: 1, aim: 0, lane: true, auto: true } });
    for (let i = 0; i < 14 && s.last !== 0; i++) g.tick(1 / 120, {});
    assert.ok(Math.abs(s.lastShot.error - ring) < 1e-9, `graded error ${s.lastShot.error.toFixed(3)} = ring error ${ring.toFixed(3)} (feet ${px}, ${py})`);
  }
});

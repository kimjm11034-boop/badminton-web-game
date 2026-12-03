import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, defaults, killChance } from '../game/rules/simulation.js';

test('kill chance by distance from the net: ~95% close, ~65% mid-court, less at the back (user 12-04)', () => {
  assert.equal(killChance(1, 'smash'), .95);
  assert.ok(Math.abs(killChance(3.3, 'push') - .65) < 1e-9);
  assert.ok(killChance(5.5, 'smash') < .35 && killChance(3.3, 'drop') < killChance(3.3, 'drive'));
});

// One rally: the human attacks again and again from a chosen side (x), the shuttle put back each time.
function attacks(xs, type = 'attack') {
  const g = createMatch({ ...defaults, view: 'third', singles: true }, () => .99, true); g.start(3, 3);
  const s = g.s, out = [];
  Object.assign(s, { phase: 'rally', last: 2, serviceFlight: false, rally: 3, press: undefined });
  g.start(3, 3); Object.assign(s, { phase: 'rally', last: 2, serviceFlight: false });
  for (const x of xs) {
    Object.assign(s.players[0], { x, y: -4.4 });
    Object.assign(s, { last: 2, ball: { x, y: -4, z: 2.3, vx: 0, vy: 0, vz: 0 }, plan: { actor: 0, human: { at: s.time + .065 } }, pending: null });
    g.swing('fore', [{ x: 0, y: 0, t: 0 }], .1, { force: { type, power: 1, aim: 0, lane: true, auto: true } });
    for (let i = 0; i < 12 && s.last !== 0; i++) g.tick(1 / 120, {});
    out.push({ ...s.lastShot, press: { ...s.press[0] } });
  }
  return out;
}

test('attacking again from the same side builds pressure; being made to switch sides wears the attack down', () => {
  const same = attacks([2, 2, .3, 2]);
  assert.deepEqual(same.map(a => a.press.streak), [1, 2, 3, 4]);
  assert.ok(same[3].kill > same[0].kill, 'a longer streak bites harder');
  const switching = attacks([2, -2, 2, -2]);
  assert.ok(switching[3].press.swing >= 3 && switching[3].press.streak <= 1);
  assert.ok(switching[3].speed < same[3].speed && switching[3].kill < same[3].kill, `left-right running weakens the attack: speed ${switching[3].speed.toFixed(0)} < ${same[3].speed.toFixed(0)}`);
});

test('mixing smashes and drops shakes the defence; repeating one stroke does not', () => {
  const g = createMatch({ ...defaults, view: 'third', singles: true }, () => .99, true); g.start(3, 3);
  const s = g.s, hit = type => {
    Object.assign(s.players[0], { x: 1, y: -4.4 });
    Object.assign(s, { phase: 'rally', last: 2, serviceFlight: false, ball: { x: 1, y: -4, z: 2.4, vx: 0, vy: 0, vz: 0 }, plan: { actor: 0, human: { at: s.time + .065 } }, pending: null });
    g.swing('fore', [{ x: 0, y: 0, t: 0 }], .1, { force: { type, power: 1, aim: 0, lane: true, auto: true } });
    for (let i = 0; i < 12 && s.last !== 0; i++) g.tick(1 / 120, {});
    return s.press[0].mix;
  };
  s.press = undefined; g.start(3, 3);
  const mixed = ['attack', 'place', 'attack', 'place'].map(hit);   // smash, drop (rear court), smash, drop
  assert.ok(mixed.at(-1) >= 3, `mix ${mixed}`);
  g.start(3, 3);
  const plain = ['attack', 'attack', 'attack'].map(hit);
  assert.equal(plain.at(-1), 0);
});

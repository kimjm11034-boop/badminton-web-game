import test from 'node:test';
import assert from 'node:assert/strict';
import { RACKETS, SHOES, gearStats } from '../game/rules/gear.js';
import { gearEffect, createMatch, defaults } from '../game/rules/simulation.js';

test('shop rackets cover attack, defence, control, speed and all-round profiles (user 12-04)', () => {
  const avg = r => (r.stats.power + r.stats.control + r.stats.defense + r.stats.speed) / 4;
  const attack = RACKETS.filter(r => r.type === '공격형'), defence = RACKETS.filter(r => r.type === '수비형');
  assert.ok(attack.length >= 3 && defence.length >= 3 && RACKETS.length >= 10);
  for (const r of attack) assert.ok(r.stats.power + r.stats.speed > r.stats.control + r.stats.defense, r.name);
  for (const r of defence) assert.ok(r.stats.control + r.stats.defense > r.stats.power + r.stats.speed, r.name);
  for (const r of RACKETS.filter(r => r.id !== 'starter')) assert.ok(avg(r) >= 45 && avg(r) <= 70, `${r.name} balanced overall`);
  // the white starter racket is the weakest all round (user 12-04)
  const starter = RACKETS.find(r => r.id === 'starter');
  assert.ok(RACKETS.every(r => r === starter || avg(r) > avg(starter)) && starter.owned && starter.frame.toLowerCase() >= '#e');
  assert.ok(SHOES.some(s => s.stats.stability >= 80) && SHOES.some(s => s.stats.forward >= 80) && SHOES.some(s => s.stats.lateral >= 80));
});

test('neutral stats change nothing; the starter racket is a little weaker; stats turn into play factors', () => {
  const n = gearEffect({ power: 50, control: 50, defense: 50, speed: 50, stability: 50, forward: 50, lateral: 50 });
  assert.deepEqual([n.power, n.window, n.mishit, n.reach, n.forward, n.lateral], [0, 1, 1, 1, 1, 1]);
  const st = gearEffect(gearStats({}));
  assert.ok(st.power < 0 && st.window < 1 && st.mishit > 1);
  const atk = gearEffect(gearStats({ racket: 'blaze' })), def = gearEffect(gearStats({ racket: 'ironwall' }));
  assert.ok(atk.power > 0 && def.power < 0 && def.reach > atk.reach && def.mishit < atk.mishit);
});

test('side-step shoes move faster sideways, sprint shoes faster forward', () => {
  const run = (shoes, input) => {
    const g = createMatch({ ...defaults, gear: gearStats({ shoes }) }, () => .5); g.start();
    const s = g.s, p = s.players[0]; Object.assign(s, { phase: 'rally', last: 2, ball: { x: 0, y: 3, z: 3, vx: 0, vy: 0, vz: 0 } });
    p.x = 0; p.y = -4; for (let i = 0; i < 30; i++) g.tick(1 / 120, input);
    return { dx: Math.abs(p.x), dy: Math.abs(p.y + 4) };
  };
  assert.ok(run('switch', { x: 1, y: 0 }).dx > run('basic', { x: 1, y: 0 }).dx);
  assert.ok(run('sprint', { x: 0, y: 1 }).dy > run('basic', { x: 0, y: 1 }).dy);
});

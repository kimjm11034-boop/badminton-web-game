// QA-04 (12-11 hotfix): a person's shadow stayed in the middle of the court all game. The hidden animation rigs
// (player.meshopt.glb, standing at the origin) cast shadows, and the shader warm-up - which shows everything for one
// draw - baked them into the static shadow map (autoUpdate off). WebGL is not available here, so this checks the source.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const src = readFileSync(new URL('../game/render/court.js', import.meta.url), 'utf8');

test('QA-04: only the sun casts shadows in the court scene; the hidden rigs do not', () => {
  const casters = [...src.matchAll(/(\w+)\.castShadow\s*=\s*true/g)].map(m => m[1]);
  assert.deepEqual(casters, ['sun']);
});

test('QA-04: the static shadow map is baked after the warm-up restored visibility, not during it', () => {
  const start = src.indexOf('gl.shadowMap.needsUpdate=false'), restore = src.indexOf('for(const [o,v,c] of undo)');
  assert.ok(start > 0 && restore > start, 'baking is switched off before the warm-up draws');
  const warm = src.slice(start, restore);
  assert.ok(warm.includes('gl.render(scene,cam)'), 'the warm-up draws sit inside that span');
  assert.doesNotMatch(warm, /shadowMap\.needsUpdate\s*=\s*true/, 'no bake while everything is shown');
  const after = src.slice(restore, src.indexOf("console.warn('shader warm-up skipped:'"));
  assert.match(after, /gl\.shadowMap\.needsUpdate=true;\s*gl\.render\(scene,cam\)/, 'one bake on the restored scene');
});

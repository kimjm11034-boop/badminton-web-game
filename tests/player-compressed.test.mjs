// The match loads game/assets/player.meshopt.glb (12-07): player.glb with only its animation data compressed. It must
// stay the same model - same clips, key times and tracks, rotations within a degree, the body mesh unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import {loadGlb} from '../tools/glb-node.mjs';

test('compressed player model matches the source model', async () => {
  const [src, packed] = await Promise.all([loadGlb('game/assets/player.glb'), loadGlb('game/assets/player.meshopt.glb')]);
  assert.equal(packed.animations.length, src.animations.length);
  const clips = new Map(packed.animations.map(c => [c.name, c]));
  let worst = 0, worstMove = 0;
  for (const a of src.animations) {
    const b = clips.get(a.name);
    assert.ok(b, 'clip ' + a.name);
    assert.ok(Math.abs(a.duration - b.duration) < 1e-6, 'duration ' + a.name);
    const tracks = new Map(b.tracks.map(t => [t.name, t]));
    for (const t of a.tracks) {
      const u = tracks.get(t.name);
      assert.ok(u, 'track ' + t.name);
      assert.deepEqual([...u.times], [...t.times], 'key times ' + a.name + ' ' + t.name);
      if (t.name.endsWith('.quaternion')) for (let i = 0; i < t.values.length; i += 4) {
        let d = 0; for (let k = 0; k < 4; k++) d += t.values[i + k] * u.values[i + k];
        worst = Math.max(worst, 2 * Math.acos(Math.min(1, Math.abs(d))) * 180 / Math.PI);
      } else for (let i = 0; i < t.values.length; i++) worstMove = Math.max(worstMove, Math.abs(t.values[i] - u.values[i]));
    }
  }
  assert.ok(worst < 1, 'rotation error ' + worst.toFixed(3) + ' deg');
  assert.ok(worstMove < .003, 'translation error ' + (worstMove * 1000).toFixed(2) + ' mm');
  const meshes = g => { const r = []; g.scene.traverse(o => { if (o.isMesh) r.push(o); }); return r; };
  const ma = meshes(src), mb = meshes(packed);
  assert.equal(mb.length, ma.length);
  ma.forEach((m, i) => assert.deepEqual([...mb[i].geometry.attributes.position.array], [...m.geometry.attributes.position.array], 'mesh ' + m.name));
});

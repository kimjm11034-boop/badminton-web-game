import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';

function readGlb(path) {
  const bytes = readFileSync(new URL(path, import.meta.url));
  const length = bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.toString('utf8', 20, 20 + length));
  const binary = bytes.subarray(28 + length);
  function payload(index) {
    const accessor = doc.accessors[index];
    const view = doc.bufferViews[accessor.bufferView];
    return binary.subarray(view.byteOffset, view.byteOffset + view.byteLength);
  }
  return {doc, payload};
}
const catalog = JSON.parse(readFileSync(new URL('../court-studio/catalog.json', import.meta.url), 'utf8'));
const OVERHEAD = ['smash', 'high-clear', 'flat-clear', 'drop', 'cut', 'jump-smash',
  // compact strokes (BWF manual review): swing shrunk toward the contact pose around contact
  'hairpin', 'back-hairpin', 'defence', 'back-defence', 'push', 'back-push', 'net-kill', 'under', 'back-under', 'drive', 'back-drive'];
// Ready stance arms from the user's ready-position blueprint (tools/overhead-pose.mjs READY).
const READY_ARMS = /^((upperarm01|lowerarm01|wrist|upperleg01|lowerleg01)\.|spine0[234]$)/;
const LUNGE = ['lunge', 'hairpin', 'back-hairpin', 'under', 'back-under', 'push', 'back-push', 'net-kill', 'defence', 'back-defence'];
const contacts = JSON.parse(readFileSync(new URL('../doubles/assets/clip-contacts.json', import.meta.url), 'utf8'));
// Earliest instant (s before contact) the overhead key poses reach (doubles/assets/overhead-keys.json).
const keyDoc = JSON.parse(readFileSync(new URL('../doubles/assets/overhead-keys.json', import.meta.url), 'utf8'));
const keyStart = Math.max(...keyDoc.keys.map(k => k.half - k.at), ...(keyDoc.frames?.keys || []).map(k => (keyDoc.frames.fade ?? .15) - k.at)) + .02;
const duration = ({doc}, clip) => Math.max(...clip.samplers.map(s => doc.accessors[s.input].max[0]));

test('the generated player keeps the 66-bone rig and the clips, with its own fitted bind pose', () => {
  // Body: image-to-3D from the A-pose concept (user 2026-11-28), rigged by tools/build-player-v3.mjs.
  const source = readGlb('../court-studio/athlete.glb');
  const player = readGlb('../doubles/assets/player.glb');
  const floats = (g, i) => { const b = g.payload(i); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
  const bones = ({doc}) => doc.skins[0].joints.map(j => doc.nodes[j].name);
  assert.deepEqual(bones(player), bones(source));
  // Inverse bind matrices are the inverse of the bind pose given by the node transforms.
  const {Matrix4, Vector3, Quaternion} = T;
  const world = new Map(), doc = player.doc;
  const walk = (i, parent) => { const n = doc.nodes[i], m = new Matrix4().compose(new Vector3(...(n.translation || [0, 0, 0])), new Quaternion(...(n.rotation || [0, 0, 0, 1])), new Vector3(...(n.scale || [1, 1, 1])));
    world.set(i, parent.clone().multiply(m)); for (const c of n.children || []) walk(c, world.get(i)); };
  for (const r of doc.scenes[0].nodes) walk(r, new Matrix4());
  const ibm = floats(player, doc.skins[0].inverseBindMatrices);
  doc.skins[0].joints.forEach((j, k) => { const e = world.get(j).clone().multiply(new Matrix4().fromArray(ibm, 16 * k)).elements;
    e.forEach((v, x) => assert.ok(Math.abs(v - (x % 5 === 0 ? 1 : 0)) < 1e-4, doc.nodes[j].name)); });
  assert.equal(doc.animations.length, 67);
  for (const [i, clip] of doc.animations.entries()) {
    const old = source.doc.animations[i];
    assert.equal(clip.name, old.name);
    assert.deepEqual(clip.channels, old.channels);
    // Rotations are the original clips; overhead clips also carry the reference loading pose
    // (tools/overhead-pose.mjs) from 0.60 to 0.04 s before contact. Translations (root, clavicles,
    // racket) are rescaled or re-held for the new bone lengths.
    // Overhead clips: the blueprint's key poses (t1 load ... t4 follow-through) from the pose lab key
    // file, all after `keyStart` before the game's contact (doubles/assets/clip-contacts.json).
    const loading = OVERHEAD.includes(clip.name) ? contacts.find(c => c.id === clip.name).contact * duration(player, clip) : null;
    for (const [j, sampler] of clip.samplers.entries()) {
      assert.ok(player.payload(sampler.input).equals(source.payload(old.samplers[j].input)), clip.name);
      const channel = clip.channels.find(c => c.sampler === j);
      const now = player.payload(sampler.output), was = source.payload(old.samplers[j].output);
      assert.equal(now.length, was.length, clip.name);
      if (channel.target.path !== 'rotation' || /^Racket/.test(doc.nodes[channel.target.node].name)) continue;
      // Lunge legs re-solved from published lunge measurements (tools/lunge-fix.mjs) on wide-stance frames.
      if (clip.name === 'ready' && READY_ARMS.test(doc.nodes[channel.target.node].name)) continue;
      if (LUNGE.includes(clip.name) && /^(upperleg01|lowerleg01|foot)\./.test(doc.nodes[channel.target.node].name)) continue;
      if (loading === null) { assert.ok(now.equals(was), clip.name); continue; }
      const times = floats(player, sampler.input), width = was.length / times.length;
      times.forEach((t, k) => { if (t <= loading - keyStart) assert.ok(now.subarray(k * width, (k + 1) * width).equals(was.subarray(k * width, (k + 1) * width)), `${clip.name} ${t}`); });
    }
  }
  const skin = doc.nodes.find(node => node.skin === 0 && node.mesh !== undefined);
  const primitives = doc.meshes[skin.mesh].primitives;
  // court.js recolours the opposing team: the "Mannequin" material (grey) or "jersey" materials.
  assert.ok(primitives.some(p => /jersey|^Mannequin$/.test(doc.materials[p.material].name)));
  for (const primitive of primitives) {
    const count = doc.accessors[primitive.attributes.POSITION].count, w = floats(player, primitive.attributes.WEIGHTS_0);
    for (const key of ['JOINTS_0', 'WEIGHTS_0']) assert.equal(doc.accessors[primitive.attributes[key]].count, count);
    for (let v = 0; v < count; v++) assert.ok(Math.abs(w[4 * v] + w[4 * v + 1] + w[4 * v + 2] + w[4 * v + 3] - 1) < 1e-3);
  }
});

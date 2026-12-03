// Cheering crowd in the stands (user 2026-12-01): spectators in many shirt colours sit on the seats of
// game/render/arena.js buildStands and cheer - bobbing and clapping, jumping, waving flags or thunder sticks. They
// cheer harder for a moment after each point. Instanced meshes, so ~1000 people cost a handful of draw calls.
import * as T from 'three';

// Same stand layout as arena.js buildStands: [azimuth, distance, seats per row], 12 rows, aisles at col%12 = 5, 6.
const SIDES = [[0, 12.2, 46], [Math.PI, 12.2, 46], [Math.PI / 2, 9.6, 38], [-Math.PI / 2, 9.6, 38]];
const SHIRTS = ['#e8483f', '#f2a33a', '#f5d547', '#5cc56b', '#2fa6d6', '#3f6fe0', '#8f5ad8', '#e05fa8', '#f4f4f0', '#ff7a45', '#25c2a0', '#1d2b4a'];
const SKIN = ['#f2c7a5', '#e8b38f', '#c98d66', '#9c6a48', '#f6d6bd'];
const PROPS = ['#ffde3b', '#ff4a4a', '#3fd7ff', '#7dff6a', '#ffffff', '#ff8be0'];

export function createCrowd(scene, {density = .55, seed = 7} = {}) {
  let r = seed; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const people = [];
  for (const [azimuth, distance, count] of SIDES) {
    const c = Math.cos(azimuth), s = Math.sin(azimuth);
    for (let row = 0; row < 12; row++) {
      const z = distance + row * .83, top = .42 + row * .44;
      for (let col = 0; col < count; col++) {
        if (col % 12 === 5 || col % 12 === 6 || rnd() > density) continue;
        const x = (col - (count - 1) / 2) * .56;
        const kind = rnd(), style = kind < .55 ? 0 : kind < .78 ? 1 : 2;   // 0 bob/clap, 1 jump, 2 wave a prop
        people.push({px: c * x + s * z, pz: -s * x + c * z, seat: top + .22, turn: azimuth, style,
          prop: style === 2 ? (rnd() < .5 ? 'flag' : 'sticks') : rnd() < .12 ? 'flag' : null,
          phase: rnd() * Math.PI * 2, rate: .8 + rnd() * .6, shirt: SHIRTS[Math.floor(rnd() * SHIRTS.length)],
          skin: SKIN[Math.floor(rnd() * SKIN.length)], propColor: PROPS[Math.floor(rnd() * PROPS.length)]});
      }
    }
  }
  const mat = () => new T.MeshStandardMaterial({roughness: .75, metalness: 0});
  const inst = (geometry, n) => { const m = new T.InstancedMesh(geometry, mat(), Math.max(1, n)); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.frustumCulled = false; scene.add(m); return m; };
  const torsos = inst(new T.CapsuleGeometry(.15, .2, 3, 8), people.length);
  const heads = inst(new T.SphereGeometry(.12, 10, 8), people.length);
  const flagged = people.filter(p => p.prop === 'flag'), sticked = people.filter(p => p.prop === 'sticks');
  const poles = inst(new T.CylinderGeometry(.012, .012, .62, 5), flagged.length);
  const flags = inst(new T.PlaneGeometry(.3, .2), flagged.length);
  flags.material.side = T.DoubleSide;
  const sticks = inst(new T.CapsuleGeometry(.045, .42, 3, 6), sticked.length * 2);
  const col = new T.Color();
  people.forEach((p, i) => { torsos.setColorAt(i, col.set(p.shirt)); heads.setColorAt(i, col.set(p.skin)); });
  flagged.forEach((p, i) => { poles.setColorAt(i, col.set('#d8d8d0')); flags.setColorAt(i, col.set(p.propColor)); });
  sticked.forEach((p, i) => { sticks.setColorAt(2 * i, col.set(p.propColor)); sticks.setColorAt(2 * i + 1, col.set(p.propColor)); });
  for (const m of [torsos, heads, poles, flags, sticks]) if (m.instanceColor) m.instanceColor.needsUpdate = true;

  const o = new T.Object3D(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
  let excited = 0, frame = 0;
  function place(m, i, x, y, z, turn, tilt = 0, roll = 0, sx = 1, sy = 1, sz = 1) {
    o.position.set(x, y, z); o.rotation.set(tilt, turn, roll, 'YXZ'); o.scale.set(sx, sy, sz); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
  }
  // time: match clock (s); cheer: 0..1 burst after a point; every: update every n-th frame (mobile: 2).
  function update(time, cheer = 0, every = 1) {
    excited += (cheer - excited) * .08;
    if (++frame % every) return;
    let f = 0, k = 0;
    people.forEach((p, i) => {
      const w = time * p.rate * 2 * Math.PI + p.phase, e = .35 + excited;
      let lift = 0, lean = 0;
      if (p.style === 0) lift = Math.abs(Math.sin(w * 1.6)) * .03 * e;                       // bob and clap
      else if (p.style === 1) lift = Math.max(0, Math.sin(w * .9)) * (.06 + .22 * excited);  // jump up
      else lean = Math.sin(w * .8) * .12 * e;
      const y = p.seat + .33 + lift;
      place(torsos, i, p.px, y, p.pz, p.turn, 0, lean);
      place(heads, i, p.px, y + .33, p.pz, p.turn);
      if (p.prop === 'flag') {
        // The pole sways overhead; the flag rides at its top.
        const sway = Math.sin(w * 1.3) * (.35 + .4 * excited), hx = p.px + Math.cos(p.turn) * Math.sin(sway) * .4, hz = p.pz - Math.sin(p.turn) * Math.sin(sway) * .4;
        place(poles, f, (p.px + hx) / 2, y + .55, (p.pz + hz) / 2, p.turn, 0, -sway);
        place(flags, f, hx + Math.cos(p.turn) * .15, y + .8 + Math.cos(sway) * .05, hz - Math.sin(p.turn) * .15, p.turn, 0, -sway * .5);
        f++;
      } else if (p.prop === 'sticks') {
        // Thunder sticks held up in a V, knocking together.
        const knock = .25 + Math.abs(Math.sin(w * 2.2)) * (.2 + .25 * excited);
        for (const sgn of [-1, 1]) place(sticks, k++, p.px + Math.cos(p.turn) * sgn * .12, y + .5, p.pz - Math.sin(p.turn) * sgn * .12, p.turn, 0, sgn * knock);
      }
    });
    for (const m of [torsos, heads, poles, flags, sticks]) m.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return {update, count: people.length,
    set visible(v) { for (const m of [torsos, heads, poles, flags, sticks]) m.visible = v; }};
}

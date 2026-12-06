// Articulated Blender club player. Body, feet and racket grip remain the motion controllers' targets.
import * as THREE from 'three';

export const PELVIS = .6;
const up = new THREE.Vector3(0, 1, 0);
const start = new THREE.Vector3(), end = new THREE.Vector3(), joint = new THREE.Vector3();
const axis = new THREE.Vector3(), bend = new THREE.Vector3(), direction = new THREE.Vector3();

export function createFigure(template, {jersey, shadow = true} = {}) {
  const root = template.getObjectByName('ClubPlayer').clone(true);
  const part = name => root.getObjectByName(name);
  const body = part('Body'), head = part('Head');
  const limbs = ['L', 'R'].map(s => ({
    hand: part('Hand' + s),
    thigh: part('Thigh' + s), shin: part('Shin' + s), foot: part('Shoe' + s)
  }));
  const materials = new Map();
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    const original = mesh.material;
    if (!materials.has(original)) materials.set(original, original.clone());
    mesh.material = materials.get(original);
    mesh.userData.role = original.name;
    mesh.castShadow = shadow;
  });
  if (jersey) paintFigure(root, {jersey});
  return {root, body, head, limbs, feet: limbs.map(l => l.foot), hand: limbs[1].hand};
}

// The Blender pieces use local +Y from socket to joint, with a 20 cm nominal length.
function placeSegment(piece, a, b, width) {
  direction.subVectors(b, a);
  const length = Math.max(.0001, direction.length());
  piece.position.copy(a);
  piece.quaternion.setFromUnitVectors(up, direction.multiplyScalar(1 / length));
  piece.scale.set(width, length / .2, width);
}

function poseChain(first, second, span, size) {
  axis.subVectors(end, start);
  const distance = Math.max(.0001, axis.length());
  axis.multiplyScalar(1 / distance);
  bend.addScaledVector(axis, -bend.dot(axis));
  if (bend.lengthSq() < .00001) {
    bend.set(0, Math.abs(axis.y)<.85 ? 1 : 0, Math.abs(axis.y)<.85 ? 0 : 1);
    bend.addScaledVector(axis, -bend.dot(axis));
  }
  const half = distance * .5;
  joint.copy(start).lerp(end, .5).addScaledVector(bend.normalize(),
    Math.sqrt(Math.max(0, span * span - half * half)));
  placeSegment(first, start, joint, size);
  placeSegment(second, joint, end, size);
}

export function poseLimbs(f) {
  const b = f.body, size = b.scale.y;
  // All targets are in the figure parent's space, including when the shop turntable turns.
  b.updateMatrix();
  for (let i = 0; i < 2; i++) {
    const l = f.limbs[i], side = i ? 1 : -1;
    start.set(side * .135, -.128, 0).applyMatrix4(b.matrix);
    end.set(0, .137 * l.foot.scale.y, 0).applyQuaternion(l.foot.quaternion).add(l.foot.position);
    bend.set(side * .15, .03, -1).applyQuaternion(b.quaternion);
    poseChain(l.thigh, l.shin, .191 * size, size);
    if (!i) {
      // Counterbalance the racket arm, opening the free hand slightly during a high reach.
      const reach = THREE.MathUtils.clamp(f.hand.position.y - b.position.y - .38, 0, .4);
      l.hand.position.set(-.412 - reach * .09, .202 + reach * .19, -.145).applyMatrix4(b.matrix);
    }

  }
}

// Costumes (user 12-04, shop): head and face items on the figure's head group (radius .3, facing -z).
export function dressHead(head, ids = []) {
  head.getObjectByName('costume')?.removeFromParent();
  const g = new THREE.Group(); g.name = 'costume'; head.add(g);
  const m = (c, r = .5) => new THREE.MeshStandardMaterial({color: c, roughness: r});
  const add = (geo, mat, pos, rot = [0, 0, 0], scale = [1, 1, 1]) => { const o = new THREE.Mesh(geo, mat); o.position.set(...pos); o.rotation.set(...rot); o.scale.set(...scale); g.add(o); return o; };
  const dome = (r, color, squash = 1) => add(new THREE.SphereGeometry(r, 32, 16, 0, Math.PI * 2, 0, Math.PI * .5), m(color), [0, .04, 0], [0, 0, 0], [1, squash, 1]);
  for (const id of ids) {
    if (id === 'cap') { dome(.325, '#2f6fde', .85); add(new THREE.CylinderGeometry(.2, .2, .02, 24, 1, false, Math.PI * .5, Math.PI), m('#2f6fde'), [0, .07, -.24], [0, 0, 0], [1.1, 1, 1]); add(new THREE.SphereGeometry(.03, 10, 8), m('#ffffff'), [0, .33, 0]); }
    if (id === 'beanie') { dome(.33, '#e2574c', 1.05); add(new THREE.TorusGeometry(.315, .035, 8, 32), m('#f2f2ea'), [0, .06, 0], [Math.PI / 2, 0, 0]); add(new THREE.SphereGeometry(.07, 14, 10), m('#f2f2ea', .9), [0, .4, 0]); }
    if (id === 'headband') add(new THREE.TorusGeometry(.3, .035, 10, 36), m('#ff4f7b'), [0, .1, 0], [Math.PI / 2 - .25, 0, 0]);
    if (id === 'visor') { add(new THREE.TorusGeometry(.305, .03, 8, 36), m('#ffffff'), [0, .1, 0], [Math.PI / 2 - .2, 0, 0]); add(new THREE.CylinderGeometry(.2, .2, .018, 24, 1, false, Math.PI * .5, Math.PI), m('#ffffff'), [0, .12, -.27], [-.25, 0, 0], [1.05, 1, 1]); }
    if (id === 'bucket') { add(new THREE.CylinderGeometry(.26, .32, .2, 28), m('#c9b38a', .8), [0, .26, 0]); add(new THREE.CylinderGeometry(.44, .44, .02, 32), m('#c9b38a', .8), [0, .16, 0]); }
    if (id === 'crown') { add(new THREE.CylinderGeometry(.2, .2, .08, 24, 1, true), m('#f5c542', .3), [0, .33, 0]); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add(new THREE.ConeGeometry(.04, .09, 6), m('#f5c542', .3), [Math.cos(a) * .2, .41, Math.sin(a) * .2]); } }
    if (id === 'round') { for (const s of [-1, 1]) add(new THREE.TorusGeometry(.065, .01, 8, 24), m('#2a2a2a', .3), [s * .1, -.01, -.29]); add(new THREE.CylinderGeometry(.008, .008, .07, 6), m('#2a2a2a'), [0, 0, -.3], [0, 0, Math.PI / 2]); }
    if (id === 'sunglasses') { for (const s of [-1, 1]) add(new THREE.SphereGeometry(.07, 16, 10), m('#111318', .15), [s * .1, -.01, -.285], [0, 0, 0], [1.1, .8, .35]); add(new THREE.BoxGeometry(.3, .02, .02), m('#111318'), [0, .03, -.3]); }
    if (id === 'goggles') { add(new THREE.TorusGeometry(.302, .025, 8, 36), m('#222'), [0, -.01, 0], [Math.PI / 2, 0, 0]); add(new THREE.SphereGeometry(.15, 20, 12), m('#7fd4ff', .1), [0, -.01, -.27], [0, 0, 0], [1.3, .5, .3]); }
  }
  return g;
}
// Equipment colours on a figure (uniform and shoes).
export function paintFigure(root, {jersey, trim, shorts, shoe, shoeAccent} = {}) {
  const colors = {jersey, trim, shorts, shoe, shoeAccent};
  root.traverse(o => { const c = colors[o.userData?.role]; if (o.isMesh && c) o.material.color.set(c); });
}

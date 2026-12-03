// Floating-parts vinyl-toy badminton player (user prompt 2026-11-30): a big head + jersey torso in one
// piece, two separate court shoes below with a clear empty gap, and a round sphere hand floating apart
// from the torso with the racket grip through it. No neck, arms or legs; matte-satin toy finish.
// User 2026-11-30 (2nd): thinner front-to-back (depth), and the foot-to-torso gap a little smaller.
// `body` pivots at the pelvis (PELVIS above the floor) so leaning and crouching turn about the hips.
import * as THREE from 'three';

const satin = (color, rough = .55) => new THREE.MeshStandardMaterial({color, roughness: rough, metalness: 0});
export const PELVIS = .6;
export const HEAD_SCALE = .77;
export function createFigure({jersey = '#2f7de1', trim = '#ffffff', shorts = '#1b2735', skin = '#f2c7a5', hair = '#2a1d17', shoe = '#f4f4f0', accent = '#ddff58', depth = .6, gap = .05, racket: withRacket = true, width = 1, shadow = true} = {}) {
  const root = new THREE.Group(), body = new THREE.Group(), feet = [new THREE.Group(), new THREE.Group()];
  root.add(body, ...feet); body.position.y = PELVIS;
  const up = y => y - gap - PELVIS;                // part heights given from the floor, gap removed
  // Torso: jersey (rounded), shorts below, a trim band.
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.24, .26, 6, 18), satin(jersey));
  torso.scale.set(width, 1, depth); torso.position.y = up(.92); torso.userData.role = 'jersey'; body.add(torso);
  const band = new THREE.Mesh(new THREE.TorusGeometry(.215, .025, 8, 28), satin(trim)); band.rotation.x = Math.PI / 2; band.scale.set(width, depth, 1); band.position.y = up(1.1); band.userData.role = 'trim'; body.add(band);
  const pants = new THREE.Mesh(new THREE.CylinderGeometry(.25, .22, .2, 20), satin(shorts)); pants.scale.set(width, 1, depth * 1.03); pants.position.y = up(.66); pants.userData.role = 'shorts'; body.add(pants);
  // Head: with hair cap, expressive brows and glossy eyes (looking toward -z = the net).
  // 12-03 (user): smaller head - 77% of the original, seated a little lower on the torso.
  const head = new THREE.Group(); head.position.y = up(1.40); head.scale.setScalar(HEAD_SCALE); body.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(.3, 32, 24), satin(skin, .5)));
  const cap = new THREE.Mesh(new THREE.SphereGeometry(.315, 32, 16, 0, Math.PI * 2, 0, Math.PI * .55), satin(hair, .7)); cap.rotation.x = .28; head.add(cap);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.055, 16, 12), new THREE.MeshStandardMaterial({color: '#141414', roughness: .15}));
    eye.position.set(s * .1, -.01, -.27); eye.scale.set(1, 1.25, .6); head.add(eye);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(.016, 8, 6), new THREE.MeshBasicMaterial({color: '#ffffff'})); glint.position.set(s * .1 + .018, .018, -.302); head.add(glint);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(.11, .025, .03), satin(hair, .7)); brow.position.set(s * .1, .085, -.275); brow.rotation.z = s * -.18; head.add(brow);
  }
  // Shoes: separate parts on the floor.
  feet.forEach((f, i) => {
    const s = i ? 1 : -1, sole = new THREE.Mesh(new THREE.BoxGeometry(.13, .045, .27), satin('#d9d9d4', .8)), upper = new THREE.Mesh(new THREE.CapsuleGeometry(.065, .14, 4, 10), satin(shoe));
    upper.rotation.x = Math.PI / 2; upper.position.set(0, .07, -.01); sole.position.y = .022;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(.135, .02, .12), satin(accent)); stripe.position.set(0, .08, .02);
    upper.userData.role = 'shoe'; stripe.userData.role = 'shoeAccent'; f.add(sole, upper, stripe); f.position.set(s * .17, 0, 0); f.userData.side = s;
  });
  // Hand (sphere) and the racket through it: grip along the racket's local +y, head at the top.
  const hand = new THREE.Group(); root.add(hand);
  hand.add(new THREE.Mesh(new THREE.SphereGeometry(.075, 20, 14), satin(skin, .5)));
  const racket = new THREE.Group(); hand.add(racket); racket.visible = withRacket;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(.016, .016, .2, 10), satin('#222')); grip.position.y = .02; racket.add(grip);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .3, 8), satin('#cfd3d6', .3)); shaft.position.y = .27; racket.add(shaft);
  const frame = new THREE.Mesh(new THREE.TorusGeometry(.1, .008, 8, 36), satin(accent, .35)); frame.scale.set(1, 1.3, 1); frame.position.y = .55; racket.add(frame);
  const strings = new THREE.Mesh(new THREE.CircleGeometry(.098, 28), new THREE.MeshStandardMaterial({color: '#f2f2f2', transparent: true, opacity: .35, side: THREE.DoubleSide}));
  strings.scale.set(1, 1.3, 1); strings.position.y = .55; racket.add(strings);
  const RACKET_HEAD = .55;                         // string-bed centre along the racket from the hand
  // 12-01: width (side-to-side scale) and shadow (the game turns character shadows off) are options.
  root.traverse(o => { if (o.isMesh) { o.castShadow = shadow; } });
  return {root, body, head, feet, hand, racket, RACKET_HEAD,
    headWorld: v => strings.getWorldPosition(v)};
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

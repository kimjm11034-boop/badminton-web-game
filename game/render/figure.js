// Floating-parts vinyl-toy badminton player (user prompt 2026-11-30): a big head + jersey torso in one
// piece, two separate court shoes below with a clear empty gap, and a round sphere hand floating apart
// from the torso with the racket grip through it. No neck, arms or legs; matte-satin toy finish.
// User 2026-11-30 (2nd): thinner front-to-back (depth), and the foot-to-torso gap a little smaller.
// `body` pivots at the pelvis (PELVIS above the floor) so leaning and crouching turn about the hips.
import * as THREE from 'three';

const satin = (color, rough = .55) => new THREE.MeshStandardMaterial({color, roughness: rough, metalness: 0});
export const PELVIS = .6;
export function createFigure({jersey = '#2f7de1', trim = '#ffffff', shorts = '#1b2735', skin = '#f2c7a5', hair = '#2a1d17', shoe = '#f4f4f0', accent = '#ddff58', depth = .6, gap = .05, racket: withRacket = true, width = 1, shadow = true} = {}) {
  const root = new THREE.Group(), body = new THREE.Group(), feet = [new THREE.Group(), new THREE.Group()];
  root.add(body, ...feet); body.position.y = PELVIS;
  const up = y => y - gap - PELVIS;                // part heights given from the floor, gap removed
  // Torso: jersey (rounded), shorts below, a trim band.
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.24, .26, 6, 18), satin(jersey));
  torso.scale.set(width, 1, depth); torso.position.y = up(.92); body.add(torso);
  const band = new THREE.Mesh(new THREE.TorusGeometry(.215, .025, 8, 28), satin(trim)); band.rotation.x = Math.PI / 2; band.scale.set(width, depth, 1); band.position.y = up(1.1); body.add(band);
  const pants = new THREE.Mesh(new THREE.CylinderGeometry(.25, .22, .2, 20), satin(shorts)); pants.scale.set(width, 1, depth * 1.03); pants.position.y = up(.66); body.add(pants);
  // Head: big, with hair cap, expressive brows and glossy eyes (looking toward -z = the net).
  const head = new THREE.Group(); head.position.y = up(1.47); body.add(head);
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
    f.add(sole, upper, stripe); f.position.set(s * .17, 0, 0); f.userData.side = s;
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

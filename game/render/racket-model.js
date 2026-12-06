// Racket model (user reference sheet 12-04): a slim dark frame with a slightly egg-shaped head, a neon accent band on
// the inner sides of the head, a fine string grid in the accent colour, a T-joint, a thin shaft with an accent line,
// and a wrapped grip with a ring and an end cap. Built along +Y from the hand (origin); the string-bed centre sits at
// `bed` on +Y so it lines up with the game's contact point. The strings face local Z.
import * as T from 'three';

export const MATCH_RACKET_SCALE = 1.9;
export const STRING_BED_HEIGHT = .455;

const mat = (color, rough = .45, extra = {}) => new T.MeshStandardMaterial({color, roughness: rough, metalness: .15, ...extra});

// Head outline: a little wider at the top than at the throat (egg shape). t in 0..2π, 0 = right side.
function headPoint(t, a, b) {
  const y = Math.sin(t), widen = 1 + .1 * y;
  return new T.Vector3(Math.cos(t) * b * widen, y * a, 0);
}

export function createRacketModel({bed = STRING_BED_HEIGHT, frame = '#1f2a38', accent = '#c8f03c', grip = '#1f2a38'} = {}) {
  const root = new T.Group(), L = bed;
  const a = .26 * L, b = .205 * L, tube = .012 * L * 1.6;
  const frameMat = mat(frame, .35), accentMat = mat(accent, .4, {emissive: new T.Color(accent), emissiveIntensity: .25});
  const gripMat = mat(grip, .8);
  // Frame: a closed tube around the egg-shaped head.
  const ring = new T.CatmullRomCurve3(Array.from({length: 48}, (_, i) => headPoint(i / 48 * Math.PI * 2, a, b)), true);
  const head = new T.Mesh(new T.TubeGeometry(ring, 96, tube, 8, true), frameMat);
  head.position.y = L; root.add(head);
  // Accent band on the inner sides of the head (lower two thirds of each side), as on the reference.
  for (const side of [1, -1]) {
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const t = side > 0 ? -.95 + i / 16 * 1.55 : Math.PI + .95 - i / 16 * 1.55;
      pts.push(headPoint(t, a * .965, b * .94));
    }
    const band = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 32, tube * .55, 6, false), accentMat);
    band.position.y = L; root.add(band);
  }
  // Strings: a fine grid clipped to the head, in the accent colour.
  const lines = [], step = .022 * L / .455;   // about 2.2 cm between strings at the default size
  const inside = (x, y) => { const yy = y / a, widen = 1 + .1 * yy; return (x / (b * widen)) ** 2 + yy * yy < .93; };
  for (let x = -b; x <= b; x += step * 1.0) {
    let y0 = null;
    for (let y = -a; y <= a + 1e-6; y += step / 4) {
      const ok = inside(x, y);
      if (ok && y0 === null) y0 = y;
      if ((!ok || y + step / 4 > a) && y0 !== null) { lines.push(x, y0, 0, x, y, 0); y0 = null; }
    }
  }
  for (let y = -a; y <= a; y += step) {
    let x0 = null;
    for (let x = -b * 1.12; x <= b * 1.12 + 1e-6; x += step / 4) {
      const ok = inside(x, y);
      if (ok && x0 === null) x0 = x;
      if ((!ok || x + step / 4 > b * 1.12) && x0 !== null) { lines.push(x0, y, 0, x, y, 0); x0 = null; }
    }
  }
  const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(lines, 3));
  const strings = new T.LineSegments(sg, new T.LineBasicMaterial({color: accent, transparent: true, opacity: .75}));
  strings.position.y = L; root.add(strings);
  // T-joint, shaft with an accent line, grip with a ring and cap.
  const throatY = L - a, shaftBottom = .2 * L;
  const joint = new T.Mesh(new T.ConeGeometry(tube * 2.2, .05 * L, 10), frameMat); joint.position.y = throatY - .02 * L; joint.rotation.x = Math.PI; root.add(joint);
  const shaftLen = throatY - shaftBottom;
  const shaft = new T.Mesh(new T.CylinderGeometry(tube * .7, tube * .8, shaftLen, 10), frameMat); shaft.position.y = shaftBottom + shaftLen / 2; root.add(shaft);
  const line = new T.Mesh(new T.CylinderGeometry(tube * .25, tube * .25, shaftLen * .7, 6), accentMat);
  line.position.set(0, shaftBottom + shaftLen * .45, tube * .62); root.add(line);
  const collar = new T.Mesh(new T.CylinderGeometry(tube * 1.6, tube * 1.9, .05 * L, 14), frameMat); collar.position.y = shaftBottom; root.add(collar);
  const gripLen = .42 * L, gripTop = shaftBottom - .02 * L;
  const handle = new T.Mesh(new T.CylinderGeometry(tube * 2.1, tube * 2.3, gripLen, 16), gripMat); handle.position.y = gripTop - gripLen / 2; root.add(handle);
  const ridges = new T.InstancedMesh(new T.TorusGeometry(tube * 2.25, tube * .22, 6, 18), gripMat, 7);
  const ridge = new T.Object3D();
  ridge.rotation.set(Math.PI / 2, .25, 0);
  for (let i = 0; i < ridges.count; i++) {
    ridge.position.y = gripTop - gripLen * (.12 + i * .12);
    ridge.updateMatrix();
    ridges.setMatrixAt(i, ridge.matrix);
  }
  root.add(ridges);
  const ringMesh = new T.Mesh(new T.TorusGeometry(tube * 2.2, tube * .45, 8, 20), accentMat); ringMesh.rotation.x = Math.PI / 2; ringMesh.position.y = gripTop - .01 * L; root.add(ringMesh);
  const cap = new T.Mesh(new T.CylinderGeometry(tube * 2.5, tube * 2.4, .03 * L, 16), frameMat); cap.position.y = gripTop - gripLen - .012 * L; root.add(cap);
  root.traverse(o => { if (o.isMesh) o.castShadow = false; });
  root.userData = {bed: L, gripMaterial: gripMat};
  return root;
}

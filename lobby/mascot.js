import * as T from 'three';
import {createFigure} from '../game/render/figure.js';

// A posed lobby edition of the floating-parts player. The figure faces local -Z.
export function createLobbyMascot() {
  const kit = {jersey: '#ffe238', trim: '#fff5b0', shorts: '#18253a', skin: '#f6c39e',
    hair: '#282338', shoe: '#336bd5', accent: '#f5e260', width: 1.04, depth: .77};
  const {root, body, head, feet, hand, racket} = createFigure(kit);
  root.name = 'Minton_Jump';
  body.name = 'Jersey'; head.name = 'Head'; hand.name = 'Racket_hand'; racket.name = 'Racket';
  const mat = color => new T.MeshStandardMaterial({color, roughness: .52});
  const hair = mat(kit.hair), cheek = mat('#f39c86'), navy = mat(kit.shorts), white = mat('#fffbec');
  const sphere = new T.SphereGeometry(1, 32, 20);
  function oval(parent, material, at, size) {
    const mesh = new T.Mesh(sphere, material);
    mesh.position.set(...at); mesh.scale.set(...size); parent.add(mesh); return mesh;
  }
  function stroke(parent, material, points, radius) {
    const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
    parent.add(new T.Mesh(new T.TubeGeometry(curve, 16, radius, 8, false), material));
  }
  body.rotation.set(-.09, -.10, .14);
  head.rotation.set(.34, -.32, -.14);
  // Short swept fringe and one raised tuft give the vinyl head a readable silhouette.
  for (const [x,y,z,sx,sy,sz,tilt] of [
    [.17,.186,-.187,.094,.117,.058,-.55], [.055,.22,-.203,.13,.078,.067,-.36],
    [-.08,.214,-.205,.105,.078,.058,-.60], [-.16,.260,-.09,.11,.088,.083,-.65],
    [-.08,.309,.008,.14,.062,.093,-.31]]) {
    oval(head,hair,[x,y,z],[sx,sy,sz]).rotation.z = tilt;
  }
  for (const side of [-1,1]) {
    oval(head, mat(kit.skin), [side*.284,-.025,0], [.044,.061,.046]);
    const blush = oval(head,cheek,[side*.153,-.071,-.249],[.040,.018,.008]);
    blush.rotation.y = -side*.52;
  }
  oval(head,mat('#eaae85'),[0,-.052,-.294],[.022,.023,.015]);
  stroke(head,navy,[[.039,-.103,-.277],[.012,-.117,-.276],[-.016,-.116,-.277],[-.033,-.109,-.277]],.006);
  // Double chevron jersey trim follows the curved front of the shirt.
  for (const [y,r] of [[.422,.013],[.389,.007]]) {
    stroke(body,navy,[[.165,y+.062,-.135],[.077,y+.012,-.177],[.020,y-.010,-.186],[-.083,y+.014,-.174],[-.169,y+.040,-.133]],r);
  }
  for (const [i,f] of feet.entries()) {
    f.name = i ? 'Shoe_right' : 'Shoe_left';
    f.position.set(i ? .27 : -.17,i ? .38 : .23,i ? .12 : -.02);
    f.rotation.set(i ? -.79 : -.48,i ? -.18 : .25,i ? .32 : -.30);
    for (const z of [-.084,-.046]) oval(f,white,[0,.126,z],[.048,.008,.008]);
  }
  hand.position.set(.46,1.37,-.08);
  hand.scale.setScalar(1.14);
  hand.rotation.set(-.13,-.12,-.18);
  racket.scale.setScalar(1.19);
  // Real string openings read more clearly than a translucent disk at lobby size.
  const disk = racket.children.find(part => part.geometry?.type === 'CircleGeometry');
  disk.visible = false;
  for (let n=-3;n<=3;n++) {
    const u=n/4, end=Math.sqrt(1-u*u);
    stroke(racket,white,[[u*.097,.55-end*.125,0],[u*.097,.55+end*.125,0]],.0016);
    stroke(racket,white,[[-end*.097,.55+u*.125,0],[end*.097,.55+u*.125,0]],.0016);
  }
  const freeHand = oval(root,mat(kit.skin),[-.52,1.01,-.04],[.081,.077,.081]);
  freeHand.name = 'Balance_hand';
  const shuttle = new T.Group(); shuttle.name = 'Shuttle'; root.add(shuttle);
  shuttle.position.set(-.19,2.19,-.08); shuttle.rotation.set(.14,-.2,-.55);
  const cork = mat('#f3dfb6'), band = mat('#238581');
  oval(shuttle,cork,[0,0,0],[.037,.042,.037]);
  const belt = new T.Mesh(new T.CylinderGeometry(.038,.037,.019,24),band);
  belt.position.y=.026; shuttle.add(belt);
  for (let i=0;i<10;i++) {
    const plume = new T.Group(); shuttle.add(plume); plume.rotation.y = i*Math.PI/5;
    const vane=oval(plume,white,[0,.084,.050],[.024,.069,.008]); vane.rotation.x=.38;
  }
  return root;
}

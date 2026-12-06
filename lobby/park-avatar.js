// 상점 왼쪽의 내 캐릭터 3D 미리보기 (12-04 실험실). 게임과 같은 장난감 선수(figure.js)와 라켓 모델(racket-model.js)을 쓰고,
// 장비를 바꾸면 게임과 같은 함수(paintFigure·dressHead)로 바로 칠한다. 드래그로 돌리고, 손을 떼면 천천히 돈다.
import * as THREE from 'three';
import {createFigure, poseLimbs, paintFigure, dressHead, PELVIS} from '/game/render/figure.js';
import {createRacketModel,MATCH_RACKET_SCALE} from '/game/render/racket-model.js';
import {racketById, shoeById, uniformById} from '/game/rules/gear.js';

import {GLTFLoader} from '/vendor/jsm/loaders/GLTFLoader.js';

const clubAsset = await new GLTFLoader().loadAsync('/game/assets/club-player.glb');

export function createAvatar(canvas) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true});
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, .1, 40);
  camera.position.set(0, 1.0, -5.0); camera.lookAt(0, .68, 0);

  // 상점 조명처럼 따뜻한 키 라이트 + 차가운 림 라이트
  scene.add(new THREE.HemisphereLight('#fff1d6', '#3a2412', 1.1));
  const key = new THREE.DirectionalLight('#ffe2b0', 2.2); key.position.set(-2.2, 3.4, -3); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.camera.near = 1; key.shadow.camera.far = 10; key.shadow.radius = 4; scene.add(key);
  const rim = new THREE.DirectionalLight('#9fe9ff', 1.4); rim.position.set(2.5, 2.2, 3); scene.add(rim);
  const fill = new THREE.PointLight('#ffb760', 6, 6); fill.position.set(1.6, .6, -1.6); scene.add(fill);

  // 받침대: 나무 원판 + 금빛 테 + 은은한 빛 고리
  const podium = new THREE.Group(); scene.add(podium);
  const wood = new THREE.Mesh(new THREE.CylinderGeometry(.78, .84, .14, 64), new THREE.MeshStandardMaterial({color: '#7a4a24', roughness: .45, metalness: .1}));
  wood.position.y = -.07; wood.receiveShadow = true; podium.add(wood);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(.74, .74, .012, 64), new THREE.MeshStandardMaterial({color: '#1f4d49', roughness: .6}));
  top.position.y = .006; top.receiveShadow = true; podium.add(top);
  const trim = new THREE.Mesh(new THREE.TorusGeometry(.79, .016, 10, 96), new THREE.MeshStandardMaterial({color: '#e8c47a', roughness: .25, metalness: .8, emissive: '#6b4a10', emissiveIntensity: .6}));
  trim.rotation.x = Math.PI / 2; trim.position.y = .0; podium.add(trim);
  const glow = new THREE.Mesh(new THREE.RingGeometry(.86, 1.18, 96), new THREE.MeshBasicMaterial({color: '#ffcf73', transparent: true, opacity: .18, side: THREE.DoubleSide, depthWrite: false}));
  glow.rotation.x = -Math.PI / 2; glow.position.y = -.135; podium.add(glow);

  // 선수
  const turn = new THREE.Group(); scene.add(turn);
  const fig = createFigure(clubAsset.scene); turn.add(fig.root);
  fig.root.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  fig.hand.position.set(.414, .98, -.13);
  let racket = null, equip = {};
  function setRacket() {
    if (racket) {
      fig.hand.remove(racket);
      const materials = new Set();
      racket.traverse(node => {
        node.geometry?.dispose();
        if (node.material) for (const material of [].concat(node.material)) materials.add(material);
      });
      for (const material of materials) material.dispose();
    }
    const r = racketById(equip.racket);
    racket = createRacketModel({frame: r.frame, accent: r.accent, grip: equip.grip || r.frame});
    racket.scale.setScalar(MATCH_RACKET_SCALE);
    racket.rotation.set(-.12, 0, -.32); racket.traverse(o => { if (o.isMesh) o.castShadow = true; });
    fig.hand.add(racket);
  }
  function update(next) {
    const newRacket = !racket || equip.racket !== next.racket || equip.grip !== next.grip;
    equip = {...next};
    const u = uniformById(equip.uniform), s = shoeById(equip.shoes);
    paintFigure(fig.root, {jersey: u.jersey, trim: u.trim, shorts: u.shorts, shoe: s.color, shoeAccent: s.accent});
    dressHead(fig.head, [equip.head, equip.face].filter(Boolean));
    fig.head.getObjectByName('costume')?.traverse(o => { if (o.isMesh) o.castShadow = true; });
    if (newRacket) setRacket();
  }

  // 회전: 드래그로 돌리고, 놓으면 천천히 앞을 보며 돈다
  let yaw = 0, vel = .22, drag = null;
  canvas.addEventListener('pointerdown', e => { drag = {x: e.clientX, yaw}; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (drag) { yaw = drag.yaw + (e.clientX - drag.x) * .012; vel = 0; } });
  const release = () => { drag = null; vel = .22; };
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    // 좁은 칸에서도 몸 전체가 들어오게 시야를 넓힌다
    camera.fov = w / h < .7 ? 38 : 28; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);

  let last = performance.now(), running = true;
  function frame(now) {
    if (!running) return;
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!drag) yaw += vel * dt;
    turn.rotation.y = yaw;
    const t = now / 1000;
    fig.body.position.y = PELVIS + Math.sin(t * 2.2) * .012;
    fig.hand.position.y = .98 + Math.sin(t * 2.2 + .6) * .015;
    glow.material.opacity = .14 + Math.sin(t * 1.6) * .05;
    poseLimbs(fig);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  resize(); requestAnimationFrame(frame);
  return {update, resize, stop: () => { running = false; }, start: () => { if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } }};
}
